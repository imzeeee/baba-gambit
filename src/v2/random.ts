import { createSeededRng, type RandomSource } from '../utils/rng';

/** Stable independent streams keep saving/UI timing out of the game's random sequence. */
export function deriveRngSeed(seed: number, scope: string): number {
  let hash = seed >>> 0;
  for (const char of scope) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return hash >>> 0;
}

export function createTrackedRng(seed: number, step = 0): { next: RandomSource; getStep: () => number } {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff || !Number.isSafeInteger(step) || step < 0 || step > 1_000_000) throw new Error('随机种子或步进记录无效。');
  const source = createSeededRng(seed);
  for (let index = 0; index < step; index++) source();
  let cursor = step;
  return { next: () => { cursor++; return source(); }, getStep: () => cursor };
}

/** Randomness is used only to choose a new run's identity; all play then uses tracked streams. */
export function newRunSeed(): number {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') return crypto.getRandomValues(new Uint32Array(1))[0]!;
  return Date.now() >>> 0;
}
