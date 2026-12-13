import {create} from 'zustand';
import type {SeasonState} from '../types/season';
import {readPotatoStory,type PotatoNodeId} from './potatoStory';
import {collectBanterIds,normalizeBanterIds,type IngredientBanterId} from './ingredientBanter';
import {ENDING_GALLERY,type GalleryEndingId} from './endingGallery';

export const COLDROOM_LIBRARY_KEY='black-box-coldroom-library-v1';
export interface FoodStatistic {appearances:number;eliminations:number}
export interface ColdroomLibrary {nodes:PotatoNodeId[];roster:Record<string,FoodStatistic>;receipts:string[];unlockedBanterIds:IngredientBanterId[];unlockedEndingIds:GalleryEndingId[]}
const empty=():ColdroomLibrary=>({nodes:[],roster:{},receipts:[],unlockedBanterIds:[],unlockedEndingIds:[]});
const validNodes=['prologue','first_blood','mid_pressure','final_eve','victory','eliminated','hidden_uprising','hidden_forgotten_root','hidden_speedrun_fries'];
export function readColdroomLibrary(raw:unknown):ColdroomLibrary {
  if(!raw||typeof raw!=='object')return empty();
  const v=raw as Partial<ColdroomLibrary>,roster:ColdroomLibrary['roster']={};
  for(const [id,r] of Object.entries(v.roster??{}))if(r&&Number.isSafeInteger(r.appearances)&&r.appearances>=0&&Number.isSafeInteger(r.eliminations)&&r.eliminations>=0)roster[id]={appearances:r.appearances,eliminations:r.eliminations};
  const nodes:Array<PotatoNodeId>=Array.isArray(v.nodes)?[...new Set(v.nodes.filter(n=>validNodes.includes(n)))]:[];
  const unlockedEndingIds=ENDING_GALLERY.filter(ending=>nodes.includes(ending.nodeId)||Array.isArray(v.unlockedEndingIds)&&v.unlockedEndingIds.includes(ending.id)).map(ending=>ending.id);
  return {nodes,roster,receipts:Array.isArray(v.receipts)?v.receipts.filter(r=>typeof r==='string').slice(-10000):[],unlockedBanterIds:normalizeBanterIds(v.unlockedBanterIds),unlockedEndingIds};
}
function load(){try{return readColdroomLibrary(JSON.parse(localStorage.getItem(COLDROOM_LIBRARY_KEY)??'null'));}catch{return empty();}}
export function observeColdroom(library:ColdroomLibrary,season:SeasonState):ColdroomLibrary {
  if(!season.coldroom)return library;
  const next=readColdroomLibrary(library),seen=new Set(next.receipts);
  next.nodes=[...new Set([...next.nodes,...readPotatoStory(season.storyState).unlockedStoryNodes])];
  next.unlockedEndingIds=ENDING_GALLERY.filter(ending=>next.nodes.includes(ending.nodeId)||next.unlockedEndingIds.includes(ending.id)).map(ending=>ending.id);
  for(const p of season.players){
    const stat=next.roster[p.id]??{appearances:0,eliminations:0};
    const entry=`${season.runInstanceId??season.sessionId}:entry:${p.id}`,exit=`${season.runInstanceId??season.sessionId}:exit:${p.id}`;
    if(!seen.has(entry)){stat.appearances++;seen.add(entry);}
    if(!p.isAlive&&!seen.has(exit)){stat.eliminations++;seen.add(exit);}
    next.roster[p.id]=stat;
  }
  next.receipts=[...seen].slice(-10000);return next;
}
export const useColdroomLibrary=create<{data:ColdroomLibrary;observe:(s:SeasonState)=>void;collectBanter:(id:string,preview?:boolean)=>void;reset:()=>void}>((set,get)=>({data:load(),observe:s=>{
  const data=observeColdroom(get().data,s);if(JSON.stringify(data)===JSON.stringify(get().data))return;
  set({data});try{localStorage.setItem(COLDROOM_LIBRARY_KEY,JSON.stringify(data));}catch{/* Archive can remain in memory if storage is unavailable. */}
},collectBanter:(id,preview=false)=>{const current=get().data,ids=collectBanterIds(current.unlockedBanterIds,id,preview);if(JSON.stringify(ids)===JSON.stringify(current.unlockedBanterIds))return;const data={...current,unlockedBanterIds:ids};set({data});try{localStorage.setItem(COLDROOM_LIBRARY_KEY,JSON.stringify(data));}catch{/* In-memory collection remains available. */}},reset:()=>{set({data:empty()});try{localStorage.removeItem(COLDROOM_LIBRARY_KEY);}catch{/* no storage */}}}));
