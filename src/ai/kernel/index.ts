import {personaWeights,personaProfile,personaSamplingOptions} from './persona';
import {distributionForTopK,sampleDistribution} from './softmax';
import {recordAiDecision} from './trace';
import type {AiCandidate,KernelContext,KernelRng} from './types';
export * from './types';
export * from './profiler';
export * from './persona';
export * from './softmax';
export * from './trace';
/** The action is returned untouched; only safe semantic metadata reaches the inspector. */
export function chooseUtilityAction<T>(context:KernelContext,candidates:readonly AiCandidate<T>[],rng:KernelRng):T {
 const profile=personaProfile(context.actor,context.actor.aiBrain?.profilesByRound?.[String(context.round??1)]??context.profile??context.actor.aiBrain?.profile),distribution=distributionForTopK(candidates,context.difficulty,personaWeights(context.actor),profile,rng,personaSamplingOptions(context.actor,context.difficulty)),selected=sampleDistribution(distribution,rng);recordAiDecision(context,distribution,selected);return selected.action;
}
