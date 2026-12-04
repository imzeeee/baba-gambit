import type {PointObservation,PointAction} from '../../../minigames/pointRoulette/engine';
import type {IsmctsAdapter,IsmctsPrng} from '../types';
import {rolloutAction} from '../policy';
type Action=PointAction|{kind:'SWAP';pair:number};
interface World {root:string;ids:string[];turn:string;phase:string;muzzle:number;charge:number;barrels:boolean[];credits:Record<string,number>;known:Record<string,{pair:number;live:number}[]>;difficulty:PointObservation['difficulty']}
const cache=new Map<string,boolean[][]>();const observationWorlds=new WeakMap<PointObservation,boolean[][]>();
/** At most 56 physical worlds. Unknown enemy swaps branch over every adjacent pair. */
export function pointConsistentWorlds(o:PointObservation):boolean[][] {const memo=observationWorlds.get(o);if(memo)return memo;const key=JSON.stringify([o.actorId,o.seatOrder,o.liveTotal,o.history,o.publicChecks,o.ownChecks]),old=cache.get(key);if(old){observationWorlds.set(o,old);return old;}const size=o.seatOrder.length;let rows=Array.from({length:2**size},(_,bits)=>Array.from({length:size},(_,i)=>!!(bits&(1<<i)))).filter(r=>r.filter(Boolean).length===o.liveTotal);
 for(const event of o.history){if(event.kind==='SWAP'){const next=new Map<string,boolean[]>();for(const row of rows)for(const pair of event.actorId===o.actorId&&event.pair!==undefined?[event.pair]:Array.from({length:size},(_,i)=>i)){const r=[...row],j=(pair+1)%size;[r[pair],r[j]]=[r[j]!,r[pair]!];next.set(r.map(Number).join(''),r);}rows=[...next.values()];}
  if((event.kind==='PUBLIC'||event.kind==='PRIVATE')&&event.pair!==undefined&&event.live!==undefined)rows=rows.filter(r=>Number(r[event.pair!])+Number(r[(event.pair!+1)%size])===event.live);
  if(event.kind==='SHOT'&&event.barrel!==undefined)rows=rows.filter(r=>r[event.barrel!]===event.hit);
 }
 const current=[...o.publicChecks,...o.ownChecks].filter(c=>c.epoch===o.epoch);rows=rows.filter(r=>current.every(c=>Number(r[c.pair])+Number(r[(c.pair+1)%size])===c.live));if(!rows.length)throw Error('No barrel world is consistent with the legal observation.');if(cache.size>64)cache.clear();cache.set(key,rows);observationWorlds.set(o,rows);return rows;}
const creditCache=new Map<string,Record<string,number>[]>();const observationCredits=new WeakMap<PointObservation,Record<string,number>[]>();
/** Replay public turn order; only capped anonymous contributions require hidden-AP branches. */
export function pointCreditWorlds(o:PointObservation):Record<string,number>[] {const memo=observationCredits.get(o);if(memo)return memo;
 const key=JSON.stringify([o.actorId,o.seatOrder,o.history,o.ownCredits,o.exhausted,o.status,o.turn,o.peek]),old=creditCache.get(key);if(old){observationCredits.set(o,old);return old;}
 type Branch={credits:Record<string,number>;turn:string;charge:number;phase:string};
 let branches:Branch[]=[{credits:Object.fromEntries(o.seatOrder.map(id=>[id,16])),turn:o.seatOrder[0]!,charge:0,phase:'ACTING'}];
 const advance=(b:Branch)=>{if(Object.values(b.credits).filter(v=>v===0).length>=Math.floor(o.seatOrder.length/2)){b.phase='FIRING';return;}for(let i=1;i<=o.seatOrder.length;i++){const id=o.seatOrder[(o.seatOrder.indexOf(b.turn)+i)%o.seatOrder.length]!;if(b.credits[id]!>0){b.turn=id;b.phase='ACTING';return;}}};
 for(const e of o.history){if(e.kind==='SHOT')continue;const next=new Map<string,Branch>();
  for(const b of branches){if(e.actorId&&b.turn!==e.actorId)continue;if(e.kind==='SWAP'){const n={...b,credits:{...b.credits},charge:0};advance(n);next.set(JSON.stringify([n.turn,n.credits]),n);continue;}
   const costs=e.ownCost!==undefined?[e.ownCost]:e.kind==='PUBLIC'?[1]:e.kind==='PRIVATE'?[2]:e.kind==='ROTATE'?[(e.to-e.from+o.seatOrder.length)%o.seatOrder.length===1?3:4]:[1,2,3].filter(n=>Math.min(6,b.charge+n)===e.charge);
   for(const cost of costs){if(cost>b.credits[b.turn]!)continue;const n={...b,credits:{...b.credits,[b.turn]:b.credits[b.turn]!-cost}};if(e.kind==='CONTRIBUTE')n.charge=e.charge;if(n.charge===6){n.phase='SWAPPING';}else advance(n);next.set(JSON.stringify([n.turn,n.phase,n.credits]),n);}
  }branches=[...next.values()];
 }
 const result=branches.filter(b=>b.credits[o.actorId]===o.ownCredits&&Object.values(b.credits).filter(v=>v===0).length===o.exhausted&&(o.status==='FIRING'||o.status==='FINISHED'||b.turn===o.turn)&&(!o.peek||o.peek.step!==o.serial||b.credits[o.peek.targetId]===o.peek.credits)).map(b=>b.credits);
 if(!result.length)throw Error('No action-point assignment satisfies public turn order and own information.');if(creditCache.size>64)creditCache.clear();creditCache.set(key,result);observationCredits.set(o,result);return result;
}
function sampleCredits(o:PointObservation,rng:IsmctsPrng){const possible=pointCreditWorlds(o);return {...possible[Math.floor(rng()*possible.length)]!};}
const tags=(a:Action)=>[a.kind==='SWAP'?'retaliate':a.kind==='CONTRIBUTE'?'offense':'defense'] as const;
function next(s:World,id:string){if(Object.values(s.credits).filter(v=>v===0).length>=Math.floor(s.ids.length/2)){s.phase='FIRING';return;}for(let n=1;n<=s.ids.length;n++){const candidate=s.ids[(s.ids.indexOf(id)+n)%s.ids.length]!;if(s.credits[candidate]!>0){s.turn=candidate;s.phase='ACTING';return;}}s.phase='FIRING';}
export const pointRouletteIsmcts:IsmctsAdapter<PointObservation,World,Action>={
 determinize(o,rng){const options=pointConsistentWorlds(o);return {root:o.actorId,ids:[...o.seatOrder],turn:o.turn,phase:o.status,muzzle:o.muzzle,charge:o.charge,barrels:[...options[Math.floor(rng()*options.length)]!],credits:sampleCredits(o,rng),known:{[o.actorId]:[...o.publicChecks,...o.ownChecks].filter(c=>c.epoch===o.epoch).map(c=>({pair:c.pair,live:c.live}))},difficulty:o.difficulty};},
 currentActor:s=>s.turn,
 getLegalActions(s,id){if(s.phase==='SWAPPING')return s.ids.map((_,pair)=>({kind:'SWAP',pair}));if(s.phase!=='ACTING'||s.turn!==id)return [];const balance=s.credits[id]!,actions:Action[]=s.ids.map((_,pair)=>({kind:'PUBLIC',pair}));if(balance>=2)actions.push(...s.ids.map((_,pair):Action=>({kind:'PRIVATE',pair})));if(balance>=3)actions.push({kind:'ROTATE',steps:1});if(balance>=4)actions.push({kind:'ROTATE',steps:2});for(let amount=1;amount<=Math.min(3,balance);amount++)actions.push({kind:'CONTRIBUTE',amount});return actions;},
 step(state,a){const s={...state,barrels:[...state.barrels],credits:{...state.credits},known:{...state.known}},id=s.turn,size=s.ids.length;if(a.kind==='SWAP'){const j=(a.pair+1)%size;[s.barrels[a.pair],s.barrels[j]]=[s.barrels[j]!,s.barrels[a.pair]!];s.charge=0;s.known={};next(s,id);return s;}
  const cost=a.kind==='PUBLIC'?1:a.kind==='PRIVATE'?2:a.kind==='ROTATE'?a.steps===1?3:4:a.amount;s.credits[id]!-=cost;if(a.kind==='ROTATE')s.muzzle=(s.muzzle+a.steps)%size;if(a.kind==='PUBLIC'||a.kind==='PRIVATE'){const clue={pair:a.pair,live:Number(s.barrels[a.pair])+Number(s.barrels[(a.pair+1)%size])};for(const who of a.kind==='PUBLIC'?s.ids:[id])s.known[who]=[...(s.known[who]??[]),clue];}if(a.kind==='CONTRIBUTE'){s.charge=Math.min(6,s.charge+a.amount);if(s.charge===6){s.phase='SWAPPING';return s;}}next(s,id);return s;},
 evaluate(s,id){const index=(s.ids.indexOf(id)-s.muzzle+s.ids.length)%s.ids.length,alive=s.barrels[index]?0:1,credit=s.credits[id]!/16;return Math.max(0,Math.min(1,.85*alive+.15*credit));},
 opponentPolicy(s,actions,rng,_root,profile){const clues=s.known[s.turn]??[],index=(s.ids.indexOf(s.turn)-s.muzzle+s.ids.length)%s.ids.length,unsafe=clues.some(c=>c.live===2&&(c.pair===index||(c.pair+1)%s.ids.length===index));const pool=unsafe?actions.filter(a=>a.kind==='ROTATE'||a.kind==='SWAP'):actions;return rolloutAction(pool.length?pool:actions,rng,s.difficulty,tags,profile);},
 informationKey:(s,root)=>JSON.stringify([s.turn,s.phase,s.muzzle,s.charge,s.credits[root],s.known[root]?.map(c=>[c.pair,c.live])]),actionKey:a=>JSON.stringify(a),actionTags:tags,isTerminal:s=>s.phase==='FIRING'||s.phase==='FINISHED',worldKey:s=>s.barrels.map(Number).join('')+'|'+s.ids.map(id=>s.credits[id]).join(',')
};
