import type { MetaState, PlayerProfile } from '../types/meta';
import type { SeasonState } from '../types/season';
import { isCircuitClosed } from '../meta/pieces';
import { getSeasonDays } from '../v2/season';

export type OverrideKey = Pick<MetaState, 'unlockedArchives' | 'puzzleSlots' | 'imprints'>;

/** The P2 retained impressions form the key. Spent currency is never recreated. */
export function hasOverrideKey(meta: OverrideKey): boolean {
  return ['01', '02', '03', '04'].every((id) => meta.unlockedArchives.some((entry) => entry === id))
    && isCircuitClosed(meta.puzzleSlots)
    && ['A', 'B', 'C', 'D'].every((glyph) => meta.imprints.some((piece) => piece.glyphId === glyph && piece.isFlipped));
}

export function isHumanFinal(state: SeasonState): boolean {
  const human = state.players.find((player) => player.isHuman);
  return state.day === getSeasonDays(state) && state.phase === 'DEATH_MATCH' && state.finalStage === 'FINAL'
    && Boolean(human?.isAlive && state.eliminationPair?.includes(human.id));
}

/** Record qualification when entering the actual final; check it again at champion settlement. */
export function applyEndingProgression(previous: SeasonState, raw: SeasonState, meta: OverrideKey): SeasonState {
  if (raw === previous) return raw;
  if (isHumanFinal(raw) && (!isHumanFinal(previous) || previous.duelId !== raw.duelId)) {
    return { ...raw, overrideEligibleAtFinal: hasOverrideKey(meta) };
  }
  if (raw.phase !== 'SEASON_END' || previous.phase === 'SEASON_END' || raw.ending) return raw;
  const human = raw.players.find((player) => player.isHuman)!;
  if (isHumanFinal(previous) && previous.overrideEligibleAtFinal === true && hasOverrideKey(meta)
    && raw.championId === human.id && human.isAlive && raw.endReason === 'CHAMPION') {
    const day = getSeasonDays(raw) + 1;
    return { ...raw, day, phase: 'OVERRIDE', overrideStage: 'HIJACK', actionPoints: 0,
      log: [...raw.log, `冠军协议被劫持。未授权检修密钥接管系统：DAY ${String(day).padStart(2, '0')} / OVERRIDE。`] };
  }
  return { ...raw, ending: 'NORMAL' };
}

export function addProfile(base: Partial<PlayerProfile> = {}, delta: Partial<PlayerProfile>): Partial<PlayerProfile> {
  const result = { ...base };
  for (const field of Object.keys(delta) as (keyof PlayerProfile)[]) {
    const value = delta[field];
    if (typeof value === 'number' && Number.isFinite(value) && value > 0) result[field] = (result[field] ?? 0) + value;
  }
  return result;
}

export function completeOverrideEnding(state: SeasonState, winner: 'human' | 'ai', scores: { human: number; ai: number }): SeasonState {
  if (state.day !== getSeasonDays(state) + 1 || state.phase !== 'OVERRIDE' || state.overrideStage !== 'BATTLE') throw new Error('当前没有可结算的系统覆写战。');
  return { ...state, phase: 'SEASON_END', overrideStage: 'COMPLETE', ending: winner === 'human' ? 'TRUE' : 'MIRROR_DEFEAT',
    mirrorScores: { ...scores }, log: [...state.log, winner === 'human'
      ? 'OBSERVATION UNIT // MIRROR 已断线。你打破了黑箱。' : `覆写权限被回收。你仍是${getSeasonDays(state) === 5 ? '五日' : '三日'}冠军，黑箱等待下一次循环。`] };
}
