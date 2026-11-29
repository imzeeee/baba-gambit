import {create,type StoreApi,type UseBoundStore} from 'zustand';
import type {StateStorage} from 'zustand/middleware';
import type {SeasonState} from '../types/season';
import {emptyProgress,sanitizeProgress,importLegacyProgress,recordSeasonProgress,recordEndlessProgress,type ProgressState} from '../m6/progression';

export const PROGRESS_STORAGE_KEY='black-box-protocol-progress-v2';
export interface ProgressStore extends ProgressState {
  notice:string|null;
  recordSeasonHonor:(season:SeasonState)=>void;
  recordEndlessStreak:(runId:string,streak:number)=>void;
  setPureUnlocked:(value:boolean)=>void;
  resetAllProgress:()=>void;
}
export interface ProgressStoreOptions {storage?:StateStorage|null;storageKey?:string;now?:()=>number}
export function createProgressStore(options:ProgressStoreOptions={}):UseBoundStore<StoreApi<ProgressStore>> {
  const key=options.storageKey??PROGRESS_STORAGE_KEY,now=options.now??Date.now;
  let storage:StateStorage|null=null,notice:string|null=null,initial=emptyProgress(),hasStoredProgress=false;
  const read=(source:string):unknown=>{const raw=storage?.getItem(source);if(raw&&typeof raw!=='string'){void Promise.resolve(raw).catch(()=>undefined);throw new Error('异步存储不可用于离线进度');}if(!raw)return null;if(raw.length>8_000_000)throw new Error('存档超出大小限制');return JSON.parse(raw) as unknown;};
  const persist=(state:ProgressState):boolean=>{try{const result=storage?.setItem(key,JSON.stringify({version:1,state}));if(result){void Promise.resolve(result).catch(()=>undefined);return false;}return true;}catch{return false;}};
  try{storage=options.storage===undefined?typeof window==='undefined'?null:window.localStorage:options.storage;}catch{notice='本机进度存储不可用，本次会话仍可继续。';}
  try{const saved=read(key);if(saved&&typeof saved==='object'&&'version'in saved&&saved.version===1&&'state'in saved){initial=sanitizeProgress(saved.state);hasStoredProgress=true;}else if(saved)notice='荣誉进度格式无法识别，其他存档保持原样。';}catch{notice='荣誉进度读取失败，其他存档保持原样。';}
  // Migrating one namespace must not be prevented by an unrelated malformed legacy namespace.
  let legacyMeta:unknown=null,legacySlots:unknown=null;
  try{legacyMeta=read('black-box-protocol-meta-v1');}catch{/* Preserve legacy bytes even when malformed. */}
  try{legacySlots=read('black-box-protocol-saves-v2');}catch{/* Preserve legacy bytes even when malformed. */}
  const migrated=hasStoredProgress?initial:importLegacyProgress(initial,legacyMeta,legacySlots,now());
  if(JSON.stringify(initial)!==JSON.stringify(migrated)){initial=migrated;if(!persist(initial))notice='荣誉进度暂未写入本机，已保留在当前会话。';}
  return create<ProgressStore>()((set,get)=>{
    const commit=(next:ProgressState)=>{const old=get();if(JSON.stringify(pick(old))===JSON.stringify(next))return;set({...next,...(persist(next)?{}:{notice:'荣誉进度暂未写入本机，已保留在当前会话。'})});};
    return {...initial,notice,
      recordSeasonHonor:season=>commit(recordSeasonProgress(pick(get()),season,now())),
      recordEndlessStreak:(runId,streak)=>commit(recordEndlessProgress(pick(get()),runId,streak,now())),
      setPureUnlocked:value=>{if(typeof value==='boolean')commit({...pick(get()),pureUnlocked:value});},
      resetAllProgress:()=>{try{const result=storage?.removeItem(key);if(result)void Promise.resolve(result).catch(()=>undefined);}catch{/* Only the M6 namespace is touched. */}set({...emptyProgress(),notice:null});},
    };
  });
}
function pick(s:ProgressState):ProgressState {return {pureUnlocked:s.pureUnlocked,honors:s.honors,pureStats:s.pureStats,pureRunIds:s.pureRunIds,bestEndlessStreak:s.bestEndlessStreak};}
export const useProgressStore=createProgressStore();
