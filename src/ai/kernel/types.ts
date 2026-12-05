import type {Player} from '../../types/game';
import type {RandomSource} from '../../utils/rng';

export const METRIC_NAMES=['bluffRate','aggressionRate','betrayalRate','conservatismRate','trapRate'] as const;
export type MetricName=typeof METRIC_NAMES[number];
/** Values are adjudicated observations, never predictions of an unopened hand. */
export interface ObservableAction {id:string;gameId:string;round:number;visibility:'public'|'revealed';values:Partial<Record<MetricName,number>>}
export interface ProfilerState {version:1;events:ObservableAction[];seenIds?:string[]}
export type ProfileMetrics=Record<MetricName,number>&{sampleCount:number;metricSamples:Record<MetricName,number>};
export interface KernelBrain {enabled:true;profile:ProfilerState;profilesByRound?:Record<string,ProfilerState|ProfileMetrics>;legacyThroughRound?:number}
export const PERSONA_AXES=['offense','bluff','defense','callBluff','cooperate','retaliate'] as const;
export type PersonaAxis=typeof PERSONA_AXES[number];
export type ActionTag=PersonaAxis|'betray'|'control'|'abstain';
export type PersonaWeights=Record<PersonaAxis,number>;
export type KernelDifficulty='rookie'|'master'|'gambler';
export type DifficultyInput=KernelDifficulty|'pro'|'god';
/** Only the acting seat's cognition is admitted. No engine checkpoint belongs here. */
export type KernelActor=Pick<Player,'personality'>&Partial<Pick<Player,'id'|'name'|'psyche'|'memory'|'aiBrain'|'foodPersona'>>;
export interface SearchDecisionTrace {iterations:number;worlds:number;maxDepth:number;elapsedMs:number;top:{label:string;visits:number;availability:number;winRate:number}[]}
export interface KernelContext {gameId:string;actor:KernelActor;difficulty:DifficultyInput;profile?:ProfilerState|ProfileMetrics;round?:number;matchId?:string;trace?:DecisionSourceTrace;search?:SearchDecisionTrace}
export interface AiCandidate<T> {action:T;baseScore:number;tags:readonly ActionTag[];label?:string;decisive?:boolean}
export type UtilityCandidate<T>=AiCandidate<T>;
export interface ScoredCandidate<T> extends AiCandidate<T> {finalScore:number;probability:number;personaMultiplier:number;counterMultiplier:number;corrections:string[]}
export interface SoftmaxOptions {temperature?:number;topK?:number;decisiveGap?:number;tieNoise?:number}
export interface TraceCandidate {label:string;tags:PersonaAxis[];finalScore:number;probability:number}
export interface DecisionSourceTrace {source:'cfr'|'utility';infoSetKey:string;baseline:{label:string;probability:number}[];final:{label:string;probability:number}[];anchor:number;fallback?:'rookie'|'missing-key'|'invalid-table'|'no-legal-mass'}
export interface AiDecisionTrace {gameId:string;npcName:string;actorId:string;difficulty:KernelDifficulty;round:number;matchId?:string;candidates:TraceCandidate[];selectedTags:PersonaAxis[];corrections:string[];locked:boolean;policy?:DecisionSourceTrace;search?:SearchDecisionTrace}
export type KernelRng=RandomSource;
