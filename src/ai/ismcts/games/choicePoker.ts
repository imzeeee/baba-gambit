import type {ChoiceObservation,ChoiceAiAction} from '../../../minigames/choicePoker/engine';
import {createChoiceDeck,evaluateChoiceHand,type PokerCard} from '../../../minigames/choicePoker/evaluation';
import {shuffle} from '../../../utils/rng';
import type {IsmctsAdapter} from '../types';
import {rolloutAction} from '../policy';

interface ChoiceWorld {root:string;enemy:string;turn:string;first:string;human:string;phase:ChoiceObservation['status'];hands:Record<string,PokerCard[]>;deck:PokerCard[];swapped:Record<string,number|null>;chips:Record<string,number>;committed:Record<string,number>;pot:number;controller:string|null;done:boolean;difficulty:ChoiceObservation['difficulty']}
const other=(s:ChoiceWorld,id:string)=>id===s.root?s.enemy:s.root;
const key=(a:ChoiceAiAction)=>JSON.stringify(a);
const tags=(a:ChoiceAiAction)=>[a.kind==='RAISE'?'offense':a.kind==='STOP'?'defense':'control'] as const;
const ranks=new Map<string,number>();
function rank(cards:PokerCard[],dir:'HIGH'|'LOW') {const real=cards.filter(c=>c.suit!=='J'),k=dir+cards.map(c=>c.rank).sort((a,b)=>a-b).join(',')+':'+Number(real.every(c=>c.suit===real[0]?.suit)),old=ranks.get(k);if(old!==undefined)return old;const value=evaluateChoiceHand(cards,dir).score;if(ranks.size>32768)ranks.clear();ranks.set(k,value);return value;}
function award(s:ChoiceWorld) {s.controller=s.committed[s.root]===s.committed[s.enemy]?other(s,s.first):s.committed[s.root]!>s.committed[s.enemy]!?s.root:s.enemy;s.turn=s.controller;s.phase='CHOICE';}
/** Independent unknown deck, constrained only by this seat's five cards and its paid peek. */
export const choicePokerIsmcts:IsmctsAdapter<ChoiceObservation,ChoiceWorld,ChoiceAiAction>={
 determinize(o,rng){const known=new Set(o.ownHand.map(c=>c.id));if(o.peek)known.add(o.peek.card.id);const deck=shuffle(createChoiceDeck().filter(c=>!known.has(c.id)),rng),enemy=Array.from({length:5},(_,i)=>o.peek?.index===i?{...o.peek.card}:deck.shift()!);return {root:o.actorId,enemy:o.opponentId,turn:o.turn,first:o.firstId,human:o.humanId??o.firstId,phase:o.status,hands:{[o.actorId]:o.ownHand.map(c=>({...c})),[o.opponentId]:enemy},deck,swapped:{...o.swapped},chips:{...o.chips},committed:{...o.committed},pot:o.pot,controller:o.controllerId,done:false,difficulty:o.difficulty};},
 currentActor:s=>s.turn,
 getLegalActions(s,id){if(s.done||s.turn!==id)return [];if(s.phase==='DRAW')return Array.from({length:32},(_,bits)=>({kind:'DRAW' as const,indices:[0,1,2,3,4].filter(i=>bits&(1<<i))}));if(s.phase==='PRE_BID')return [{kind:'START'}];if(s.phase==='CHOICE')return [{kind:'CHOOSE',direction:'HIGH'},{kind:'CHOOSE',direction:'LOW'}];if(s.phase!=='BIDDING')return [];const min=Math.max(...Object.values(s.committed)),max=s.chips[id]!+s.committed[id]!,totals=[...new Set([min+2,min+5,min+10,max])].filter(n=>n>min&&n<=max);return [{kind:'STOP'},...totals.map(total=>({kind:'RAISE' as const,total}))];},
 step(state,a){const s={...state,hands:{...state.hands},deck:[...state.deck],swapped:{...state.swapped},chips:{...state.chips},committed:{...state.committed}},id=s.turn,foe=other(s,id);
  if(a.kind==='DRAW'){s.hands[id]=s.hands[id]!.map((c,i)=>a.indices.includes(i)?s.deck.shift()!:c);s.swapped[id]=a.indices.length;if(Object.values(s.swapped).every(v=>v!==null)){s.phase='PRE_BID';s.turn=s.human;}else s.turn=foe;}
  if(a.kind==='START'){s.phase='BIDDING';s.turn=s.first;}
  if(a.kind==='RAISE'){const pay=a.total-s.committed[id]!;s.chips[id]!-=pay;s.committed[id]=a.total;s.pot+=pay;s.turn=foe;if(Object.values(s.chips).every(v=>v===0))award(s);}
  if(a.kind==='STOP')award(s);
  if(a.kind==='CHOOSE'){const result=Math.sign((rank(s.hands[id]!,a.direction)-rank(s.hands[foe]!,a.direction))*(a.direction==='LOW'?-1:1));if(result===0){s.chips[id]!+=s.pot/2;s.chips[foe]!+=s.pot/2;}else s.chips[result>0?id:foe]!+=s.pot;s.pot=0;s.done=true;}
  return s;},
 evaluate(s,id){const foe=other(s,id);let own=s.chips[id]!,enemy=s.chips[foe]!;if(!s.done){const controller=s.controller??(s.committed[id]!>s.committed[foe]!?id:foe),high=Math.sign(rank(s.hands[id]!,'HIGH')-rank(s.hands[foe]!,'HIGH')),low=-Math.sign(rank(s.hands[id]!,'LOW')-rank(s.hands[foe]!,'LOW')),value=controller===id?Math.max(high,low):Math.min(high,low);own+=value>0?s.pot:value===0?s.pot/2:0;enemy+=value<0?s.pot:value===0?s.pot/2:0;}return own/Math.max(1,own+enemy);},
 opponentPolicy(s,actions,rng,_root,profile){const id=s.turn,hand=s.hands[id]!;if(s.phase!=='DRAW'&&s.phase!=='CHOICE')return rolloutAction(actions,rng,s.difficulty,tags,profile);const hi=rank(hand,'HIGH'),lo=rank(hand,'LOW');if(s.phase==='CHOICE')return {kind:'CHOOSE',direction:lo<1_500_000?'LOW':'HIGH'};if(s.phase==='DRAW'){const groups=hand.map(c=>hand.filter(d=>d.rank===c.rank).length),indices=hand.map((_,i)=>i).filter(i=>groups[i]===1&&hand[i]!.suit!=='J');return hi>=3*15**5||lo<1_500_000?{kind:'DRAW',indices:[]}:{kind:'DRAW',indices:indices.slice(0,3)};}return rolloutAction(actions,rng,s.difficulty,tags,profile);},
 informationKey:(s,root)=>JSON.stringify([s.turn,s.phase,s.hands[root],s.swapped,s.chips,s.committed,s.pot,s.controller]),actionKey:key,actionTags:tags,isTerminal:s=>s.done,worldKey:s=>s.deck.map(c=>c.id).join(',')+'|'+s.hands[s.enemy]!.map(c=>c.id).join(',')
};
