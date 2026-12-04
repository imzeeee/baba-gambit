import {createSeededRng as deterministicFallback} from '../../utils/rng';
import {selectLegacyUtility} from '../../ai/kernel/legacy';
import type {KernelActor,DifficultyInput} from '../../ai/kernel/types';
import { bluffCatchBonus, evaluateTilt, sampleSoftmax, softmax } from '../../ai/utilityCore';
import type { EffectivePersonality, UtilityCandidate, WeightedCandidate } from '../../types/ai';
import type { Player } from '../../types/game';
import type { RandomSource } from '../../utils/rng';
import type { DifficultyLevel } from '../../v2/types';
import type { PlayerProfile } from '../../types/meta';
import { difficultyPersonality } from '../../v2/difficulty';
import { buildMirrorModel, chooseMirrorCard } from '../../override/mirror';
import {mentalPolicy,mentalPersonality,forcedHeavy} from '../../v3/psychology/decision';
import {
  ALL_CARDS,
  cardColor,
  oppositeSeat,
  type AiObservation,
  type CardValue,
} from './engine';

export type CardStrategy = 'SACRIFICE' | 'PRECISION' | 'DOMINATE' | 'BLUFF';

export interface CardDecision {
  card: CardValue;
  strategy: CardStrategy;
  expectedOpponent: number;
  effective: EffectivePersonality;
  probabilities: WeightedCandidate<{ card: CardValue; strategy: CardStrategy }>[];
}
type CfrBlackWhiteChooser=(o:AiObservation,actor:KernelActor,difficulty:DifficultyInput,rng:RandomSource)=>CardValue;
let cfrBlackWhite:CfrBlackWhiteChooser|undefined;
/** The lazy game runtime installs its policy; root mirror imports never fetch its table. */
export function registerBlackWhiteCfr(choose:CfrBlackWhiteChooser):void{cfrBlackWhite=choose;}

/** Maximum-entropy estimate: spent colors remove parity mass, never reveal spent values. */
export function estimateOpponent(observation: AiObservation): number {
  const peek = observation.peekInfo;
  if (peek?.kind === 'committed' && peek.round === observation.round) return peek.value;
  const pool = opponentDistribution(observation);
  return pool.reduce((total, entry) => total + entry.card * entry.weight, 0);
}

function opponentDistribution(observation: AiObservation): { card: CardValue; weight: number }[] {
  const known = observation.peekInfo;
  if (known?.kind === 'committed' && known.round === observation.round) {
    return [{ card: known.value, weight: 1 }];
  }
  const blackRemaining = Math.max(0, 4 - observation.opponentPlayedColors.black);
  const whiteRemaining = Math.max(0, 5 - observation.opponentPlayedColors.white);
  const color = observation.currentOpponentColor;
  const candidates = ALL_CARDS.filter((card) => (!color || cardColor(card) === color)
    && (cardColor(card) === 'black' ? blackRemaining > 0 : whiteRemaining > 0)
    && (known?.kind !== 'maximum' || known.round !== observation.round || card <= known.value));
  const weighted = candidates.map((card) => ({
    card,
    weight: cardColor(card) === 'black' ? blackRemaining / 4 : whiteRemaining / 5,
  }));
  const total = weighted.reduce((sum, entry) => sum + entry.weight, 0);
  if (total === 0) throw new Error('对手公开颜色记录与牌池不一致。');
  return weighted.map(({ card, weight }) => ({ card, weight: weight / total }));
}

/** No private opponent fields are accepted by this decision function. */
export function chooseCardLegacyV40(
  observation: AiObservation,
  player: Pick<Player, 'personality' | 'memory' | 'pieces' | 'tempChips'> & Partial<Pick<Player, 'isTilted'|'id'|'psyche'|'aiBrain'>>,
  day: number,
  rng: RandomSource = deterministicFallback('src/minigames/blackAndWhite/ai.ts'),
  difficulty: DifficultyLevel = 'pro',
  profile: Partial<PlayerProfile> = {},
): CardDecision {
  if (observation.ownHand.length === 0) throw new Error('AI 没有可用手牌。');
  const policy=mentalPolicy(player,{gameId:'blackAndWhite',round:observation.round,leading:observation.scores[observation.ownSeat]>observation.scores[oppositeSeat(observation.ownSeat)]});
  if(policy){
    if(forcedHeavy(policy)||policy.collapse==='FOLLOW'){
      const card=(forcedHeavy(policy)?Math.max(...observation.ownHand):Math.min(...observation.ownHand)) as CardValue;
      const strategy:CardStrategy=forcedHeavy(policy)?'DOMINATE':'SACRIFICE';
      return {card,strategy,expectedOpponent:estimateOpponent(observation),effective:evaluateTilt(mentalPersonality(player),{day,pieceCount:player.pieces.length}),probabilities:[{action:{card,strategy},utility:100,probability:1}]};
    }
    if(policy.bluffBias<=-.5){
      const expectedOpponent=estimateOpponent(observation),card=[...observation.ownHand].filter(c=>c>expectedOpponent).sort((a,b)=>a-b)[0]??Math.max(...observation.ownHand) as CardValue;
      const strategy:CardStrategy=card>=7?'DOMINATE':'PRECISION';
      return {card:card as CardValue,strategy,expectedOpponent,effective:evaluateTilt(mentalPersonality(player),{day,pieceCount:player.pieces.length}),probabilities:[{action:{card:card as CardValue,strategy},utility:100,probability:1}]};
    }
    player={...player,personality:mentalPersonality(player,{gameId:'blackAndWhite',round:observation.round,leading:observation.scores[observation.ownSeat]>observation.scores[oppositeSeat(observation.ownSeat)]})};
  }
  if (difficulty === 'god') {
    const decision = chooseMirrorCard(observation, buildMirrorModel(profile), [], rng);
    const strategy = (card: CardValue): CardStrategy => card <= 1 ? 'BLUFF' : card >= 7 ? 'DOMINATE' : 'PRECISION';
    return {card: decision.card, strategy: strategy(decision.card), expectedOpponent: decision.expectedOpponent,
      effective: evaluateTilt(difficultyPersonality(player.personality, difficulty, profile), {day, pieceCount: player.pieces.length}),
      probabilities: decision.probabilities.map((entry) => ({...entry, action: {card: entry.action, strategy: strategy(entry.action)}}))};
  }
  if (difficulty === 'rookie') {
    const effective = evaluateTilt(difficultyPersonality(player.personality, difficulty), {day, pieceCount: player.pieces.length});
    const distribution = opponentDistribution(observation);
    const candidates = observation.ownHand.map((card) => ({action: {card, strategy: 'PRECISION' as CardStrategy},
      utility: 35 + distribution.reduce((sum, entry) => sum + (card > entry.card ? entry.weight * 35 : 0), 0) - card * 1.5}));
    return {...sampleSoftmax(candidates, effective.personality.logic, rng), expectedOpponent: estimateOpponent(observation), effective,
      probabilities: softmax(candidates, effective.personality.logic)};
  }
  const effective = evaluateTilt(player.personality, { day, pieceCount: player.pieces.length, betrayedThisRound: player.isTilted });
  const { logic, risk } = effective.personality;
  const distribution = opponentDistribution(observation);
  const expectedOpponent = estimateOpponent(observation);
  const ownScore = observation.scores[observation.ownSeat];
  const opponentScore = observation.scores[oppositeSeat(observation.ownSeat)];
  const deficit = opponentScore - ownScore;
  const leading = observation.leader === observation.ownSeat;
  const catchBonus = !leading && observation.currentOpponentColor !== null
    ? bluffCatchBonus(player.memory)
    : 0;
  const maxOwn = Math.max(...observation.ownHand);
  const emergency = ownScore === 4 || opponentScore === 4;

  const candidates: UtilityCandidate<{ card: CardValue; strategy: CardStrategy }>[] = observation.ownHand.map((card) => {
    const winProbability = distribution.reduce((sum, entry) => sum + (card > entry.card ? entry.weight : 0), 0);
    const tieProbability = distribution.reduce((sum, entry) => sum + (card === entry.card ? entry.weight : 0), 0);
    const precision = card > expectedOpponent && card <= expectedOpponent + 2;
    let strategy: CardStrategy;
    if (leading && card <= 1) strategy = 'BLUFF';
    else if (card <= 2) strategy = 'SACRIFICE';
    else if (precision) strategy = 'PRECISION';
    else strategy = card >= 7 ? 'DOMINATE' : 'PRECISION';

    // Winning matters, but conserving a high card matters before the final stretch.
    const conservation = (card / 8) * Math.max(0, 9 - observation.round) * (1 - risk) * 4.2;
    let utility = 16 + winProbability * (58 + risk * 16) + tieProbability * 12 - conservation;
    if (strategy === 'SACRIFICE') utility += (1 - risk) * 17 + Math.max(0, -deficit) * 5;
    if (strategy === 'PRECISION' && precision) utility += 10 + logic * 10;
    if (strategy === 'DOMINATE') utility += risk * 14 + Math.max(0, deficit) * 7;
    if (strategy === 'BLUFF') utility += risk * 30 + (1 - logic) * 12;
    if (card > expectedOpponent) utility += catchBonus;
    if (emergency) utility += winProbability * 18 - (1 - winProbability - tieProbability) * 12;
    if (observation.round >= 7 && card === maxOwn && deficit > 0) utility += 8;
    return { action: { card, strategy }, utility };
  });
  const probabilities = softmax(candidates, logic);
  const action = sampleSoftmax(candidates, logic, rng);
  return { ...action, expectedOpponent, effective, probabilities };
}

export function chooseCard(
  observation: AiObservation,
  player: Pick<Player, 'personality' | 'memory' | 'pieces' | 'tempChips'> & Partial<Pick<Player, 'isTilted'|'id'|'psyche'|'aiBrain'>>,
  day: number,
  rng: RandomSource = deterministicFallback('src/minigames/blackAndWhite/ai.ts'),
  difficulty: DifficultyLevel = 'pro',
  profile: Partial<PlayerProfile> = {},
): CardDecision{
 const policy=mentalPolicy(player,{gameId:'blackAndWhite',round:observation.round,leading:observation.scores[observation.ownSeat]>observation.scores[oppositeSeat(observation.ownSeat)]});
 if(cfrBlackWhite&&player.aiBrain?.enabled&&difficulty!=='rookie'&&!forcedHeavy(policy)&&policy?.collapse!=='FOLLOW'&&!(policy&&policy.bluffBias<=-.5)&&!observation.peekInfo){
  const card=cfrBlackWhite(observation,player,difficulty,rng),strategy:CardStrategy=card<=1?'BLUFF':card<=2?'SACRIFICE':card>=7?'DOMINATE':'PRECISION';
  return {card,strategy,expectedOpponent:estimateOpponent(observation),effective:evaluateTilt(mentalPersonality(player),{day,pieceCount:player.pieces.length}),probabilities:[{action:{card,strategy},utility:100,probability:1}]};
 }
 return selectLegacyUtility("blackAndWhite",observation,rng,brainRng=>chooseCardLegacyV40(observation,player,day,brainRng,difficulty,profile),player,difficulty);
}
