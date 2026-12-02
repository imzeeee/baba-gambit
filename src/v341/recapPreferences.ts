import {create,type StoreApi,type UseBoundStore} from 'zustand';
import type {StateStorage} from 'zustand/middleware';
export const ROUND_RECAP_SETTINGS_KEY='black-box-protocol-round-recaps-v341';
export interface RoundRecapPreferences {popupsEnabled:boolean;setPopupsEnabled:(enabled:boolean)=>void;reset:()=>void}
export function createRoundRecapPreferences(options:{storage?:StateStorage|null;storageKey?:string}={}):UseBoundStore<StoreApi<RoundRecapPreferences>>{
 let storage:StateStorage|null=null,popupsEnabled=true;const key=options.storageKey??ROUND_RECAP_SETTINGS_KEY;
 try{storage=options.storage===undefined?typeof window==='undefined'?null:window.localStorage:options.storage;const raw=storage?.getItem(key);if(typeof raw==='string'){const data=JSON.parse(raw);if(data?.version===1&&typeof data.state?.popupsEnabled==='boolean')popupsEnabled=data.state.popupsEnabled;}else if(raw instanceof Promise)void raw.catch(()=>undefined);}catch{/* Optional preference cannot block a match. */}
 const write=(value:string|null)=>{try{const result=value===null?storage?.removeItem(key):storage?.setItem(key,value);if(result instanceof Promise)void result.catch(()=>undefined);}catch{/* Keep the in-session choice. */}};
 return create<RoundRecapPreferences>()(set=>({popupsEnabled,setPopupsEnabled:enabled=>{if(typeof enabled!=='boolean')throw Error('结算提示设置无效。');set({popupsEnabled:enabled});write(JSON.stringify({version:1,state:{popupsEnabled:enabled}}));},reset:()=>{set({popupsEnabled:true});write(null);}}));
}
export const useRoundRecapPreferences=createRoundRecapPreferences();
