import {debugEnabledFromSearch,VERSION_UNLOCK_CLICKS} from './debug';

export const GLOBAL_VERSION_CLICK_WINDOW_MS=3000;
export type GlobalDebugSource='url'|'version'|'hotkey'|null;
export interface GlobalDebugState {
  unlocked:boolean;
  open:boolean;
  clicks:number[];
  urlEnabled:boolean;
  /** Remember the observed URL so closing access is not undone by duplicate location events. */
  url:string;
  source:GlobalDebugSource;
}
export type GlobalDebugAction=
  |{type:'URL';url:string}
  |{type:'VERSION_CLICK';now:number}
  |{type:'HOTKEY'}
  |{type:'OPEN'}
  |{type:'CLOSE'}
  |{type:'HIDE'};

/** Exact opt-in in either real query parameters or a hash route's own query parameters. */
export function debugEnabledFromUrl(value:string):boolean {
  if(typeof value!=='string')return false;
  try{
    const url=new URL(value,'https://blackbox.invalid/');
    const hash=url.hash.slice(1),queryAt=hash.indexOf('?');
    const hashQuery=queryAt>=0?hash.slice(queryAt+1):hash.startsWith('debug=')?hash:'';
    return debugEnabledFromSearch(url.search)||debugEnabledFromSearch(hashQuery);
  }catch{return false;}
}

export function createGlobalDebugState(url:string):GlobalDebugState {
  const enabled=debugEnabledFromUrl(url);
  return {unlocked:enabled,open:false,clicks:[],urlEnabled:enabled,url,source:enabled?'url':null};
}

/** Session access only: no storage, game state, RNG or focus management belongs in this reducer. */
export function reduceGlobalDebug(state:GlobalDebugState,action:GlobalDebugAction):GlobalDebugState {
  switch(action.type){
    case 'URL':{
      if(action.url===state.url)return state;
      const enabled=debugEnabledFromUrl(action.url);
      return {...state,url:action.url,urlEnabled:enabled,...(enabled?{unlocked:true,source:'url' as const}:{})};
    }
    case 'VERSION_CLICK':{
      if(!Number.isFinite(action.now)||action.now<0)return state;
      if(state.unlocked)return state.open?state:{...state,open:true};
      const reversed=state.clicks.length>0&&action.now<state.clicks[state.clicks.length-1]!;
      const recent=reversed?[]:state.clicks.filter(time=>action.now-time<=GLOBAL_VERSION_CLICK_WINDOW_MS);
      const clicks=[...recent,action.now].slice(-VERSION_UNLOCK_CLICKS),unlocked=clicks.length>=VERSION_UNLOCK_CLICKS;
      return {...state,clicks,unlocked,open:unlocked,source:unlocked?'version':null};
    }
    case 'HOTKEY':return {...state,unlocked:true,open:!state.open,clicks:[],source:'hotkey'};
    case 'OPEN':return state.unlocked&&!state.open?{...state,open:true}:state;
    case 'CLOSE':return state.open?{...state,open:false}:state;
    case 'HIDE':return {...state,unlocked:false,open:false,clicks:[],urlEnabled:false,source:null};
  }
}

export interface DebugHotkeyEvent {
  key:string;
  code?:string;
  altKey:boolean;
  shiftKey:boolean;
  ctrlKey?:boolean;
  metaKey?:boolean;
  repeat?:boolean;
}
/** Match only the global fallback chord; every ordinary typing key remains untouched. */
export function isDebugHotkey(event:DebugHotkeyEvent):boolean {
  return event.altKey===true&&event.shiftKey===true&&!event.ctrlKey&&!event.metaKey&&!event.repeat
    &&(event.code==='KeyD'||event.key.toLowerCase()==='d');
}
