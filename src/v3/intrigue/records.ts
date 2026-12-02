import {create,type StoreApi,type UseBoundStore} from 'zustand';
import type {StateStorage} from 'zustand/middleware';
import {getLoopholeDefinition} from './rulebookData';

export const LOOPHOLE_STORAGE_KEY='black-box-protocol-loopholes-v3';
export interface LoopholeRecord {gameId:string;firstDay:number;firstMatchId:string;benefit:number;successes:number}
export interface LoopholeProgress {version:1;entries:Record<string,LoopholeRecord>;processedIds:string[]}
export interface LoopholeEvidence {matchId:string;day:number;benefit:number}
export interface LoopholeRecordStore extends LoopholeProgress {
  notice:string|null;
  unlock:(gameId:string,evidence:LoopholeEvidence)=>void;
  resetAllProgress:()=>void;
}
const object=(value:unknown):Record<string,unknown>=>value!==null&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:{};
const validText=(value:unknown):value is string=>typeof value==='string'&&value.length>0&&value.length<=400;
const positive=(value:unknown):value is number=>typeof value==='number'&&Number.isFinite(value)&&value>0&&value<=1_000_000;
const dayNumber=(value:unknown):value is number=>typeof value==='number'&&Number.isInteger(value)&&value>=1&&value<=1_000_000;
export const emptyLoopholeProgress=():LoopholeProgress=>({version:1,entries:{},processedIds:[]});
export function readLoopholeProgress(value:unknown):LoopholeProgress {
  const raw=object(value),entries=object(raw.entries),clean=emptyLoopholeProgress();
  for(const gameId of Object.keys(entries).filter(id=>!!getLoopholeDefinition(id))){
    const entry=object(entries[gameId]);
    if(entry.gameId===gameId&&dayNumber(entry.firstDay)&&validText(entry.firstMatchId)&&positive(entry.benefit)&&positive(entry.successes)&&Number.isInteger(entry.successes))clean.entries[gameId]={gameId,firstDay:entry.firstDay,firstMatchId:entry.firstMatchId,benefit:entry.benefit,successes:entry.successes};
  }
  clean.processedIds=Array.isArray(raw.processedIds)?[...new Set(raw.processedIds.filter((id):id is string=>typeof id==='string'&&id.length<=450&&!!getLoopholeDefinition(id.split(':')[0]??'')&&id.length>(id.split(':')[0]?.length??0)+1))].slice(-1024):[];
  return clean;
}
/** Only an already-settled positive benefit can light a permanent record; discovery is not success. */
export function recordLoopholeBenefit(value:unknown,gameId:string,evidence:LoopholeEvidence):LoopholeProgress {
  const clean=readLoopholeProgress(value);
  if(!getLoopholeDefinition(gameId)||!validText(evidence.matchId)||!dayNumber(evidence.day)||!positive(evidence.benefit))return clean;
  const receipt=`${gameId}:${evidence.matchId}`;
  if(clean.processedIds.includes(receipt))return clean;
  const old=clean.entries[gameId];
  return {...clean,entries:{...clean.entries,[gameId]:old?{...old,benefit:Math.min(1_000_000,old.benefit+evidence.benefit),successes:Math.min(1_000_000,old.successes+1)}:{gameId,firstDay:evidence.day,firstMatchId:evidence.matchId,benefit:evidence.benefit,successes:1}},processedIds:[...clean.processedIds,receipt].slice(-1024)};
}
export function createLoopholeRecordStore(options:{storage?:StateStorage|null;storageKey?:string}={}):UseBoundStore<StoreApi<LoopholeRecordStore>> {
  const key=options.storageKey??LOOPHOLE_STORAGE_KEY;
  let storage:StateStorage|null=null,notice:string|null=null,initial=emptyLoopholeProgress();
  try{
    storage=options.storage===undefined?typeof window==='undefined'?null:window.localStorage:options.storage;
    const saved=storage?.getItem(key);
    if(saved&&typeof saved!=='string'){void Promise.resolve(saved).catch(()=>undefined);notice='盲区记录存储不可用，本局仍可继续。';}
    else if(saved){
      if(saved.length>500_000)throw new Error('记录过大');
      const parsed:unknown=JSON.parse(saved),raw=object(parsed);
      if(raw.version===1)initial=readLoopholeProgress(raw.state);
      else notice='盲区记录版本无法识别，其他存档保持不变。';
    }
  }catch{notice='盲区记录读取失败，已保留其他存档。';}
  const persist=(value:LoopholeProgress)=>{
    try{const result=storage?.setItem(key,JSON.stringify({version:1,state:value}));if(result){void Promise.resolve(result).catch(()=>undefined);return false;}return true;}catch{return false;}
  };
  return create<LoopholeRecordStore>()((set,get)=>({...initial,notice,
    unlock:(gameId,evidence)=>{
      const before=readLoopholeProgress(get()),next=recordLoopholeBenefit(before,gameId,evidence);
      if(JSON.stringify(before)===JSON.stringify(next))return;
      set({...next,...(persist(next)?{}:{notice:'盲区记录归档失败，离席前请重试。'})});
    },
    resetAllProgress:()=>{try{const result=storage?.removeItem(key);if(result)void Promise.resolve(result).catch(()=>undefined);}catch{/* Only this owned namespace is removed. */}set({...emptyLoopholeProgress(),notice:null});},
  }));
}
export const useLoopholeRecordStore=createLoopholeRecordStore();
