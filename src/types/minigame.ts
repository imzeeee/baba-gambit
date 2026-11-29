import type { ComponentType } from 'react';
import type { AllianceContract, PieceItem, Player } from './game';
import type { PlayerProfile } from './meta';
import type { DifficultyLevel } from '../v2/types';
import type { MatchModifier, PluginRuntimeSnapshot } from '../v2/pluginTypes';

export interface MinigameResult {
  /** Private aggregate observations for future meta progression; never expose hidden moves. */
  profileDelta?: Partial<PlayerProfile>;
  winnerIds: string[];
  loserId: string;
  detainedPlayerId?: string;
  pieceRewards: Record<string, PieceItem[]>;
  playerStatsDelta: {
    bluffsAttempted: number;
    bluffsCaught: number;
    betrayalsCommitted: number;
    piecesBurned: number;
  };
  summaryLog: string[];
}

export interface MinigamePluginProps {
  matchId?: string;
  difficulty?: DifficultyLevel;
  rngSeed?: number;
  profileSnapshot?: Partial<PlayerProfile>;
  runtime?: PluginRuntimeSnapshot;
  onRuntimeChange?: (snapshot: PluginRuntimeSnapshot) => void;
  modifier?: MatchModifier;
  players: Player[];
  contracts: AllianceContract[];
  day: number;
  activeModifierId?: string;
  onBurnPiece: (playerId: string, reason: string) => boolean;
  onComplete: (result: MinigameResult) => void;
}

export interface MinigameDefinition {
  id: string;
  title: string;
  kind: 'MAIN_MATCH' | 'DEATH_MATCH';
  View: ComponentType<MinigamePluginProps>;
}
