import {isKnownReadingGame} from '../v40/reading';

export const QUICK_LOOK_STORAGE_KEY='black-box-protocol-quicklook-v31';
export interface QuickLookPreferences {version:1;suppressGlobal:boolean;seen:string[];suppressedRuns:string[]}
export interface QuickLookStorage {getItem:(key:string)=>unknown;setItem:(key:string,value:string)=>unknown;removeItem:(key:string)=>unknown}
export interface QuickLookStoreOptions {storage?:QuickLookStorage|null;storageKey?:string}
export interface QuickLookAcknowledge {suppressRun?:boolean;suppressGlobal?:boolean;scopeId?:string}
export interface QuickLookStore {
  getState:()=>QuickLookPreferences;
  shouldAutoOpen:(gameId:string,matchId:string,scopeId?:string)=>boolean;
  acknowledge:(gameId:string,matchId:string,options?:QuickLookAcknowledge)=>boolean;
  reset:()=>void;
}
const object=(value:unknown):value is Record<string,unknown>=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const validId=(value:unknown):value is string=>typeof value==='string'&&value.length>0&&value.length<=400&&!value.includes('\u0000');
const validReceipt=(value:unknown):value is string=>typeof value==='string'&&value.length<=500&&value.split('\u0000').length===2&&validId(value.split('\u0000')[0])&&!!isKnownReadingGame(value.split('\u0000')[1]??'');
export const emptyQuickLookPreferences=():QuickLookPreferences=>({version:1,suppressGlobal:false,seen:[],suppressedRuns:[]});
export function readQuickLookPreferences(value:unknown):QuickLookPreferences {
  if(!object(value))return emptyQuickLookPreferences();
  return {version:1,suppressGlobal:value.suppressGlobal===true,
    seen:Array.isArray(value.seen)?[...new Set(value.seen.filter(validReceipt))].slice(-2048):[],
    suppressedRuns:Array.isArray(value.suppressedRuns)?[...new Set(value.suppressedRuns.filter(validId))].slice(-256):[],
  };
}
/** Main/death/endless identifiers share a run prefix; standalone practice and arena IDs are already scoped. */
export function quickLookScope(matchId:string,scopeId?:string):string {
  return validId(scopeId)?scopeId:matchId.replace(/-(?:main|duel|round)-\d+$/,'');
}
export function shouldShowQuickLook(value:unknown,gameId:string,matchId:string,scopeId?:string):boolean {
  if(!isKnownReadingGame(gameId)||!validId(matchId))return false;
  const state=readQuickLookPreferences(value),scope=quickLookScope(matchId,scopeId);
  if(!validId(scope))return false;
  return !state.suppressGlobal&&!state.suppressedRuns.includes(scope)&&!state.seen.includes(`${scope}\u0000${gameId}`);
}
export function acknowledgeQuickLook(value:unknown,gameId:string,matchId:string,options:QuickLookAcknowledge={}):QuickLookPreferences {
  const state=readQuickLookPreferences(value);if(!isKnownReadingGame(gameId)||!validId(matchId))return state;
  const scope=quickLookScope(matchId,options.scopeId),receipt=`${scope}\u0000${gameId}`;
  if(!validId(scope))return state;
  return {version:1,suppressGlobal:typeof options.suppressGlobal==='boolean'?options.suppressGlobal:state.suppressGlobal,
    seen:[...new Set([...state.seen,receipt])].slice(-2048),
    suppressedRuns:options.suppressRun===true?[...new Set([...state.suppressedRuns,scope])].slice(-256):options.suppressRun===false?state.suppressedRuns.filter(id=>id!==scope):state.suppressedRuns,
  };
}
export function createQuickLookStore(options:QuickLookStoreOptions={}):QuickLookStore {
  const key=options.storageKey??QUICK_LOOK_STORAGE_KEY;let state=emptyQuickLookPreferences(),storage:QuickLookStorage|null=null;
  try{storage=options.storage===undefined?typeof window==='undefined'?null:window.localStorage:options.storage;const saved=storage?.getItem(key);
    if(saved&&typeof saved!=='string'){void Promise.resolve(saved).catch(()=>undefined);}
    else if(typeof saved==='string'&&saved.length<=1_000_000){const raw:unknown=JSON.parse(saved);if(object(raw)&&raw.version===1)state=readQuickLookPreferences(raw.state);}
  }catch{/* Reading preferences never changes or invalidates a season save. */}
  const persist=()=>{try{const result=storage?.setItem(key,JSON.stringify({version:1,state}));if(result)void Promise.resolve(result).catch(()=>undefined);}catch{/* Keep the current session preference when storage is unavailable. */}};
  return {getState:()=>readQuickLookPreferences(state),shouldAutoOpen:(gameId,matchId,scopeId)=>shouldShowQuickLook(state,gameId,matchId,scopeId),
    acknowledge:(gameId,matchId,options={})=>{if(!isKnownReadingGame(gameId)||!validId(matchId)||!validId(quickLookScope(matchId,options.scopeId)))return false;state=acknowledgeQuickLook(state,gameId,matchId,options);persist();return true;},
    reset:()=>{state=emptyQuickLookPreferences();try{const result=storage?.removeItem(key);if(result)void Promise.resolve(result).catch(()=>undefined);}catch{/* Never clear unrelated local data. */}},
  };
}
export const quickLookPreferences=createQuickLookStore();
