import {createSeededRng as deterministicFallback} from '../utils/rng';
import { clamp, sampleSoftmax, softmax } from '../ai/utilityCore';
import {
  ALL_CARDS, cardColor, oppositeSeat, type AiObservation, type CardValue,
} from '../minigames/blackAndWhite/engine';
import type { WeightedCandidate } from '../types/ai';
import type { PersonalityVector } from '../types/game';
import type { PlayerProfile } from '../types/meta';
import { randomIndex, type RandomSource } from '../utils/rng';
import {aggregateCrossGameProfile,type CrossGameCounter} from '../m6/crossGameProfile';

export type MirrorRule = 'INVERT' | 'INTERFERENCE' | 'DOUBLE';

export interface MirrorModel {
  personality: PersonalityVector;
  sampleCount: number;
  fallback: boolean;
  aggression: number;
  bluffRate: number;
  betrayalRate: number;
  highCardRate: number;
  blackCardRate: number;
  lateBlackRate: number;
  evidence: { bids: number; bluffs: number; agreements: number; cards: number; colorCards: number; lateCards: number };
  logs: string[];
  /** Optional so v1–M5 ongoing mirror saves continue using their original counter-model. */
  crossGame?: CrossGameCounter;
}

const BASELINE = {
  aggression: 0.7, bluffRate: 0.35, betrayalRate: 0.35,
  highCardRate: 0.45, blackCardRate: 4 / 9, lateBlackRate: 0.55,
};
export const MIRROR_MIN_SAMPLES = 12;

function finiteCount(value: number | undefined): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.floor(clamp(value, 0, Number.MAX_SAFE_INTEGER)) : 0;
}

function nonnegative(value: number | undefined): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, value) : 0;
}

function proportion(numerator: number | undefined, denominator: number, baseline: number): number {
  return denominator > 0 ? clamp(nonnegative(numerator) / denominator, 0, 1) : baseline;
}

const percent = (value: number): string => `${Math.round(value * 100)}%`;

/** Convert aggregate observations into a counter-model; unavailable evidence is never invented. */
export function buildMirrorModel(profile: Partial<PlayerProfile>, forceBaseline = false): MirrorModel {
  const evidence = {
    bids: finiteCount(profile.bidsPlaced), bluffs: finiteCount(profile.bluffOpportunities),
    agreements: finiteCount(profile.agreementsMade), cards: finiteCount(profile.cardsPlayed),
    colorCards: Math.min(finiteCount(profile.cardsPlayed), finiteCount(profile.colorCardsObserved)),
    lateCards: finiteCount(profile.lateCardsPlayed),
  };
  // Card/bid/vote actions are separate decisions. Bluff opportunities and agreements are
  // denominators within those decisions, so counting them again would fabricate confidence.
  const readings=aggregateCrossGameProfile(profile,forceBaseline);
  const sampleCount = Math.min(Number.MAX_SAFE_INTEGER,
    evidence.cards + evidence.bids + finiteCount(profile.votesCast)+readings.expandedSamples);
  const fallback = forceBaseline || sampleCount < MIRROR_MIN_SAMPLES;
  const useBids = !fallback && evidence.bids >= 5;
  const useBluffs = !fallback && evidence.bluffs >= 6;
  const useAgreements = !fallback && evidence.agreements >= 3;
  const useCards = !fallback && evidence.cards >= 9;
  const useColors = !fallback && evidence.colorCards >= 9;
  const useLateCards = !fallback && evidence.lateCards >= 3;
  const aggression = useBids ? proportion(profile.bidAggressionTotal, evidence.bids, BASELINE.aggression) : BASELINE.aggression;
  const bluffRate = useBluffs ? proportion(profile.bluffsAttempted, evidence.bluffs, BASELINE.bluffRate) : BASELINE.bluffRate;
  const betrayalRate = useAgreements ? proportion(profile.betrayalsCommitted, evidence.agreements, BASELINE.betrayalRate) : BASELINE.betrayalRate;
  const highCardRate = useCards ? proportion(profile.highCardsPlayed, evidence.cards, BASELINE.highCardRate) : BASELINE.highCardRate;
  const blackCardRate = useColors ? proportion(profile.blackCardsPlayed, evidence.colorCards, BASELINE.blackCardRate) : BASELINE.blackCardRate;
  const lateBlackRate = useLateCards ? proportion(profile.lateBlackCardsPlayed, evidence.lateCards, BASELINE.lateBlackRate) : BASELINE.lateBlackRate;
  const logs: string[] = [];
  if (forceBaseline) logs.push('开发者直达：本场采用高压基准画像，未把测试配置当作真实玩家习惯。');
  else if (fallback) logs.push(`有效行动样本 ${sampleCount}，不足 ${MIRROR_MIN_SAMPLES}；已启用高压基准反制模型。`);
  else logs.push(`载入跨周目行动样本 ${sampleCount} 份；各统计分支独立校验样本量。`);
  logs.push(useBids
    ? `样本显示你 ${evidence.bids} 次加注的平均激进度为 ${percent(aggression)}，已调整高压抢分权重。`
    : `加注样本 ${evidence.bids} 次；加注反制采用基准，尚不推断个人偏好。`);
  logs.push(useBluffs
    ? `样本显示你在 ${evidence.bluffs} 次机会中诈唬 ${finiteCount(profile.bluffsAttempted)} 次（${percent(bluffRate)}），已启用诈唬反制。`
    : `诈唬机会样本 ${evidence.bluffs} 次；该分支采用基准概率。`);
  logs.push(useAgreements
    ? `已记录 ${evidence.agreements} 份契约、${finiteCount(profile.betrayalsCommitted)} 次违约（比例 ${percent(betrayalRate)}），已提高对意图偏转的警觉。`
    : `契约样本 ${evidence.agreements} 份；违约反制采用基准概率。`);
  logs.push(useCards
    ? `实际出牌 ${evidence.cards} 张：7/8 高牌占 ${percent(highCardRate)}。已建立牌值先验。`
    : `出牌样本 ${evidence.cards} 张；高牌反制采用基准概率。`);
  logs.push(useColors
    ? `已采集颜色的 ${evidence.colorCards} 张牌中，黑牌占 ${percent(blackCardRate)}。已启用颜色反制。`
    : `颜色样本 ${evidence.colorCards} 张；不会将未采样的旧存档推断为全白偏好。`);
  if (useLateCards) logs.push(`残局样本 ${evidence.lateCards} 张，黑牌占 ${percent(lateBlackRate)}；已启用残局颜色反制。`);
  logs.push(`跨游戏读心：已核对全部14款统计来源，${readings.coveredGames}款达到独立采样门槛。`);
  logs.push(...readings.games.map(game=>`《${game.name}》：${game.reading}`));
  const crossGame=fallback?aggregateCrossGameProfile({},true):readings;
  const expanded=!fallback&&readings.expandedSamples>=3;
  return {
    sampleCount, fallback, aggression, bluffRate, betrayalRate, highCardRate, blackCardRate, lateBlackRate,
    personality: {
      logic: clamp(0.87 + bluffRate * 0.09 + betrayalRate * 0.03+(expanded?(crossGame.calculation-.5)*.04:0), 0.87, 0.99),
      risk: clamp(0.5 + aggression * 0.32 + highCardRate * 0.12+(expanded?(crossGame.aggression+crossGame.boardPressure-1)*.07:0), 0.5, 0.95),
      loyalty: 0.05, vengeance: clamp(0.65 + betrayalRate * 0.3, 0.65, 0.95),
    },
    evidence, logs, crossGame,
  };
}

export interface MirrorDecision {
  card: CardValue;
  log: string;
  probabilities: WeightedCandidate<CardValue>[];
  expectedOpponent: number;
  interference: boolean;
}

interface OpponentEstimate { card: CardValue; weight: number }

/** The estimate sees only public colors and aggregate priors, never spent or sealed values. */
function opponentDistribution(observation: AiObservation, model: MirrorModel): OpponentEstimate[] {
  const peek = observation.peekInfo?.round === observation.round ? observation.peekInfo : null;
  if (peek?.kind === 'committed') return [{ card: peek.value, weight: 1 }];
  const remaining = {
    black: Math.max(0, 4 - observation.opponentPlayedColors.black),
    white: Math.max(0, 5 - observation.opponentPlayedColors.white),
  };
  const pool = ALL_CARDS.filter((card) => (!observation.currentOpponentColor || cardColor(card) === observation.currentOpponentColor)
    && remaining[cardColor(card)] > 0 && (peek?.kind !== 'maximum' || card <= peek.value));
  if (!pool.length) throw new Error('镜像收到的公开颜色与剩余牌池不一致。');
  const responding = observation.leader !== observation.ownSeat && observation.currentOpponentColor !== null;
  const preferredBlack = observation.round >= 7 && !model.fallback && model.evidence.lateCards >= 3
    ? model.lateBlackRate : model.blackCardRate;
  const estimates = pool.map((card) => {
    const color = cardColor(card);
    let weight = remaining[color] / (color === 'black' ? 4 : 5);
    // Ratios are bounded away from zero so a past tendency never becomes hidden certainty.
    const blackPrior = clamp(preferredBlack, 0.08, 0.92);
    weight *= color === 'black' ? blackPrior / (4 / 9) : (1 - blackPrior) / (5 / 9);
    const cross=!model.fallback&&model.crossGame&&model.crossGame.expandedSamples>=3?model.crossGame:null;
    const highPrior = clamp(model.highCardRate + (model.aggression - 0.5) * 0.12+(cross?(cross.aggression+cross.boardPressure-1)*.16:0), 0.06, 0.88);
    weight *= card >= 7 ? highPrior / (2 / 9) : (1 - highPrior) / (7 / 9);
    if (responding) {
      const bluffPrior = clamp(model.bluffRate+(cross?(cross.deception-.5)*.2:0), 0.04, 0.9);
      weight *= card <= 1 ? bluffPrior / (2 / 9) : (1 - bluffPrior) / (7 / 9);
    }
    return { card, weight };
  });
  const total = estimates.reduce((sum, entry) => sum + entry.weight, 0);
  return estimates.map((entry) => ({ ...entry, weight: entry.weight / total }));
}

/** Zero-API local utility policy. INTERFERENCE discards all model/history weights exactly. */
export function chooseMirrorCard(
  observation: AiObservation,
  model: MirrorModel,
  rules: readonly MirrorRule[],
  rng: RandomSource = deterministicFallback('src/override/mirror.ts'),
): MirrorDecision {
  if (!observation.ownHand.length || new Set(observation.ownHand).size !== observation.ownHand.length
    || observation.ownHand.some((card) => !ALL_CARDS.includes(card))) throw new Error('镜像没有合法手牌。');
  if (rules.includes('INTERFERENCE')) {
    const probabilities = observation.ownHand.map((card) => ({ action: card, utility: 50, probability: 1 / observation.ownHand.length }));
    const card = observation.ownHand[randomIndex(observation.ownHand.length, rng)]!;
    return { card, probabilities, expectedOpponent: 4, interference: true,
      log: `R${observation.round} / 信号干扰：画像反制权重已归零。仅在 ${observation.ownHand.length} 张合法手牌中等概率随机。` };
  }
  const distribution = opponentDistribution(observation, model);
  const expectedOpponent = distribution.reduce((sum, entry) => sum + entry.card * entry.weight, 0);
  const inverted = rules.includes('INVERT');
  const doubled = rules.includes('DOUBLE');
  const ownScore = observation.scores[observation.ownSeat];
  const opponentScore = observation.scores[oppositeSeat(observation.ownSeat)];
  const urgent = ownScore >= 3 || opponentScore >= 3;
  const cross=!model.fallback&&model.crossGame&&model.crossGame.expandedSamples>=3?model.crossGame:null;
  const candidates = observation.ownHand.map((card) => {
    const winChance = distribution.reduce((sum, entry) => sum + ((inverted ? card < entry.card : card > entry.card) ? entry.weight : 0), 0);
    const tieChance = distribution.reduce((sum, entry) => sum + (card === entry.card ? entry.weight : 0), 0);
    const strength = (inverted ? 8 - card : card) / 8;
    const conservation = strength * Math.max(0, 9 - observation.round) * (1 - model.personality.risk) * (4+(cross?(cross.calculation+cross.informationSeeking-1):0));
    const reward = (62 + model.aggression * 10 + model.betrayalRate * 6 + (urgent ? 18 : 0)+(cross?(cross.betrayal+cross.boardPressure)*6:0)) * (doubled ? 1.3 : 1);
    return { action: card, utility: 15 + winChance * reward + tieChance * 9 - conservation
      + Math.max(0, opponentScore - ownScore) * winChance * 3 };
  });
  const probabilities = softmax(candidates, model.personality.logic);
  const card = sampleSoftmax(candidates, model.personality.logic, rng);
  const colorSignal = observation.currentOpponentColor ? `当前仅见${observation.currentOpponentColor === 'black' ? '黑' : '白'}色信号` : '尚未收到对方颜色信号';
  return {
    card, probabilities, expectedOpponent, interference: false,
    log: `R${observation.round} / ${model.fallback ? '基准' : '画像'}反制：${colorSignal}；公开先验估计 ${expectedOpponent.toFixed(1)}。${cross?`融合${cross.coveredGames}款已采样玩法的算力、诈唬与占位反制。`:''}${inverted ? '小数胜出，已反转效用方向。' : '保持大数胜出模型。'}${doubled ? '双倍计分，已提高本轮抢分权重。' : ''}`,
  };
}
