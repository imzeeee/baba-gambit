import type { ComponentType } from 'react';
import type { AllianceContract, PieceItem, Player } from './game';
import type { PlayerProfile } from './meta';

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
