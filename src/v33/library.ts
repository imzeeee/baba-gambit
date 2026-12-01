import {create} from 'zustand';
import type {StateStorage} from 'zustand/middleware';
import {readMainline,type MainlineRecord} from './mainline';

export const CASE_LIBRARY_KEY='black-box-protocol-case-records-v33';
export interface CaseLibrary {records:MainlineRecord[];skipStory:boolean;observe:(records:readonly MainlineRecord[])=>void;setSkipStory:(value:boolean)=>void;reset:()=>void}
export function createCaseLibrary(storage?:StateStorage|null){
  const target=()=>storage===undefined?typeof window==='undefined'?null:window.localStorage:storage;
  let initial:{records:MainlineRecord[];skipStory:boolean}={records:[],skipStory:false};
  try{const raw=target()?.getItem(CASE_LIBRARY_KEY);if(typeof raw==='string'){const parsed=JSON.parse(raw);if(parsed.version===1)initial={records:readMainline({version:1,records:parsed.records}).records,skipStory:parsed.skipStory===true};}}catch{/* Keep other namespaces intact. */}
  const persist=(value:{records:MainlineRecord[];skipStory:boolean})=>{try{const result=target()?.setItem(CASE_LIBRARY_KEY,JSON.stringify({version:1,...value}));if(result instanceof Promise)void result.catch(()=>undefined);}catch{/* The active run still contains its own records. */}};
  return create<CaseLibrary>((set,get)=>({...initial,
    observe:records=>{const valid=readMainline({version:1,records}).records;if(!valid.length)return;const merged=[...get().records];for(const record of valid)if(!merged.some(r=>r.nodeId===record.nodeId))merged.push(record);if(merged.length===get().records.length)return;set({records:merged});persist({records:merged,skipStory:get().skipStory});},
    setSkipStory:value=>{set({skipStory:value});persist({records:get().records,skipStory:value});},
    reset:()=>{set({records:[],skipStory:false});try{const result=target()?.removeItem(CASE_LIBRARY_KEY);if(result instanceof Promise)void result.catch(()=>undefined);}catch{/* No unrelated storage is touched. */}},
  }));
}
export const useCaseLibrary=createCaseLibrary();
