import {createSeasonConfig,type SeasonConfig,type SeasonMode,type DifficultyLevel} from '../v2/types';
import type {SeasonState} from '../types/season';
import {BACKGROUNDS,getBackgroundPresentation} from '../v32/backgrounds';

/** Optional relative cover path, for example './art/title-cover.png'. Missing art keeps the drawn room. */
export const TITLE_ART_OVERRIDES:{cover?:string}={};
export interface ContinueTitleMeta {revised?:boolean;day:number;background?:unknown;pieces:number}
export const TITLE_ACTIONS=['continue','new','saves','modes','archives'] as const;
/** Read display metadata from the original save fields without activating a build. */
export function getSeasonBackgroundPresentation(season:Pick<SeasonState,'background'|'players'|'presentation'>|undefined) {
  return getBackgroundPresentation(season?.background)
    ??getBackgroundPresentation(season?.players.find(player=>player.isHuman)?.background)
    ??getBackgroundPresentation(season?.presentation?.comic?.motivation);
}
export function titleContinueSummary(meta:ContinueTitleMeta|undefined):string {
  const background=getBackgroundPresentation(meta?.background)??BACKGROUNDS.find(item=>item.title===meta?.background);
  return meta?`第 ${Math.max(1,Math.floor(meta.day))} 天 · ${background?.title??'品相待核'} · ${Math.max(0,Math.floor(meta.pieces))} 匹斯`:'暂无待续筛选记录';
}
/** Draft configuration never changes the seed or writes a run before its dossier is confirmed. */
export function updateDossierConfig(config:SeasonConfig,changes:Partial<Pick<SeasonConfig,'mode'|'difficulty'|'modifierMode'|'skipStory'>>):SeasonConfig {
  return createSeasonConfig({...config,...changes,...(config.playMode==='pure'?{skipStory:true}:{})});
}
export const DOSSIER_MODES:{id:SeasonMode;label:string}[]=[{id:'grand_5d',label:'5日 8人大赛季'},{id:'compact_3d',label:'3日 6人小赛季'}];
export const DOSSIER_DIFFICULTIES:{id:DifficultyLevel;label:string}[]=[{id:'rookie',label:'菜鸟级'},{id:'pro',label:'高手级'},{id:'god',label:'赌神级'}];
