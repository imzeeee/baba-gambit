import type {CfrGame} from '../solver';
import {A_ACTIONS,oneBetKey,oneSelectKey,rankRepresentative} from '../../../src/ai/cfr/keys/aFeatures';
import {wagerGame,type WagerDeal} from './aShared';
const cmp=(a:number,b:number)=>a===b?0:a===2&&b===14?1:a===14&&b===2?-1:a>b?1:-1;
const up=(n:number)=>n>=2?1:0;
const pairs=Array.from({length:5},(_,a)=>Array.from({length:5-a},(_,j)=>[a,a+j] as const)).flat();
const cardCounts=[4,20,12,12,4];
const rankWeights=(ups:number)=>rankRepresentative.map((_,type)=>ups===0?(type<2?cardCounts[type]!:0):ups===2?(type>=2?cardCounts[type]!:0):cardCounts[type]!);
const pairWeight=(pair:readonly number[],counts=cardCounts)=>pair[0]===pair[1]?counts[pair[0]!]!*(counts[pair[0]!]!-1)/2:counts[pair[0]!]!*counts[pair[1]!]!;
type Select={phase:'deal'}|{phase:'one'|'two';a:readonly number[];b:readonly number[];chosen?:number}|{phase:'end';value:number};
function selection(ownUp:number,enemyUp:number):CfrGame<Select>{const own=pairs.filter(p=>p.reduce((n,t)=>n+up(t),0)===ownUp),enemy=pairs.filter(p=>p.reduce((n,t)=>n+up(t),0)===enemyUp),weighted=own.flatMap(a=>{const rest=[...cardCounts];for(const t of a)rest[t]!--;return enemy.map(b=>({a,b,weight:pairWeight(a)*pairWeight(b,rest)}));}),total=weighted.reduce((n,d)=>n+d.weight,0);return {initial:{phase:'deal'},node(s){
 if(s.phase==='end')return {kind:'terminal',utility:s.value};
 if(s.phase==='deal')return {kind:'chance',outcomes:weighted.map(({a,b,weight})=>({probability:weight/total,state:{phase:'one',a,b} as Select}))};
 if(s.phase==='one')return {kind:'decision',player:0,infoSet:oneSelectKey(s.a,enemyUp),actions:['SELECT_LOW','SELECT_HIGH'].map((id,i)=>({id,state:{phase:'two',a:s.a,b:s.b,chosen:s.a[i]}}))};
 return {kind:'decision',player:1,infoSet:`reply:${oneSelectKey(s.b,ownUp)}`,actions:['SELECT_LOW','SELECT_HIGH'].map((id,i)=>({id,state:{phase:'end',value:cmp(rankRepresentative[s.chosen!]!,rankRepresentative[s.b[i]!]!)}}))};
}};}
export const actions=[...A_ACTIONS.onePoker];
export const abstraction='Private 5 rank types preserve2/A cycle; publicly visible Up/Down conditions type priors. Selection uses a simultaneous two-card subgame; betting uses finite one-raise/fold/call continuations, 3 pot/stack and history buckets. It is not a full10-hand equilibrium.';
export const models:{id:string;game:CfrGame<any>;iterations:number;exportKeys:string[]}[]=[];
for(let ownUp=0;ownUp<=2;ownUp++)for(let enemyUp=0;enemyUp<=2;enemyUp++)models.push({id:`one-select-${ownUp}-${enemyUp}`,game:selection(ownUp,enemyUp),iterations:3000,exportKeys:pairs.filter(p=>p.reduce((n,t)=>n+up(t),0)===ownUp).map(p=>oneSelectKey(p,enemyUp))});
for(const twoDown of [false,true])for(let enemyUp=0;enemyUp<=2;enemyUp++)for(let p=0;p<3;p++)for(let h=0;h<3;h++){
 const ownWeights=rankWeights(twoDown?0:1),enemyWeights=rankWeights(enemyUp),deals:WagerDeal[]=[];
 for(let a=0;a<5;a++)for(let b=0;b<5;b++)if(ownWeights[a]&&enemyWeights[b])deals.push({weight:ownWeights[a]!*enemyWeights[b]!,firstKey:oneBetKey(a,twoDown,enemyUp,p,h),secondKey:`own${b}`,strength:cmp(rankRepresentative[a]!,rankRepresentative[b]!)});
 models.push({id:`one-bet-${Number(twoDown)}-${enemyUp}-${p}-${h}`,game:wagerGame(deals,{pot:[2,8,18][p]!,call:h?[1,3][h-1]!:0,raise:1}),iterations:3000,exportKeys:[...new Set(deals.map(d=>d.firstKey))]});
}
