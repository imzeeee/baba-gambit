import assert from 'node:assert/strict';
import test from 'node:test';
import { oppositeSeat, type CardValue } from '../src/minigames/blackAndWhite/engine';
import {
  advanceOverrideRound, canPurchaseOverride, createOverrideBattle, getOverrideCost, getOverridePurchaseError,
  lockOverrideCard, purchaseOverride, resolveOverrideRound, resolveOverrideTiebreak,
  type OverrideBattleState, type OverrideRule,
} from '../src/override/engine';
import type { PieceItem } from '../src/types/game';

function battle(count = 24, enabled = true): OverrideBattleState {
  const coins: PieceItem[] = Array.from({ length: count }, (_, index) => ({
    id: `release-piece-${index}`, source: 'MAIN_MATCH', glyphId: 'NONE', isFlipped: false, rotation: 0,
  }));
  return createOverrideBattle('release-self-check', coins, { systemSelfCheck: enabled });
}

function resolve(state: OverrideBattleState, human: CardValue, ai: CardValue): OverrideBattleState {
  const cards = { human, ai };
  const first = state.match.turn!;
  return resolveOverrideRound(lockOverrideCard(lockOverrideCard(state, first, cards[first]), oppositeSeat(first), cards[oppositeSeat(first)]));
}

function trigger(count = 24): OverrideBattleState {
  return resolve(purchaseOverride(battle(count), 'DOUBLE'), 8, 0);
}

function taxed(count = 24): OverrideBattleState {
  return advanceOverrideRound(trigger(count));
}

test('a one-point lead does not activate the mirror self-check, while reaching two points arms the next round once', () => {
  let state = resolve(battle(), 8, 0);
  assert.deepEqual(state.selfCheck, { triggered: false, surchargeRound: null });
  state = resolve(advanceOverrideRound(state), 7, 1);
  assert.deepEqual(state.match.scores, { human: 2, ai: 0 });
  assert.deepEqual(state.selfCheck, { triggered: true, surchargeRound: 3 });
});

test('a doubled first win announces the next round without retroactively charging the triggering purchase', () => {
  const initial = purchaseOverride(battle(), 'DOUBLE');
  const before = structuredClone(initial);
  const next = resolve(initial, 8, 0);
  assert.deepEqual(next.selfCheck, { triggered: true, surchargeRound: 2 });
  assert.equal(next.pieces.length, 22);
  assert.equal(next.purchases[0]!.cost, 2);
  assert.equal(next.profileDelta.piecesBurned, 2);
  assert.equal(getOverrideCost(next, 'DOUBLE'), 2, 'Only the announced next round is surcharged.');
  assert.deepEqual(initial, before);
});

test('all three dynamic fees are raised by exactly one during the announced round and ledgers match actual inventory', () => {
  let state = taxed();
  const original = structuredClone(state);
  assert.deepEqual(['INVERT', 'INTERFERENCE', 'DOUBLE'].map((rule) => getOverrideCost(state, rule as OverrideRule)), [3, 2, 3]);
  for (const rule of ['INVERT', 'INTERFERENCE', 'DOUBLE'] as const) state = purchaseOverride(state, rule);
  assert.equal(state.pieces.length, 14);
  assert.equal(state.profileDelta.piecesBurned, 10);
  assert.deepEqual(state.purchases.map((entry) => entry.cost), [2, 3, 2, 3]);
  assert.deepEqual(state.activeRules, ['INVERT', 'INTERFERENCE', 'DOUBLE']);
  assert.equal(original.pieces.length, 22);
  assert.deepEqual(original.activeRules, []);
});

test('surcharged insufficient funds use the actual fee and reject payment atomically', () => {
  const state = taxed(4);
  const before = structuredClone(state);
  assert.equal(state.pieces.length, 2);
  assert.equal(canPurchaseOverride(state, 'INVERT'), false);
  assert.match(getOverridePurchaseError(state, 'INVERT')!, /需要 3 枚.*当前 2 枚/);
  assert.throws(() => purchaseOverride(state, 'INVERT'), /匹斯不足/);
  assert.deepEqual(state, before);
  const lastCoin = purchaseOverride(state, 'INTERFERENCE');
  assert.equal(lastCoin.pieces.length, 0);
  assert.equal(lastCoin.purchases.at(-1)!.cost, 2);
});

test('a repeated click cannot purchase a taxed directive twice or charge the surcharge again', () => {
  const purchased = purchaseOverride(taxed(), 'INVERT');
  const before = structuredClone(purchased);
  assert.equal(purchased.pieces.length, 19);
  assert.match(getOverridePurchaseError(purchased, 'INVERT')!, /已购买/);
  assert.throws(() => purchaseOverride(purchased, 'INVERT'), /已购买/);
  assert.deepEqual(purchased, before);
});

test('the next-round surcharge expires after resolution even when no directive was bought', () => {
  let state = resolve(taxed(), 7, 1);
  assert.deepEqual(state.selfCheck, { triggered: true, surchargeRound: null });
  state = advanceOverrideRound(state);
  assert.equal(getOverrideCost(state, 'INVERT'), 2);
  assert.equal(getOverrideCost(state, 'INTERFERENCE'), 1);
  assert.equal(getOverrideCost(state, 'DOUBLE'), 2);
  assert.equal(state.pieces.length, 22, 'The self-check itself never removes currency.');
});

test('a tied target round still consumes the one self-check window and restores all later fees', () => {
  const resolved = resolve(taxed(), 7, 7);
  assert.equal(resolved.match.history.at(-1)!.winner, null);
  assert.deepEqual(resolved.selfCheck, { triggered: true, surchargeRound: null });
  const next = advanceOverrideRound(resolved);
  assert.equal(getOverrideCost(next, 'DOUBLE'), 2);
});

test('recovering and falling two points behind again does not rearm the mirror self-check', () => {
  let state = taxed();
  for (const rule of ['INVERT', 'INTERFERENCE', 'DOUBLE'] as const) state = purchaseOverride(state, rule);
  state = resolve(state, 7, 1);
  assert.deepEqual(state.match.scores, { human: 2, ai: 2 });
  state = advanceOverrideRound(state);
  state = resolve(purchaseOverride(state, 'DOUBLE'), 6, 2);
  assert.deepEqual(state.match.scores, { human: 4, ai: 2 });
  assert.equal(state.match.status, 'ROUND_RESULT');
  assert.deepEqual(state.selfCheck, { triggered: true, surchargeRound: null });
  assert.equal(getOverrideCost(advanceOverrideRound(state), 'DOUBLE'), 2);
});

test('a terminal victory or the ninth-round final cannot announce a nonexistent next round', () => {
  for (const ending of [
    { round: 1, scores: { human: 4, ai: 0 } },
    { round: 9, scores: { human: 3, ai: 2 } },
  ]) {
    const initial = battle();
    const next = resolve({ ...initial, match: { ...initial.match, ...ending } }, 8, 0);
    assert.equal(next.match.status, 'FINISHED');
    assert.deepEqual(next.selfCheck, { triggered: false, surchargeRound: null });
  }
});

test('overtime remains independent and never inherits the regular-round self-check surcharge', () => {
  const initial = battle();
  const extension: OverrideBattleState = {
    ...initial, selfCheck: { triggered: true, surchargeRound: 9 },
    match: { ...initial.match, round: 9, status: 'TIEBREAK', turn: null, scores: { human: 4, ai: 4 } },
  };
  assert.equal(getOverrideCost(extension, 'INVERT'), 2);
  assert.equal(getOverrideCost(extension, 'DOUBLE'), 2);
  assert.match(getOverridePurchaseError(extension, 'INTERFERENCE')!, /独立随机/);
  const next = resolveOverrideTiebreak(purchaseOverride(extension, 'INVERT'), () => 0.5);
  assert.equal(next.match.status, 'TIEBREAK');
  assert.deepEqual(next.selfCheck, { triggered: true, surchargeRound: null });
  assert.equal(next.pieces.length, 22);
});

test('pre-release two-argument plugin callers preserve their original fees and never receive an implicit self-check', () => {
  const inventory = battle().pieces;
  const previousApi = createOverrideBattle('legacy', inventory);
  assert.equal(previousApi.selfCheck, undefined);
  const next = advanceOverrideRound(resolve(purchaseOverride(previousApi, 'DOUBLE'), 8, 0));
  assert.equal(next.selfCheck, undefined);
  assert.equal(getOverrideCost(next, 'DOUBLE'), 2);
  const explicitlyDisabled = advanceOverrideRound(resolve(purchaseOverride(battle(24, false), 'DOUBLE'), 8, 0));
  assert.equal(explicitlyDisabled.selfCheck, undefined);
});

test('the rule cost selector rejects unknown rules rather than returning a nonnumeric payable fee', () => {
  assert.throws(() => getOverrideCost(taxed(), 'BROKEN' as OverrideRule), /未知/);
});
