import type {ZeroObservation,ZeroDecision} from '../../../minigames/zeroNim/engine';
import type {RandomSource} from '../../../utils/rng';
import {mentalPolicy} from '../../../v3/psychology/decision';
import {resolveCfrAction,type CfrCandidate,type CfrTable} from '../resolver';
import {zeroInfoSetKey} from './bFeatures';
import table from '../tables/zeroNim.cfr.json';
export {zeroInfoSetKey as buildInfoSetKey};
export function zeroCfrCandidates(o:ZeroObservation):CfrCandidate<ZeroDecision>[] {
 const legal=o.ownCards.map((card,index)=>({value:card.value,index})).filter(c=>o.total+c.value<=9),pool=legal.length?legal:o.ownCards.map((c,index)=>({value:c.value,index}));
 if(o.status==='PLAY')return pool.map(c=>{const left=o.ownCards.filter((_,i)=>i!==c.index),next=o.total+c.value,zeros=left.filter(v=>v.value===0).length,cfrAction=['ZERO','LOW','MID','HIGH'][c.value]!;return {action:{kind:'PLAY',index:c.index},cfrAction,baseScore:Math.max(.1,10+zeros*4+(next===9?zeros?12:-4:next*.6)-Number(next>9)*80),tags:c.value===0?['defense','control']:['offense'],label:'出公开累加牌'};});
 const collapse=mentalPolicy({id:o.actorId,personality:o.personality,psyche:o.psyche},{gameId:'zeroNim',round:o.round,opponentId:o.opponentId})?.collapse,toCall=o.limits.toCall,confidence=o.ownCards.filter(c=>c.value===0).length*.14+Number(legal.length>1)*.2+Number(o.total<6)*.2;
 const rows:CfrCandidate<ZeroDecision>[]=[{action:{kind:'FOLD'},cfrAction:'FOLD',baseScore:5,tags:['defense']}];
 if(!toCall)rows.push({action:{kind:'CHECK'},cfrAction:'CHECK',baseScore:12,tags:['defense']});else if(toCall<=o.chips[o.actorId]!)rows.push({action:{kind:'CALL'},cfrAction:'CALL',baseScore:Math.max(.1,10+confidence*12-toCall*2),tags:['callBluff']});
 if(o.raises<2&&o.limits.maxRaise>0)for(const amount of [...new Set([1,Math.min(3,o.limits.maxRaise),o.limits.maxRaise])])rows.push({action:{kind:'RAISE',amount},cfrAction:'RAISE',baseScore:Math.max(.1,10+confidence*15-amount),tags:confidence>.5?['offense']:['bluff']});
 if(collapse==='FOLLOW')return rows.filter(r=>r.action.kind===(toCall?'FOLD':'CHECK'));
 if(collapse==='ALL_IN'){const forced=rows.find(r=>r.action.kind==='RAISE'&&r.action.amount===o.limits.maxRaise);if(forced)return [forced];}
 return rows;
}
export function chooseZeroCfr(o:ZeroObservation,rng:RandomSource):ZeroDecision {return resolveCfrAction({gameId:'zeroNim',actor:{id:o.actorId,personality:o.personality,psyche:o.psyche,aiBrain:o.aiBrain},difficulty:o.difficulty,round:o.round},zeroCfrCandidates(o),table as CfrTable,zeroInfoSetKey(o),rng);}
