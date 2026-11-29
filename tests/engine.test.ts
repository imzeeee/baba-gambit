import assert from 'node:assert/strict';
import test from 'node:test';
import { bluffCatchBonus, decisionTemperature, evaluateTilt, softmax } from '../src/ai/utilityCore';
import { chooseCard } from '../src/minigames/blackAndWhite/ai';
import {
  advanceRound,
  buildAiObservation,
  canPeek,
  cardColor,
  createMatch,
  getPublicView,
  lockCard,
  oppositeSeat,
  peekOpponent,
  resolveRound,
  resolveTiebreak,
  type BlackAndWhiteState,
  type CardValue,
} from '../src/minigames/blackAndWhite/engine';
import type { Player } from '../src/types/game';
import { createSeededRng } from '../src/utils/rng';

function round(state: BlackAndWhiteState, human: CardValue, ai: CardValue): BlackAndWhiteState {
  const cards = { human, ai };
  const first = state.leader;
  const locked = lockCard(lockCard(state, first, cards[first]), oppositeSeat(first), cards[oppositeSeat(first)]);
  assert.equal(locked.status, 'AWAITING_REVEAL');
  return resolveRound(locked);
}

const personality = { logic: 0.92, risk: 0.22, loyalty: 0.65, vengeance: 0.3 };
const actor: Pick<Player, 'personality' | 'memory' | 'pieces' | 'tempChips'> = {
  personality,
  memory: {
    observedPlayerBluffs: 0,
    observedPlayerBetrayals: 0,
    trustTowardPlayer: 0,
    grudgeByTarget: {},
  },
  pieces: [],
  tempChips: 0,
};

test('both seats start with all nine unique cards and correct parity', () => {
  const state = createMatch('ai');
  assert.deepEqual(state.hands.ai, [0, 1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual(state.hands.human, state.hands.ai);
  assert.equal(state.turn, 'ai');
  assert.equal(cardColor(0), 'white');
  assert.equal(cardColor(7), 'black');
});

test('illegal turns, early settlement and duplicate use fail without mutating state', () => {
  const state = createMatch();
  assert.throws(() => lockCard(state, 'ai', 8));
  assert.throws(() => resolveRound(state));
  const locked = lockCard(state, 'human', 8);
  assert.equal(state.hands.human.length, 9);
  assert.equal(locked.hands.human.length, 8);
  assert.throws(() => lockCard(locked, 'human', 7));
  const next = advanceRound(resolveRound(lockCard(locked, 'ai', 0)));
  assert.throws(() => lockCard(next, 'human', 8));
});

test('winner scores one and becomes next leader; ties score zero and preserve leader', () => {
  let state = round(createMatch('human'), 1, 8);
  assert.deepEqual(state.scores, { human: 0, ai: 1 });
  state = advanceRound(state);
  assert.equal(state.leader, 'ai');
  state = round(state, 0, 0);
  assert.deepEqual(state.scores, { human: 0, ai: 1 });
  state = advanceRound(state);
  assert.equal(state.leader, 'ai');
  assert.equal(state.round, 3);
});

test('five wins terminate early and reject further cards or rounds', () => {
  let state = createMatch();
  const human: CardValue[] = [8, 7, 6, 5, 4];
  const ai: CardValue[] = [4, 3, 2, 1, 0];
  for (let index = 0; index < 5; index++) {
    state = round(state, human[index]!, ai[index]!);
    if (index < 4) state = advanceRound(state);
  }
  assert.equal(state.status, 'FINISHED');
  assert.equal(state.winner, 'human');
  assert.equal(state.round, 5);
  assert.equal(state.hands.human.length, 4);
  assert.throws(() => advanceRound(state));
  assert.throws(() => lockCard(state, 'human', 3));
});

test('nine rounds consume every card and decide by score even below five', () => {
  let state = createMatch();
  const ai: CardValue[] = [1, 2, 0, 3, 4, 5, 6, 7, 8];
  for (let index = 0; index < 9; index++) {
    state = round(state, index as CardValue, ai[index]!);
    if (index < 8) state = advanceRound(state);
  }
  assert.equal(state.status, 'FINISHED');
  assert.equal(state.winner, 'ai');
  assert.deepEqual(state.scores, { human: 1, ai: 2 });
  assert.equal(state.history.length, 9);
  assert.equal(state.hands.human.length, 0);
  assert.equal(state.hands.ai.length, 0);
});

test('nine tied rounds enter overtime; tied draws repeat and decisive draw ends', () => {
  let state = createMatch();
  for (let card = 0; card <= 8; card++) {
    state = round(state, card as CardValue, card as CardValue);
    if (card < 8) state = advanceRound(state);
  }
  assert.equal(state.status, 'TIEBREAK');
  state = resolveTiebreak(state, () => 0.2);
  assert.equal(state.status, 'TIEBREAK');
  assert.equal(state.tiebreakCount, 1);
  const draws = [0.99, 0];
  state = resolveTiebreak(state, () => draws.shift()!);
  assert.equal(state.status, 'FINISHED');
  assert.equal(state.winner, 'human');
  assert.equal(state.tiebreakCount, 2);
  assert.throws(() => resolveTiebreak(state));
});

test('leader peek reveals remaining maximum, expires next round, and cannot repeat', () => {
  const initial = createMatch();
  const { state, info } = peekOpponent(initial, 'human');
  assert.deepEqual(info, { round: 1, kind: 'maximum', value: 8 });
  assert.equal(initial.peekUsed.human, false);
  assert.equal(canPeek(state, 'human'), false);
  assert.throws(() => peekOpponent(state, 'human'));
  const next = advanceRound(round(state, 8, 0));
  assert.equal(next.peekInfo.human, null);
  assert.equal(next.peekUsed.human, true);
  assert.equal(canPeek(next, 'human'), false);
});

test('follower peek reveals exact committed card and is forbidden after own lock', () => {
  let state = lockCard(createMatch('ai'), 'ai', 3);
  const peek = peekOpponent(state, 'human');
  assert.deepEqual(peek.info, { round: 1, kind: 'committed', value: 3 });
  state = lockCard(peek.state, 'human', 4);
  assert.equal(canPeek(state, 'human'), false);
  assert.throws(() => peekOpponent(state, 'human'));
});

test('public view and round history never expose opponent point values', () => {
  let state = lockCard(createMatch('ai'), 'ai', 7);
  const publicView = getPublicView(state, 'human');
  assert.equal(publicView.opponentCommittedColor, 'black');
  assert.equal('committed' in publicView, false);
  assert.equal('hands' in publicView, false);
  assert.equal('opponentCommitted' in publicView, false);
  assert.equal(publicView.peekInfo, null);
  state = resolveRound(lockCard(state, 'human', 8));
  assert.deepEqual(Object.keys(state.history[0]!).sort(), ['colors', 'leader', 'round', 'scores', 'winner']);
  publicView.ownHand.pop();
  assert.equal(state.hands.human.length, 8);
});

test('AI observation is identical for hidden cards of the same public color', () => {
  const low = lockCard(createMatch('human'), 'human', 1);
  const high = lockCard(createMatch('human'), 'human', 7);
  assert.deepEqual(buildAiObservation(low), buildAiObservation(high));
  const decisionA = chooseCard(buildAiObservation(low), actor, 1, createSeededRng(80));
  const decisionB = chooseCard(buildAiObservation(high), actor, 1, createSeededRng(80));
  assert.deepEqual(decisionA, decisionB);
  assert.equal(decisionA.expectedOpponent, 4);
});

test('softmax follows prescribed temperature and utility clamps with normalized finite probabilities', () => {
  assert.equal(decisionTemperature(1), 10);
  assert.equal(decisionTemperature(0), 34.7);
  const result = softmax([{ action: 'low', utility: -999 }, { action: 'high', utility: 999 }], 1);
  assert.deepEqual(result.map((value) => value.utility), [5, 100]);
  assert.ok(Math.abs(result.reduce((sum, value) => sum + value.probability, 0) - 1) < 1e-12);
  assert.ok(result[1]!.probability > result[0]!.probability);
  assert.throws(() => softmax([], 1));
  assert.throws(() => softmax([{ action: 'invalid', utility: Number.NaN }], 1));
});

test('Tilt respects day, chip threshold and betrayal, changes temporary values only', () => {
  assert.equal(evaluateTilt(personality, { day: 1, pieceCount: 0 }).isTilted, false);
  const tilted = evaluateTilt(personality, { day: 2, pieceCount: 0 });
  assert.equal(tilted.isTilted, true);
  assert.equal(tilted.personality.logic, 0.67);
  assert.equal(tilted.personality.risk, 0.52);
  assert.equal(personality.logic, 0.92);
  assert.equal(evaluateTilt(personality, { day: 1, pieceCount: 1, initialTempChips: 30, currentTempChips: 9 }).isTilted, false);
  assert.equal(evaluateTilt(personality, { day: 1, pieceCount: 1, initialTempChips: 30, currentTempChips: 8 }).isTilted, true);
  assert.equal(evaluateTilt(personality, { day: 1, pieceCount: 1, betrayedPreviousRound: true }).emotion, 'tilt');
  assert.deepEqual(evaluateTilt(personality, { day: 2, pieceCount: 1 }).personality, personality);
  assert.equal(bluffCatchBonus(actor.memory), 0);
  assert.equal(bluffCatchBonus({ ...actor.memory, observedPlayerBluffs: 2 }), 25);
});

test('reproducible complete matches keep AI actions legal without hidden information', () => {
  for (let seed = 0; seed < 32; seed++) {
    const rng = createSeededRng(seed);
    let state = createMatch(seed % 2 ? 'ai' : 'human');
    for (let step = 0; step < 60 && state.status !== 'FINISHED'; step++) {
      if (state.status === 'PLAYING') {
        const seat = state.turn!;
        const observation = buildAiObservation(state, seat);
        const decision = chooseCard(observation, actor, 1, rng);
        assert.ok(state.hands[seat].includes(decision.card));
        state = lockCard(state, seat, decision.card);
      } else if (state.status === 'AWAITING_REVEAL') state = resolveRound(state);
      else if (state.status === 'ROUND_RESULT') state = advanceRound(state);
      else state = resolveTiebreak(state, rng);
    }
    assert.equal(state.status, 'FINISHED');
    assert.ok(state.winner);
    assert.ok(state.round <= 9);
    assert.ok(state.history.every((record) => record.scores.human <= 5 && record.scores.ai <= 5));
  }
});
