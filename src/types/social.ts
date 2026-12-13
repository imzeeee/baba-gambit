import type { AllianceContract, Player } from './game';
import type { TacticalTerms } from '../m2/types';

export interface Relationship {
  chefModifiers?:import('../season/chefModifiers').ChefModifierId[];
  trust: number;
  grudge: number;
  contractIds: string[];
}

/** Directed edges: how the row player feels about the column player. No self-edges. */
export type RelationshipMatrix = Record<string, Record<string, Relationship>>;

export interface SecretContract extends AllianceContract {
  /** Engine-only intention; strip this field when projecting a player's view. */
  plannedBetrayerIds: string[];
  tactical?: TacticalTerms;
}

export type SocialDecision = 'ACCEPT' | 'REFUSE' | 'DECEIVE';
export type ContractScope = AllianceContract['scope'];

/** A local, round-scoped belief. Truthfulness is private; the observer acts on the stated stance. */
export interface MainSocialSignal {
  id: string;
  day: number;
  kind: 'INTEL' | 'RUMOR';
  observerId: string;
  subjectId: string;
  stance: 'AGGRESSIVE' | 'CAUTIOUS' | 'COOPERATIVE' | 'DECEPTIVE';
  weight: number;
  truthful: boolean;
}

type Actor = { actorId?: string; targetId: string };

export type SocialAction = Actor & (
  | { kind: 'ALLIANCE'; scope: ContractScope }
  | { kind: 'TRADE'; direction: 'GIVE' | 'REQUEST'; scope: ContractScope }
  | { kind: 'PROBE'; paid: boolean }
  | { kind: 'RUMOR'; rumorTargetId: string }
);

export interface SocialContext {
  players: Player[];
  relationships: RelationshipMatrix;
  contracts: SecretContract[];
  day: number;
  actionPoints: number;
  socialSignals?: MainSocialSignal[];
}

export type SocialInput = SocialContext;

export interface SocialOutcome extends SocialContext {
  publicLog: string;
  /** Private engine/debug information. Do not render this for the human player. */
  decision?: SocialDecision;
}
