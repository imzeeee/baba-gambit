import type {PotatoSceneId} from '../story/potatoStory';
import type {SeasonState} from '../types/season';
import type {ZoneId} from './mapData';

/** Only the active frame counts. Multiple endings and intermissions can already be queued. */
export const SCENE_ZONE: Record<PotatoSceneId, ZoneId> = {
  prologue_fall: 'Z01_alley',
  prologue_coldroom: 'Z02_screening',
  intermission_first_blood: 'Z03_prep',
  intermission_mid_pressure: 'Z04_duel',
  intermission_final_eve: 'Z04_duel',
  ending_false_victory: 'Z06_tasting',
  ending_michelin: 'Z06_tasting',
  ending_solanine: 'Z06_tasting',
  ending_dealer: 'Z07_dock',
  ending_eliminated: 'Z05_fryer',
  ending_uprising_riot: 'Z06_tasting',
  ending_uprising_escape: 'Z07_dock',
  ending_root_rejected: 'Z06_tasting',
  ending_root_sprout: 'Z06_tasting',
  ending_speedrun_fries: 'Z05_fryer',
};

type Progress = Pick<SeasonState, 'day' | 'phase' | 'finalStage' | 'endReason' | 'ending' | 'storyState'>;

function currentZone(season: Progress):ZoneId {
  const story = season.storyState;
  const current = story?.queue[0]?.sceneId;
  if (current) return SCENE_ZONE[current];
  if (season.phase === 'SEASON_END') {
    if (season.endReason === 'HUMAN_ELIMINATED' || season.ending === 'MIRROR_DEFEAT') return 'Z05_fryer';
    if (story?.unlockedStoryNodes.includes('hidden_forgotten_root')) return 'Z06_tasting';
    if (story?.unlockedStoryNodes.some(node => node === 'victory' || node === 'hidden_uprising') ||
      season.ending === 'TRUE') return 'Z07_dock';
    return 'Z06_tasting';
  }
  if (season.finalStage === 'FINAL' || season.phase === 'OVERRIDE' || season.phase === 'DAY6_OVERRIDE') return 'Z04_duel';
  return 'Z02_screening';
}

/** Reconstruct the route from public, run-scoped story flags, never account-wide unlocks or a new save field. */
export function seasonLocation(season: Progress): {zone: ZoneId; route: ZoneId[]} {
  const story = season.storyState;
  const zone = currentZone(season);
  const route:ZoneId[] = ['Z01_alley'];
  const stop = (id:ZoneId) => {if (route.at(-1) !== id) route.push(id);};
  if (zone === 'Z01_alley') return {zone, route};
  stop('Z02_screening');
  if (story?.queue[0]?.sceneId === 'prologue_coldroom') return {zone, route};
  if (zone === 'Z03_prep' || (story?.seenFirstBlood ?? season.day > 1)) stop('Z03_prep');
  if (zone === 'Z03_prep') return {zone, route};
  if (story?.seenMidPressure || story?.seenFinalEve) stop('Z04_duel');
  if (zone === 'Z07_dock') stop('Z06_tasting');
  stop(zone);
  return {zone, route};
}
