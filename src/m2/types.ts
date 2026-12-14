import type { EmotionState } from '../types/game';
import type { ContractScope } from '../types/social';
import type { StoryEvent } from './story';

export type RoomId = 'hall' | 'dining' | 'smoking' | 'infirmary' | 'data_wall';
export type FormulaOperator = '+' | '-' | '×' | '÷';
export type TacticalProposalType = 'auction_yield' | 'auction_pressure' | 'vote_sync' | 'vote_split' | 'target_focus' | 'commons_pact' | 'commons_trap' | 'mean_anchor' | 'mean_split' | 'horse_intel' | 'horse_pool' | 'contact_guard' | 'contact_isolate' | 'formula_share' | 'formula_block' | 'unique_escort' | 'unique_collision' | 'time_yield' | 'time_pressure' | 'audit_verify' | 'audit_mislead' | 'smuggle_cover' | 'smuggle_tip' | 'heavy_safe' | 'heavy_delay';
export type TableSignalKind = 'hold' | 'switch' | 'warn' | 'name';
export interface TacticalTerms {
  operator?: FormulaOperator;
  trackIndex?: number;
  proposalId: string;
  type: TacticalProposalType;
  roundsCovered: number;
  assignedSide?: 'A' | 'B';
  targetId?: string;
  squadId?: string;
  signal?: TableSignalKind;
}
export interface TacticalProposal {
  operator?: FormulaOperator;
  trackIndex?: number;
  id: string;
  matchId: string;
  type: TacticalProposalType;
  proposerId: string;
  targetIds: string[];
  depositPieces: number;
  roundsCovered: number;
  targetId?: string;
  assignedSide?: 'A' | 'B';
}
export interface NegotiationOutcome {
  status: 'accepted' | 'countered' | 'rejected';
  dialogueLine: string;
  expression: EmotionState;
  counterCondition?: 'deposit' | 'third_member' | 'shorter';
  counterProposal?: TacticalProposal;
  /** Private engine intent. Never project this field into UI props. */
  secretWillBetray?: boolean;
}
export interface NegotiationRecord {
  id: string;
  proposal: TacticalProposal;
  targetId: string;
  outcome: NegotiationOutcome;
  state: 'pending' | 'signed' | 'rejected' | 'walked';
  attempts: number;
  /** A group proposal evaluates every invitee separately; this map is engine-only. */
  privateIntentsById?: Record<string, boolean>;
}
export interface TemporarySquad {
  operator?: FormulaOperator;
  trackIndex?: number;
  id: string;
  day: number;
  members: string[];
  leaderId: string;
  roomId: RoomId;
  goal: TacticalProposalType;
  targetId?: string;
  discovered: boolean;
}
export interface RoomAnomaly {
  kind: 'ZERO_PIECES' | 'GRUDGE' | 'ALLIANCE';
  targetId?: string;
}
export interface TableSignalFeedback {
  id: string;
  targetId: string;
  kind: TableSignalKind;
  round: number;
  expression: EmotionState;
  dialogueLine: string;
  /** A fallible reading of a visible expression, never a hidden-intent oracle. */
  suspicion: number;
}
export interface M2State {
  storyQueue?: StoryEvent[];
  seenStoryIds?: string[];
  version: 1;
  day: number;
  rngSeed: number;
  rngStep: number;
  currentRoomId: RoomId | null;
  locations: Record<string, RoomId>;
  anomalies: Record<string, RoomAnomaly>;
  incomeSeenById: Record<string, boolean>;
  npcSquads: TemporarySquad[];
  playerSquad: TemporarySquad | null;
  negotiations: NegotiationRecord[];
  pendingNegotiationId: string | null;
  /** Pending proposals opened in the free-roam room projection, retained across view switches. */
  roamingNegotiationIds?: string[];
  discoveredSquadIds: string[];
  listenedRoomIds: RoomId[];
  poachedIds: string[];
  signalFeedback: TableSignalFeedback[];
  signalsUsed: number;
  interactionCount: number;
}
export interface ProposalOption {
  type: TacticalProposalType;
  title: string;
  description: string;
}
export interface ProposalTemplate {
  requiresOperator?: boolean;
  operatorOptions?: readonly FormulaOperator[];
  requiresTrack?: boolean;
  id: string;
  type: TacticalProposalType;
  label: string;
  description: string;
  scope: ContractScope;
  requiresTarget?: boolean;
  defaultRounds?: number;
}
export interface ProposeTacticInput {
  operator?: FormulaOperator;
  trackIndex?: number;
  type: TacticalProposalType;
  targetIds: string[];
  depositPieces?: number;
  roundsCovered?: number;
  targetId?: string;
  assignedSide?: 'A' | 'B';
}
export interface PoachInput {
  squadId: string;
  targetId: string;
  offer: 'piece' | 'immunity';
}
export type NegotiationResponse = 'accept' | 'raise' | 'walk';
