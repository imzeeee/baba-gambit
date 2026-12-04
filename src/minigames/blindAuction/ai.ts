import { evaluateTilt, sampleSoftmax, softmax } from '../../ai/utilityCore';
import type { Player } from '../../types/game';
import type { WeightedCandidate } from '../../types/ai';
import {createSeededRng,type RandomSource} from '../../utils/rng';
import {chooseUtilityAction,type AiCandidate} from '../../ai/kernel';
import { estimateAuctionValue, type AuctionClue, type AuctionState } from './engine';
import { difficultyPersonality, leaderPressure,backgroundLeaderPressure,publicLeaderThreat,type PublicLeaderThreat } from '../../v2/difficulty';
import type { TacticalTerms } from '../../m2/types';
import { activeTactic } from '../../m2/matchTactics';
import { debtPersonality } from '../../m2/debtPolicy';
import {mentalPolicy,mentalPersonality,mentalMemory,forcedHeavy} from '../../v3/psychology/decision';
import {resolveIntelDirective} from '../../v3/intrigue/intel';

export interface AuctionObservation {
  matchId?: string;
  playerId: string;
  day: number;
  round: number;
  gem: number;
  ownClue: AuctionClue;
  estimatedValue: number;
  remainingGemValue: number;
  ownChips: number;
  scores: Record<string, number>;
  declarations: Record<string, boolean>;
  opponents: { id: string; chips: number; meanBid: number; trust: number; grudge: number }[];
  promises: { allyId: string; plansBetrayal: boolean; tactical?: TacticalTerms }[];
  beliefs: { subjectId: string; stance: 'AGGRESSIVE' | 'CAUTIOUS' | 'COOPERATIVE' | 'DECEPTIVE'; weight: number }[];
  difficulty?: AuctionState['difficulty'];
  profileSnapshot?: AuctionState['profileSnapshot'];
  m2Enabled?: boolean;
  leaderThreat?:PublicLeaderThreat;
}

/** Only public bids from completed rounds are projected; truth labels and other actors' plans stay hidden. */
export function buildAuctionObservation(state: AuctionState, playerId: string): AuctionObservation {
  const actor = state.players.find((player) => player.id === playerId);
  if (!actor) throw new Error('竞拍观察者不在存活名单中。');
  // Condition only on this actor's clue. Neither present nor future true values enter decisions.
  const ownClue = {...state.hiddenLots[state.round - 1]!.clues[playerId]};
  const estimatedValue = estimateAuctionValue(ownClue);
  const publicScores=state.modifier?.hideMidStats?{}:state.scores,threat=publicLeaderThreat(state.players,playerId,publicScores);
  return {
    ...(threat?{leaderThreat:threat}:{}),
    playerId, matchId:state.matchId, day: state.day, round: state.round, gem: estimatedValue, ownClue, estimatedValue, ...(state.m2Enabled ? {m2Enabled: true} : {}),
    ...(state.difficulty ? {difficulty: state.difficulty, profileSnapshot: state.profileSnapshot} : {}),
    remainingGemValue: estimatedValue + (5 - state.round) * 30,
    ownChips: actor.tempChips, scores: { ...state.scores }, declarations: { ...state.declarations },
    opponents: state.players.filter((player) => player.id !== playerId).map((player) => ({
      id: player.id, chips: player.tempChips,
      meanBid: state.difficulty === 'rookie' ? 0 : state.history.length ? state.history.reduce((sum, record) => sum + record.bids[player.id], 0) / state.history.length : 0,
      trust: state.relationships[playerId]?.[player.id]?.trust ?? 0,
      grudge: (state.relationships[playerId]?.[player.id]?.grudge ?? 0) + (state.difficulty && state.difficulty !== 'rookie' ? leaderPressure(state.players, player.id, state.difficulty,publicScores) : backgroundLeaderPressure(state.players,player.id,publicScores))*20,
    })),
    promises: state.contracts.filter((contract) => contract.dayCreated === state.day && !contract.isBroken && contract.scope === 'NO_ATTACK' && contract.members.includes(playerId)
      && activeTactic(contract, state.round, state.m2Enabled))
      .map((contract) => ({ allyId: contract.members.find((id) => id !== playerId)!, plansBetrayal: contract.plannedBetrayerIds.includes(playerId),
        ...(state.m2Enabled && contract.tactical ? {tactical: {...contract.tactical}} : {}) })),
    beliefs: (state.difficulty === 'rookie' ? [] : state.socialSignals).filter((signal) => signal.observerId === playerId && signal.day === state.day)
      .map(({ subjectId, stance, weight }) => ({ subjectId, stance, weight })),
  };
}

function auctionActor(observation: AuctionObservation, actor: Player): Player {
  const adjusted = {...actor, personality: difficultyPersonality(mentalPersonality(actor,{gameId:'blindAuction',round:observation.round,leading:observation.scores[actor.id]===Math.max(...Object.values(observation.scores))}), observation.difficulty, observation.profileSnapshot)};
  if (!observation.m2Enabled) return adjusted;
  return {...adjusted, personality: debtPersonality(adjusted, {game: 'auction', round: observation.round,
    participantCount: observation.opponents.length + 1, maxGrudge: Math.max(0, ...observation.opponents.map((p) => p.grudge)),
    hasDeceptiveSignal: observation.beliefs.some((s) => s.stance === 'DECEPTIVE'), allyCount: observation.promises.length,
    signal: observation.promises.find((p) => p.tactical?.signal)?.tactical?.signal,
    scoreGap: observation.scores[actor.id] - Math.max(...Object.values(observation.scores)),
    pledgeCost: observation.promises.some((p) => observation.declarations[p.allyId]) ? observation.gem / observation.remainingGemValue : 0,
  })};
}

export function chooseAuctionDeclaration(observation: AuctionObservation, actor: Player, rng: RandomSource = createSeededRng(`${observation.matchId}:auction-declare:${observation.round}:${actor.id}`)): boolean {
  const policy=mentalPolicy(actor,{gameId:'blindAuction',round:observation.round});
  if(forcedHeavy(policy))return true;
  if(policy?.collapse==='FOLLOW')return false;
  actor = auctionActor(observation, actor);
  if(actor.aiBrain?.enabled)return chooseUtilityAction({gameId:'blindAuction',actor,difficulty:observation.difficulty??'pro',round:observation.round,matchId:observation.matchId},[
    {action:true,baseScore:25+actor.personality.risk*35+observation.gem*.5+Math.min(20,observation.ownChips),tags:['offense','bluff'],label:'声明争标'},
    {action:false,baseScore:50+(1-actor.personality.risk)*20+(observation.ownChips<5?25:0),tags:['defense'],label:'保持观望'},
  ],rng);
  return sampleSoftmax([
    { action: true, utility: 25 + actor.personality.risk * 35 + observation.gem * 0.5 + Math.min(20, observation.ownChips) },
    { action: false, utility: 50 + (1 - actor.personality.risk) * 20 + (observation.ownChips < 5 ? 25 : 0) },
  ], actor.personality.logic, rng);
}

export type AuctionBidStrategy = 'PASS' | 'SNIPE' | 'PRESSURE' | 'SALVAGE' | 'EVADE' | 'RETALIATE';
export interface AuctionDecision { bid: number; strategy: AuctionBidStrategy; probabilities: WeightedCandidate<{ bid: number; strategy: AuctionBidStrategy }>[]; }

export function chooseAuctionBid(observation: AuctionObservation, actor: Player, rng: RandomSource = createSeededRng(`${observation.matchId}:auction-bid:${observation.round}:${actor.id}`)): AuctionDecision {
  const policy=mentalPolicy(actor,{gameId:'blindAuction',round:observation.round,leading:observation.scores[actor.id]===Math.max(...Object.values(observation.scores)),alliedWithPlayer:observation.promises.some(p=>p.allyId==='human')});
  const fixed=(bid:number,strategy:AuctionBidStrategy):AuctionDecision=>({bid,strategy,probabilities:[{action:{bid,strategy},utility:100,probability:1}]});
  if(resolveIntelDirective(actor,'blindAuction',observation.matchId??'')?.command?.kind==='YIELD_AUCTION')return fixed(0,'EVADE');
  if(policy?.noFirstBetrayal){observation={...observation,promises:observation.promises.map(p=>({...p,plansBetrayal:false}))};if(observation.promises.some(p=>p.tactical?.type!=='auction_pressure'&&observation.declarations[p.allyId]))return fixed(0,'EVADE');}
  // Loss-chasing doubles a normal round budget; actual breakdown below can still go all-in.
  if(policy?.collapse==='NONE'&&policy.signatureIds.includes('lin-double'))return fixed(Math.min(observation.ownChips,Math.max(1,Math.ceil(observation.ownChips*observation.gem/observation.remainingGemValue)*2)),'PRESSURE');
  if(forcedHeavy(policy))return fixed(observation.ownChips,'PRESSURE');
  if(policy?.collapse==='FOLLOW')return fixed(0,'PASS');
  actor = auctionActor(observation, actor);
  const effective = evaluateTilt(actor.personality, { day: observation.day, pieceCount: actor.pieces.length, initialTempChips: 30, currentTempChips: observation.ownChips, betrayedThisRound: actor.isTilted });
  const { logic, risk, loyalty, vengeance } = effective.personality;
  const claimedAllies = observation.promises.filter((promise) => promise.tactical?.type !== 'auction_pressure' && observation.declarations[promise.allyId]);
  if (claimedAllies.length && loyalty >= 0.9 && (!observation.m2Enabled || !claimedAllies.some((p) => p.plansBetrayal))) return { bid: 0, strategy: 'EVADE', probabilities: [{ action: { bid: 0, strategy: 'EVADE' }, utility: 100, probability: 1 }] };
  const base = observation.ownChips * observation.gem / observation.remainingGemValue;
  let historyPressure = observation.opponents.reduce((sum, opponent) => sum + opponent.meanBid, 0) / Math.max(1, observation.opponents.length);
  if (observation.difficulty === 'god' && (observation.profileSnapshot?.bidsPlaced ?? 0) >= 5) {
    const profile = observation.profileSnapshot!;
    const historicalBid = (profile.bidChipsSpent ?? 0) / profile.bidsPlaced!;
    historyPressure = historyPressure * 0.65 + Math.min(observation.ownChips, historicalBid) * 0.35;
  }
  const aggressiveBelief = observation.beliefs.reduce((sum, belief) => sum + (belief.stance === 'AGGRESSIVE' || belief.stance === 'DECEPTIVE' ? belief.weight : belief.stance === 'CAUTIOUS' ? -belief.weight : 0), 0);
  const hasPlannedBetrayal = claimedAllies.some((promise) => promise.plansBetrayal);
  const distrust = claimedAllies.reduce((sum, promise) => sum + (observation.opponents.find((opponent) => opponent.id === promise.allyId)?.grudge ?? 0), 0);
  const bid = (value: number) => Math.max(0, Math.min(observation.ownChips, Math.round(value)));
  const candidates: { action: { bid: number; strategy: AuctionBidStrategy }; utility: number }[] = [
    { action: { bid: 0, strategy: 'PASS' }, utility: 20 + (1 - risk) * 20 + (claimedAllies.length ? loyalty * 65 : 0) + (observation.ownChips <= 3 ? 25 : 0) },
    { action: { bid: bid(Math.max(base + 1 + logic, historyPressure + 1) + aggressiveBelief), strategy: 'SNIPE' }, utility: 42 + logic * 23 + observation.gem * 0.4 - (claimedAllies.length ? loyalty * 45 : 0) + (hasPlannedBetrayal ? 25 : 0) },
    { action: { bid: bid(base * 1.4 + aggressiveBelief), strategy: 'PRESSURE' }, utility: 32 + risk * 35 + observation.gem * 0.4 + (hasPlannedBetrayal ? 40 : 0) + distrust * vengeance * 0.3 - (claimedAllies.length ? loyalty * 35 : 0) },
    { action: { bid: bid(base * 0.6), strategy: 'SALVAGE' }, utility: 39 + logic * 8 + (1 - risk) * 18 + (historyPressure > base ? 15 : 0) - (claimedAllies.length ? loyalty * 20 : 0) },
  ];
  if(observation.leaderThreat&&observation.declarations[observation.leaderThreat.targetId]){
    // Contest the public leader's declared claim, never their sealed bid.
    const pressure=observation.leaderThreat.weight;
    for(const candidate of candidates){if(candidate.action.strategy==='SNIPE'||candidate.action.strategy==='PRESSURE'){
      candidate.utility+=pressure*32;candidate.action.bid=bid(candidate.action.bid+Math.ceil(pressure*2));
    }else if(candidate.action.bid===0)candidate.utility-=pressure*12;}
  }
  if(policy){
    const memory=mentalMemory(actor);
    for(const c of candidates){if(c.action.bid===0)c.utility+=memory.alliance*25;else c.utility+=memory.betrayal*25+(policy.revengeTargetId&&observation.declarations[policy.revengeTargetId]?70:0);}
    if(policy.revengeTargetId){const rival=observation.opponents.find(p=>p.id===policy.revengeTargetId);if(rival)candidates.push({action:{bid:bid(Math.max(1,rival.meanBid+1)),strategy:'RETALIATE'},utility:160});}
  }
  const rival = [...observation.opponents].filter((opponent) => observation.scores[opponent.id] > observation.scores[actor.id])
    .sort((a, b) => b.grudge - a.grudge)[0];
  if (rival && rival.grudge > 15) candidates.push({ action: { bid: bid(rival.meanBid || base), strategy: 'RETALIATE' }, utility: 25 + rival.grudge * vengeance * 0.7 + risk * 10 });
  if (observation.m2Enabled) {
    for (const promise of observation.promises) {
      const terms = promise.tactical;
      const strength = terms?.signal === 'hold' ? 1.25 : terms?.signal === 'warn' ? 1.5 : terms?.signal === 'switch' ? 0.6 : 1;
      const reconsider = terms?.signal === 'warn' ? 40 : terms?.signal === 'hold' ? 10 : terms?.signal === 'switch' ? -12 : 0;
      if (terms?.type === 'auction_pressure' && terms.targetId && observation.declarations[terms.targetId] && observation.ownChips > 0) {
        const target = observation.opponents.find((p) => p.id === terms.targetId);
        const pressureBid = bid(Math.max(1, target?.meanBid ?? base) + (actor.id.localeCompare(promise.allyId) < 0 ? 1 : 2));
        candidates.push({action: {bid: pressureBid, strategy: 'PRESSURE'}, utility: promise.plansBetrayal ? 5 + reconsider : 65 + loyalty * 35 * strength + risk * 10});
        for (const candidate of candidates) {
          if (candidate.action.bid === 0) candidate.utility += promise.plansBetrayal ? 75 - reconsider : -loyalty * 55 * strength;
        }
      } else if (observation.declarations[promise.allyId]) {
        for (const candidate of candidates) candidate.utility += candidate.action.bid === 0
          ? (promise.plansBetrayal ? -40 + reconsider : loyalty * 28 * strength)
          : (promise.plansBetrayal ? 22 - reconsider : -loyalty * 24 * strength);
      }
    }
  }
  const probabilities = softmax(candidates, logic);
  if(actor.aiBrain?.enabled){const options:AiCandidate<{bid:number;strategy:AuctionBidStrategy}>[]=candidates.map(c=>({action:c.action,baseScore:Math.max(2,c.utility),tags:c.action.strategy==='PASS'?['abstain',...(claimedAllies.length?['cooperate'as const]:[])]:c.action.strategy==='RETALIATE'?['retaliate','offense']:c.action.strategy==='PRESSURE'?['offense',...(hasPlannedBetrayal?['betray'as const]:['bluff'as const])]:c.action.strategy==='SALVAGE'?['defense','control']:['offense'],label:c.action.strategy==='RETALIATE'?'针对竞标':c.action.strategy==='PRESSURE'?'抬价施压':c.action.bid===0?'保留筹码':'估值争标'}));return {...chooseUtilityAction({gameId:'blindAuction',actor,difficulty:observation.difficulty??'pro',round:observation.round,matchId:observation.matchId},options,rng),probabilities};}
  return { ...sampleSoftmax(candidates, logic, rng), probabilities };
}
