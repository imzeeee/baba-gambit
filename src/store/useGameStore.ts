import { create } from 'zustand';
import type { DayPhase, PieceItem, Player } from '../types/game';
import type { MinigameResult } from '../types/minigame';

export type DuelMode = 'standard' | 'practice';

function testPiece(owner: string): PieceItem {
  return { id: `${owner}-practice-piece`, source: 'TRADE', glyphId: 'NONE', isFlipped: false, rotation: 0 };
}

export function createParticipants(mode: DuelMode): Player[] {
  const common = {
    isAlive: true, hasImmunity: false, isDetained: false, tempChips: 0,
    emotion: 'calm' as const, isTilted: false,
  };
  const memory = () => ({ observedPlayerBluffs: 0, observedPlayerBetrayals: 0, trustTowardPlayer: 0, grudgeByTarget: {} });
  return [
    {
      ...common, id: 'human', name: '你', codename: '06', roleTitle: '未知变量', isHuman: true,
      pieces: mode === 'practice' ? [testPiece('human')] : [],
      personality: { logic: 0.7, risk: 0.5, loyalty: 0.5, vengeance: 0.3 },
      memory: memory(), avatarSeed: 'subject-06',
    },
    {
      ...common, id: 'lu-xiao', name: '陆骁', codename: '02', roleTitle: '地下德扑手', isHuman: false,
      pieces: mode === 'practice' ? [testPiece('lu-xiao')] : [],
      personality: { logic: 0.42, risk: 0.88, loyalty: 0.45, vengeance: 0.50 },
      memory: memory(), avatarSeed: 'lu-xiao-gambler',
    },
  ];
}

interface GameStore {
  session: number;
  mode: DuelMode;
  day: number;
  phase: DayPhase;
  players: Player[];
  result: MinigameResult | null;
  startDuel: (mode: DuelMode) => void;
  burnPiece: (playerId: string, reason: string) => boolean;
  completeDuel: (result: MinigameResult) => void;
}

export const useGameStore = create<GameStore>((set, get) => ({
  session: 1,
  mode: 'standard',
  day: 1,
  phase: 'DEATH_MATCH',
  players: createParticipants('standard'),
  result: null,
  startDuel: (mode) => set((state) => ({
    session: state.session + 1, mode, day: mode === 'practice' ? 2 : 1,
    phase: 'DEATH_MATCH', players: createParticipants(mode), result: null,
  })),
  burnPiece: (playerId, reason) => {
    const state = get();
    const player = state.players.find((entry) => entry.id === playerId);
    if (state.result || state.phase !== 'DEATH_MATCH' || !player?.isAlive || !player.pieces.length || !reason.trim()) return false;
    set({ players: state.players.map((entry) => entry.id === playerId ? { ...entry, pieces: entry.pieces.slice(1) } : entry) });
    return true;
  },
  completeDuel: (result) => {
    const state = get();
    if (state.result || result.winnerIds.length !== 1) return;
    const winnerId = result.winnerIds[0];
    const loser = state.players.find((player) => player.id === result.loserId);
    if (!loser || winnerId === loser.id || !state.players.some((player) => player.id === winnerId)) return;
    set({
      result,
      phase: 'SEASON_END',
      players: state.players.map((player) => {
        if (player.id === loser.id) return { ...player, pieces: [], isAlive: false, tempChips: 0, emotion: 'tilt' };
        if (player.id === winnerId) return { ...player, pieces: [...player.pieces, ...loser.pieces], tempChips: 0, emotion: 'smirk' };
        return player;
      }),
    });
  },
}));
