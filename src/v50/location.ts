import type {PotatoFrameId} from '../story/potatoStory';
import {isMysteryNode} from '../story/mysteryEndings';
import type {SeasonState} from '../types/season';
import type {ZoneId} from './mapData';

/** Only the active frame counts. Multiple endings and intermissions can already be queued. */
export const SCENE_ZONE: Record<PotatoFrameId, ZoneId> = {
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
  mystery_plated: 'Z06_tasting',
  mystery_inspector: 'Z02_screening',
  mystery_exit: 'Z07_dock',
  mystery_exit_ally: 'Z07_dock',
};

type Progress = Pick<SeasonState, 'phase' | 'finalStage' | 'endReason' | 'ending' | 'storyState' | 'fate'>;

/** The story marks one building zone. Roaming positions live in the five pixel rooms. */
export function storyZone(season: Progress):ZoneId {
  const story = season.storyState;
  const current = story?.queue[0]?.sceneId;
  if (current) return SCENE_ZONE[current];
  if (season.phase === 'SEASON_END') {
    if(season.fate)return season.fate.zone==='Z-02'?'Z02_screening':season.fate.zone==='Z-06'?'Z06_tasting':'Z07_dock';
    const receipt = story?.unlockedStoryNodes.find(isMysteryNode);
    if (receipt) return SCENE_ZONE[receipt];
    if (season.endReason === 'HUMAN_ELIMINATED' || season.ending === 'MIRROR_DEFEAT') return 'Z05_fryer';
    if (story?.unlockedStoryNodes.includes('hidden_forgotten_root')) return 'Z06_tasting';
    if (story?.unlockedStoryNodes.some(node => node === 'victory' || node === 'hidden_uprising') ||
      season.ending === 'TRUE') return 'Z07_dock';
    return 'Z06_tasting';
  }
  if (season.finalStage === 'FINAL' || season.phase === 'OVERRIDE' || season.phase === 'DAY6_OVERRIDE') return 'Z04_duel';
  return 'Z02_screening';
}
