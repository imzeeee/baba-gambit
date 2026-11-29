import assert from 'node:assert/strict';
import test from 'node:test';
import { buildAiObservation, createMatch, lockCard, type AiObservation } from '../src/minigames/blackAndWhite/engine';
import { buildMirrorModel, chooseMirrorCard, MIRROR_MIN_SAMPLES } from '../src/override/mirror';
import type { PlayerProfile } from '../src/types/meta';
import { createSeededRng } from '../src/utils/rng';

const fullProfile: Partial<PlayerProfile> = {
  cardsPlayed: 40, highCardsPlayed: 12, blackCardsPlayed: 25, colorCardsObserved: 40,
  lateCardsPlayed: 10, lateBlackCardsPlayed: 8,
  bidsPlaced: 20, bidAggressionTotal: 16, votesCast: 10,
  bluffOpportunities: 30, bluffsAttempted: 21, agreementsMade: 10, betrayalsCommitted: 6,
};

const observation = (): AiObservation => buildAiObservation(createMatch('ai'));

test('an empty or genuinely sparse profile selects an honest high-pressure baseline without inventing history', () => {
  const empty = buildMirrorModel({});
  const sparse = buildMirrorModel({ cardsPlayed: MIRROR_MIN_SAMPLES - 1, highCardsPlayed: 11 });
  assert.equal(empty.fallback, true);
  assert.equal(sparse.fallback, true);
  assert.equal(empty.sampleCount, 0);
  assert.deepEqual(sparse.personality, empty.personality);
  assert.ok(empty.personality.logic > 0.9);
  assert.ok(empty.personality.risk > 0.7);
  assert.match(empty.logs.join('\n'), /有效行动样本 0/);
  assert.doesNotMatch(empty.logs.join('\n'), /残局样本.*黑牌占/);
});

test('a complete profile maps its actual aggression, bluffs, breaches and card preferences to bounded parameters', () => {
  const before = structuredClone(fullProfile);
  const model = buildMirrorModel(fullProfile);
  assert.equal(model.fallback, false);
  assert.equal(model.sampleCount, 70);
  assert.equal(model.aggression, 0.8);
  assert.equal(model.bluffRate, 0.7);
  assert.equal(model.betrayalRate, 0.6);
  assert.equal(model.highCardRate, 0.3);
  assert.equal(model.blackCardRate, 0.625);
  assert.equal(model.lateBlackRate, 0.8);
  for (const value of Object.values(model.personality)) assert.ok(value >= 0 && value <= 1);
  assert.match(model.logs.join('\n'), /20 次加注.*80%/);
  assert.match(model.logs.join('\n'), /30 次机会中诈唬 21 次（70%）/);
  assert.match(model.logs.join('\n'), /残局样本 10 张，黑牌占 80%/);
  assert.deepEqual(fullProfile, before);
});

test('the developer shortcut deliberately uses the same baseline even when a large personal profile exists', () => {
  const dev = buildMirrorModel(fullProfile, true);
  const empty = buildMirrorModel({});
  assert.equal(dev.fallback, true);
  assert.deepEqual(dev.personality, empty.personality);
  assert.equal(dev.aggression, empty.aggression);
  assert.match(dev.logs[0]!, /开发者直达/);
  assert.doesNotMatch(dev.logs.join('\n'), /样本显示你/);
});

test('profile ratios clamp impossible counts and invalid nonfinite inputs never poison the model', () => {
  const model = buildMirrorModel({
    cardsPlayed: 20, highCardsPlayed: 100, blackCardsPlayed: -10, colorCardsObserved: 20,
    bidsPlaced: Number.POSITIVE_INFINITY, bluffOpportunities: 10, bluffsAttempted: Number.NaN,
    agreementsMade: 3, betrayalsCommitted: 50, lateCardsPlayed: 3, lateBlackCardsPlayed: Number.POSITIVE_INFINITY,
  });
  assert.equal(model.highCardRate, 1);
  assert.equal(model.blackCardRate, 0);
  assert.equal(model.bluffRate, 0);
  assert.equal(model.betrayalRate, 1);
  assert.equal(model.evidence.bids, 0);
  for (const value of Object.values(model.personality)) assert.ok(Number.isFinite(value));
  assert.doesNotThrow(() => chooseMirrorCard(observation(), model, [], createSeededRng(4)));
});

test('sample-rich cards do not fabricate missing bid, bluff, contract or late-color evidence', () => {
  const model = buildMirrorModel({ cardsPlayed: 30, highCardsPlayed: 15, blackCardsPlayed: 10, colorCardsObserved: 30 });
  assert.equal(model.fallback, false);
  assert.equal(model.highCardRate, 0.5);
  assert.equal(model.aggression, buildMirrorModel({}).aggression);
  assert.match(model.logs.join('\n'), /加注样本 0 次/);
  assert.doesNotMatch(model.logs.join('\n'), /残局样本.*黑牌占/);
});

test('a migrated P2 profile retains valid high-card history without claiming its unsampled colors were white', () => {
  const legacy = buildMirrorModel({
    cardsPlayed: 80, highCardsPlayed: 24, blackCardsPlayed: 0, colorCardsObserved: 0,
    lateCardsPlayed: 0, lateBlackCardsPlayed: 0,
  });
  assert.equal(legacy.fallback, false);
  assert.equal(legacy.highCardRate, 0.3);
  assert.equal(legacy.evidence.colorCards, 0);
  assert.equal(legacy.blackCardRate, buildMirrorModel({}).blackCardRate);
  assert.match(legacy.logs.join('\n'), /颜色样本 0 张/);
  assert.doesNotMatch(legacy.logs.join('\n'), /黑牌占 0%/);
  const newSamples = buildMirrorModel({
    cardsPlayed: 90, highCardsPlayed: 28, blackCardsPlayed: 8, colorCardsObserved: 10,
  });
  assert.equal(newSamples.blackCardRate, 0.8, 'Only the ten actually observed colors form this denominator.');
  assert.equal(newSamples.evidence.colorCards, 10);
  assert.match(newSamples.logs.join('\n'), /已采集颜色的 10 张牌中，黑牌占 80%/);
});

test('mirror decisions are reproducible, legal and normalized while keeping both observation and model immutable', () => {
  const view = observation();
  const model = buildMirrorModel(fullProfile);
  const original = structuredClone({ view, model });
  const first = chooseMirrorCard(view, model, [], createSeededRng('mirror'));
  const next = chooseMirrorCard(view, model, [], createSeededRng('mirror'));
  assert.deepEqual(first, next);
  assert.ok(view.ownHand.includes(first.card));
  assert.ok(Math.abs(first.probabilities.reduce((sum, entry) => sum + entry.probability, 0) - 1) < 1e-12);
  assert.ok(first.probabilities.every((entry) => Number.isFinite(entry.utility) && entry.probability > 0));
  assert.deepEqual({ view, model }, original);
});

test('different actual bluff and high-card histories change the live decision distribution', () => {
  const view = buildAiObservation(lockCard(createMatch(), 'human', 3));
  const bluffing = buildMirrorModel({ ...fullProfile, highCardsPlayed: 0, bluffsAttempted: 30 });
  const highCards = buildMirrorModel({ ...fullProfile, highCardsPlayed: 40, bluffsAttempted: 0 });
  const low = chooseMirrorCard(view, bluffing, [], () => 0);
  const high = chooseMirrorCard(view, highCards, [], () => 0);
  assert.ok(low.expectedOpponent < high.expectedOpponent);
  assert.notDeepEqual(low.probabilities, high.probabilities);
});

test('identical public colors make different sealed human values indistinguishable to the mirror', () => {
  const lowSealed = buildAiObservation(lockCard(createMatch(), 'human', 1));
  const highSealed = buildAiObservation(lockCard(createMatch(), 'human', 7));
  assert.deepEqual(lowSealed, highSealed);
  const model = buildMirrorModel(fullProfile);
  assert.deepEqual(chooseMirrorCard(lowSealed, model, [], () => 0.5), chooseMirrorCard(highSealed, model, [], () => 0.5));
});

test('inversion reverses the expected winning direction instead of reusing the ordinary high-card policy', () => {
  const view = { ...observation(), round: 9, ownHand: [0, 4, 8] as const };
  const validView = { ...view, ownHand: [...view.ownHand] };
  const model = buildMirrorModel(fullProfile);
  const normal = chooseMirrorCard(validView, model, [], () => 0);
  const inverted = chooseMirrorCard(validView, model, ['INVERT'], () => 0);
  assert.ok(normal.probabilities.find((entry) => entry.action === 8)!.probability > normal.probabilities.find((entry) => entry.action === 0)!.probability);
  assert.ok(inverted.probabilities.find((entry) => entry.action === 0)!.probability > inverted.probabilities.find((entry) => entry.action === 8)!.probability);
});

test('double scoring is reflected in live urgency and in the public model log', () => {
  const view = { ...observation(), round: 7, scores: { human: 4, ai: 3 } };
  const model = buildMirrorModel(fullProfile);
  const ordinary = chooseMirrorCard(view, model, [], () => 0.2);
  const doubled = chooseMirrorCard(view, model, ['DOUBLE'], () => 0.2);
  assert.notDeepEqual(ordinary.probabilities, doubled.probabilities);
  assert.match(doubled.log, /双倍计分/);
});

test('signal interference erases every profile/history weight and samples only a uniform legal hand', () => {
  const first = { ...observation(), ownHand: [1, 5, 8] as const };
  const view = { ...first, ownHand: [...first.ownHand] };
  const other = { ...view, round: 8, scores: { human: 4, ai: 0 }, currentOpponentColor: 'black' as const,
    opponentPlayedColors: { black: 2, white: 5 } };
  const one = chooseMirrorCard(view, buildMirrorModel({}), ['INTERFERENCE'], () => 0.5);
  const two = chooseMirrorCard(other, buildMirrorModel(fullProfile), ['INVERT', 'DOUBLE', 'INTERFERENCE'], () => 0.5);
  assert.equal(one.card, 5);
  assert.equal(two.card, 5);
  assert.deepEqual(one.probabilities, two.probabilities);
  assert.ok(one.probabilities.every((entry) => entry.probability === 1 / 3));
  assert.equal(one.expectedOpponent, 4);
  assert.match(two.log, /权重已归零/);
});

test('invalid random sources or empty hands fail without silently selecting an illegal card', () => {
  const model = buildMirrorModel({});
  assert.throws(() => chooseMirrorCard({ ...observation(), ownHand: [] }, model, [], () => 0));
  for (const value of [-1, 1, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.throws(() => chooseMirrorCard(observation(), model, [], () => value));
    assert.throws(() => chooseMirrorCard(observation(), model, ['INTERFERENCE'], () => value));
  }
});
