import type {NpcPsyche} from '../v3/psychology/types';
export type EmotionState = 'calm' | 'smirk' | 'sweat' | 'tilt';

export type DayPhase =
  | 'TITLE'
  | 'PRE_MATCH_SOCIAL'
  | 'MAIN_MATCH'
  | 'ELIMINATION_PICK'
  | 'DEATH_MATCH'
  | 'DEATH_MATCH_SELECT'
  | 'NIGHT_SHIFT'
  | 'OVERRIDE'
  | 'DAY6_OVERRIDE'
  | 'SEASON_END';

export type GlyphId = 'NONE' | 'A' | 'B' | 'C' | 'D';

export interface PieceItem {
  id: string;
  source: 'MAIN_MATCH' | 'DEATH_MATCH' | 'ZERO_BETRAYAL' | 'COMEBACK' | 'TRADE';
  glyphId: GlyphId;
  isFlipped: boolean;
  rotation: 0 | 90 | 180 | 270;
}

export interface PersonalityVector {
  logic: number;
  risk: number;
  loyalty: number;
  vengeance: number;
}

export interface PlayerMemory {
  observedPlayerBluffs: number;
  observedPlayerBetrayals: number;
  trustTowardPlayer: number;
  grudgeByTarget: Record<string, number>;
}

export interface Player {
  /** Serializable challenge context; contains public configuration only. */
  chefModifiers?: import('../season/chefModifiers').ChefModifierId[];
  /** Opt-in v4.2 ingredient identity. Missing fields keep legacy numerical AI behavior. */
  foodNumber?: string;
  foodKind?: string;
  foodPersona?: {
    offense: number; bluff: number; defense: number; callBluff: number; cooperate: number; retaliate: number;
    profileSensitivity: number; panicSensitivity: number; temperatureScale: number;
  };
  /** Optional on legacy runs; only public, bounded observations enter this brain. */
  aiBrain?: import('../ai/kernel/types').KernelBrain;
  background?: import('../v32/backgrounds').BackgroundState;
  id: string;
  name: string;
  codename: string;
  roleTitle: string;
  isHuman: boolean;
  isAlive: boolean;
  hasImmunity: boolean;
  isDetained: boolean;
  pieces: PieceItem[];
  tempChips: number;
  emotion: EmotionState;
  isTilted: boolean;
  personality: PersonalityVector;
  memory: PlayerMemory;
  avatarSeed: string;
  debtLabel?: string;
  profileStages?: {surface: string; weakness: string; relic: string};
  /** Optional on legacy snapshots; exact cognition is never a public dashboard field. */
  psyche?: NpcPsyche;
}

export interface AllianceContract {
  id: string;
  members: [string, string];
  dayCreated: number;
  scope: 'NO_ATTACK' | 'COOP_VOTE' | 'SHARE_INFO';
  isBroken: boolean;
}

export interface GameState {
  day: number;
  phase: DayPhase;
  players: Player[];
  contracts: AllianceContract[];
  actionPoints: number;
  activeModifierId?: string;
}
