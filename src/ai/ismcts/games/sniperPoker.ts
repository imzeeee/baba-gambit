import type {SniperObservation,SniperAction,SniperTarget,SniperBest} from '../../../minigames/sniperPoker/engine';
import {evaluateSniperHand as rawEvaluateSniperHand,compareSniperHands} from '../../../minigames/sniperPoker/evaluation';
import {shuffle} from '../../../utils/rng';
import {readProfileMetrics} from '../../kernel/profiler';
import type {IsmctsAdapter} from '../types';
export type SniperSearchAction=SniperAction|{kind:'SNIPE';target:SniperTarget};
export interface SniperWorld {root:string;other:string;turn:string;stage:'BETTING'|'SNIPE';street:1|2;holes:Record<string,number[]>;board:number[];chips:Record<string,number>;initial:Record<string,number>;paid:Record<string,number>;bet:number;pot:number;raises:number;checks:number;targets:Record<string,SniperTarget>;done:boolean;winner:string|null;best:Record<string,SniperBest>}
const deck40=()=>Array.from({length:10},(_,i)=>Array<number>(4).fill(i+1)).flat(),other=(s:SniperWorld,id:string)=>id===s.root?s.other:s.root;
const limit=(s:SniperWorld,id:string)=>{const foe=other(s,id),call=Math.max(0,s.bet-(s.paid[id]??0));return {call,raise:Math.max(0,Math.min(5,s.chips[id]!-call,s.chips[foe]!+(s.paid[foe]??0)-s.bet))};};
const bestCache=new Map<string,SniperBest>();
function evaluateSniperHand(values:readonly number[]):SniperBest {
 const key=[...values].sort((a,b)=>a-b).join(','),prior=bestCache.get(key);if(prior)return prior;
 const best=rawEvaluateSniperHand(values);if(bestCache.size>=20000)bestCache.clear();bestCache.set(key,best);return best;
}
const targetCache=new Map<string,SniperTarget[]>();
/** Enumerate the actor's legal unseen multiset, never the sampled rival hole values. */
function targetList(own:number[],board:number[]):SniperTarget[]{const key=`${[...own].sort().join(',')}/${board.join(',')}`,cached=targetCache.get(key);if(cached)return cached;
 const pool=deck40();for(const n of [...own,...board]){const at=pool.indexOf(n);if(at>=0)pool.splice(at,1);}const counts=new Map<string,{target:SniperTarget;weight:number}>(),self=evaluateSniperHand([...own,...board]);
 for(let a=1;a<=10;a++)for(let b=a;b<=10;b++){const n=pool.filter(c=>c===a).length,m=pool.filter(c=>c===b).length,weight=a===b?n*(n-1)/2:n*m;if(!weight)continue;const best=evaluateSniperHand([a,b,...board]),id=`${best.kind}:${best.main}`;if(best.kind===self.kind&&best.main===self.main)continue;const old=counts.get(id);if(old)old.weight+=weight;else counts.set(id,{target:{kind:best.kind,main:best.main},weight});}
 const rows=[...counts.values()].sort((a,b)=>b.weight-a.weight||a.target.main-b.target.main).slice(0,8).map(r=>r.target);rows.push({kind:'HIGH',main:1});if(targetCache.size>120)targetCache.clear();targetCache.set(key,rows);return rows;
}
function legal(s:SniperWorld,id:string):SniperSearchAction[]{if(s.done||s.turn!==id)return [];if(s.stage==='SNIPE')return targetList(s.holes[id]!,s.board).map(target=>({kind:'SNIPE',target}));
 const l=limit(s,id),rows:SniperSearchAction[]=[{kind:'FOLD'},{kind:l.call?'CALL':'CHECK'}];if(s.raises<4)for(let amount=1;amount<=l.raise;amount++)rows.push({kind:'RAISE',amount});return rows;
}
function payout(s:SniperWorld,winner:string|null){s.winner=winner;if(winner)s.chips[winner]!+=s.pot;else for(const id of [s.root,s.other])s.chips[id]!+=s.pot/2;s.pot=0;s.done=true;}
function nextStreet(s:SniperWorld){s.checks=0;s.raises=0;s.bet=0;s.paid={[s.root]:0,[s.other]:0};if(s.street===1)s.street=2;else s.stage='SNIPE';s.turn=s.root;}
export const sniperIsmctsAdapter:IsmctsAdapter<SniperObservation,SniperWorld,SniperSearchAction>={
 determinize(o,rng){const pool=deck40();for(const n of [...o.ownCards,...o.publicCards,...(o.peek?[o.peek.value]:[])]){const at=pool.indexOf(n);if(at>=0)pool.splice(at,1);}const unknown=shuffle(pool,rng),opponent=o.peek?Array.from({length:2},(_,i)=>i===o.peek!.index?o.peek!.value:unknown.pop()!):[unknown.pop()!,unknown.pop()!],board=[...o.publicCards];while(board.length<4)board.push(unknown.pop()!);
  const own=o.actorId,foe=o.opponentId,call=o.limits.toCall,paid:Record<string,number>={[own]:0,[foe]:call};
  // Public action history reconstructs contributions and check count in this street.
  let bet=0,checks=0;for(const a of o.actions.filter(a=>a.street===o.street)){if(a.kind==='RAISE'){bet+=a.amount;paid[a.actorId]=bet;checks=0;}else if(a.kind==='CALL')paid[a.actorId]=bet;else if(a.kind==='CHECK')checks++;}
  if(bet===0&&call>0){bet=call;paid[foe]=call;}else if(bet>0){paid[own]=bet-call;}
  const holes={[own]:[...o.ownCards],[foe]:opponent},best=Object.fromEntries([own,foe].map(id=>[id,evaluateSniperHand([...holes[id]!,...board])]));
  return {root:own,other:foe,turn:own,stage:o.status==='BETTING'?'BETTING':'SNIPE',street:o.street,holes,board,chips:{...o.chips},initial:{...o.chips},paid,bet,pot:o.pot,raises:o.raises,checks,targets:{},done:false,winner:null,best};
 },currentActor:s=>s.turn,getLegalActions:legal,
 step(state,a){const s:SniperWorld={...state,chips:{...state.chips},paid:{...state.paid},targets:{...state.targets}},id=s.turn,foe=other(s,id);
  if(a.kind==='SNIPE'){s.targets[id]=a.target;if(s.targets[foe]){const hit=[id,foe].filter(actor=>Object.values(s.targets).some(t=>t.kind===s.best[actor]!.kind&&t.main===s.best[actor]!.main)),alive=[id,foe].filter(x=>!hit.includes(x));if(alive.length===1)payout(s,alive[0]!);else if(!alive.length)payout(s,null);else{const cmp=compareSniperHands(s.best[id]!,s.best[foe]!);payout(s,cmp===0?null:cmp>0?id:foe);}}else s.turn=foe;}
  else if(a.kind==='FOLD')payout(s,foe);
  else if(a.kind==='RAISE'){s.bet+=a.amount;const cost=s.bet-(s.paid[id]??0);s.paid[id]=s.bet;s.chips[id]!-=cost;s.pot+=cost;s.raises++;s.checks=0;s.turn=foe;}
  else if(a.kind==='CALL'){const cost=limit(s,id).call;s.paid[id]=s.bet;s.chips[id]!-=cost;s.pot+=cost;nextStreet(s);}
  else{ s.checks++;if(s.checks>=2)nextStreet(s);else s.turn=foe;}
  return s;
 },evaluate(s,id){const foe=other(s,id),gain=s.chips[id]!-s.initial[id]!;if(s.done)return Math.max(0,Math.min(1,.5+gain/Math.max(2,s.initial[id]!+s.initial[foe]!)*.8));
  const cmp=compareSniperHands(s.best[id]!,s.best[foe]!),equity=cmp>0?.8:cmp===0?.5:.2;
  return Math.max(.01,Math.min(.99,.5+(gain+s.pot*equity)/Math.max(4,s.initial[id]!+s.initial[foe]!)*.5+(equity-.5)*.18));
 },opponentPolicy(s,actions,rng,_root,profile){const id=s.turn,p=readProfileMetrics(profile);
  if(s.stage==='SNIPE')return actions[rng()<.85?0:Math.floor(rng()*actions.length)]!;
  // Before the second street the two future board cards are inaccessible even in fast simulations.
  const own=s.holes[id]!,strength=s.street===1?Math.max(...own)/12+Number(own[0]===own[1])*.24:Math.min(.96,.2+['HIGH','PAIR','TWO_PAIR','TRIPS','STRAIGHT','FULL_HOUSE','QUADS'].indexOf(s.best[id]!.kind)*.12),l=limit(s,id);
  if(l.call&&strength+(p.bluffRate-.5)*.2<l.call/(s.pot+l.call+1)+.15)return actions.find(a=>a.kind==='FOLD')!;
  const raises=actions.filter(a=>a.kind==='RAISE');if(raises.length&&(strength>.7||rng()<.08+(p.conservatismRate-.5)*.15))return raises[Math.floor(rng()*raises.length)]!;
  return actions.find(a=>a.kind==='CALL'||a.kind==='CHECK')??actions[0]!;
 },informationKey:(s,root)=>JSON.stringify([s.turn,s.stage,s.street,s.board.slice(0,s.street===1?2:4),s.holes[root],s.chips,s.paid,s.bet,s.pot,s.targets[root]]),actionKey:a=>a.kind==='SNIPE'?`S:${a.target.kind}:${a.target.main}`:a.kind==='RAISE'?`R:${a.amount}`:a.kind,actionTags:a=>[a.kind==='SNIPE'||a.kind==='CALL'?'callBluff':a.kind==='RAISE'?'offense':'defense'],isTerminal:s=>s.done,worldKey:s=>JSON.stringify([s.holes,s.board])
};
