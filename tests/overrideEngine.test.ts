import assert from 'node:assert/strict';
import test from 'node:test';
import {
  advanceRound, createMatch, getPublicView, lockCard, oppositeSeat, resolveRound,
  type CardValue,
} from '../src/minigames/blackAndWhite/engine';
import {
  advanceOverrideRound, canPurchaseOverride, createOverrideBattle, getOverridePurchaseError,
  lockOverrideCard, purchaseOverride, resolveOverrideRound, resolveOverrideTiebreak, RULE_COSTS,
  type OverrideBattleState, type OverrideRule,
} from '../src/override/engine';
import type { PieceItem } from '../src/types/game';

function coins(count: number): PieceItem[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `actual-piece-${index}`, source: 'MAIN_MATCH', glyphId: index === 0 ? 'A' : 'NONE',
    isFlipped: false, rotation: 0,
  }));
}

function battle(count = 20): OverrideBattleState {
  return createOverrideBattle('mirror-test', coins(count));
}

function lockBoth(state: OverrideBattleState, human: CardValue, ai: CardValue): OverrideBattleState {
  const cards = { human, ai };
  const first = state.match.turn!;
  return lockOverrideCard(lockOverrideCard(state, first, cards[first]), oppositeSeat(first), cards[oppositeSeat(first)]);
}

function round(state: OverrideBattleState, human: CardValue, ai: CardValue): OverrideBattleState {
  return resolveOverrideRound(lockBoth(state, human, ai));
}

function overtime(state = battle()): OverrideBattleState {
  return { ...state, match: { ...state.match, round: 9, status: 'TIEBREAK', turn: null, scores: { human: 4, ai: 4 } } };
}

function draws(human: CardValue, ai: CardValue): () => number {
  const sequence = [(human + 0.1) / 9, (ai + 0.1) / 9];
  return () => sequence.shift()!;
}

test('override battle starts with the unchanged P0 nine-card state and a detached real-piece inventory', () => {
  const inventory = coins(4);
  const state = createOverrideBattle('detached', inventory);
  assert.deepEqual(state.match, createMatch());
  assert.equal(state.revision, 0);
  assert.deepEqual(state.activeRules, []);
  assert.deepEqual(state.purchases, []);
  assert.deepEqual(state.pieces, inventory);
  assert.notStrictEqual(state.pieces, inventory);
  assert.notStrictEqual(state.pieces[0], inventory[0]);
  inventory[0]!.isFlipped = true;
  assert.equal(state.pieces[0]!.isFlipped, false);
  assert.throws(() => createOverrideBattle('', inventory));
  assert.throws(() => createOverrideBattle('duplicate', [inventory[0]!, inventory[0]!]));
});

test('without paid rules a complete duel exactly preserves the P0 regular-round match behavior', () => {
  let state = battle(0);
  let original = createMatch();
  const human: CardValue[] = [8, 7, 6, 5, 4];
  const ai: CardValue[] = [4, 3, 2, 1, 0];
  for (let index = 0; index < 5; index++) {
    state = round(state, human[index]!, ai[index]!);
    const first = original.turn!;
    const cards = { human: human[index]!, ai: ai[index]! };
    original = resolveRound(lockCard(lockCard(original, first, cards[first]), oppositeSeat(first), cards[oppositeSeat(first)]));
    assert.deepEqual(state.match, original);
    if (index < 4) { state = advanceOverrideRound(state); original = advanceRound(original); }
  }
  assert.equal(state.match.winner, 'human');
  assert.equal(state.profileDelta.cardsPlayed, 5);
  assert.equal(state.profileDelta.colorCardsObserved, 5);
  assert.equal(state.profileDelta.highCardsPlayed, 2);
  assert.equal(state.profileDelta.blackCardsPlayed, 2);
  assert.equal(state.profileDelta.piecesBurned, undefined);
});

test('purchase charges exactly its declared number of real pieces and leaves the input snapshot untouched', () => {
  const state = battle(6);
  const before = structuredClone(state);
  const next = purchaseOverride(state, 'INVERT');
  assert.equal(RULE_COSTS.INVERT, 2);
  assert.deepEqual(next.pieces, before.pieces.slice(2));
  assert.deepEqual(next.activeRules, ['INVERT']);
  assert.deepEqual(next.purchases, [{ round: 1, overtime: false, kind: 'INVERT', cost: 2 }]);
  assert.equal(next.profileDelta.piecesBurned, 2);
  assert.equal(next.revision, state.revision + 1);
  assert.deepEqual(state, before);
});

test('insufficient funds, invalid rules and stale-status attempts fail before removing any inventory', () => {
  const poor = battle(1);
  assert.equal(canPurchaseOverride(poor, 'INVERT'), false);
  assert.match(getOverridePurchaseError(poor, 'INVERT')!, /匹斯不足.*2.*1/);
  const before = structuredClone(poor);
  assert.throws(() => purchaseOverride(poor, 'INVERT'), /匹斯不足/);
  assert.throws(() => purchaseOverride(poor, 'UNKNOWN' as OverrideRule), /未知/);
  assert.deepEqual(poor, before);
  for (const status of ['AWAITING_REVEAL', 'ROUND_RESULT', 'FINISHED'] as const) {
    const closed: OverrideBattleState = { ...battle(), match: { ...battle().match, status } };
    assert.equal(canPurchaseOverride(closed, 'DOUBLE'), false);
    assert.throws(() => purchaseOverride(closed, 'DOUBLE'), /锁定或已结束/);
  }
});

test('the three distinct rules may stack, but a duplicate click on the same rule never charges twice', () => {
  let state = battle(5);
  for (const rule of ['INVERT', 'INTERFERENCE', 'DOUBLE'] as const) state = purchaseOverride(state, rule);
  assert.equal(state.pieces.length, 0);
  assert.equal(state.profileDelta.piecesBurned, 5);
  assert.deepEqual(state.activeRules, ['INVERT', 'INTERFERENCE', 'DOUBLE']);
  const before = structuredClone(state);
  for (const rule of state.activeRules) {
    assert.equal(canPurchaseOverride(state, rule), false);
    assert.throws(() => purchaseOverride(state, rule), /已购买/);
  }
  assert.deepEqual(state, before);
});

test('players can set a rule before their own card even while the mirror has the opening turn', () => {
  const state = { ...battle(), match: createMatch('ai') };
  const next = purchaseOverride(state, 'INVERT');
  assert.equal(next.match.turn, 'ai');
  assert.equal(next.match.committed.human, null);
  assert.equal(next.pieces.length, state.pieces.length - 2);
});

test('signal interference returns a buffered AI card and forces a fresh noisy decision without revealing its value', () => {
  const ready = { ...battle(), match: createMatch('ai') };
  const locked = lockOverrideCard(ready, 'ai', 8);
  assert.equal(locked.match.turn, 'human');
  const next = purchaseOverride(locked, 'INTERFERENCE');
  assert.deepEqual(next.match.hands.ai, [0, 1, 2, 3, 4, 5, 6, 7, 8]);
  assert.equal(next.match.committed.ai, null);
  assert.equal(next.match.turn, 'ai');
  assert.equal(next.match.committed.human, null);
  assert.deepEqual(next.match.hands.human, ready.match.hands.human);
  assert.equal(getPublicView(next.match).opponentCommittedColor, null);
  assert.equal(next.profileDelta.piecesBurned, 1);
  assert.equal(next.profileDelta.cardsPlayed, undefined);
  assert.equal(locked.match.committed.ai, 8, 'The old snapshot is not rewound in place.');
});

test('comparison and score overrides retain the mirror buffered card, while human commitment closes all payments', () => {
  let state = { ...battle(), match: createMatch('ai') };
  state = lockOverrideCard(state, 'ai', 8);
  const inverted = purchaseOverride(state, 'INVERT');
  assert.equal(inverted.match.committed.ai, 8);
  assert.equal(inverted.match.turn, 'human');
  const locked = lockOverrideCard(inverted, 'human', 0);
  const before = structuredClone(locked);
  for (const rule of ['INVERT', 'INTERFERENCE', 'DOUBLE'] as const) assert.throws(() => purchaseOverride(locked, rule));
  assert.deepEqual(locked, before);
  const humanFirst = lockOverrideCard(battle(), 'human', 1);
  assert.equal(humanFirst.match.status, 'PLAYING');
  assert.match(getOverridePurchaseError(humanFirst, 'INTERFERENCE')!, /自己扣牌前/);
});

test('inversion awards the lower card, including zero, and leaves equal values tied', () => {
  const humanWin = round(purchaseOverride(battle(), 'INVERT'), 0, 8);
  assert.deepEqual(humanWin.match.scores, { human: 1, ai: 0 });
  const aiWin = round(purchaseOverride(battle(), 'INVERT'), 8, 0);
  assert.deepEqual(aiWin.match.scores, { human: 0, ai: 1 });
  const tie = round(purchaseOverride(battle(), 'INVERT'), 4, 4);
  assert.deepEqual(tie.match.scores, { human: 0, ai: 0 });
  assert.equal(tie.match.history[0]!.winner, null);
  assert.equal(advanceOverrideRound(aiWin).match.leader, 'ai');
  assert.equal(advanceOverrideRound(tie).match.leader, 'human');
});

test('double scoring is symmetric, crosses the five-point threshold and never gives points for a tie', () => {
  const initial = battle();
  const nearFinish = { ...initial, match: { ...initial.match, round: 6, scores: { human: 3, ai: 4 } } };
  const humanWin = round(purchaseOverride(nearFinish, 'DOUBLE'), 8, 0);
  assert.deepEqual(humanWin.match.scores, { human: 5, ai: 4 });
  assert.equal(humanWin.match.status, 'FINISHED');
  assert.equal(humanWin.match.winner, 'human');
  const aiWin = round(purchaseOverride(nearFinish, 'DOUBLE'), 0, 8);
  assert.deepEqual(aiWin.match.scores, { human: 3, ai: 6 });
  assert.equal(aiWin.match.winner, 'ai');
  const tie = round(purchaseOverride(nearFinish, 'DOUBLE'), 4, 4);
  assert.deepEqual(tie.match.scores, { human: 3, ai: 4 });
  assert.equal(tie.match.status, 'ROUND_RESULT');
});

test('inversion and double compose for a real low-card two-point comeback, then expire before the next hand', () => {
  let state = purchaseOverride(purchaseOverride(battle(), 'INVERT'), 'DOUBLE');
  state = round(state, 0, 8);
  assert.deepEqual(state.match.scores, { human: 2, ai: 0 });
  assert.deepEqual(state.activeRules, []);
  state = advanceOverrideRound(state);
  assert.deepEqual(state.activeRules, []);
  assert.equal(canPurchaseOverride(state, 'INVERT'), true);
  state = round(state, 7, 1);
  assert.deepEqual(state.match.scores, { human: 3, ai: 0 }, 'The next round uses larger-wins and exactly one point.');
  assert.equal(state.profileDelta.piecesBurned, 4);
});

test('a ninth-round tie clears paid rules before an independent normal overtime draw', () => {
  let state = battle();
  state = { ...state, match: { ...state.match, round: 9, scores: { human: 4, ai: 4 } } };
  state = round(purchaseOverride(purchaseOverride(state, 'INVERT'), 'DOUBLE'), 6, 6);
  assert.equal(state.match.status, 'TIEBREAK');
  assert.deepEqual(state.activeRules, []);
  const next = resolveOverrideTiebreak(state, draws(8, 0));
  assert.equal(next.match.winner, 'human');
  assert.deepEqual(next.match.scores, { human: 5, ai: 4 });
  assert.equal(next.match.tiebreakCount, 1);
  assert.equal(next.match.committed.ai, null);
  assert.equal(next.match.committed.human, null);
});

test('round nine closes on actual total scores even when neither side reached five points', () => {
  let state = battle();
  state = { ...state, match: { ...state.match, round: 9, scores: { human: 1, ai: 3 } } };
  const finished = round(purchaseOverride(state, 'INVERT'), 0, 8);
  assert.deepEqual(finished.match.scores, { human: 2, ai: 3 });
  assert.equal(finished.match.status, 'FINISHED');
  assert.equal(finished.match.winner, 'ai');
});

test('an overtime draw accepts fresh inversion and double rules and uses sudden death', () => {
  const state = purchaseOverride(purchaseOverride(overtime(), 'INVERT'), 'DOUBLE');
  const next = resolveOverrideTiebreak(state, draws(0, 8));
  assert.equal(next.match.winner, 'human');
  assert.equal(next.match.status, 'FINISHED');
  assert.deepEqual(next.match.scores, { human: 6, ai: 4 });
  assert.deepEqual(next.activeRules, []);
  assert.deepEqual(next.match.tiebreakHistory[0], { attempt: 1, colors: { human: 'white', ai: 'white' }, winner: 'human' });
  assert.equal(next.profileDelta.piecesBurned, 4);
  assert.throws(() => resolveOverrideTiebreak(next, draws(0, 8)));
  assert.throws(() => purchaseOverride(next, 'DOUBLE'));
});

test('a tied overtime draw consumes its paid rules and permits a new separate purchase without replaying the old fee', () => {
  const state = purchaseOverride(purchaseOverride(overtime(), 'INVERT'), 'DOUBLE');
  const first = resolveOverrideTiebreak(state, draws(3, 3));
  assert.equal(first.match.status, 'TIEBREAK');
  assert.equal(first.match.winner, null);
  assert.deepEqual(first.match.scores, { human: 4, ai: 4 });
  assert.deepEqual(first.activeRules, []);
  assert.equal(first.pieces.length, 16);
  assert.equal(first.match.tiebreakCount, 1);
  assert.equal(canPurchaseOverride(first, 'INVERT'), true);
  const second = purchaseOverride(first, 'INVERT');
  assert.equal(second.pieces.length, 14);
  assert.deepEqual(second.purchases.map((entry) => [entry.round, entry.overtime, entry.kind]), [
    [9, true, 'INVERT'], [9, true, 'DOUBLE'], [10, true, 'INVERT'],
  ]);
  const ended = resolveOverrideTiebreak(second, draws(2, 7));
  assert.equal(ended.match.winner, 'human');
  assert.deepEqual(ended.match.scores, { human: 5, ai: 4 }, 'Previous DOUBLE did not survive the tied draw.');
});

test('an overtime draw cannot sell signal interference because it already ignores all profile weights', () => {
  const state = overtime();
  const before = structuredClone(state);
  assert.equal(canPurchaseOverride(state, 'INTERFERENCE'), false);
  assert.match(getOverridePurchaseError(state, 'INTERFERENCE')!, /随机.*不读取历史画像/);
  assert.throws(() => purchaseOverride(state, 'INTERFERENCE'), /无需干扰/);
  assert.deepEqual(state, before);
});

test('ninth regular purchase and first overtime purchase have separate duplicate-payment keys', () => {
  let state = battle();
  state = { ...state, match: { ...state.match, round: 9, scores: { human: 4, ai: 4 } } };
  state = round(purchaseOverride(state, 'DOUBLE'), 4, 4);
  assert.equal(canPurchaseOverride(state, 'DOUBLE'), true);
  const purchased = purchaseOverride(state, 'DOUBLE');
  assert.deepEqual(purchased.purchases.map((entry) => [entry.round, entry.overtime]), [[9, false], [9, true]]);
  assert.throws(() => purchaseOverride(purchased, 'DOUBLE'), /已购买/);
});

test('invalid random draws or premature settlements are atomic and never increment the revision', () => {
  const state = purchaseOverride(overtime(), 'INVERT');
  const before = structuredClone(state);
  assert.throws(() => resolveOverrideTiebreak(state, () => 1));
  assert.deepEqual(state, before);
  const regular = battle();
  assert.throws(() => resolveOverrideRound(regular));
  assert.throws(() => resolveOverrideTiebreak(regular));
  assert.throws(() => advanceOverrideRound(regular));
  assert.equal(regular.revision, 0);
});

test('resolved history keeps card numbers private while successful actions alone advance the revision', () => {
  const initial = battle();
  const paid = purchaseOverride(initial, 'INVERT');
  const locked = lockBoth(paid, 1, 8);
  const next = resolveOverrideRound(locked);
  assert.equal(next.revision, 4);
  const publicView = getPublicView(next.match);
  assert.deepEqual(publicView.history[0], {
    round: 1, leader: 'human', colors: { human: 'black', ai: 'white' }, winner: 'human', scores: { human: 1, ai: 0 },
  });
  assert.equal(Object.hasOwn(publicView.history[0]!, 'cards'), false);
  assert.equal(Object.hasOwn(publicView.history[0]!, 'values'), false);
  assert.equal(publicView.ownCommitted, 1);
  assert.equal(publicView.opponentCommittedColor, 'white');
});

test('only legal human locks add preferences, late-round color samples and bluff opportunities', () => {
  let state = battle();
  state = { ...state, match: { ...state.match, round: 7 } };
  state = lockOverrideCard(state, 'human', 1);
  assert.deepEqual(state.profileDelta, { cardsPlayed: 1, colorCardsObserved: 1, blackCardsPlayed: 1, lateCardsPlayed: 1, lateBlackCardsPlayed: 1, bluffOpportunities: 1, bluffsAttempted: 1 });
  const before = structuredClone(state);
  assert.throws(() => lockOverrideCard(state, 'human', 7));
  assert.deepEqual(state, before);
  state = lockOverrideCard(state, 'ai', 8);
  assert.deepEqual(state.profileDelta, before.profileDelta, 'The AI seat must not pollute the human profile.');
  assert.equal(state.revision, 2);
});

test('profile bluff signals follow actual rule strength, so a dominant inverted zero is not a bluff', () => {
  const strongLow = lockOverrideCard(purchaseOverride(battle(), 'INVERT'), 'human', 0);
  assert.equal(strongLow.profileDelta.bluffOpportunities, 1);
  assert.equal(strongLow.profileDelta.bluffsAttempted ?? 0, 0);
  const weakHigh = lockOverrideCard(purchaseOverride(battle(), 'INVERT'), 'human', 8);
  assert.equal(weakHigh.profileDelta.bluffsAttempted, 1);
  const ordinaryLow = lockOverrideCard(battle(), 'human', 0);
  assert.equal(ordinaryLow.profileDelta.bluffsAttempted, 1);
});
