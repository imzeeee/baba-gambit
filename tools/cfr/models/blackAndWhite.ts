import type {CfrGame} from '../solver';
import {A_ACTIONS,bwKey} from '../../../src/ai/cfr/keys/aFeatures';
const cards=[1,3,7,0,4,8],labels=[...A_ACTIONS.blackAndWhite];
const available=(mask:number)=>cards.flatMap((_,i)=>mask&(1<<i)?[i]:[]);
const masks=Array.from({length:63},(_,i)=>i+1);
// Public count/parity history does not identify the enemy's exact remaining resources.
// Integrate three canonical private resource profiles; never condition a key on their true mask.
const priors=[[63,27,54],[27,54,36],[1,8,36]];
type S={phase:'deal'}|{phase:'lead'|'follow';a:number;b:number;choice?:number}|{phase:'end';value:number};
function game(phase:number,gap:number,side:'leader'|'follower'):CfrGame<S>{const own=side==='leader'?masks:priors[phase]!,other=side==='follower'?masks:priors[phase]!;return {initial:{phase:'deal'},node(s){
 if(s.phase==='end')return {kind:'terminal',utility:s.value};
 if(s.phase==='deal')return {kind:'chance',outcomes:own.flatMap(a=>other.map(b=>({probability:1/(own.length*other.length),state:{phase:'lead',a,b} as S})))};
 if(s.phase==='lead')return {kind:'decision',player:0,infoSet:bwKey(phase,gap,true,0,s.a),actions:available(s.a).map(i=>({id:labels[i]!,state:{phase:'follow',a:s.a,b:s.b,choice:i}}))};
 const first=cards[s.choice!]!,color=first%2?1:2;
 return {kind:'decision',player:1,infoSet:bwKey(phase,2-gap,false,color,s.b),actions:available(s.b).map(i=>{const second=cards[i]!,result=first===second?0:first>second?1:-1,conservation=(2-phase)*.06;return {id:labels[i]!,state:{phase:'end',value:result*(gap===0?1.2:1)-conservation*(first-second)}};})};
}};}
export const actions=labels;
export const abstraction='Exact six-category own-action presence mask with public first/follower color signaling; all63 nonempty masks covered. Enemy masks integrated over three independent canonical resource priors, never observed.3 phases and score-gap signs retain scarcity continuation costs. Finite resource-signal subgames, not an exact full9-card match equilibrium; within-category values are bucketed.';
export const models=Array.from({length:3},(_,phase)=>Array.from({length:3},(_,gap)=>(['leader','follower'] as const).map(side=>({id:`bw-${phase}-${gap}-${side}`,game:game(phase,gap,side),iterations:2000,exportKeys:masks.flatMap(mask=>side==='leader'?[bwKey(phase,gap,true,0,mask)]:[bwKey(phase,2-gap,false,1,mask),bwKey(phase,2-gap,false,2,mask)])})))).flat(2);
