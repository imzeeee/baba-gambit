import {searchIsmcts} from './search';
import type {IsmctsAdapter} from './types';
import {personaWeights,personaProfile,normalizeActionTag,profileCorrections} from '../kernel/persona';
import {recordAiDecision} from '../kernel/trace';
import type {KernelContext,KernelRng,ScoredCandidate,ActionTag} from '../kernel/types';

const names={offense:'进攻',bluff:'诈唬',defense:'止损',callBluff:'质疑',cooperate:'互利',retaliate:'反制'} as const;
/** Timing is diagnostic only: it never controls iterations, randomness or the selected action. */
export function resolveIsmctsAction<Obs,State,Action>(context:KernelContext,obs:Obs,adapter:IsmctsAdapter<Obs,State,Action>,rng:KernelRng):Action {
 const profile=personaProfile(context.actor,context.actor.aiBrain?.profilesByRound?.[String(context.round??1)]??context.profile??context.actor.aiBrain?.profile);
 const now=()=>typeof performance==='undefined'?0:performance.now(),start=now();
 const result=searchIsmcts(obs,adapter,{actorId:context.actor.id??'npc',difficulty:context.difficulty,rng,profile,persona:personaWeights(context.actor)});
 const elapsedMs=Math.max(0,now()-start),tags=(a:Action):readonly ActionTag[]=>adapter.actionTags?.(a)??['defense'];
 const rows=[...result.roots].sort((a,b)=>b.visits-a.visits||b.winRate-a.winRate);
 const distribution=rows.map((row):ScoredCandidate<Action>=>({action:row.action,baseScore:row.winRate,finalScore:row.winRate,tags:tags(row.action),probability:row.probability,personaMultiplier:1,counterMultiplier:1,corrections:profileCorrections(context.difficulty,profile)}));
 const selected=distribution.find(row=>adapter.actionKey(row.action)===adapter.actionKey(result.action))!;
 recordAiDecision({...context,search:{iterations:result.iterations,worlds:result.worlds,maxDepth:result.maxDepth,elapsedMs,top:rows.slice(0,3).map((row,i)=>({label:`候选${i+1} · ${[...new Set(tags(row.action).map(normalizeActionTag))].map(tag=>names[tag]).join('／')||names.defense}`,visits:row.visits,availability:row.availability,winRate:row.winRate}))}},distribution,selected);
 return result.action;
}
