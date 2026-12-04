import type {Bw2Observation} from '../../../minigames/blackWhite2/engine';
import type {RandomSource} from '../../../utils/rng';
import {mentalPolicy} from '../../../v3/psychology/decision';
import {resolveCfrAction,type CfrCandidate,type CfrTable} from '../resolver';
import {bw2InfoSetKey} from './bFeatures';
import table from '../tables/blackWhite2.cfr.json';
export {bw2InfoSetKey as buildInfoSetKey};
export function bw2CfrCandidates(o:Bw2Observation):CfrCandidate<number>[] {
 const balance=o.ownBalance,left=Math.max(1,10-o.round),base=balance/left,lamps=o.ownLamps,lower=lamps===5?80:lamps===4?60:lamps===3?40:lamps===2?20:lamps===1?1:0,breakLamp=balance-lower+1;
 const rows:[string,number][]=[['Z',0],['LB',Math.min(4,balance)],['HB',Math.min(9,balance)],['LW',Math.min(balance,Math.max(10,Math.round(base*.8)))],['MW',Math.min(balance,Math.max(10,Math.round(base*1.3)))],['HW',Math.min(balance,Math.max(20,Math.round(base*2)))],['ALL',balance]];
 if(breakLamp>=1&&breakLamp<=9){const index=rows.findIndex(r=>r[0]===(breakLamp<=4?'LB':'HB'));rows[index]![1]=breakLamp;}
 const collapse=mentalPolicy({id:o.actorId,personality:o.personality,psyche:o.psyche},{gameId:'blackWhite2',round:o.round,opponentId:o.opponentId})?.collapse;
 const signal=o.signals[o.opponentId],expected=signal?.color==='BLACK'?4.5:signal?.color==='WHITE'?Math.max(10,(o.opponentLamps*20-10)/left):Math.max(0,(o.opponentLamps*20-10)/left),budgetPressure=left>1?.65:.02;
 return rows.filter(([,amount])=>Number.isInteger(amount)&&amount<=balance).filter(([,amount])=>collapse==='ALL_IN'?amount===balance:collapse==='FOLLOW'?amount===0:true).map(([cfrAction,amount])=>({action:amount,cfrAction,baseScore:Math.max(.1,25+14*Math.tanh((amount-expected)/8)-budgetPressure*amount/Math.max(1,base)),tags:amount===0?['abstain']:amount<=9&&breakLamp===amount?['bluff','control']:['offense'],label:'合法点数档'}));
}
export function chooseBw2Cfr(o:Bw2Observation,rng:RandomSource):number {return resolveCfrAction({gameId:'blackWhite2',actor:{id:o.actorId,personality:o.personality,psyche:o.psyche,aiBrain:o.aiBrain},difficulty:o.difficulty,round:o.round},bw2CfrCandidates(o),table as CfrTable,bw2InfoSetKey(o),rng);}
