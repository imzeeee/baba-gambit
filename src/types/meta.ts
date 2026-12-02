import type { GlyphId, PieceItem } from './game';

export type ArchiveId = '01' | '02' | '03' | '04';
export type PuzzleGlyphId = Exclude<GlyphId, 'NONE'>;

export interface PlayerProfile {
  sniperHands?:number;sniperRaises?:number;sniperShots?:number;sniperHits?:number;sniperPeeks?:number;sniperLures?:number;siegeMoves?:number;siegeWalls?:number;siegeBlasts?:number;siegeTerritory?:number;siegeZeroMoves?:number;unknownMoves?:number;unknownTriggers?:number;unknownPushes?:number;unknownExiles?:number;unknownDecodes?:number;
  auditRounds?:number;auditCorrect?:number;auditQuestions?:number;auditExposures?:number;auditChecks?:number;
  smugglingRounds?:number;smugglingLoads?:number;smugglingDoubts?:number;smugglingEmptyTraps?:number;smugglingTips?:number;smugglingScans?:number;
  uniqueRounds?:number;uniqueWins?:number;uniqueCollisions?:number;uniqueEscorts?:number;uniquePeeks?:number;
  timeRounds?:number;timeWins?:number;timeSecondsSpent?:number;timeZeroBids?:number;timePeeks?:number;timeTraps?:number;
  formulaRounds?:number; formulaExactHits?:number; formulaBids?:number; formulaBidSpent?:number; formulaPacts?:number; formulaBetrayals?:number; formulaBurns?:number;
  shogiMoves?:number; shogiCaptures?:number; shogiDrops?:number; shogiUndos?:number; shogiTryWins?:number;
  flipMoves?:number; flipCaptured?:number; flipCornerMoves?:number; flipPeeks?:number;
  horseTrades?:number; horseDumps?:number; horsePacts?:number; horseBetrayals?:number; horseIntelPeeks?:number;
  contactRounds?:number; contactAccepted?:number; contactTests?:number; contactPacts?:number; contactInfectedBetrayals?:number;
  rpsRounds?:number; rpsRaises?:number; rpsFolds?:number; rpsLocks?:number; rpsRock?:number; rpsScissors?:number; rpsPaper?:number;
  diceCalls?:number; diceChallenges?:number; diceChallengeWins?:number; diceBluffs?:number; dicePeeks?:number; diceRounds?:number;
  commonsRounds?:number; commonsRaids?:number; commonsPacts?:number; commonsBetrayals?:number; meanGuesses?:number; meanExactHits?:number;
  pokerHands?:number; pokerFolds?:number; pokerRaises?:number; pokerBluffs?:number;
  cipherGuesses?:number; cipherSolved?:number;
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
