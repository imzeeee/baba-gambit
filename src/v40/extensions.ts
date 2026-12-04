import type {RoundRecap,RecapBuilder} from '../v341/recapTypes';
import type {RulebookDefinition,LoopholeDefinition} from '../v3/intrigue/rulebookData';
export interface GameExtension {recalculateDecision?:(state:unknown,actorId:string,rng:()=>number)=>unknown;validateBurn?:(state:unknown,actorId:string,reason:string)=>boolean;publicSeatResources?:(state:any,viewerId?:string,players?:readonly import('../types/game').Player[])=>{id:string;name:string;resource:string;score?:string}[];publicPsychFacts?:(runtime:Parameters<RecapBuilder>[0],players:Parameters<RecapBuilder>[1])=>import('../v3/psychology/runtime').PublicPsychFact[];getRecap?:RecapBuilder;rulebook?:RulebookDefinition;loophole?:LoopholeDefinition}
const extensions=new Map<string,GameExtension>();
export const registerGameExtension=(id:string,value:GameExtension)=>extensions.set(id,{...extensions.get(id),...value});
export const getGameExtension=(id:string)=>extensions.get(id);
export const extensionLoopholes=()=>[...extensions.values()].flatMap(e=>e.loophole?[e.loophole]:[]);
export const extensionRulebooks=()=>[...extensions.values()].flatMap(e=>e.rulebook?[e.rulebook]:[]);
export const registeredRecap=(...args:Parameters<RecapBuilder>):RoundRecap|null=>extensions.get(args[0].pluginId)?.getRecap?.(...args)??null;
