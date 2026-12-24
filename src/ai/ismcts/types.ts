import type {ActionTag,DifficultyInput,PersonaWeights,ProfileMetrics,ProfilerState} from '../kernel/types';
import type {RandomSource} from '../../utils/rng';

export type IsmctsPrng=RandomSource;
export type IsmctsProfile=ProfilerState|ProfileMetrics;
/** The only hidden-world constructor receives a lawful observation, never a referee state. */
export interface IsmctsAdapter<Obs,SimState,Action> {
 determinize:(obs:Obs,rng:IsmctsPrng)=>SimState;
 currentActor:(state:SimState)=>string;
 getLegalActions:(state:SimState,actorId:string)=>Action[];
 /** Opt in only when all root moves depend solely on the observation, never the sampled world. */
 fixedRootLegalSet?:true;
 /** Unique, bounded action keys by construction. Rollouts can use the move list directly. */
 uniqueLegalActions?:true;
 step:(state:SimState,action:Action,rng:IsmctsPrng)=>SimState;
 evaluate:(state:SimState,actorId:string)=>number;
 actionKey:(action:Action)=>string;
 actionTags?:(action:Action)=>readonly ActionTag[];
 isTerminal?:(state:SimState)=>boolean;
 /** Complete public history + observer's own/newly authorized facts. Shared across paths at equal depth/actor; exclude concealed opponent actions and sampled hidden state. */
 informationKey?:(state:SimState,rootActorId:string)=>string;
 /** Fast rollout only. Its legal set comes from this simulated world, not the real engine. */
 opponentPolicy?:(state:SimState,actions:readonly Action[],rng:IsmctsPrng,rootActorId:string,profile?:IsmctsProfile)=>Action;
 /** Compact generated-world signature for deterministic counterfactual tests; never shown to players. */
 worldKey?:(state:SimState)=>string;
}
export interface IsmctsOptions<Action=unknown> {
 actorId:string;
 difficulty:DifficultyInput;
 rng:IsmctsPrng;
 maxDepth?:number;
 /** A deterministic test budget; production wrappers use the fixed difficulty preset. */
 iterations?:number;
 exploration?:number;
 profile?:IsmctsProfile;
 persona?:PersonaWeights;
 /** If supplied, final choices are restricted to this observation-derived immediate legal set. */
 rootActions?:readonly Action[];
 /** Test-only sequence of generated-world fingerprints, never raw worlds. */
 collectWorlds?:boolean;
}
export interface IsmctsRoot<Action> {
 action:Action;
 key:string;
 visits:number;
 totalReward:number;
 availability:number;
 winRate:number;
 probability:number;
}
export interface IsmctsResult<Action> {
 action:Action;
 roots:IsmctsRoot<Action>[];
 iterations:number;
 worlds:number;
 worldDigest:string;
 worldFingerprints?:string[];
 maxDepth:number;
 nodes:number;
}
export interface IsmctsPreset {iterations:number;maxDepth:number;temperature:number;topK:number}
