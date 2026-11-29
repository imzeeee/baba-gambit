import type { GlyphId, PieceItem } from './game';

export type ArchiveId = '01' | '02' | '03' | '04';
export type PuzzleGlyphId = Exclude<GlyphId, 'NONE'>;

export interface PlayerProfile {
  seasonsPlayed: number;
  bluffsAttempted: number;
  bluffsCaught: number;
  betrayalsCommitted: number;
  piecesBurned: number;
  cardsPlayed: number;
  highCardsPlayed: number;
  auctionsPlayed: number;
  bidsPlaced: number;
  bidChipsSpent: number;
  bidBudgetTotal: number;
  bidAggressionTotal: number;
  votesCast: number;
  declarationsMade: number;
  bluffOpportunities: number;
  agreementsMade: number;
  blackCardsPlayed: number;
  colorCardsObserved: number;
  lateCardsPlayed: number;
  lateBlackCardsPlayed: number;
}

export interface PuzzleSlot {
  pieceId: string | null;
  glyphId: PuzzleGlyphId | null;
  rotation: 0 | 90 | 180 | 270;
}

export interface BlackBoxArchive {
  id: ArchiveId;
  title: string;
  content: string;
}

export interface MetaState {
  unlockedArchives: ArchiveId[];
  playerProfile: PlayerProfile;
  overrideCode: string;
  trueEndingUnlocked: boolean;
  saveId: string;
  imprints: PieceItem[];
  imprintSourceIds: Record<string, PuzzleGlyphId>;
  puzzleSlots: PuzzleSlot[];
  puzzleSolved: boolean;
  processedEventIds: string[];
  trueEndingBadge?: { runId: string; unlockedAt: number };
}

export interface NightTerminalState {
  puzzleKind: 'LIGHTS_OUT' | 'MASTERMIND';
  isDetained: boolean;
  isUnlocked: boolean;
  remainingSteps: number;
  remainingSeconds: number | null;
}
