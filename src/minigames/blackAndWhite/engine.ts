import {createSeededRng as deterministicFallback} from '../../utils/rng';
import { randomIndex, type RandomSource } from '../../utils/rng';

export type Seat = 'human' | 'ai';
export type CardValue = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
export type CardColor = 'black' | 'white';
export type MatchStatus = 'PLAYING' | 'AWAITING_REVEAL' | 'ROUND_RESULT' | 'TIEBREAK' | 'FINISHED';

export const ALL_CARDS: readonly CardValue[] = [0, 1, 2, 3, 4, 5, 6, 7, 8];

export interface PeekInfo {
  round: number;
  kind: 'committed' | 'maximum';
  value: CardValue;
}

/** Public history intentionally contains no card values. */
export interface RoundRecord {
  round: number;
  leader: Seat;
  colors: Record<Seat, CardColor>;
  winner: Seat | null;
  scores: Record<Seat, number>;
}

export interface TiebreakRecord {
  attempt: number;
  colors: Record<Seat, CardColor>;
  winner: Seat | null;
}

/** Private rule state. Views and AI should consume their sanitized selectors below. */
export interface BlackAndWhiteState {
  round: number;
  leader: Seat;
  turn: Seat | null;
  status: MatchStatus;
  hands: Record<Seat, CardValue[]>;
  committed: Record<Seat, CardValue | null>;
  scores: Record<Seat, number>;
  history: RoundRecord[];
  peekUsed: Record<Seat, boolean>;
  peekInfo: Record<Seat, PeekInfo | null>;
  winner: Seat | null;
  tiebreakCount: number;
  tiebreakHistory: TiebreakRecord[];
}

export interface PublicMatchView {
  round: number;
  leader: Seat;
  turn: Seat | null;
  status: MatchStatus;
  ownHand: CardValue[];
  ownCommitted: CardValue | null;
  opponentCardCount: number;
  opponentCommittedColor: CardColor | null;
  scores: Record<Seat, number>;
  history: RoundRecord[];
  peekUsed: boolean;
  peekInfo: PeekInfo | null;
  winner: Seat | null;
  tiebreakCount: number;
  tiebreakHistory: TiebreakRecord[];
}

export interface AiObservation {
  ownSeat: Seat;
  ownHand: CardValue[];
  round: number;
  leader: Seat;
  scores: Record<Seat, number>;
  opponentRemainingCount: number;
  opponentPlayedColors: Record<CardColor, number>;
  currentOpponentColor: CardColor | null;
  peekInfo: PeekInfo | null;
}

export function oppositeSeat(seat: Seat): Seat {
  return seat === 'human' ? 'ai' : 'human';
}

export function cardColor(card: CardValue): CardColor {
  return card % 2 === 0 ? 'white' : 'black';
}

export function createMatch(leader: Seat = 'human'): BlackAndWhiteState {
  return {
    round: 1,
    leader,
    turn: leader,
    status: 'PLAYING',
    hands: { human: [...ALL_CARDS], ai: [...ALL_CARDS] },
    committed: { human: null, ai: null },
    scores: { human: 0, ai: 0 },
    history: [],
    peekUsed: { human: false, ai: false },
    peekInfo: { human: null, ai: null },
    winner: null,
    tiebreakCount: 0,
    tiebreakHistory: [],
  };
}

export function lockCard(state: BlackAndWhiteState, seat: Seat, card: CardValue): BlackAndWhiteState {
  if (state.status !== 'PLAYING' || state.turn !== seat || state.committed[seat] !== null) {
    throw new Error('现在不是你的出牌时机。');
  }
  if (!state.hands[seat].includes(card)) throw new Error('这张牌不在你的手中。');
  const opponent = oppositeSeat(seat);
  const bothCommitted = state.committed[opponent] !== null;
  return {
    ...state,
    hands: { ...state.hands, [seat]: state.hands[seat].filter((value) => value !== card) },
    committed: { ...state.committed, [seat]: card },
    status: bothCommitted ? 'AWAITING_REVEAL' : 'PLAYING',
    turn: bothCommitted ? null : opponent,
  };
}

export function resolveRound(state: BlackAndWhiteState): BlackAndWhiteState {
  const human = state.committed.human;
  const ai = state.committed.ai;
  if (state.status !== 'AWAITING_REVEAL' || human === null || ai === null) {
    throw new Error('双方尚未锁牌，无法结算。');
  }
  const winner: Seat | null = human === ai ? null : human > ai ? 'human' : 'ai';
  const scores = { ...state.scores };
  if (winner) scores[winner]++;
  const history = [...state.history, {
    round: state.round,
    leader: state.leader,
    colors: { human: cardColor(human), ai: cardColor(ai) },
    winner,
    scores: { ...scores },
  }];
  const matchOver = scores.human >= 5 || scores.ai >= 5 || state.round >= 9;
  const matchWinner = scores.human === scores.ai ? null : scores.human > scores.ai ? 'human' : 'ai';
  return {
    ...state,
    scores,
    history,
    status: matchOver ? matchWinner ? 'FINISHED' : 'TIEBREAK' : 'ROUND_RESULT',
    winner: matchOver ? matchWinner : null,
    turn: null,
  };
}

export function advanceRound(state: BlackAndWhiteState): BlackAndWhiteState {
  if (state.status !== 'ROUND_RESULT') throw new Error('当前不能进入下一回合。');
  const last = state.history[state.history.length - 1];
  if (!last) throw new Error('缺少上一回合记录。');
  const leader = last.winner ?? state.leader;
  return {
    ...state,
    round: state.round + 1,
    leader,
    turn: leader,
    status: 'PLAYING',
    committed: { human: null, ai: null },
    peekInfo: { human: null, ai: null },
  };
}

/** Each overtime attempt draws one independent card per seat from a fresh 0–8 pool. */
export function resolveTiebreak(
  state: BlackAndWhiteState,
  rng: RandomSource = deterministicFallback('src/minigames/blackAndWhite/engine.ts'),
): BlackAndWhiteState {
  if (state.status !== 'TIEBREAK') throw new Error('当前不需要抽牌加赛。');
  const human = ALL_CARDS[randomIndex(ALL_CARDS.length, rng)]!;
  const ai = ALL_CARDS[randomIndex(ALL_CARDS.length, rng)]!;
  const winner = human === ai ? null : human > ai ? 'human' : 'ai';
  const attempt = state.tiebreakCount + 1;
  return {
    ...state,
    status: winner ? 'FINISHED' : 'TIEBREAK',
    winner,
    tiebreakCount: attempt,
    tiebreakHistory: [...state.tiebreakHistory, {
      attempt,
      colors: { human: cardColor(human), ai: cardColor(ai) },
      winner,
    }],
  };
}

export function canPeek(state: BlackAndWhiteState, seat: Seat): boolean {
  return state.status === 'PLAYING'
    && state.turn === seat
    && state.committed[seat] === null
    && !state.peekUsed[seat]
    && state.hands[oppositeSeat(seat)].length + (state.committed[oppositeSeat(seat)] === null ? 0 : 1) > 0;
}

/** Does not charge currency; the host must successfully call onBurnPiece before applying. */
export function peekOpponent(
  state: BlackAndWhiteState,
  seat: Seat,
): { state: BlackAndWhiteState; info: PeekInfo } {
  if (!canPeek(state, seat)) throw new Error('只能在己方出牌前使用一次透视。');
  const opponent = oppositeSeat(seat);
  const committed = state.committed[opponent];
  const info: PeekInfo = {
    round: state.round,
    kind: committed !== null ? 'committed' : 'maximum',
    value: committed ?? Math.max(...state.hands[opponent]) as CardValue,
  };
  return {
    state: {
      ...state,
      peekUsed: { ...state.peekUsed, [seat]: true },
      peekInfo: { ...state.peekInfo, [seat]: info },
    },
    info,
  };
}

export function getPublicView(state: BlackAndWhiteState, seat: Seat = 'human'): PublicMatchView {
  const opponent = oppositeSeat(seat);
  const opponentCommitted = state.committed[opponent];
  return {
    round: state.round,
    leader: state.leader,
    turn: state.turn,
    status: state.status,
    ownHand: [...state.hands[seat]],
    ownCommitted: state.committed[seat],
    opponentCardCount: state.hands[opponent].length,
    opponentCommittedColor: opponentCommitted === null ? null : cardColor(opponentCommitted),
    scores: { ...state.scores },
    history: state.history.map((entry) => ({ ...entry, colors: { ...entry.colors }, scores: { ...entry.scores } })),
    peekUsed: state.peekUsed[seat],
    peekInfo: state.peekInfo[seat] ? { ...state.peekInfo[seat] } : null,
    winner: state.winner,
    tiebreakCount: state.tiebreakCount,
    tiebreakHistory: state.tiebreakHistory.map((entry) => ({ ...entry, colors: { ...entry.colors } })),
  };
}

/** Deliberately projects only public facts and the acting AI's own hand. */
export function buildAiObservation(state: BlackAndWhiteState, seat: Seat = 'ai'): AiObservation {
  const opponent = oppositeSeat(seat);
  const played = { black: 0, white: 0 };
  for (const record of state.history) played[record.colors[opponent]]++;
  return {
    ownSeat: seat,
    ownHand: [...state.hands[seat]],
    round: state.round,
    leader: state.leader,
    scores: { ...state.scores },
    opponentRemainingCount: 9 - state.history.length,
    opponentPlayedColors: played,
    currentOpponentColor: state.committed[opponent] === null ? null : cardColor(state.committed[opponent]),
    peekInfo: state.peekInfo[seat] ? { ...state.peekInfo[seat] } : null,
  };
}
