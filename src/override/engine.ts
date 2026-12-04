import {createSeededRng as deterministicFallback} from '../utils/rng';
import {
  ALL_CARDS, advanceRound, cardColor, createMatch, lockCard, resolveRound,
  type BlackAndWhiteState, type CardValue, type Seat,
} from '../minigames/blackAndWhite/engine';
import type { PieceItem } from '../types/game';
import type { PlayerProfile } from '../types/meta';
import { randomIndex, type RandomSource } from '../utils/rng';

export type OverrideRule = 'INVERT' | 'INTERFERENCE' | 'DOUBLE';

export const RULE_COSTS: Readonly<Record<OverrideRule, number>> = {
  INVERT: 2, INTERFERENCE: 1, DOUBLE: 2,
};

export interface OverridePurchase {
  /** Regular round number, or round 9 plus the number of already completed overtime draws. */
  round: number;
  kind: OverrideRule;
  cost: number;
  overtime: boolean;
}

/** Private battle state. Project match with the existing P0 public/AI selectors before displaying it. */
export interface OverrideBattleState {
  id: string;
  revision: number;
  match: BlackAndWhiteState;
  pieces: PieceItem[];
  activeRules: OverrideRule[];
  purchases: OverridePurchase[];
  profileDelta: Partial<PlayerProfile>;
  /** Enabled by the season host; old plugin callers may retain their original rule schedule. */
  selfCheck?: { triggered: boolean; surchargeRound: number | null };
}

export function createOverrideBattle(
  id: string,
  pieces: readonly PieceItem[],
  options: { systemSelfCheck?: boolean } = {},
): OverrideBattleState {
  if (!id.trim()) throw new Error('覆写战需要有效的对局标识。');
  if (new Set(pieces.map((piece) => piece.id)).size !== pieces.length) throw new Error('匹斯库存不能包含重复实体。');
  return {
    id, revision: 0, match: createMatch('human'), pieces: pieces.map((piece) => ({ ...piece })),
    activeRules: [], purchases: [], profileDelta: {},
    ...(options.systemSelfCheck ? { selfCheck: { triggered: false, surchargeRound: null } } : {}),
  };
}

/** A self-check taxes only its announced next regular round, never a sudden-death draw. */
export function getOverrideCost(state: OverrideBattleState, rule: OverrideRule): number {
  if (!Object.hasOwn(RULE_COSTS, rule)) throw new Error('未知的系统覆写规则。');
  const surcharge = state.match.status !== 'TIEBREAK' && state.match.status !== 'FINISHED'
    && state.selfCheck?.surchargeRound === state.match.round ? 1 : 0;
  return RULE_COSTS[rule] + surcharge;
}

function purchaseWindow(state: OverrideBattleState): { round: number; overtime: boolean } {
  const overtime = state.match.status === 'TIEBREAK';
  return { round: state.match.round + (overtime ? state.match.tiebreakCount : 0), overtime };
}

/** Shares the exact validation used by payment, so disabled controls cannot promise a different rule. */
export function getOverridePurchaseError(state: OverrideBattleState, rule: OverrideRule): string | null {
  if (!Object.hasOwn(RULE_COSTS, rule)) return '未知的系统覆写规则。';
  const { match } = state;
  if (match.status !== 'PLAYING' && match.status !== 'TIEBREAK') return '本回合已锁定或已结束，无法覆写。';
  if (match.status === 'PLAYING' && match.committed.human !== null) return '必须在自己扣牌前覆写规则。';
  if (match.status === 'TIEBREAK' && rule === 'INTERFERENCE') return '加赛已是独立随机抽牌，不读取历史画像，无需干扰。';
  const window = purchaseWindow(state);
  if (state.purchases.some((entry) => entry.kind === rule && entry.round === window.round && entry.overtime === window.overtime)) {
    return '本回合已购买该覆写，不能重复扣费。';
  }
  const cost = getOverrideCost(state, rule);
  if (state.pieces.length < cost) return `匹斯不足：需要 ${cost} 枚，当前 ${state.pieces.length} 枚。`;
  return null;
}

export function canPurchaseOverride(state: OverrideBattleState, rule: OverrideRule): boolean {
  return getOverridePurchaseError(state, rule) === null;
}

/** Payment and activation are one immutable transaction; callers must publish this snapshot atomically. */
export function purchaseOverride(state: OverrideBattleState, rule: OverrideRule): OverrideBattleState {
  const error = getOverridePurchaseError(state, rule);
  if (error) throw new Error(error);
  const cost = getOverrideCost(state, rule);
  let match = state.match;
  // A follower may jam a signal that was already buffered. Return the AI card before a
  // new, noisy choice; it has never been exposed and the human has not committed yet.
  if (rule === 'INTERFERENCE' && match.status === 'PLAYING' && match.committed.ai !== null) {
    match = {
      ...match, turn: 'ai',
      hands: { ...match.hands, ai: [...match.hands.ai, match.committed.ai].sort((a, b) => a - b) },
      committed: { ...match.committed, ai: null },
      peekInfo: { ...match.peekInfo, human: null },
    };
  }
  return {
    ...state, revision: state.revision + 1, match, pieces: state.pieces.slice(cost),
    activeRules: [...state.activeRules, rule],
    purchases: [...state.purchases, { ...purchaseWindow(state), kind: rule, cost }],
    profileDelta: { ...state.profileDelta, piecesBurned: (state.profileDelta.piecesBurned ?? 0) + cost },
  };
}

export function lockOverrideCard(state: OverrideBattleState, seat: Seat, card: CardValue): OverrideBattleState {
  const match = lockCard(state.match, seat, card);
  let profileDelta = state.profileDelta;
  if (seat === 'human') {
    profileDelta = {
      ...profileDelta, cardsPlayed: (profileDelta.cardsPlayed ?? 0) + 1,
      colorCardsObserved: (profileDelta.colorCardsObserved ?? 0) + 1,
    };
    if (card >= 7) profileDelta.highCardsPlayed = (profileDelta.highCardsPlayed ?? 0) + 1;
    if (cardColor(card) === 'black') profileDelta.blackCardsPlayed = (profileDelta.blackCardsPlayed ?? 0) + 1;
    if (state.match.round >= 7) {
      profileDelta.lateCardsPlayed = (profileDelta.lateCardsPlayed ?? 0) + 1;
      if (cardColor(card) === 'black') profileDelta.lateBlackCardsPlayed = (profileDelta.lateBlackCardsPlayed ?? 0) + 1;
    }
    if (state.match.leader === 'human') {
      profileDelta.bluffOpportunities = (profileDelta.bluffOpportunities ?? 0) + 1;
      const weakSignal = state.activeRules.includes('INVERT') ? card >= 7 : card <= 1;
      if (weakSignal) profileDelta.bluffsAttempted = (profileDelta.bluffsAttempted ?? 0) + 1;
    }
  }
  return { ...state, revision: state.revision + 1, match, profileDelta };
}

function winningSeat(human: CardValue, ai: CardValue, inverted: boolean): Seat | null {
  if (human === ai) return null;
  return (inverted ? human < ai : human > ai) ? 'human' : 'ai';
}

/** Reuses P0 validation/history, changing only this round's comparison and scoring. */
export function resolveOverrideRound(state: OverrideBattleState): OverrideBattleState {
  const ordinary = resolveRound(state.match);
  const winner = winningSeat(state.match.committed.human!, state.match.committed.ai!, state.activeRules.includes('INVERT'));
  const scores = { ...state.match.scores };
  if (winner) scores[winner] += state.activeRules.includes('DOUBLE') ? 2 : 1;
  const matchOver = scores.human >= 5 || scores.ai >= 5 || state.match.round >= 9;
  const matchWinner = scores.human === scores.ai ? null : scores.human > scores.ai ? 'human' : 'ai';
  const match: BlackAndWhiteState = {
    ...ordinary, scores,
    history: ordinary.history.map((entry, index) => index === ordinary.history.length - 1 ? { ...entry, winner, scores: { ...scores } } : entry),
    status: matchOver ? matchWinner ? 'FINISHED' : 'TIEBREAK' : 'ROUND_RESULT',
    winner: matchOver ? matchWinner : null,
  };
  let selfCheck = state.selfCheck;
  if (selfCheck) {
    if (!selfCheck.triggered && match.status === 'ROUND_RESULT' && scores.human - scores.ai >= 2) {
      selfCheck = { triggered: true, surchargeRound: match.round + 1 };
    } else if (selfCheck.surchargeRound === match.round || match.status === 'FINISHED' || match.status === 'TIEBREAK') {
      selfCheck = { ...selfCheck, surchargeRound: null };
    }
  }
  return { ...state, revision: state.revision + 1, match, activeRules: [], ...(selfCheck ? { selfCheck } : {}) };
}

export function advanceOverrideRound(state: OverrideBattleState): OverrideBattleState {
  return { ...state, revision: state.revision + 1, match: advanceRound(state.match), activeRules: [] };
}

/** Each overtime draw has its own purchase window. Paid rules expire even after a tied draw. */
export function resolveOverrideTiebreak(state: OverrideBattleState, rng: RandomSource = deterministicFallback('src/override/engine.ts')): OverrideBattleState {
  if (state.match.status !== 'TIEBREAK') throw new Error('当前不需要抽牌加赛。');
  const human = ALL_CARDS[randomIndex(ALL_CARDS.length, rng)]!;
  const ai = ALL_CARDS[randomIndex(ALL_CARDS.length, rng)]!;
  const winner = winningSeat(human, ai, state.activeRules.includes('INVERT'));
  const scores = { ...state.match.scores };
  if (winner) scores[winner] += state.activeRules.includes('DOUBLE') ? 2 : 1;
  const attempt = state.match.tiebreakCount + 1;
  const match: BlackAndWhiteState = {
    ...state.match, scores, winner, turn: null, status: winner ? 'FINISHED' : 'TIEBREAK',
    tiebreakCount: attempt,
    tiebreakHistory: [...state.match.tiebreakHistory, {
      attempt, colors: { human: cardColor(human), ai: cardColor(ai) }, winner,
    }],
    // The ninth regular hand is not the independent overtime draw shown on the table.
    committed: { human: null, ai: null }, peekInfo: { human: null, ai: null },
  };
  return { ...state, revision: state.revision + 1, match, activeRules: [],
    ...(state.selfCheck ? { selfCheck: { ...state.selfCheck, surchargeRound: null } } : {}),
  };
}
