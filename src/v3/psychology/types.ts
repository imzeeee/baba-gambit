import type {IntelDirective} from '../intrigue/intelTypes';
/** Saved NPC cognition. None of these exact values belongs in a public dashboard DTO. */
export type MemoryTagKind='betrayed_by_player'|'saved_by_player'|'humiliated_in_dm'|'broken_alliance'|'pushed_under_pressure'|'caught_player_lying'|'blackmailed_by_player'|'secret_protected_by_player'|'blood_pact_with_player'|'framed_by_rumor'|'false_testimony_exposed';
export interface MemoryTag {id:string;kind:MemoryTagKind;day:number;round:number;gameId:string;gameName:string;severity:number;targetId:string}
export interface TellObservation {id:string;firstDay:number;lastDay:number;gameId:string;samples:number;text:string}
export interface NpcPsyche {
  version:1;panic:number;greed:number;trust:number;grudge:number;
  memoryTags:MemoryTag[];lossStreak:number;winStreak:number;
  observedTellNotes:TellObservation[];eventIds:string[];pressureBy:Record<string,number>;
  lastProvokedRound:number|null;caughtPlayerLying:boolean;
  dialogue:{cursor:number;recent:string[];spoken?:string[]};
  /** Current-match coercion/targeting is private and expires when its match id stops matching. */
  intelDirectives?:IntelDirective[];
}
export interface PsychePersonality {logic:number;risk:number;loyalty:number;vengeance:number}
export interface PsycheActor {id:string;personality:PsychePersonality;psyche?:NpcPsyche;chefModifiers?:import('../../season/chefModifiers').ChefModifierId[]}
export interface PsycheRelationship {trust:number;grudge:number}
export type PsycheEventKind='LOSS'|'WIN'|'LOW_RESOURCE'|'NOMINATED'|'BETRAYED'|'SAVED'|'BROKEN_ALLIANCE'|'DM_PRESSURE'|'PROBE'|'CAUGHT_LIE'|'PRESSURE'|'PROFIT'|'IMMUNITY'|'FALSE_TESTIMONY';
export interface PsycheEvent {
  id:string;kind:PsycheEventKind;day:number;round?:number;gameId?:string;gameName?:string;
  actorId?:string;targetId?:string;severity?:number;amount?:number;pressureActorIds?:string[];
}
export interface BehaviorContext {
  round?:number;day?:number;gameId?:string;leading?:boolean;alliedWithPlayer?:boolean;
  teamLosing?:boolean;largestGroupSize?:number;ownGroupSize?:number;pressureActorIds?:readonly string[];opponentId?:string;
}
export interface BehaviorPolicy {
  collapse:'NONE'|'ALL_IN'|'FOLLOW';aggression:number;bluffBias:number;loyaltyBias:number;followBias:number;
  revengeTargetId:string|null;rejectPlayerOffers:boolean;noFirstBetrayal:boolean;
  preferLargestGroup:boolean;abandonLosingGroup:boolean;reasoningLevel:1|2|3;signatureIds:string[];
}
export type EmotionBand='CALM'|'TENSE'|'PANIC'|'EUPHORIC';
export type DialogueSituation='LEADING'|'TRAILING'|'BLUFFING'|'BETRAYED'|'REVEAL'|'NEGOTIATION'|'PROBE'|'RAISE'|'FOLD';
export interface DialogueContext {day:number;round:number;gameId?:string;gameName?:string;seed:number|string;targetId?:string}
export interface ModularDialogue {line:string;key:string;emotion:EmotionBand;psyche:NpcPsyche}
export interface HabitDefinition {id:string;actorId:string;title:string;hint:string;trigger:'REVENGE'|'FIRST_LOYAL'|'LEADER'|'LOSS_CHASE'|'LOSS_BLUFF'|'LOGIC_TENSION'|'LIAR_REJECT'|'PROVOKED'|'LARGEST_GROUP'|'LOSING_TEAM'|'HONEST_RAISE'|'BLACKMAIL_REVENGE'|'LEVEL_K'|'MULTI_PRESSURE'}
