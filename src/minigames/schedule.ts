import type { MainGameId } from '../types/mainMatch';
import { getMainMetadata } from './catalog';

/** Three regular main matches; the same-day final bracket continues to use Black & White. */
export function getMainGameId(day: number): MainGameId {
  if (!Number.isInteger(day) || day < 1 || day > 3) throw new Error('正式主赛只在第 1 至第 3 天调度。');
  return day === 2 ? 'minorityGame' : 'blindAuction';
}

export function getMainGameTitle(day: number): string {
  return getMainMetadata(getMainGameId(day)).title;
}
