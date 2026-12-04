import type {DottyObservation,DottySource} from '../../../minigames/dotty/engine';
import type {RandomSource} from '../../../utils/rng';
import {mentalPolicy} from '../../../v3/psychology/decision';
import {resolveCfrAction,type CfrCandidate,type CfrTable} from '../resolver';
import {dottyInfoSetKey} from './bFeatures';
import table from '../tables/dotty.cfr.json';
export {dottyInfoSetKey as buildInfoSetKey};
export function dottyCfrCandidates(o:DottyObservation):CfrCandidate<{sum:number;source:DottySource}>[]{
 const possible=o.candidates.map(n=>n+o.ownBeads).filter(n=>o.legal.includes(n)),pool=possible.length?possible:o.legal,center=pool.reduce((a,b)=>a+b,0)/Math.max(1,pool.length),precision=[...pool].sort((a,b)=>Math.abs(a-center)-Math.abs(b-center)||a-b),extremes=o.towerLegal.filter(n=>!o.legal.includes(n)),collapse=mentalPolicy({id:o.actorId,personality:o.personality,psyche:o.psyche},{gameId:'dotty',round:o.round,opponentId:o.opponentId})?.collapse;
 const rows:CfrCandidate<{sum:number;source:DottySource}>[]=pool.map(sum=>({action:{sum,source:'ROOM'},cfrAction:Math.abs(sum-center)<=1?'PRECISE':'EDGE',baseScore:10+(sum===precision[0]?5:0)+(Math.min(10,sum-1)-Math.max(1,sum-10))*.3,tags:['callBluff','control'],label:'合法候选核验'}));
 if(!o.towerUsed[o.actorId])for(const sum of extremes)rows.push({action:{sum,source:'TOWER'},cfrAction:'TOWER',baseScore:collapse==='ALL_IN'?18:2,tags:['bluff'],label:'塔顶信号掩护'});
 return rows;
}
export function chooseDottyCfr(o:DottyObservation,rng:RandomSource):{sum:number;source:DottySource}{return resolveCfrAction({gameId:'dotty',actor:{id:o.actorId,personality:o.personality,psyche:o.psyche,aiBrain:o.aiBrain},difficulty:o.difficulty,round:o.round},dottyCfrCandidates(o),table as CfrTable,dottyInfoSetKey(o),rng);}
