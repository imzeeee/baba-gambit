import {create,type StoreApi,type UseBoundStore} from 'zustand';
import type {StateStorage} from 'zustand/middleware';
import {getSignatureHabits} from './habits';
import type {MindActor} from './mindReading';

export const OBSERVATION_STORAGE_KEY='black-box-protocol-observations-v3';
export interface HabitNotebookEntry {actorId:string;habitId:string;samples:number;firstDay:number;lastDay:number;gameId:string}
export interface VisibleHabitNote {id:string;text:string;title:string;samples:number;known:boolean}
interface ObservationProgress {version:1;entries:HabitNotebookEntry[];counters:Record<string,number>}
export interface ObservationStore extends ObservationProgress {notice:string|null;observe:(actors:readonly MindActor[],scopeId:string)=>void;resetAll:()=>void}
const empty=():ObservationProgress=>({version:1,entries:[],counters:{}});
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const integer=(v:unknown)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
export function restoreObservationProgress(value:unknown):ObservationProgress {
  const next=empty();if(!record(value)||value.version!==1)return next;
  for(const e of Array.isArray(value.entries)?value.entries:[]){
    if(!record(e)||typeof e.actorId!=='string'||typeof e.habitId!=='string'||!getSignatureHabits(e.actorId).some(h=>h.id===e.habitId)||!integer(e.samples)||!integer(e.firstDay)||!integer(e.lastDay)||typeof e.gameId!=='string')continue;
    if(next.entries.some(n=>n.actorId===e.actorId&&n.habitId===e.habitId))continue;
    next.entries.push({actorId:e.actorId,habitId:e.habitId,samples:Math.min(100000,e.samples as number),firstDay:e.firstDay as number,lastDay:e.lastDay as number,gameId:e.gameId.slice(0,100)});
  }
  if(record(value.counters))for(const [key,n] of Object.entries(value.counters).slice(-2048))if(key.length<=500&&integer(n))next.counters[key]=Math.min(100000,n as number);
  return next;
}
/** Unknown habits expose only a generic slot, never their title/trigger/description. */
export function visibleHabitNotebook(actorId:string,entries:readonly HabitNotebookEntry[],dossierStage=0):VisibleHabitNote[]{
  return getSignatureHabits(actorId).map(h=>{const observed=entries.find(e=>e.actorId===actorId&&e.habitId===h.id),samples=observed?.samples??0,known=samples>=2||dossierStage>=2;
    return {id:h.id,known,samples,title:known?h.title:'尚未形成稳定观察',text:known?h.hint:samples?'已留下一次可疑样本，尚不足以确认习惯。':'尚无可核实样本。多次交锋或解锁人物档案后再查看。'};});
}
export function createObservationStore(options:{storage?:StateStorage|null;storageKey?:string}={}):UseBoundStore<StoreApi<ObservationStore>> {
  const key=options.storageKey??OBSERVATION_STORAGE_KEY;let storage:StateStorage|null=null,initial=empty(),notice:string|null=null;
  try{storage=options.storage===undefined?(typeof window==='undefined'?null:window.localStorage):options.storage;const raw=storage?.getItem(key);if(typeof raw==='string'&&raw){if(raw.length>1_000_000)throw new Error('too large');initial=restoreObservationProgress(JSON.parse(raw));}else if(raw)void Promise.resolve(raw).catch(()=>undefined);}catch{notice='观察笔记读取不可用；其他存档不受影响。';}
  return create<ObservationStore>()((set,get)=>({...initial,notice,observe:(actors,scopeId)=>{
    const before=get(),next=restoreObservationProgress(before);let changed=false;
    for(const actor of actors)for(const note of actor.psyche?.observedTellNotes??[]){
      if(!getSignatureHabits(actor.id).some(h=>h.id===note.id)||!integer(note.samples)||note.samples<=0)continue;
      const fact=`${scopeId}:${actor.id}:${note.id}`,previous=next.counters[fact]??0,delta=Math.max(0,note.samples-previous);if(!delta)continue;
      next.counters[fact]=note.samples;const existing=next.entries.find(n=>n.actorId===actor.id&&n.habitId===note.id);
      if(existing){existing.samples+=delta;existing.lastDay=Math.max(existing.lastDay,note.lastDay);}else next.entries.push({actorId:actor.id,habitId:note.id,samples:delta,firstDay:note.firstDay,lastDay:note.lastDay,gameId:note.gameId});changed=true;
    }
    if(!changed)return;
    next.counters=Object.fromEntries(Object.entries(next.counters).slice(-2048));let failure=false;
    try{const result=storage?.setItem(key,JSON.stringify(next));if(result)void Promise.resolve(result).catch(()=>undefined);}catch{failure=true;}
    set({...next,...(failure?{notice:'观察笔记未能写入本机，当前会话仍可查看。'}:{})});
  },resetAll:()=>{try{const result=storage?.removeItem(key);if(result)void Promise.resolve(result).catch(()=>undefined);}catch{/* Keep other namespaces intact. */}set({...empty(),notice:null});}}));
}
export const useObservationStore=createObservationStore();
