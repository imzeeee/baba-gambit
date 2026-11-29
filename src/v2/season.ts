import type { SeasonState } from '../types/season';
import type { MainGameId } from '../types/mainMatch';
import { listMainMetadata } from '../minigames/catalog';
import { shuffle, type RandomSource } from '../utils/rng';

export const getSeasonDays = (state: Pick<SeasonState, 'config'>): number => state.config?.days ?? 3;
export const getSeasonActionPoints = (state: Pick<SeasonState, 'config'>): number => state.config?.mode === 'grand_5d' ? 4 : 3;

/** Exhaust each current pool before starting a new shuffled cycle; avoid boundary repeats when possible. */
export function drawMainSchedule(days: number, rng: RandomSource, pool: readonly MainGameId[] = listMainMetadata().map((entry) => entry.id)): MainGameId[] {
  if (!Number.isInteger(days) || days < 1 || pool.length === 0 || new Set(pool).size !== pool.length) throw new Error('主赛赛程池无效。');
  const result: MainGameId[] = [];
  while (result.length < days) {
    const cycle = shuffle(pool, rng);
    if (cycle.length > 1 && result.at(-1) === cycle[0]) [cycle[0], cycle[1]] = [cycle[1]!, cycle[0]!];
    result.push(...cycle.slice(0, days - result.length));
  }
  return result;
}

/** Candidate ids are injected so future registries can grow without changing the season state machine. */
export function drawDeathCandidates(pool: readonly string[], rng: RandomSource): string[] {
  const unique = [...new Set(pool)];
  if (!unique.length || unique.some((id) => !id.trim())) throw new Error('没有可用的淘汰赛插件。');
  return shuffle(unique, rng).slice(0, 3);
}
