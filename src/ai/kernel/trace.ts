import {normalizeActionTag,normalizeDifficulty} from './persona';
import type {AiDecisionTrace,DecisionSourceTrace,KernelContext,ScoredCandidate,TraceCandidate,SearchDecisionTrace} from './types';
const traces:AiDecisionTrace[]=[],listeners=new Set<()=>void>();
const clone=<T,>(value:T):T=>structuredClone(value);
const tagNames={offense:'进攻',bluff:'诈唬',defense:'止损',callBluff:'质疑',cooperate:'互利',retaliate:'反制'} as const;
const semantic=/^候选\d+ · (进攻|诈唬|止损|质疑|互利|反制)(／(进攻|诈唬|止损|质疑|互利|反制))*$/;
/** Whitelist only counters and semantic labels; sampled worlds and action payloads stay private. */
export function safeSearchTrace(value:SearchDecisionTrace|undefined):SearchDecisionTrace|undefined {
 if(!value||!Number.isInteger(value.iterations)||value.iterations<1||!Number.isInteger(value.worlds)||value.worlds<1)return undefined;
 const finite=(n:number,min:number,max:number)=>Math.min(max,Math.max(min,Number.isFinite(n)?n:min));
 return {iterations:finite(value.iterations,1,100000),worlds:finite(value.worlds,1,100000),maxDepth:finite(value.maxDepth,1,20),elapsedMs:finite(value.elapsedMs,0,100000),top:(value.top??[]).slice(0,3).filter(row=>semantic.test(row.label)).map(row=>({label:row.label,visits:Math.floor(finite(row.visits,0,100000)),availability:Math.floor(finite(row.availability,0,100000)),winRate:finite(row.winRate,0,1)}))};
}
export function safeDecisionSource(value:DecisionSourceTrace|undefined):DecisionSourceTrace|undefined {
 if(!value||!['cfr','utility'].includes(value.source)||!/^\w+:I:[a-f0-9]{8}$/.test(value.infoSetKey))return undefined;
 const rows=(list:DecisionSourceTrace['baseline'])=>(Array.isArray(list)?list:[]).slice(0,24).filter(row=>typeof row.label==='string'&&/^候选\d+ · (进攻|诈唬|止损|质疑|互利|反制)(／(进攻|诈唬|止损|质疑|互利|反制))*$/.test(row.label)&&Number.isFinite(row.probability)&&row.probability>=0&&row.probability<=1).map(row=>({label:row.label,probability:row.probability}));
 return {source:value.source,infoSetKey:value.infoSetKey,baseline:rows(value.baseline),final:rows(value.final),anchor:Math.min(1,Math.max(0,value.anchor)),...(value.fallback&&['rookie','missing-key','invalid-table','no-legal-mass'].includes(value.fallback)?{fallback:value.fallback}:{})};
}
/** Candidate labels/actions may contain hidden cards. Neither is copied into debug traces. */
export function recordAiDecision<T>(context:KernelContext,distribution:readonly ScoredCandidate<T>[],selected:ScoredCandidate<T>):void {
 const candidate=(row:ScoredCandidate<T>):TraceCandidate=>{const tags=[...new Set(row.tags.map(normalizeActionTag))];return {label:tags.map(k=>tagNames[k]).join('／')||'保留选择',tags,finalScore:Number(row.finalScore.toFixed(6)),probability:Number(row.probability.toFixed(12))};};
 const gameId=/^[a-zA-Z][a-zA-Z0-9_-]{0,79}$/.test(context.gameId)?context.gameId:'unknown',npcName=typeof context.actor.name==='string'?context.actor.name.replace(/[0-9♠♥♣♦]/g,'').slice(0,30):'该席',actorId=typeof context.actor.id==='string'?context.actor.id.slice(0,80):'npc';
 const policy=safeDecisionSource(context.trace),search=safeSearchTrace(context.search);
 traces.push({gameId,npcName,actorId,difficulty:normalizeDifficulty(context.difficulty),round:Number.isSafeInteger(context.round)?Math.max(0,Math.min(100000,context.round!)):1,...(context.matchId?{matchId:context.matchId.slice(0,120)}:{}),candidates:distribution.slice(0,3).map(candidate),selectedTags:candidate(selected).tags,corrections:[...new Set(selected.corrections)].slice(0,6),locked:distribution.length===1,...(policy?{policy}:{}),...(search?{search}:{})});
 if(traces.length>8)traces.splice(0,traces.length-8);for(const listener of listeners)listener();
}
export const getAiDecisionTraces=():readonly AiDecisionTrace[]=>clone(traces);
export const clearAiDecisionTraces=()=>{traces.length=0;for(const listener of listeners)listener();};
export function subscribeAiDecisionTraces(listener:()=>void):()=>void {listeners.add(listener);return()=>{listeners.delete(listener);};}
