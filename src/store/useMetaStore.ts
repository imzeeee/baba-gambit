import {createSeededRng as deterministicFallback} from '../utils/rng';
import { create, type StoreApi, type UseBoundStore } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import { BLACK_BOX_ARCHIVES } from '../data/archives';
import {
  emptyPuzzleSlots, generateOverrideCode, isCircuitClosed, isPieceRotation,
  isPuzzleGlyph, placePuzzlePiece, removePuzzleSlot, rotatePuzzleSlot,
} from '../meta/pieces';
import type { PieceItem } from '../types/game';
import type { ArchiveId, MetaState, PlayerProfile, PuzzleGlyphId } from '../types/meta';
import {V40_PROFILE_FIELDS} from '../v40/profileFields';

export const META_STORAGE_KEY = 'black-box-protocol-meta-v1';
const VERSION = 2;
const EXTRA_PROFILE_FIELDS=['sniperHands','sniperRaises','sniperShots','sniperHits','sniperPeeks','sniperLures','siegeMoves','siegeWalls','siegeBlasts','siegeTerritory','siegeZeroMoves','unknownMoves','unknownTriggers','unknownPushes','unknownExiles','unknownDecodes','auditRounds','auditCorrect','auditQuestions','auditExposures','auditChecks','smugglingRounds','smugglingLoads','smugglingDoubts','smugglingEmptyTraps','smugglingTips','smugglingScans','uniqueRounds','uniqueWins','uniqueCollisions','uniqueEscorts','uniquePeeks','timeRounds','timeWins','timeSecondsSpent','timeZeroBids','timePeeks','timeTraps','commonsRounds','commonsRaids','commonsPacts','commonsBetrayals','meanGuesses','meanExactHits','pokerHands','pokerFolds','pokerRaises','pokerBluffs','cipherGuesses','cipherSolved',
  'horseTrades','horseDumps','horsePacts','horseBetrayals','horseIntelPeeks','contactRounds','contactAccepted','contactTests','contactPacts','contactInfectedBetrayals',
  'rpsRounds','rpsRaises','rpsFolds','rpsLocks','rpsRock','rpsScissors','rpsPaper','diceCalls','diceChallenges','diceChallengeWins','diceBluffs','dicePeeks','diceRounds',
  'formulaRounds','formulaExactHits','formulaBids','formulaBidSpent','formulaPacts','formulaBetrayals','formulaBurns',
  'shogiMoves','shogiCaptures','shogiDrops','shogiUndos','shogiTryWins','flipMoves','flipCaptured','flipCornerMoves','flipPeeks',...V40_PROFILE_FIELDS] as const;
const SOURCES: readonly PieceItem['source'][] = ['MAIN_MATCH', 'DEATH_MATCH', 'ZERO_BETRAYAL', 'COMEBACK', 'TRADE'];

export const EMPTY_PLAYER_PROFILE: Readonly<PlayerProfile> = {
  seasonsPlayed: 0, bluffsAttempted: 0, bluffsCaught: 0, betrayalsCommitted: 0, piecesBurned: 0,
  cardsPlayed: 0, highCardsPlayed: 0, auctionsPlayed: 0, bidsPlaced: 0, bidChipsSpent: 0,
  bidBudgetTotal: 0, bidAggressionTotal: 0, votesCast: 0, declarationsMade: 0, bluffOpportunities: 0,
  agreementsMade: 0,
  blackCardsPlayed: 0, colorCardsObserved: 0, lateCardsPlayed: 0, lateBlackCardsPlayed: 0,
};

export interface MetaActions {
  observePieces: (pieces: readonly PieceItem[]) => void;
  flipImprint: (pieceId: string) => void;
  placeImprint: (pieceId: string, slotIndex: number) => void;
  rotateSlot: (slotIndex: number) => void;
  removeSlot: (slotIndex: number) => void;
  unlockNextArchive: (eventId: string) => ArchiveId | null;
  recordProfile: (delta: Partial<PlayerProfile>, eventId: string) => void;
  unlockTrueEnding: (runId: string, now?: number) => void;
  resetAllProgress: () => void;
}
export type MetaStore = MetaState & MetaActions;

export interface MetaStoreOptions {
  storage?: StateStorage | null;
  saveId?: string;
  storageKey?: string;
}

function createSaveId(): string {
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID() : `save-${Date.now().toString(36)}-${deterministicFallback('src/store/useMetaStore.ts')().toString(36).slice(2, 12)}`;
}

/** Permission-denied or corrupted local storage falls back to a session-local copy. */
function safeStorage(provided: StateStorage | null | undefined): StateStorage {
  const fallback = new Map<string, string>();
  const resolve = () => provided === undefined ? typeof window === 'undefined' ? null : window.localStorage : provided;
  return {
    getItem: (name) => {
      try {
        const raw = resolve()?.getItem(name) ?? fallback.get(name) ?? null;
        if (raw instanceof Promise) { void raw.catch(() => undefined); return fallback.get(name) ?? null; }
        if (typeof raw !== 'string') return fallback.get(name) ?? null;
        JSON.parse(raw);
        fallback.set(name, raw);
        return raw;
      } catch { return fallback.get(name) ?? null; }
    },
    setItem: (name, value) => {
      fallback.set(name, value);
      try { const result = resolve()?.setItem(name, value); if (result instanceof Promise) void result.catch(() => undefined); } catch { /* Retain in-memory progress. */ }
    },
    removeItem: (name) => {
      fallback.delete(name);
      try { const result = resolve()?.removeItem(name); if (result instanceof Promise) void result.catch(() => undefined); } catch { /* Storage may be disabled by browser policy. */ }
    },
  };
}

function initialState(saveId: string): MetaState {
  return {
    saveId, overrideCode: generateOverrideCode(saveId), unlockedArchives: [],
    trueEndingUnlocked: false, playerProfile: { ...EMPTY_PLAYER_PROFILE }, imprints: [], imprintSourceIds: {},
    puzzleSlots: emptyPuzzleSlots(), puzzleSolved: false, processedEventIds: [],
  };
}

function asRecord(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

/** Read only known fields, rebuild derived code, and reject impossible imported puzzle cells. */
export function sanitizeMetaState(value: unknown, fallback: MetaState): MetaState {
  const saved = asRecord(value);
  const saveId = typeof saved.saveId === 'string' && saved.saveId.trim().length > 0 && saved.saveId.length <= 200 ? saved.saveId : fallback.saveId;
  const imprints: PieceItem[] = [];
  if (Array.isArray(saved.imprints)) for (const item of saved.imprints) {
    const piece = asRecord(item);
    if (!isPuzzleGlyph(piece.glyphId) || imprints.some((entry) => entry.glyphId === piece.glyphId)) continue;
    imprints.push({
      id: `imprint-${piece.glyphId}`, glyphId: piece.glyphId,
      source: SOURCES.includes(piece.source as PieceItem['source']) ? piece.source as PieceItem['source'] : 'MAIN_MATCH',
      isFlipped: piece.isFlipped === true, rotation: isPieceRotation(piece.rotation) ? piece.rotation : 0,
    });
  }
  const slots = emptyPuzzleSlots();
  if (Array.isArray(saved.puzzleSlots) && saved.puzzleSlots.length === 4) saved.puzzleSlots.forEach((value, index) => {
    const slot = asRecord(value);
    const piece = imprints.find((entry) => entry.id === slot.pieceId && entry.glyphId === slot.glyphId && entry.isFlipped);
    if (piece && isPuzzleGlyph(piece.glyphId) && isPieceRotation(slot.rotation)
      && !slots.some((entry) => entry.pieceId === piece.id)) slots[index] = { pieceId: piece.id, glyphId: piece.glyphId, rotation: slot.rotation };
  });
  const archiveValues = Array.isArray(saved.unlockedArchives) ? saved.unlockedArchives : [];
  const unlockedArchives: ArchiveId[] = [];
  for (const archive of BLACK_BOX_ARCHIVES) {
    if (!archiveValues.includes(archive.id)) break;
    unlockedArchives.push(archive.id);
  }
  const profileValues = asRecord(saved.playerProfile);
  const playerProfile = { ...EMPTY_PLAYER_PROFILE };
  for(const key of EXTRA_PROFILE_FIELDS) {
    const n=profileValues[key];if(typeof n==='number'&&Number.isFinite(n)&&n>=0) playerProfile[key]=Math.min(n,Number.MAX_SAFE_INTEGER);
  }
  for (const key of Object.keys(playerProfile) as (keyof PlayerProfile)[]) {
    const current = profileValues[key];
    if (typeof current === 'number' && Number.isFinite(current) && current >= 0) playerProfile[key] = Math.min(current, Number.MAX_SAFE_INTEGER);
  }
  const imprintSourceIds: Record<string, PuzzleGlyphId> = {};
  for (const [id, glyph] of Object.entries(asRecord(saved.imprintSourceIds))) {
    if (id !== '__proto__' && id !== 'constructor' && isPuzzleGlyph(glyph)) imprintSourceIds[id] = glyph;
  }
  const processedEventIds = Array.isArray(saved.processedEventIds)
    ? [...new Set(saved.processedEventIds.filter((entry): entry is string => typeof entry === 'string' && entry.length > 0 && entry.length <= 300))] : [];
  const badge = asRecord(saved.trueEndingBadge);
  const trueEndingBadge = typeof badge.runId === 'string' && badge.runId.length > 0 && badge.runId.length <= 200
    && typeof badge.unlockedAt === 'number' && Number.isFinite(badge.unlockedAt) && badge.unlockedAt >= 0
    ? { runId: badge.runId, unlockedAt: badge.unlockedAt } : undefined;
  return {
    ...fallback, saveId, overrideCode: generateOverrideCode(saveId), imprints, imprintSourceIds,
    unlockedArchives, playerProfile, puzzleSlots: slots,
    puzzleSolved: (saved.puzzleSolved === true && imprints.length === 4 && imprints.every((piece) => piece.isFlipped)) || isCircuitClosed(slots),
    processedEventIds,
    trueEndingUnlocked: saved.trueEndingUnlocked === true && Boolean(trueEndingBadge),
    trueEndingBadge,
  };
}

export function createMetaStore(options: MetaStoreOptions = {}): UseBoundStore<StoreApi<MetaStore>> {
  const initial = initialState(options.saveId ?? createSaveId());
  const storage = safeStorage(options.storage);
  const useStore = create<MetaStore>()(persist((set, get) => ({
    ...initial,
    observePieces: (pieces) => {
      const state = get();
      const imprints = state.imprints.map((piece) => ({ ...piece }));
      const imprintSourceIds = { ...state.imprintSourceIds };
      let changed = false;
      for (const piece of pieces) {
        if (!isPuzzleGlyph(piece.glyphId)) continue;
        const existing = imprints.find((entry) => entry.glyphId === piece.glyphId);
        if (!existing) { imprints.push({ ...piece, id: `imprint-${piece.glyphId}`, rotation: 0 }); changed = true; }
        else if (piece.isFlipped && !existing.isFlipped) { existing.isFlipped = true; changed = true; }
        if (piece.id !== '__proto__' && piece.id !== 'constructor' && imprintSourceIds[piece.id] !== piece.glyphId) {
          imprintSourceIds[piece.id] = piece.glyphId; changed = true;
        }
      }
      if (changed) set({ imprints, imprintSourceIds });
    },
    flipImprint: (pieceId) => {
      const state = get();
      const glyph = state.imprintSourceIds[pieceId];
      const piece = state.imprints.find((entry) => entry.id === pieceId || entry.glyphId === glyph);
      if (!piece) throw new Error('未记录这枚匹斯的暗纹。');
      if (!piece.isFlipped) set({ imprints: state.imprints.map((entry) => entry.id === piece.id ? { ...entry, isFlipped: true } : entry) });
    },
    placeImprint: (pieceId, slotIndex) => {
      const state = get();
      const piece = state.imprints.find((entry) => entry.id === pieceId);
      if (!piece) throw new Error('请先选择一枚已保存的暗纹拓印。');
      const puzzleSlots = placePuzzlePiece(state.puzzleSlots, piece, slotIndex);
      set({ puzzleSlots, puzzleSolved: state.puzzleSolved || isCircuitClosed(puzzleSlots) });
    },
    rotateSlot: (slotIndex) => {
      const state = get();
      const puzzleSlots = rotatePuzzleSlot(state.puzzleSlots, slotIndex);
      set({ puzzleSlots, puzzleSolved: state.puzzleSolved || isCircuitClosed(puzzleSlots) });
    },
    removeSlot: (slotIndex) => set({ puzzleSlots: removePuzzleSlot(get().puzzleSlots, slotIndex) }),
    unlockNextArchive: (eventId) => {
      const state = get();
      const key = `archive:${eventId}`;
      if (!eventId.trim() || state.processedEventIds.includes(key)) return null;
      const archive = BLACK_BOX_ARCHIVES.find((entry) => !state.unlockedArchives.includes(entry.id));
      set({ unlockedArchives: archive ? [...state.unlockedArchives, archive.id] : state.unlockedArchives,
        processedEventIds: [...state.processedEventIds, key] });
      return archive?.id ?? null;
    },
    recordProfile: (delta, eventId) => {
      const state = get();
      const key = `profile:${eventId}`;
      if (!eventId.trim() || state.processedEventIds.includes(key)) return;
      const playerProfile = { ...state.playerProfile };
      for (const field of Object.keys(delta)) {
        if (!Object.hasOwn(EMPTY_PLAYER_PROFILE, field)&&!EXTRA_PROFILE_FIELDS.includes(field as typeof EXTRA_PROFILE_FIELDS[number])) throw new Error('画像统计字段无效。');
        const value = delta[field as keyof PlayerProfile];
        if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) throw new Error('画像变化必须为有限非负数字。');
        playerProfile[field as keyof PlayerProfile] = Math.min(Number.MAX_SAFE_INTEGER, (playerProfile[field as keyof PlayerProfile]??0) + value);
      }
      if (Object.keys(playerProfile).every((field) => playerProfile[field as keyof PlayerProfile] === state.playerProfile[field as keyof PlayerProfile])) return;
      set({ playerProfile, processedEventIds: [...state.processedEventIds, key] });
    },
    unlockTrueEnding: (runId, now = Date.now()) => {
      if (!runId.trim() || runId.length > 200 || !Number.isFinite(now) || now < 0) throw new Error('真结局记录无效。');
      if (get().trueEndingUnlocked) return;
      set({ trueEndingUnlocked: true, trueEndingBadge: { runId, unlockedAt: now } });
    },
    resetAllProgress: () => set({ ...initialState(createSaveId()), trueEndingBadge: undefined }),
  }), {
    name: options.storageKey ?? META_STORAGE_KEY, version: VERSION,
    storage: createJSONStorage(() => storage),
    merge: (persisted, current) => ({ ...current, ...sanitizeMetaState(persisted, initial) }),
    migrate: (persisted) => sanitizeMetaState(persisted, initial),
    partialize: (state) => ({
      saveId: state.saveId, overrideCode: state.overrideCode, unlockedArchives: state.unlockedArchives,
      playerProfile: state.playerProfile, trueEndingUnlocked: state.trueEndingUnlocked,
      trueEndingBadge: state.trueEndingBadge, imprints: state.imprints,
      imprintSourceIds: state.imprintSourceIds, puzzleSlots: state.puzzleSlots, puzzleSolved: state.puzzleSolved,
      processedEventIds: state.processedEventIds,
    }),
  }));
  // Persist the initial identity too, even if the user has not earned or opened anything yet.
  useStore.setState({ saveId: useStore.getState().saveId });
  return useStore;
}

export const useMetaStore = createMetaStore();
