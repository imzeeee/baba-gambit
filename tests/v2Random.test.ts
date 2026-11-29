import assert from 'node:assert/strict';
import test from 'node:test';
import { createTrackedRng, deriveRngSeed } from '../src/v2/random';
import { createSeededRng } from '../src/utils/rng';

test('serializing a tracked cursor and rebuilding it continues the exact same random sequence', () => {
  const seed = 0x1278abcd;
  const original = createTrackedRng(seed);
  const prefix = Array.from({length: 23}, original.next);
  const saved = JSON.parse(JSON.stringify({seed, step: original.getStep()})) as {seed: number; step: number};
  assert.equal(saved.step, 23);
  const resumed = createTrackedRng(saved.seed, saved.step);
  const expectedTail = Array.from({length: 40}, original.next);
  assert.deepEqual(Array.from({length: 40}, resumed.next), expectedTail);
  assert.equal(original.getStep(), 63); assert.equal(resumed.getStep(), 63);
  const uninterrupted = createSeededRng(seed);
  assert.deepEqual(Array.from({length: 63}, uninterrupted), [...prefix, ...expectedTail]);
});

test('reading the cursor or creating a saved snapshot never consumes gameplay randomness', () => {
  const first = createTrackedRng(42);
  const second = createTrackedRng(42);
  assert.equal(first.getStep(), 0);
  assert.equal(first.getStep(), 0);
  assert.equal(first.next(), second.next());
  assert.equal(first.getStep(), 1);
  assert.equal(first.getStep(), 1);
  assert.equal(first.next(), second.next());
  assert.equal(first.getStep(), 2);
});

test('derived stream seeds are stable, unsigned and separated by gameplay scope', () => {
  const scopes = ['season', 'main-1', 'duel-1', 'night-2', 'override'];
  const seeds = scopes.map((scope) => deriveRngSeed(723, scope));
  assert.deepEqual(seeds, scopes.map((scope) => deriveRngSeed(723, scope)));
  assert.equal(new Set(seeds).size, scopes.length);
  assert.ok(seeds.every((seed) => Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff));
  const main = createTrackedRng(deriveRngSeed(723, 'main-1'));
  const duel = createTrackedRng(deriveRngSeed(723, 'duel-1'));
  assert.notDeepEqual(Array.from({length: 12}, main.next), Array.from({length: 12}, duel.next));
});

test('different opening seeds yield different sequences while zero and the uint32 maximum remain valid', () => {
  const fromZero = createTrackedRng(0);
  const fromMax = createTrackedRng(0xffffffff);
  const left = Array.from({length: 24}, fromZero.next);
  const right = Array.from({length: 24}, fromMax.next);
  assert.notDeepEqual(left, right);
  assert.ok([...left, ...right].every((value) => Number.isFinite(value) && value >= 0 && value < 1));
  assert.deepEqual(left, Array.from({length: 24}, createTrackedRng(0).next));
});

test('invalid seed and resume-step values are rejected before a random stream can be created', () => {
  for (const seed of [-1, 0.25, 0x100000000, Number.NaN, Number.POSITIVE_INFINITY, '42' as unknown as number]) {
    assert.throws(() => createTrackedRng(seed));
  }
  for (const step of [-1, 0.25, 1_000_001, Number.MAX_SAFE_INTEGER, Number.NaN, Number.POSITIVE_INFINITY, '2' as unknown as number]) {
    assert.throws(() => createTrackedRng(42, step));
  }
  assert.equal(createTrackedRng(42, 7).getStep(), 7);
});
