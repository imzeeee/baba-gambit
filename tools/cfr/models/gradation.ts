import {gradationKey} from '../../../src/ai/cfr/games/bFeatures';
import {privateMatrix,outcome,type PrivateRow} from './groupBModel';
import {gradationContinuation} from './gradationContinuation';
export const actionIds=['LOW','MID','HIGH','BALANCED','TOP','MIDDLE'];
export const abstraction='Simultaneous Bayesian resource-allocation jar subgames: early/late, score sign, remaining low/mid/high inventory presence and opponent legally deduced interval strength. Numbers 2/5/9 represent three resource bands; after first reveal the remaining at-most-two-band subgame is solved exactly by minimax including card depletion and lower-opened-sum tiebreak. Hidden-type prior and collapsed inventory counts are still lossy. Construction compares all seven exact preset values over cyclic pairings. Not an exact equilibrium over every legal seven-jar allocation.';
export const batches=[];
const names=['LOW','MID','HIGH'],values=[2,5,9];
for(let late=0;late<2;late++)for(let difference=0;difference<3;difference++)for(let enemy=0;enemy<3;enemy++){
 const group=`gradation:${late}${difference}${enemy}`,rows:PrivateRow[]=[];
 for(let mask=1;mask<8;mask++){const actions=names.filter((_,i)=>mask&(1<<i));rows.push({key:gradationKey({late,difference,mask,enemy}),actions,payoff(a,b,type){const ownIndex=names.indexOf(a),enemyIndex=names.indexOf(b),own=values[ownIndex]!,enemyValues=values.map(v=>Math.max(0,Math.min(13,v+enemy+type-2))),other=enemyValues[enemyIndex]!,restOwn=values.filter((_,i)=>(mask&(1<<i))&&i!==ownIndex),restEnemy=enemyValues.filter((_,i)=>i!==enemyIndex),score=difference-1+outcome(own,other),continuation=gradationContinuation(restOwn,restEnemy,score,own-other);
  return late?continuation:continuation*.8+outcome(own,other)*.2;
 }});}
 batches.push({id:group,game:privateMatrix(group,rows,names),iterations:20000,seed:415001+batches.length,exportKeys:rows.map(r=>r.key)});
}
const loadouts=[[1,2,3,4,5,6,7],[0,1,2,3,4,9,11],[0,1,3,5,6,7,8]],styles=['BALANCED','TOP','MIDDLE'];
batches.push({id:'gradation:load',game:privateMatrix('gradation:load',[{key:'GLOAD',actions:styles,payoff(a,b,type){const ours=loadouts[styles.indexOf(a)]!,enemy=loadouts[styles.indexOf(b)]!;return ours.reduce((sum,n,i)=>sum+outcome(n,enemy[(i+type)%7]!),0);}}],styles),iterations:30000,seed:415999,exportKeys:['GLOAD']});
