import type {GradationObservation} from '../../../minigames/gradation/engine';
import type {Player} from '../../../types/game';
import type {RandomSource} from '../../../utils/rng';
import {mentalPolicy} from '../../../v3/psychology/decision';
import {resolveCfrAction,type CfrCandidate,type CfrTable} from '../resolver';
import {gradationInfoSetKey} from './bFeatures';
import table from '../tables/gradation.cfr.json';
export {gradationInfoSetKey as buildInfoSetKey};
export const CFR_GRADATION_LOADOUTS=[[1,2,3,4,5,6,7],[0,1,2,3,4,9,11],[0,1,3,5,6,7,8]] as const;
export function gradationCfrCandidates(o:GradationObservation):CfrCandidate<number>[] {
 const own=o.ownValues.map((value,level)=>({level,value})).filter(c=>!o.ownUsed.includes(c.level)),enemy=o.ranges.filter(r=>!r.used),collapse=mentalPolicy({id:o.actorId,personality:o.personality,psyche:o.psyche},{gameId:'gradation',round:o.round,opponentId:o.opponentId})?.collapse;
 const min=Math.min(...own.map(c=>c.value)),max=Math.max(...own.map(c=>c.value));
 return own.filter(c=>collapse==='ALL_IN'?c.value===max:collapse==='FOLLOW'?c.value===min:true).map(c=>{const probability=enemy.reduce((n,r)=>n+Math.max(0,Math.min(1,(c.value-r.min+.5)/Math.max(1,r.max-r.min+1))),0)/Math.max(1,enemy.length);return {action:c.level,cfrAction:c.value<=3?'LOW':c.value<=6?'MID':'HIGH',baseScore:Math.max(.1,10+probability*18-c.value*(o.round<5?.8:.15)),tags:c.value<=3?['defense','control']:['offense'],label:'派出未开色阶'};});
}
export function chooseGradationCfr(o:GradationObservation,rng:RandomSource):number {return resolveCfrAction({gameId:'gradation',actor:{id:o.actorId,personality:o.personality,psyche:o.psyche,aiBrain:o.aiBrain},difficulty:o.difficulty,round:o.round},gradationCfrCandidates(o),table as CfrTable,gradationInfoSetKey(o),rng);}
/** Construction is sampled before sealing, from only the NPC's own persona/profile. */
export function chooseGradationConstruction(actor:Player,difficulty:'rookie'|'pro'|'god',rng:RandomSource):number[]{const rows=CFR_GRADATION_LOADOUTS.map((values,i)=>({action:[...values],cfrAction:['BALANCED','TOP','MIDDLE'][i]!,baseScore:10+Number(i===1)*actor.personality.risk*4,tags:i===1?['offense' as const]:['defense' as const]}));return resolveCfrAction({gameId:'gradation',actor,difficulty,round:0},rows,table as CfrTable,'GLOAD',rng);}
