import {bw2Key} from '../../../src/ai/cfr/games/bFeatures';
import {privateMatrix,outcome,type PrivateRow} from './groupBModel';
export const actionIds=['Z','LB','HB','LW','MW','HW','ALL'];
export const abstraction='Two-player Bayesian all-pay bidding subgame. Exact public lamp 0..5 and black/white signal; own balance buckets 9/39/89, early/late and score sign. Opponent never sees own exact budget or sealed bid. Resource continuation cost approximates the remaining nine-round contest; this is not an exact equilibrium of the full 99-point game.';
export const batches=[];
for(let late=0;late<2;late++)for(let difference=0;difference<3;difference++)for(let lamps=0;lamps<6;lamps++)for(let signal=0;signal<3;signal++){
 const group=`bw:${late}${difference}${lamps}${signal}`,rows:PrivateRow[]=[];
 for(let budget=0;budget<3;budget++){
  const balance=[9,39,89][budget]!,left=late?2:7,values=(cash:number)=>[0,Math.min(4,cash),Math.min(9,cash),Math.min(cash,Math.max(10,Math.round(cash/left*.8))),Math.min(cash,Math.max(10,Math.round(cash/left*1.3))),Math.min(cash,Math.max(20,Math.round(cash/left*2))),cash];
  rows.push({key:bw2Key({late,difference,budget,lamps,signal}),actions:actionIds,payoff(a,b,type){const enemyCash=lamps===0?0:Math.min(99,(lamps-1)*20+1+type*8),ours=values(balance)[actionIds.indexOf(a)]!,raw=values(enemyCash)[actionIds.indexOf(b)]!,theirs=signal===1?Math.min(9,raw):signal===2?Math.max(10,raw):raw,winValue=late?10:6,resourceCost=late?.12:.28;return outcome(ours,theirs)*(winValue+Number(difference===0)*2)-resourceCost*(ours-theirs);}});
 }
 batches.push({id:group,game:privateMatrix(group,rows,actionIds),iterations:2000,seed:412001+batches.length,exportKeys:rows.map(r=>r.key)});
}
