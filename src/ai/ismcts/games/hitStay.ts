import type {HitObservation,HitDecision,HitStatus} from '../../../minigames/hitStay/engine';
import {numberHit} from '../../../minigames/hitStay/money';
import {shuffle} from '../../../utils/rng';
import {readProfileMetrics} from '../../kernel/profiler';
import type {IsmctsAdapter} from '../types';
export interface HitWorld {root:string;turn:string;ids:string[];stage:HitStatus;limit:number;hands:Record<string,number[]>;shown:Record<string,number[]>;chips:Record<string,number>;initial:Record<string,number>;deck:number[];folded:string[];stayed:string[];pending:string[];paid:Record<string,number>;bet:number;pot:number;raises:number;done:boolean;winner:string[]}
// The public 35-card multiset is immutable; every sampled/estimated pool owns its copy.
const HIT_DECK=[...Array<number>(7).fill(-1),...Array.from({length:7},(_,i)=>Array<number>(7-i).fill(i+1)).flat()];
const NEUTRAL_POLICY={bluffRate:.5,conservatismRate:.5};
const total=(cards:number[])=>cards.reduce((a,b)=>a+b,0),live=(s:HitWorld)=>s.ids.filter(id=>!s.folded.includes(id));
const next=(s:HitWorld,id:string,allowed:string[])=>{const index=s.ids.indexOf(id);for(let d=1;d<=s.ids.length;d++){const x=s.ids[(index+d)%s.ids.length]!;if(allowed.includes(x))return x;}return id;};
const limits=(s:HitWorld,id:string)=>({call:Math.max(0,s.bet-(s.paid[id]??0)),raise:Math.max(0,Math.min(...live(s).map(x=>s.chips[x]!+(s.paid[x]??0)))-s.bet)});
function settle(s:HitWorld){const ids=live(s),safe=ids.filter(id=>total(s.hands[id]!)<=s.limit);let winners:string[];
 if(ids.length===1||!safe.length)winners=ids;else{const best=Math.max(...safe.map(id=>total(s.hands[id]!))),near=safe.filter(id=>total(s.hands[id]!)===best),count=Math.max(...near.map(id=>s.hands[id]!.length));winners=near.filter(id=>s.hands[id]!.length===count);}
 for(const id of winners)s.chips[id]!+=s.pot/winners.length;s.winner=winners;s.pot=0;s.done=true;
}
function betting(s:HitWorld,stage:'BETTING_1'|'BETTING_2'){s.stage=stage;s.pending=live(s);s.turn=s.pending[0]!;s.paid=Object.fromEntries(s.ids.map(id=>[id,0]));s.bet=0;s.raises=0;}
const legal=(s:HitWorld,id:string):HitDecision[]=>{if(s.done||id!==s.turn)return [];
 if(s.stage==='REVEAL')return [0,1,2].map(index=>({kind:'REVEAL',index}));
 if(s.stage==='DRAWING')return s.deck.length?[{kind:'HIT'},{kind:'STAY'}]:[{kind:'STAY'}];
 const l=limits(s,id),rows:HitDecision[]=[{kind:'FOLD'},{kind:l.call>1e-8?'CALL':'CHECK'}];
 if(s.raises<2&&l.raise>1e-8){for(const amount of [...new Set([1,3,Math.min(30,Math.floor(l.raise))])])if(amount>=1&&amount<=l.raise)rows.push({kind:'RAISE',amount});rows.push({kind:'RAISE',amount:'MAX'});}return rows;
};
export const hitIsmctsAdapter:IsmctsAdapter<HitObservation,HitWorld,HitDecision>={
 determinize(o,rng){const pool=[...HIT_DECK];
  const remove=(n:number)=>{const at=pool.indexOf(n);if(at>=0)pool.splice(at,1);};for(const n of o.ownHand)remove(n);for(const[id,cards]of Object.entries(o.shown))if(id!==o.actorId)cards.forEach(remove);
  const unknown=shuffle(pool,rng),hands:Record<string,number[]>={};let hintedTop:number|undefined;
  // A purchased top-card constraint applies before assigning unknown rival cards.
  // Reserving it afterwards can put the last qualifying card into a rival's hand.
  if(o.hint&&o.deckRemaining>0){const eligible=unknown.map((value,index)=>({value,index})).filter(({value})=>o.hint!.band==='NEGATIVE'?value===-1:o.hint!.band==='SMALL'?value>=1&&value<=3:value>=4);if(!eligible.length)throw Error('No unseen card satisfies the purchased top-card interval.');const selected=eligible[Math.floor(rng()*eligible.length)]!;hintedTop=unknown.splice(selected.index,1)[0]!;}
  for(const id of o.participants)hands[id]=id===o.actorId?[...o.ownHand]:[...(o.shown[id]??[]),...unknown.splice(0,o.shown[id]?.length?2:3)];
  const deck=hintedTop===undefined?unknown.slice(0,o.deckRemaining):[hintedTop,...unknown.slice(0,o.deckRemaining-1)];
  const chips=Object.fromEntries(Object.entries(o.chips).map(([id,n])=>[id,numberHit(n)]));
  // Both arrays are public bookkeeping; old observations safely reconstruct a starting window.
  const meta=o as HitObservation&{pending?:string[];contributions?:Record<string,string>;currentBet?:string};
  const paid=meta.contributions?Object.fromEntries(Object.entries(meta.contributions).map(([id,v])=>[id,numberHit(v)])):Object.fromEntries(o.participants.map(id=>[id,id===o.actorId?0:numberHit(o.limits.toCall)]));
  return {root:o.actorId,turn:o.actorId,ids:[...o.participants],stage:o.status,limit:o.limit,hands,shown:Object.fromEntries(Object.entries(o.shown).map(([id,v])=>[id,[...v]])),chips,initial:{...chips},deck,folded:[...o.folded],stayed:[...o.stayed],pending:[...(meta.pending??o.participants.filter(id=>!o.folded.includes(id)))],paid,bet:meta.currentBet?numberHit(meta.currentBet):numberHit(o.limits.toCall),pot:numberHit(o.pot),raises:o.raises,done:false,winner:[]};
 },currentActor:s=>s.turn,getLegalActions:legal,
 step(state,a){const s:HitWorld={...state,hands:{...state.hands},shown:{...state.shown},chips:{...state.chips},deck:[...state.deck],paid:{...state.paid},pending:[...state.pending],folded:[...state.folded],stayed:[...state.stayed]},id=s.turn;
  if(a.kind==='REVEAL'){s.shown[id]=[s.hands[id]![a.index]!];s.pending=s.pending.filter(x=>x!==id);if(!s.pending.length)betting(s,'BETTING_1');else s.turn=next(s,id,s.pending);}
  else if(a.kind==='HIT'||a.kind==='STAY'){
   if(a.kind==='HIT'){const card=s.deck.shift()!;s.hands[id]=[...s.hands[id]!,card];s.shown[id]=[...s.shown[id]!,card];}else s.stayed.push(id);
   const available=live(s).filter(x=>!s.stayed.includes(x));if(!s.deck.length||!available.length)betting(s,'BETTING_2');else s.turn=next(s,id,available);
  }else{
   if(a.kind==='FOLD')s.folded.push(id);
   else if(a.kind==='RAISE'){const l=limits(s,id),increment=a.amount==='MAX'?l.raise:a.amount;s.bet+=increment;const cost=s.bet-(s.paid[id]??0);s.paid[id]=s.bet;s.chips[id]!-=cost;s.pot+=cost;s.raises++;s.pending=live(s).filter(x=>x!==id);}
   else if(a.kind==='CALL'){const cost=limits(s,id).call;s.chips[id]!-=cost;s.pot+=cost;s.paid[id]=s.bet;}
   if(a.kind!=='RAISE')s.pending=s.pending.filter(x=>x!==id);
   if(live(s).length<=1)settle(s);else if(!s.pending.length){if(s.stage==='BETTING_2')settle(s);else{s.stage='DRAWING';s.stayed=[];s.turn=live(s)[0]!;}}else s.turn=next(s,id,s.pending);
  }return s;
 },
 evaluate(s,id){const wealth=s.chips[id]!-s.initial[id]!,pot=s.pot,ids=live(s);if(s.done)return Math.max(0,Math.min(1,.5+wealth/(s.initial[id]!+10)*.5));if(s.folded.includes(id))return .4;
  const own=total(s.hands[id]!),safe=own<=s.limit,estimate=safe?.3+.6*Math.max(0,1-(s.limit-own)/Math.max(1,s.limit)):.04;
  return Math.max(0,Math.min(1,.5+(wealth+pot*estimate/Math.max(1,ids.length-1))/(s.initial[id]!+10)*.3+(estimate-.5)*.25));},
 opponentPolicy(s,actions,rng,root,profile){const id=s.turn,cards=s.hands[id]!,n=total(cards),p=profile?readProfileMetrics(profile):NEUTRAL_POLICY;
  if(s.stage==='REVEAL')return actions.reduce((a,b)=>a.kind==='REVEAL'&&b.kind==='REVEAL'&&cards[b.index]!>cards[a.index]!?b:a);
  if(s.stage==='DRAWING'){// Only the public unseen multiset, never the sampled next card, informs a HIT.
   const unseen=[...HIT_DECK];for(const v of [...cards,...Object.entries(s.shown).filter(([who])=>who!==id).flatMap(([,c])=>c)]){const at=unseen.indexOf(v);if(at>=0)unseen.splice(at,1);}
   const useful=unseen.filter(v=>n+v<=s.limit).length/Math.max(1,unseen.length),negative=unseen.filter(v=>v===-1).length/Math.max(1,unseen.length);
   const hit=n>s.limit?negative>.20:n<s.limit&&(useful>.64||n<s.limit-4);
   return actions.find(a=>a.kind===(hit?'HIT':'STAY'))??actions[actions.length-1]!;
  }
  const l=limits(s,id),strength=n<=s.limit?Math.max(.1,1-(s.limit-n)/Math.max(1,s.limit)):.06,fold=actions.find(a=>a.kind==='FOLD');
  if(l.call&&strength+(id!==root?(p.bluffRate-.5)*.15:0)<l.call/(s.pot+1)+.13)return fold!;
  const raise=actions.filter(a=>a.kind==='RAISE');if(raise.length&&(strength>.78||rng()<.08+(p.conservatismRate-.5)*.15))return raise[Math.floor(rng()*raise.length)]!;
  return actions.find(a=>a.kind==='CALL'||a.kind==='CHECK')??fold!;
 },informationKey:(s,root)=>JSON.stringify([s.turn,s.stage,s.hands[root],s.shown,s.chips,s.paid,s.bet,s.pot,s.folded,s.stayed]),actionKey:a=>JSON.stringify(a),actionTags:a=>[a.kind==='FOLD'||a.kind==='STAY'||a.kind==='CHECK'?'defense':a.kind==='CALL'?'callBluff':'offense'],isTerminal:s=>s.done,worldKey:s=>JSON.stringify([s.hands,s.deck])
};
