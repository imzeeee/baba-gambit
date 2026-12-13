import type {BgmStoryContext} from '../../audio/bgmScore';
export const AUDIO_SCENES=['daily_tension','main_match_cool','high_stakes_dm','night_shadow','reversal_climax'] as const;
export type AudioSceneId=typeof AUDIO_SCENES[number];
export interface AudioPreferences {soundEnabled:boolean;bgmEnabled:boolean;sfxEnabled:boolean;bgmVolume:number;sfxVolume:number;reducedMotion:boolean}
export const DEFAULT_AUDIO_PREFERENCES:AudioPreferences={soundEnabled:true,bgmEnabled:true,sfxEnabled:true,bgmVolume:.38,sfxVolume:.8,reducedMotion:false};
const volume=(value:unknown,fallback:number)=>typeof value==='number'&&Number.isFinite(value)?Math.min(1,Math.max(0,value)):fallback;
export function readAudioPreferences(value:unknown):AudioPreferences {
  const raw=value&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:{};
  const flag=(key:keyof AudioPreferences)=>typeof raw[key]==='boolean'?raw[key] as boolean:DEFAULT_AUDIO_PREFERENCES[key] as boolean;
  return {soundEnabled:flag('soundEnabled'),bgmEnabled:flag('bgmEnabled'),sfxEnabled:flag('sfxEnabled'),bgmVolume:volume(raw.bgmVolume,DEFAULT_AUDIO_PREFERENCES.bgmVolume),sfxVolume:volume(raw.sfxVolume,DEFAULT_AUDIO_PREFERENCES.sfxVolume),reducedMotion:flag('reducedMotion')};
}
/** Optional paths such as 'audio/daily.mp3'. Empty by default: no external requests are made. */
export const AUDIO_TRACK_URLS:Partial<Record<AudioSceneId,string>>={};
export interface AudioVoice {stop:(fadeSeconds?:number)=>void}
export interface AudioRenderer {
  unlock:()=>Promise<boolean>;
  setLevels:(bgm:number,sfx:number,immediate?:boolean)=>void;
  synth:(scene:AudioSceneId)=>AudioVoice;
  external:(url:string)=>Promise<AudioVoice|null>;
  heartbeat:(pressure:number,heavy?:boolean)=>void;
  setStoryContext?:(context:BgmStoryContext)=>void;
  setVisibility?:(hidden:boolean)=>void;
  getMusicStatus?:()=>unknown;
  getSfxOutput?:()=>{context:AudioContext;bus:GainNode}|undefined;
  dispose:()=>void;
}
