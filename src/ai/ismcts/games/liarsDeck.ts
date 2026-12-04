import type {LiarObservation,LiarAction,LiarCard,LiarRank} from '../../../minigames/liarsDeck/engine';
import type {IsmctsAdapter} from '../types';
import {shuffle} from '../../../utils/rng';
import {readProfileMetrics} from '../../kernel/profiler';
export interface LiarWorld {root:string;turn:string;table:LiarRank;ids:string[];hands:Record<string,LiarCard[]>;pile:{actorId:string;cards:LiarCard[]}|null;pulls:Record<string,number>;bullets:Record<string,number>;scores:Record<string,number>;initial:Record<string,number>;dead:string[];done:boolean;peek:boolean|null}
const truth=(c:LiarCard,table:LiarRank)=>c.rank===table||c.rank==='Joker';
const holdings=(s:LiarWorld)=>s.ids.filter(id=>!s.dead.includes(id)&&s.hands[id]!.length);
const compulsory=(s:LiarWorld)=>!!s.pile&&s.pile.actorId!==s.turn&&holdings(s).length<=1;
function legal(s:LiarWorld,id:string):LiarAction[]{if(s.done||id!==s.turn)return [];const rows:LiarAction[]=s.pile&&s.pile.actorId!==id?[{kind:'CHALLENGE'}]:[];if(compulsory(s))return rows;
 const hand=s.hands[id]!;for(let mask=1;mask<1<<hand.length;mask++){const cards=hand.filter((_,i)=>mask&(1<<i));if(cards.length<=3&&(!cards.some(c=>c.devil)||cards.length===1))rows.push({kind:'PLAY',cardIds:cards.map(c=>c.id)});}return rows;}
export const liarIsmctsAdapter:IsmctsAdapter<LiarObservation,LiarWorld,LiarAction>={
 determinize(o,rng){
  const deck:LiarCard[]=(['K','Q','A'] as const).flatMap(rank=>Array.from({length:6},(_,i)=>({id:`${o.round}:${rank}:${i}`,rank,devil:false})));deck.push(...Array.from({length:2},(_,i)=>({id:`${o.round}:Joker:${i}`,rank:'Joker' as const,devil:false})));
  const ownPlayed=(o as LiarObservation&{ownPlayed?:LiarCard[]}).ownPlayed??[];
  for(const c of [...o.ownHand,...ownPlayed]){const at=deck.findIndex(d=>d.id===c.id);if(at>=0)deck.splice(at,1);}
  const ownDevil=[...o.ownHand,...ownPlayed].some(c=>c.devil);if(!ownDevil){const candidates=deck.filter(c=>c.rank===o.tableRank);if(candidates.length)candidates[Math.floor(rng()*candidates.length)]!.devil=true;}
  let pool=shuffle(deck,rng);const n=o.lastPlay?.count??0;
  // Public multi-card piles cannot contain the single-play-only Devil. Combine
  // that rule with the purchased truth-bit before allocating unknown hands.
  const ownPile=o.lastPlay?.actorId===o.actorId&&ownPlayed.length>=n?ownPlayed.slice(-n):null;
  if(n&&!ownPile){const eligible=pool.filter(c=>(n===1||!c.devil)&&(!o.peek||o.peek.hasFake||truth(c,o.tableRank))),selected=eligible.slice(0,n);if(selected.length!==n)throw Error('No legal sealed pile satisfies this observation.');if(o.peek?.hasFake&&selected.every(c=>truth(c,o.tableRank))){const fake=eligible.find(c=>!truth(c,o.tableRank));if(!fake)throw Error('No fake card satisfies the purchased pile receipt.');selected[0]=fake;}const chosen=new Set(selected.map(c=>c.id));pool=[...selected,...pool.filter(c=>!chosen.has(c.id))];}
  const pile=o.lastPlay?{actorId:o.lastPlay.actorId,cards:ownPile??pool.splice(0,n)}:null,hands:Record<string,LiarCard[]>={};
  for(const actor of o.actors)hands[actor.id]=actor.id===o.actorId?o.ownHand.map(c=>({...c})):pool.splice(0,actor.cards);
  // When every card was dealt, covered multi-card plays cannot conceal Devil.
  // Residual unknown cards may contain it only if an undealt slot or an earlier
  // unknown single-card play exists. Project otherwise into a legal held slot.
  const undealt=20-o.actors.filter(p=>p.active).length*Math.floor(20/o.actors.length),singlePast=o.plays.some(p=>p.round===o.round&&p.serial!==o.lastPlay?.serial&&p.count===1&&(p.actorId!==o.actorId||!o.ownPlayed));
  const stranded=pool.findIndex(c=>c.devil);if(!ownDevil&&undealt===0&&!singlePast&&stranded>=0){const slots=Object.entries(hands).filter(([id])=>id!==o.actorId).flatMap(([,cards])=>cards.map((_,index)=>({cards,index})));if(pile&&pile.actorId!==o.actorId&&pile.cards.length===1&&o.peek?.hasFake!==true)slots.push({cards:pile.cards,index:0});if(!slots.length)throw Error('Devil has no legal held or single-play position.');const slot=slots[Math.floor(rng()*slots.length)]!;[slot.cards[slot.index],pool[stranded]]=[pool[stranded]!,slot.cards[slot.index]!];}
  const ids=o.actors.filter(p=>p.active).map(p=>p.id),pulls=Object.fromEntries(o.actors.map(p=>[p.id,p.pulls])),scores=Object.fromEntries(o.actors.map(p=>[p.id,p.score]));
  return {root:o.actorId,turn:o.actorId,table:o.tableRank,ids,hands,pile,pulls,bullets:Object.fromEntries(ids.map(id=>[id,pulls[id]!+Math.floor(rng()*(6-pulls[id]!))])),scores,initial:{...scores},dead:[],done:false,peek:o.peek?.hasFake??null};
 },currentActor:s=>s.turn,getLegalActions:legal,
 step(state,a){const s:LiarWorld={...state,hands:Object.fromEntries(Object.entries(state.hands).map(([id,c])=>[id,[...c]])),pulls:{...state.pulls},scores:{...state.scores},dead:[...state.dead]},id=s.turn;
  if(a.kind==='CHALLENGE'){
   const pile=s.pile!,truePile=pile.cards.every(c=>truth(c,s.table)),devil=pile.cards.length===1&&pile.cards[0]!.devil;
   const targets=devil?holdings(s).filter(n=>n!==pile.actorId):[truePile?id:pile.actorId];
   for(const target of targets){if(s.pulls[target]===s.bullets[target])s.dead.push(target);s.pulls[target]!++;}
   s.scores[devil||truePile?pile.actorId:id]!++;s.done=true;
  }else{const cards=s.hands[id]!.filter(c=>a.cardIds.includes(c.id));s.hands[id]=s.hands[id]!.filter(c=>!a.cardIds.includes(c.id));s.pile={actorId:id,cards};s.peek=null;
   const index=s.ids.indexOf(id);for(let d=1;d<=s.ids.length;d++){const n=s.ids[(index+d)%s.ids.length]!;if(n!==id&&s.hands[n]!.length){s.turn=n;break;}}
   if(s.turn===id)s.turn=s.ids.find(n=>n!==id)??id;
  }return s;
 },
 evaluate(s,id){if(s.dead.includes(id))return 0;const rivalDeaths=s.dead.length/(s.ids.length-1),score=s.scores[id]!-s.initial[id]!,risk=1/(6-s.pulls[id]!);
  return Math.max(.01,Math.min(.99,.5+score*.2+rivalDeaths*.25+(5-s.hands[id]!.length)*.018-(s.done?0:risk*.04)));},
 opponentPolicy(s,actions,rng,root,profile){const p=readProfileMetrics(profile),id=s.turn,challenge=actions.find(a=>a.kind==='CHALLENGE'),pile=s.pile;
  const ownTrue=s.hands[id]!.filter(c=>truth(c,s.table)).length,prior=.18+(pile?.cards.length??0)*.10+ownTrue*.03+(pile?.actorId===root?(p.bluffRate-.5)*.5:0),risk=1/(6-s.pulls[id]!);
  if(challenge&&(compulsory(s)||rng()<prior-risk*.15))return challenge;
  const plays=actions.filter((a):a is Extract<LiarAction,{kind:'PLAY'}>=>a.kind==='PLAY');if(!plays.length)return challenge!;
  const ranked=plays.map(a=>({a,v:a.cardIds.length*2+a.cardIds.reduce((v,key)=>{const c=s.hands[id]!.find(c=>c.id===key)!;return v+(c.devil?3:truth(c,s.table)?1:-1.5);},0)+rng()*2})).sort((a,b)=>b.v-a.v);return ranked[0]!.a;
 },actionKey:a=>a.kind==='CHALLENGE'?'CHALLENGE':`P:${a.cardIds.join(',')}`,actionTags:a=>a.kind==='CHALLENGE'?['callBluff']:['bluff','offense'],isTerminal:s=>s.done,
 informationKey:(s,root)=>JSON.stringify([s.turn,s.hands[root],s.ids.map(id=>s.hands[id]!.length),s.pile?.actorId,s.pile?.cards.length,s.pulls,s.scores,s.dead]),worldKey:s=>JSON.stringify([s.hands,s.pile,s.bullets])
};
