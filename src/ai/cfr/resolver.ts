import {chooseUtilityAction} from '../kernel';
import {personaWeights,personaProfile,personaSamplingOptions,counterWeights,multiplierForTags,normalizeActionTag,normalizeDifficulty,profileCorrections} from '../kernel/persona';
import {readProfileMetrics} from '../kernel/profiler';
import {distributionForTopK,sampleDistribution} from '../kernel/softmax';
import {recordAiDecision} from '../kernel/trace';
import type {AiCandidate,DecisionSourceTrace,KernelContext,KernelRng,ScoredCandidate} from '../kernel/types';

/** No central table registry: each lazy game imports exactly its own offline file. */
export interface CfrTable {v:1;g:string;a:string[];s:Record<string,number[]>;r?:Record<string,number>;p?:number[][]}
export interface CfrCandidate<T> extends AiCandidate<T> {cfrAction:string}
export interface CfrDistribution<T> {distribution:ScoredCandidate<T>[];trace:DecisionSourceTrace}
const names={offense:'进攻',bluff:'诈唬',defense:'止损',callBluff:'质疑',cooperate:'互利',retaliate:'反制'} as const;
const normal=(values:number[])=>{const sum=values.reduce((a,b)=>a+b,0);return values.map(v=>sum>0?v/sum:0);};
/** Private bucket values never enter the inspector, including the acting NPC's own cards. */
export function opaqueInfoSetKey(gameId:string,key:string):string {let hash=2166136261;for(let i=0;i<key.length;i++)hash=Math.imul(hash^key.charCodeAt(i),16777619);return `${gameId}:I:${(hash>>>0).toString(16).padStart(8,'0')}`;}
export function validateCfrTable(table:CfrTable,gameId=table?.g):boolean {
 const row=(value:number[])=>Array.isArray(value)&&value.length===table.a.length&&value.every(n=>Number.isInteger(n)&&n>=0&&n<=100)&&value.reduce((a,b)=>a+b,0)===100;
 return !!table&&table.v===1&&table.g===gameId&&Array.isArray(table.a)&&table.a.length>0&&new Set(table.a).size===table.a.length&&!!table.s&&typeof table.s==='object'&&!Array.isArray(table.s)&&Object.values(table.s).every(row)&&(!table.r||typeof table.r==='object'&&!Array.isArray(table.r)&&Array.isArray(table.p)&&table.p.every(row)&&Object.values(table.r).every(index=>Number.isInteger(index)&&index>=0&&index<table.p!.length));
}
export function cfrTableRow(table:CfrTable,key:string):number[]|undefined {return Object.hasOwn(table.s,key)?table.s[key]:table.r&&Object.hasOwn(table.r,key)?table.p?.[table.r[key]!]:undefined;}
export const cfrTableKeys=(table:CfrTable)=>[...new Set([...Object.keys(table.s),...Object.keys(table.r??{})])];
const validTables=new WeakSet<object>();
/** A finite legal projection, with at least 90% god-tier equilibrium anchor retained. */
export function cfrActionDistribution<T>(context:KernelContext,candidates:readonly CfrCandidate<T>[],table:CfrTable,key:string,rng:KernelRng):CfrDistribution<T> {
 if(!candidates.length)throw Error('可执行动作不能为空。');
 const profile=personaProfile(context.actor,context.actor.aiBrain?.profilesByRound?.[String(context.round??1)]??context.profile??context.actor.aiBrain?.profile);
 const difficulty=normalizeDifficulty(context.difficulty),utility=distributionForTopK(candidates,difficulty,personaWeights(context.actor),profile,rng,personaSamplingOptions(context.actor,difficulty));
 const label=(row:AiCandidate<T>,i:number)=>`候选${i+1} · ${[...new Set(row.tags.map(normalizeActionTag))].map(t=>names[t]).join('／')||names.defense}`;
 const rows=(mass:number[])=>candidates.map((row,i)=>({label:label(row,i),probability:mass[i]!}));
 const identity=opaqueInfoSetKey(context.gameId,key),fallback=(reason:DecisionSourceTrace['fallback']):CfrDistribution<T>=>({distribution:utility,trace:{source:'utility',infoSetKey:identity,baseline:[],final:rows(candidates.map(c=>utility.find(u=>u.action===c.action)?.probability??0)),anchor:0,fallback:reason}});
 if(difficulty==='rookie')return fallback('rookie');
 if(!table||table.g!==context.gameId)return fallback('invalid-table');
 if(!validTables.has(table)){if(!validateCfrTable(table,context.gameId))return fallback('invalid-table');validTables.add(table);}
 const weights=cfrTableRow(table,key);if(!weights)return fallback('missing-key');
 const counts=new Map<string,number>();for(const c of candidates)counts.set(c.cfrAction,(counts.get(c.cfrAction)??0)+1);
 const raw=candidates.map(c=>{const index=table.a.indexOf(c.cfrAction);return index<0?0:weights[index]!/(counts.get(c.cfrAction)??1);});
 if(!raw.some(n=>n>0))return fallback('no-legal-mass');
 const baseline=normal(raw),m1=candidates.map(c=>utility.find(u=>u.action===c.action)?.probability??0),metrics=readProfileMetrics(profile);
 const extreme=metrics.sampleCount>=3&&(['bluffRate','conservatismRate','betrayalRate','trapRate','aggressionRate'] as const).some(metric=>metrics.metricSamples[metric]>=3&&metrics[metric]>(metric==='bluffRate'||metric==='trapRate'?.6:metric==='betrayalRate'?.55:.65)),counter=counterWeights(difficulty,profile);
 // A convex tilt guarantees each legal positive baseline action keeps >=90% of its mass.
 const tilted=normal(baseline.map((p,i)=>p*multiplierForTags(candidates[i]!.tags,counter))),tilt=difficulty==='gambler'?(extreme?.08:0):.05;
 const anchor=difficulty==='master'?.65:extreme?.98:1;
 const mass=normal(baseline.map((p,i)=>anchor*((1-tilt)*p+tilt*tilted[i]!)+(1-anchor)*m1[i]!));
 const trace:DecisionSourceTrace={source:'cfr',infoSetKey:identity,baseline:rows(baseline),final:rows(mass),anchor};
 const distribution=candidates.map((c,i):ScoredCandidate<T>=>({...c,finalScore:c.baseScore,personaMultiplier:1,counterMultiplier:multiplierForTags(c.tags,counter),corrections:profileCorrections(difficulty,profile),probability:mass[i]!})).filter(row=>row.probability>0).sort((a,b)=>b.probability-a.probability);
 return {distribution,trace};
}
export function resolveCfrAction<T>(context:KernelContext,candidates:readonly CfrCandidate<T>[],table:CfrTable,key:string,rng:KernelRng):T {
 const result=cfrActionDistribution(context,candidates,table,key,rng),selected=sampleDistribution(result.distribution,rng);
 recordAiDecision({...context,trace:result.trace},result.distribution,selected);return selected.action;
}
/** Explicit M1 branch for adapters with no applicable abstract stage, with a safe diagnostic. */
export function cfrFallback<T>(context:KernelContext,candidates:readonly AiCandidate<T>[],rng:KernelRng):T {
 return chooseUtilityAction({...context,trace:{source:'utility',infoSetKey:opaqueInfoSetKey(context.gameId,'unmapped-stage'),baseline:[],final:[],anchor:0,fallback:'missing-key'}},candidates,rng);
}
