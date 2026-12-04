import table from '../tables/onePoker.cfr.json';
import {resolveCfrAction,type CfrCandidate,type CfrTable} from '../resolver';
import {oneSelectKey,oneBetKey,rankType,potBucket,wagerHistory} from '../keys/aFeatures';
import type {OneObservation,OneBet} from '../../../minigames/onePoker/engine';
import type {RandomSource} from '../../../utils/rng';
type Action=OneBet|{kind:'SELECT';index:0|1};
const cmp=(a:number,b:number)=>a===b?0:a===2&&b===14?1:a===14&&b===2?-1:a>b?1:-1;
function win(o:OneObservation,rank:number){const pool=Array.from({length:13},(_,i)=>i+2).filter(n=>o.opponentCounts.up===2?n>=8:o.opponentCounts.down===2?n<8:true);return pool.reduce((sum,n)=>sum+(cmp(rank,n)>0?1:cmp(rank,n)===0?.5:0),0)/Math.max(1,pool.length);}
export function buildInfoSetKey(o:OneObservation):string{return o.status==='SELECT'?oneSelectKey(o.ownCards.map(rankType),o.opponentCounts.up):oneBetKey(rankType(o.ownCards[o.ownSelected??0]!),o.ownCounts.down===2,o.opponentCounts.up,potBucket(o.pot,o.chips[o.actorId]!),wagerHistory(o.limits.toCall,o.raises));}
export function cfrCandidates(o:OneObservation):CfrCandidate<Action>[] {
 if(o.status==='SELECT'){const ordered=o.ownCards.map((n,i)=>({n,i})).sort((a,b)=>a.n-b.n);return ordered.map(({n,i},j)=>({action:{kind:'SELECT',index:i as 0|1},cfrAction:j?'SELECT_HIGH':'SELECT_LOW',baseScore:10+win(o,n)*12,tags:n===2?['bluff','retaliate']:['offense']}));}
 const strength=win(o,o.ownCards[o.ownSelected??0]!),rows:CfrCandidate<Action>[]=[{action:{kind:'FOLD'},cfrAction:'FOLD',baseScore:6,tags:['defense']}];
 if(o.limits.toCall===0)rows.push({action:{kind:'CHECK'},cfrAction:'CHECK',baseScore:12,tags:['defense']});else if(o.limits.toCall<=o.chips[o.actorId]!)rows.push({action:{kind:'CALL'},cfrAction:'CALL',baseScore:8+strength*14,tags:['callBluff']});
 if(o.raises<4&&o.limits.maxRaise>0){const amounts=[1,o.limits.maxRaise];for(const[i,amount]of amounts.entries())if(i===0||amount!==1)rows.push({action:{kind:'RAISE',amount},cfrAction:i?'RAISE_HIGH':'RAISE_LOW',baseScore:6+strength*18,tags:strength<.5?['bluff']:['offense']});}
 return rows;
}
export function chooseCfrOne(o:OneObservation,rng:RandomSource):Action{return resolveCfrAction({gameId:'onePoker',actor:{id:o.actorId,personality:o.personality,psyche:o.psyche,aiBrain:o.aiBrain},difficulty:o.difficulty,round:o.round},cfrCandidates(o),table as CfrTable,buildInfoSetKey(o),rng);}
