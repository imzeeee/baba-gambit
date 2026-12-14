import {create,type StoreApi,type UseBoundStore} from 'zustand';
import type {StateStorage} from 'zustand/middleware';
import {COLDROOM_SECRETS,canDiscoverColdroomSecret,isSecretId,type SecretId,type SecretStage} from './coldroomSecrets';

export const SECRET_STORAGE_KEY='black-box-coldroom-secrets-v1';
export interface ColdroomSecretData {version:1;discoveredColdroomSecrets:string[];discoveredAt:Partial<Record<SecretId,number>>}
export const emptyColdroomSecrets=():ColdroomSecretData=>({version:1,discoveredColdroomSecrets:[],discoveredAt:{}});
/** Missing v4.7 fields and unrelated historic saves are an empty book, never invented progress. */
export function readColdroomSecrets(value:unknown):ColdroomSecretData {
  const result=emptyColdroomSecrets();
  if(!value||typeof value!=='object')return result;
  const raw=value as Record<string,unknown>,ids=Array.isArray(raw.discoveredColdroomSecrets)?raw.discoveredColdroomSecrets.filter(isSecretId):[];
  result.discoveredColdroomSecrets=COLDROOM_SECRETS.filter(secret=>ids.includes(secret.id)).map(secret=>secret.id);
  const dates=raw.discoveredAt&&typeof raw.discoveredAt==='object'?raw.discoveredAt as Record<string,unknown>:{};
  for(const id of result.discoveredColdroomSecrets as SecretId[]){const date=dates[id];if(typeof date==='number'&&Number.isFinite(date)&&date>=0)result.discoveredAt[id]=date;}
  return result;
}
export interface SecretDiscoverOptions {preview?:boolean}
export interface SecretStore {data:ColdroomSecretData;notice:string|null;discover:(id:string,stage:SecretStage,options?:SecretDiscoverOptions)=>boolean;reset:()=>void}
export function createSecretStore(options:{storage?:StateStorage|null;storageKey?:string;now?:()=>number}={}):UseBoundStore<StoreApi<SecretStore>> {
  const key=options.storageKey??SECRET_STORAGE_KEY;let data=emptyColdroomSecrets(),storage:StateStorage|null=null,notice:string|null=null;
  try{storage=options.storage===undefined?typeof window==='undefined'?null:window.localStorage:options.storage;const raw=storage?.getItem(key);if(typeof raw==='string'&&raw.length<100_000)data=readColdroomSecrets(JSON.parse(raw));else if(raw instanceof Promise)void raw.catch(()=>undefined);}catch{notice='见闻录暂时无法读取，本次仍可自由调查。';}
  return create<SecretStore>((set,get)=>({data,notice,
    discover:(id,stage,input={})=>{
      if(input.preview||!canDiscoverColdroomSecret(id,stage)||get().data.discoveredColdroomSecrets.includes(id))return false;
      const timestamp=options.now?.()??Date.now(),previous=get().data;
      const next:ColdroomSecretData={version:1,discoveredColdroomSecrets:COLDROOM_SECRETS.filter(secret=>secret.id===id||previous.discoveredColdroomSecrets.includes(secret.id)).map(secret=>secret.id),discoveredAt:{...previous.discoveredAt,[id]:Number.isFinite(timestamp)&&timestamp>=0?timestamp:Date.now()}};
      let notice:string|null=null;
      try{const write=storage?.setItem(key,JSON.stringify(next));if(write instanceof Promise)void write.catch(()=>set({notice:'见闻暂存于本次会话，离席前请重试。'}));}catch{notice='见闻暂存于本次会话，离席前请重试。';}
      set({data:next,notice});return true;
    },
    reset:()=>{try{const removed=storage?.removeItem(key);if(removed instanceof Promise)void removed.catch(()=>undefined);}catch{/* Never clear any other namespace. */}set({data:emptyColdroomSecrets(),notice:null});},
  }));
}
export const useSecretStore=createSecretStore();
