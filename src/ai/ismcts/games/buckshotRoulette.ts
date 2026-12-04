import type {BuckshotObservation,BuckshotAction,BuckshotItem,Shell} from '../../../minigames/buckshotRoulette/engine';
import type {IsmctsAdapter} from '../types';
import {shuffle} from '../../../utils/rng';
import {readProfileMetrics} from '../../kernel/profiler';

export interface BuckshotWorld {
 root:string;other:string;turn:string;hp:Record<string,number>;initial:Record<string,number>;
 items:Record<string,BuckshotItem[]>;shells:Shell[];cursor:number;saw:boolean;
 cuffed:string|null;locked:Record<string,boolean>;known:Record<string,Record<number,Shell>>;done:boolean;
}
const other=(s:BuckshotWorld,id:string)=>id===s.root?s.other:s.root;
const observations=new WeakMap<BuckshotObservation,Shell[][]>(),posteriorCache=new Map<string,Shell[][]>();
/** Reconstruct only public initial counts, public polarity changes and publicly ejected/fired shells. */
export function buckshotConsistentWorlds(o:BuckshotObservation):Shell[][]|null {
 if(!o.announced)return null;const memo=observations.get(o);if(memo)return memo;
 const events=o.history.filter(h=>h.reload===o.load).map(h=>({flip:h.item==='INVERTER'||h.item==='ADRENALINE'&&h.summary.includes('使用逆转器；'),shell:h.shell})),key=JSON.stringify([o.announced,o.cursor,o.remaining,events,o.ownReceipts.map(r=>[r.index,r.shell])]),old=posteriorCache.get(key);if(old){observations.set(o,old);return old;}
 const size=o.announced.live+o.announced.blank,worlds:Shell[][]=[];if(!Number.isInteger(size)||size<2||size>8)throw Error('Invalid public shell-count announcement.');
 for(let bits=0;bits<2**size;bits++){const row=Array.from({length:size},(_,i):Shell=>bits&(1<<i)?'LIVE':'BLANK');if(row.filter(s=>s==='LIVE').length!==o.announced.live)continue;let cursor=0,valid=true;for(const event of events){if(event.flip){if(cursor>=size){valid=false;break;}row[cursor]=row[cursor]==='LIVE'?'BLANK':'LIVE';}if(event.shell){if(row[cursor]!==event.shell){valid=false;break;}cursor++;}}
  if(valid&&cursor===o.cursor&&size-cursor===o.remaining&&o.ownReceipts.every(r=>row[r.index]===r.shell))worlds.push(row.slice(cursor));
 }
 if(!worlds.length)throw Error('No shell ordering satisfies public polarity history and owned receipts.');if(posteriorCache.size>128)posteriorCache.clear();posteriorCache.set(key,worlds);observations.set(o,worlds);return worlds;
}
const effectLegal=(s:BuckshotWorld,id:string,item:BuckshotItem)=>item==='SAW'?!s.saw:item==='CUFFS'?!s.cuffed&&!s.locked[id]:item==='CIGARETTE'?s.hp[id]!<4:item==='PHONE'?s.cursor+1<s.shells.length:true;
const actions=(s:BuckshotWorld,id:string):BuckshotAction[]=>{
 if(s.done||s.turn!==id)return [];
 const rows:BuckshotAction[]=[{kind:'FIRE',target:'SELF'},{kind:'FIRE',target:'OPPONENT'}];
 for(const item of new Set(s.items[id]))if(item==='ADRENALINE'){
  for(const steal of new Set(s.items[other(s,id)]))if(steal!=='ADRENALINE'&&effectLegal(s,id,steal))rows.push({kind:'USE',item,steal});
 }else if(effectLegal(s,id,item))rows.push({kind:'USE',item});
 return rows;
};
function pass(s:BuckshotWorld,id:string){const next=other(s,id);if(s.cuffed===next){s.cuffed=null;s.turn=id;}else{s.turn=next;s.locked[next]=false;}}
/** Sample only unobserved positions. Stale counts after public inversion are not treated as a secret oracle. */
export const buckshotIsmctsAdapter:IsmctsAdapter<BuckshotObservation,BuckshotWorld,BuckshotAction>={
 determinize(o,rng){
  const fixed=new Map(o.ownReceipts.map(r=>[r.index-o.cursor,r.shell])),n=o.remaining;
  const possible=buckshotConsistentWorlds(o);let shells:Shell[];
  if(possible)shells=[...possible[Math.floor(rng()*possible.length)]!];
  else{const knownLive=[...fixed.values()].filter(v=>v==='LIVE').length,knownBlank=fixed.size-knownLive;
   const live=o.uncalibrated?knownLive+Math.floor(rng()*(Math.max(0,n-knownLive-knownBlank)+1)):Math.max(knownLive,Math.min(n-knownBlank,o.live));
   const unknown=shuffle([...Array< Shell>(Math.max(0,live-knownLive)).fill('LIVE'),...Array<Shell>(Math.max(0,n-live-knownBlank)).fill('BLANK')],rng);
   shells=Array.from({length:n},(_,i)=>fixed.get(i)??unknown.pop()??'BLANK');}
  return {root:o.actorId,other:o.opponentId,turn:o.actorId,hp:{...o.hp},initial:{...o.hp},items:{[o.actorId]:[...o.ownItems],[o.opponentId]:[...o.opponentItems]},shells,cursor:0,saw:o.saw,cuffed:o.cuffedId,locked:{[o.actorId]:o.cuffLocked,[o.opponentId]:false},known:{[o.actorId]:Object.fromEntries(fixed),[o.opponentId]:{}},done:false};
 },
 currentActor:s=>s.turn,getLegalActions:actions,
 step(state,a,rng){
  const s: BuckshotWorld={...state,hp:{...state.hp},items:{[state.root]:[...state.items[state.root]!],[state.other]:[...state.items[state.other]!] },shells:[...state.shells],locked:{...state.locked},known:{[state.root]:{...state.known[state.root]},[state.other]:{...state.known[state.other]}}};
  const id=s.turn,foe=other(s,id),shell=s.shells[s.cursor]!;
  if(a.kind==='FIRE'){
   if(shell==='LIVE')s.hp[a.target==='SELF'?id:foe]!-=s.saw?2:1;
   s.saw=false;s.cursor++;if(!(a.target==='SELF'&&shell==='BLANK'))pass(s,id);
  }else{
   s.items[id]!.splice(s.items[id]!.indexOf(a.item),1);const item=a.item==='ADRENALINE'?a.steal!:a.item;
   if(a.item==='ADRENALINE')s.items[foe]!.splice(s.items[foe]!.indexOf(item),1);
   if(item==='MAGNIFIER')s.known[id]![s.cursor]=shell;
   else if(item==='PHONE'){const index=s.cursor+1+Math.floor(rng()*(s.shells.length-s.cursor-1));s.known[id]![index]=s.shells[index]!;}
   else if(item==='SAW')s.saw=true;
   else if(item==='CUFFS'){s.cuffed=foe;s.locked[id]=true;}
   else if(item==='BEER'){s.cursor++;s.saw=false;}
   else if(item==='CIGARETTE')s.hp[id]=Math.min(4,s.hp[id]!+1);
   else if(item==='INVERTER'){s.shells[s.cursor]=shell==='LIVE'?'BLANK':'LIVE';for(const receipts of Object.values(s.known))delete receipts[s.cursor];}
   else if(item==='MEDICINE')s.hp[id]=rng()<.5?Math.min(4,s.hp[id]!+2):s.hp[id]!-1;
  }
  s.done=Object.values(s.hp).some(v=>v<=0)||s.cursor>=s.shells.length;
  return s;
 },
 evaluate(s,id){const foe=other(s,id);if(s.hp[id]!<=0)return 0;if(s.hp[foe]!<=0)return 1;
  const ready=s.items[id]!.reduce((v,i)=>v+(['SAW','CUFFS','CIGARETTE','ADRENALINE'].includes(i)?.025:.008),0)-s.items[foe]!.length*.012;
  const known=s.known[id]?.[s.cursor],initiative=s.turn===id?(known==='LIVE'?.10:known==='BLANK'?.07:.015):-.025;
  return Math.max(.02,Math.min(.98,.5+(s.hp[id]!-s.hp[foe]!)*.105+ready+initiative));
 },
 opponentPolicy(s,legal,rng,root,profile){const id=s.turn,k=s.known[id]?.[s.cursor],p=readProfileMetrics(profile),rank=(a:BuckshotAction)=>a.kind==='FIRE'?(a.target==='SELF'?(k==='BLANK'?90:k==='LIVE'?-90:-15):(k==='LIVE'?80:10+p.aggressionRate*2)):a.item==='CIGARETTE'?75:a.item==='SAW'&&k==='LIVE'?95:a.item==='CUFFS'?65:a.item==='MAGNIFIER'&&!k?70:a.item==='ADRENALINE'?50:a.item==='BEER'&&k==='LIVE'?35:a.item==='INVERTER'&&k==='BLANK'?60:0;
  return [...legal].sort((a,b)=>rank(b)-rank(a))[rng()<.06&&id!==root?Math.min(1,legal.length-1):0]!;},
 actionKey:a=>a.kind==='FIRE'?`F:${a.target}`:`U:${a.item}:${a.steal??''}`,
 actionTags:a=>a.kind==='FIRE'?[a.target==='SELF'?'defense':'offense']:['control'],
 informationKey:(s,root)=>JSON.stringify([s.turn,s.hp,s.items,s.cursor,s.saw,s.cuffed,s.known[root]]),
 isTerminal:s=>s.done,worldKey:s=>JSON.stringify([s.shells,s.hp,s.items,s.known])
};
