/** All rule and AI functions accept this source; defaults use a repeatable seed. */
export type RandomSource = () => number;

/** Mulberry32, useful for reproducible simulations without global random state. */
export function createSeededRng(seed: number | string): RandomSource {
  let state = typeof seed === 'number' ? seed >>> 0 : hashSeed(seed);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value ^= value + Math.imul(value ^ (value >>> 7), 61 | value);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function hashSeed(seed: string): number {
  let hash = 2166136261;
  for (const char of seed) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return hash >>> 0;
}

export function randomIndex(length: number, rng: RandomSource = createSeededRng(0)): number {
  if (!Number.isInteger(length) || length <= 0) throw new Error('随机池不能为空。');
  const value = rng();
  if (!Number.isFinite(value) || value < 0 || value >= 1) {
    throw new Error('随机数必须位于 [0, 1)。');
  }
  return Math.floor(value * length);
}

export function shuffle<T>(values: readonly T[], rng: RandomSource = createSeededRng(0)): T[] {
  const result = [...values];
  for (let index = result.length - 1; index > 0; index--) {
    const next = randomIndex(index + 1, rng);
    [result[index], result[next]] = [result[next]!, result[index]!];
  }
  return result;
}
