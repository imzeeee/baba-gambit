import type { DayPhase, GlyphId, Player } from './game';
import type { MinigameResult } from './minigame';
import type { MainGameId } from './mainMatch';
import type { MainSocialSignal, RelationshipMatrix, SecretContract } from './social';
import type { PlayerProfile } from './meta';
import type { SeasonConfig, MatchModifier } from '../v2/types';
import type { M2State } from '../m2/types';

/** A temporary ranking fixture, not an implementation of either main minigame. */
export interface DebugMainResult {
  rankingIds: string[];
  winnerId: string;
  loserId: string;
  detainedPlayerId: string;
  /** Present on a formal plugin result. rankingIds always preserves its original standings. */
  winnerIds?: string[];
  gameId?: MainGameId;
  originalLoserId?: string;
  immunityWinnerIds?: string[];
  lowResourceComeback?: boolean;
}

export interface SeasonState {
  lastNight?: import('../narrative/finale').LastNight;
  fate?: import('../narrative/finale').FateReceipt;
  /** Private campaign evidence. Never spread into a match actor or AI observation. */
  judas?: import('../narrative/judasCase').JudasCase;
  beats?: import('../narrative/coldroomBeats').BeatBook;
  mystery?: import('../narrative/coldroomMystery').ColdroomMystery;
  /** Presentation-only, optional for every historical save. */
  exploration?: import('../coldroom/exploreState').ColdroomExploreState;
  /** Unique physical run receipt when a shared challenge uses a stable rule-session salt. */
  runInstanceId?:string;
  seasonTelemetry?: import('../story/seasonEndings').SeasonTelemetry;
  /** False for migrated runs: default zeros cannot prove a hidden ending's historical conditions. */
  seasonTelemetryComplete?: boolean;
  seasonTelemetryEventIds?: string[];
  /** Forced semifinal/final entries are separate from the regular-season avoidance condition. */
  finalDeathMatchCount?: number;
  ingredientBanter?: import('../story/ingredientBanter').IngredientBanterProgress;
  /** Opt-in presentation theme; game rules and historic IDs stay unchanged. */
  coldroom?: true;
  storyState?: import('../story/potatoStory').PotatoStoryState;
  mainline?: import('../v33/mainline').MainlineProgress;
  background?: import('../v32/backgrounds').BackgroundState;
  backgroundPending?: boolean;
  prologue?: import('../v32/storyState').PrologueProgress;
  presentation?: import('../v3/presentation/campaign').CampaignPresentation;
  intrigue?: import('../v3/intrigue/campaign').CampaignIntrigue;
  m2?: M2State;
  sessionId: string;
  config?: SeasonConfig;
  rngSeed?: number;
  rngStep?: number;
  profileSnapshot?: Partial<PlayerProfile>;
  mainSchedule?: MainGameId[];
  deathGameId?: string;
  deathBurnCounts?:Record<string,Record<string,number>>;
  deathCandidates?: string[];
  deathChooserId?: string;
  activeModifier?: MatchModifier;
  day: number;
  phase: DayPhase;
  players: Player[];
  relationships: RelationshipMatrix;
  contracts: SecretContract[];
  actionPoints: number;
  socialSignals: MainSocialSignal[];
  developerSkipMain: boolean;
  mainMatchId: string;
  settledMainMatchIds: string[];
  mainBurnCounts: Record<string, Record<string, number>>;
  mainResult: DebugMainResult | null;
  eliminationPair: [string, string] | null;
  duelId: number;
  settledDuelIds: number[];
  burnedPlayerIds: string[];
  log: string[];
  championId: string | null;
  endReason: 'HUMAN_ELIMINATED' | 'CHAMPION' | null;
  finalStage: 'NONE' | 'SEMIFINAL' | 'FINAL';
  finalByeId: string | null;
  lastDuelResult: MinigameResult | null;
  /** P3 lives after the three-day champion, never changes earlier daily scheduling. */
  overrideEligibleAtFinal?: boolean;
  overrideStage?: 'HIJACK' | 'BATTLE' | 'COMPLETE';
  ending?: 'NORMAL' | 'TRUE' | 'MIRROR_DEFEAT';
  runProfile?: Partial<PlayerProfile>;
  mirrorScores?: { human: number; ai: number };
  developerOverridePreview?: boolean;
  /** P2 metadata is optional so all P0/P1 rule snapshots remain valid. */
  pendingGlyphs?: Exclude<GlyphId, 'NONE'>[];
  metaProcessedEventIds?: string[];
  wasDetainedToday?: boolean;
  blackBoxCards?: {
    id: string;
    kind: 'RESOURCE_CACHE';
    claimedNightId: string;
    isUsed: boolean;
  }[];
}
