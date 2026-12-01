import {createSeasonConfig,type SeasonConfig,type SeasonMode,type DifficultyLevel} from '../v2/types';

/** Optional relative cover path, for example './art/title-cover.png'. Missing art keeps the drawn room. */
export const TITLE_ART_OVERRIDES:{cover?:string}={};
export interface ContinueTitleMeta {day:number;background?:string;pieces:number}
export const TITLE_ACTIONS=['continue','new','saves','modes','archives'] as const;
export function titleContinueSummary(meta:ContinueTitleMeta|undefined):string {
  return meta?`第 ${Math.max(1,Math.floor(meta.day))} 天 · ${meta.background??'经历待核'} · ${Math.max(0,Math.floor(meta.pieces))} 匹斯`:'暂无待续清算记录';
}
/** Draft configuration never changes the seed or writes a run before its dossier is confirmed. */
export function updateDossierConfig(config:SeasonConfig,changes:Partial<Pick<SeasonConfig,'mode'|'difficulty'|'modifierMode'|'skipStory'>>):SeasonConfig {
  return createSeasonConfig({...config,...changes,...(config.playMode==='pure'?{skipStory:true}:{})});
}
export const DOSSIER_MODES:{id:SeasonMode;label:string}[]=[{id:'grand_5d',label:'5日 8人大赛季'},{id:'compact_3d',label:'3日 6人小赛季'}];
export const DOSSIER_DIFFICULTIES:{id:DifficultyLevel;label:string}[]=[{id:'rookie',label:'菜鸟级'},{id:'pro',label:'高手级'},{id:'god',label:'赌神级'}];
