import type {CfrGame} from '../solver';
import {A_ACTIONS,doubleFeature,doubleFaceKey,doubleBetKey} from '../../../src/ai/cfr/keys/aFeatures';
import {wagerGame,type WagerDeal,sign} from './aShared';
const value=(band:number,parity:number)=>(parity?[3,5,9]:[2,6,10])[band]!;
const cards=Array.from({length:3},(_,f)=>Array.from({length:3},(_,b)=>[0,1].map(parity=>({f,b,parity,front:value(f,1-parity),back:value(b,parity)})))).flat(2);
type Card=typeof cards[number];
const feature=(a:Card,b:Card)=>doubleFeature(a.f,a.b,b.f,a.parity,1-b.parity);
type FaceState={phase:'deal'}|{phase:'face';a:Card;b:Card}|{phase:'end';value:number};
const faceGame:CfrGame<FaceState>={initial:{phase:'deal'},node(s){
 if(s.phase==='end')return {kind:'terminal',utility:s.value};
 if(s.phase==='deal')return {kind:'chance',outcomes:cards.flatMap(a=>cards.map(b=>({probability:1/(cards.length**2),state:{phase:'face',a,b} as FaceState})))};
 // Enemy backs are integrated over a common prior. Only fronts and one's own card form this infoset.
 return {kind:'decision',player:0,infoSet:doubleFaceKey(feature(s.a,s.b)),actions:[{id:'FRONT',state:{phase:'end',value:sign(s.a.front,s.b.front)}},{id:'BACK',state:{phase:'end',value:sign(s.a.back,s.b.back)}}]};
}};
export const actions=[...A_ACTIONS.doubleSidedPoker];
export const abstraction='Own front/back and both legal parity clues use3 strength bands. Face choice integrates unknown enemy back; finite bet/raise/call continuations include double-face failure and+10 bounty. Public selected face and response/claim context indexed. Bankroll masks exact at runtime; this is not the full8-hand equilibrium.';
export const models:{id:string;game:CfrGame<any>;iterations:number;exportKeys:string[]}[]=[{id:'double-face',game:faceGame,iterations:5000,exportKeys:[...new Set(cards.flatMap(a=>cards.map(b=>doubleFaceKey(feature(a,b)))))]}];
for(const face of ['FRONT','BACK'] as const)for(let h=0;h<3;h++){
 const deals:WagerDeal[]=cards.flatMap(a=>cards.map(b=>{const selected=face==='FRONT'?b.front:b.back,own=face==='FRONT'?a.front:a.back,claimLost=!(b.front>own&&b.back>own);return {weight:1,firstKey:doubleBetKey(feature(a,b),face,h),secondKey:`${feature(b,a)}`,strength:h===2?(claimLost?1:-1):sign(own,selected),doubleStrength:a.front>selected&&a.back>selected?1:-1,...(h===2?{showdownUtility:claimLost?26:-12,foldUtility:-10}:{})};}));
 models.push({id:`double-${face}-${h}`,game:wagerGame(deals,{pot:h===2?12:2,call:h?2:0,raise:2,double:h!==2,allowRaise:h!==2}),iterations:5000,exportKeys:[...new Set(deals.map(d=>d.firstKey))]});
}
