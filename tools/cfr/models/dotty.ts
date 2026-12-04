import {dottyKey} from '../../../src/ai/cfr/games/bFeatures';
import {privateMatrix,outcome,type PrivateRow} from './groupBModel';
export const actionIds=['PRECISE','EDGE','TOWER'];
export const abstraction='Bayesian bead-race information subgame: own bead bands, exact-public interval-width bands, available one-shot tower and failed-guess density. Precision/edge/tower are compared for hit probability and the opponent information disclosed by a legal ROOM guess. Tower deliberately cannot directly hit when outside own feasible sum. Subsequent alternating deduction is approximated, not falsely claimed fully solved.';
export const batches=[];
for(let width=0;width<3;width++)for(let tower=0;tower<2;tower++)for(let density=0;density<3;density++){
 const group=`dotty:${width}${tower}${density}`,rows:PrivateRow[]=[],actions=tower?actionIds:['PRECISE','EDGE'];
 for(let beads=0;beads<3;beads++)rows.push({key:dottyKey({beads,width,tower,density}),actions,payoff(a,b,type){const own=[2,6,9][beads]!,enemy=[2,6,9][type]!,widthSize=[2,5,10][width]!,base=1/Math.max(1,widthSize-density),hit=(action:string)=>action==='TOWER'?0:base*(action==='PRECISE'?1.2:1),disclosure=(action:string,number:number)=>action==='TOWER'?0:action==='EDGE'?Math.abs(number-5.5)/18:.12;
  // Simultaneous race term is zero-sum; nonhit continuation prices legal information leakage.
  return outcome(hit(a),hit(b))*.5+(hit(a)-hit(b))*2+disclosure(b,enemy)-disclosure(a,own);
 }});
 batches.push({id:group,game:privateMatrix(group,rows,actions),iterations:20000,seed:416001+batches.length,exportKeys:rows.map(r=>r.key)});
}
