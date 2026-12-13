import {create,type StoreApi,type UseBoundStore} from 'zustand';
import type {StateStorage} from 'zustand/middleware';
import type {SeasonState} from '../types/season';
import {emptyStickerBook,readStickerBook,observeStickerGame,observeStickerSeason,retroactiveStickerSync,STICKER_STORAGE_KEY,type StickerBookState,type StickerUnlock,type StickerGameObservation,type StickerObservationOptions,type StickerRetroactiveSources,type StickerId,type StickerObservationResult} from './stickerBook';

export interface StickerStore {data:StickerBookState;pending:StickerUnlock[];notice:string|null;
  observeSeason:(season:SeasonState,options?:StickerObservationOptions)=>StickerId[];
  observeGame:(event:StickerGameObservation,options?:StickerObservationOptions)=>StickerId[];
  retroactive:(sources:StickerRetroactiveSources,options?:StickerObservationOptions)=>StickerId[];
  dismissToast:(id?:StickerId)=>void;reset:()=>void;
}
export function createStickerStore(options:{storage?:StateStorage|null;now?:()=>number;storageKey?:string}={}):UseBoundStore<StoreApi<StickerStore>> {
  const key=options.storageKey??STICKER_STORAGE_KEY;let data=emptyStickerBook(),storage:StateStorage|null=null,notice:string|null=null;
  try{storage=options.storage===undefined?typeof window==='undefined'?null:window.localStorage:options.storage;const raw=storage?.getItem(key);if(typeof raw==='string'&&raw.length<8_000_000)data=readStickerBook(JSON.parse(raw));else if(raw instanceof Promise)void raw.catch(()=>undefined);}catch{notice='贴纸记录暂时无法读取，其他存档保持原样。';}
  return create<StickerStore>((set,get)=>{
    const commit=(result:StickerObservationResult,quiet=false):StickerId[]=>{
      if(result.state===get().data)return [];
      let notice:string|null=null;
      try{const write=storage?.setItem(key,JSON.stringify(result.state));if(write instanceof Promise)void write.catch(()=>set({notice:'贴纸暂存于本次会话，离席前请重试。'}));}catch{notice='贴纸暂存于本次会话，离席前请重试。';}
      set({data:result.state,notice,...(!quiet?{pending:[...get().pending,...result.unlocked.map(id=>result.state.unlocked[id]!)]}:{})});return result.unlocked;
    };
    const opts=(input:StickerObservationOptions={})=>({...input,now:input.now??options.now?.()??Date.now()});
    return {data,pending:[],notice,
      observeSeason:(season,input)=>commit(observeStickerSeason(get().data,season,opts(input))),
      observeGame:(event,input)=>commit(observeStickerGame(get().data,event,opts(input))),
      retroactive:(sources,input)=>commit(retroactiveStickerSync(get().data,sources,opts(input)),true),
      dismissToast:id=>set({pending:id?get().pending.filter(item=>item.id!==id):get().pending.slice(1)}),
      reset:()=>{try{const removed=storage?.removeItem(key);if(removed instanceof Promise)void removed.catch(()=>undefined);}catch{/* Only this namespace is reset. */}set({data:emptyStickerBook(),pending:[],notice:null});},
    };
  });
}
export const useStickerStore=createStickerStore();
