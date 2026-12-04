import table from '../tables/doubleSidedPoker.cfr.json';
import {resolveCfrAction,type CfrCandidate,type CfrTable} from '../resolver';
import {doubleFeature,doubleFaceKey,doubleBetKey,strength3} from '../keys/aFeatures';
import type {DoubleObservation,DoubleBet,DoubleFace} from '../../../minigames/doubleSidedPoker/engine';
import type {RandomSource} from '../../../utils/rng';
type Action=DoubleBet|{kind:'FACE';face:DoubleFace};
export function buildInfoSetKey(o:DoubleObservation):string{const f=doubleFeature(strength3(o.own.front),strength3(o.own.back),strength3(o.opponentFront),o.own.back%2,o.opponentFront%2);return o.status==='SELECT_FACE'?doubleFaceKey(f):doubleBetKey(f,o.face!,o.claimantId?2:o.limits.toCall>0?1:0);}
function chance(o:DoubleObservation,face:DoubleFace,both=false){const backs=o.opponentBack!==null?[o.opponentBack]:Array.from({length:5},(_,i)=>(o.opponentFront%2===0?1:2)+i*2);return backs.reduce((sum,n)=>{const opponent=face==='FRONT'?o.opponentFront:n,own=face==='FRONT'?o.own.front:o.own.back,value=both?(o.own.front>opponent&&o.own.back>opponent?1:0):o.claimantId&&o.claimantId!==o.actorId?Number(!(o.opponentFront>own&&n>own)):Number(own>opponent);return sum+value;},0)/backs.length;}
export function cfrCandidates(o:DoubleObservation):CfrCandidate<Action>[] {
 if(o.status==='SELECT_FACE')return (['FRONT','BACK'] as const).map(face=>({action:{kind:'FACE',face},cfrAction:face,baseScore:8+chance(o,face)*20,tags:['control']}));
 const win=chance(o,o.face!),rows:CfrCandidate<Action>[]=[];
 if(o.claimantId!==o.actorId)rows.push({action:{kind:'FOLD'},cfrAction:'FOLD',baseScore:6,tags:['defense']});
 if(!o.limits.toCall&&!o.claimantId)rows.push({action:{kind:'CHECK'},cfrAction:'CHECK',baseScore:12,tags:['defense']});
 if(o.limits.toCall>0&&o.limits.toCall<=o.chips[o.actorId]!)rows.push({action:{kind:'CALL'},cfrAction:'CALL',baseScore:8+win*18,tags:['callBluff']});
 if(!o.claimantId&&o.raises<4&&o.limits.maxRaise>0)for(const[i,amount]of [1,o.limits.maxRaise].entries())if(i===0||amount!==1)rows.push({action:{kind:'RAISE',amount},cfrAction:i?'RAISE_HIGH':'RAISE_LOW',baseScore:6+win*20,tags:win<.5?['bluff']:['offense']});
 if(o.limits.canDouble)rows.push({action:{kind:'DOUBLE'},cfrAction:'DOUBLE',baseScore:3+chance(o,o.face!,true)*30,tags:['bluff','offense']});
 return rows;
}
export function chooseCfrDouble(o:DoubleObservation,rng:RandomSource):Action{return resolveCfrAction({gameId:'doubleSidedPoker',actor:{id:o.actorId,personality:o.personality,psyche:o.psyche,aiBrain:o.aiBrain},difficulty:o.difficulty,round:o.round},cfrCandidates(o),table as CfrTable,buildInfoSetKey(o),rng);}
