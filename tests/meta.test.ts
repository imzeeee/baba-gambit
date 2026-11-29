import assert from 'node:assert/strict';
import test from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import React, { createElement } from 'react';
import type { StateStorage } from 'zustand/middleware';
import { BLACK_BOX_ARCHIVES } from '../src/data/archives';
import ArchiveReader from '../src/meta/ArchiveReader';
import PieceTrayModal from '../src/meta/PieceTrayModal';
import {
  GLYPH_ORDER, GLYPH_TARGET_ROTATIONS, emptyPuzzleSlots, generateOverrideCode,
  isCircuitClosed, placePuzzlePiece, removePuzzleSlot, rotatePuzzleSlot,
} from '../src/meta/pieces';
import { createMetaStore, META_STORAGE_KEY, useMetaStore } from '../src/store/useMetaStore';
import type { PieceItem } from '../src/types/game';
import type { PuzzleGlyphId, PuzzleSlot } from '../src/types/meta';

const useClientSnapshot: typeof React.useSyncExternalStore = (_subscribe, getSnapshot) => getSnapshot();

class MemoryStorage implements StateStorage {
  values = new Map<string, string>();
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, value); }
  removeItem(key: string) { this.values.delete(key); }
}

function piece(glyph: PieceItem['glyphId'], id = `physical-${glyph}`): PieceItem {
  return { id, source: 'MAIN_MATCH', glyphId: glyph, isFlipped: false, rotation: 0 };
}

function closedSlots(): PuzzleSlot[] {
  return GLYPH_ORDER.map((glyph) => ({ pieceId: `imprint-${glyph}`, glyphId: glyph, rotation: GLYPH_TARGET_ROTATIONS[glyph] }));
}

function permutations(values: readonly PuzzleGlyphId[]): PuzzleGlyphId[][] {
  return values.length === 0 ? [[]] : values.flatMap((value) => permutations(values.filter((entry) => entry !== value)).map((rest) => [value, ...rest]));
}

test('four correct quadrants and four target rotations are required for a closed circuit', () => {
  assert.equal(isCircuitClosed(closedSlots()), true);
  assert.equal(isCircuitClosed([]), false);
  assert.equal(isCircuitClosed(emptyPuzzleSlots()), false);
  assert.equal(isCircuitClosed([...closedSlots(), closedSlots()[0]!]), false);
  const duplicate = closedSlots();
  duplicate[3] = { ...duplicate[3]!, pieceId: duplicate[0]!.pieceId };
  assert.equal(isCircuitClosed(duplicate), false);
});

test('every misplaced glyph or incorrect quarter-turn fails, across all 6144 possible arrangements', () => {
  let solutions = 0;
  for (const ordering of permutations(GLYPH_ORDER)) for (let angles = 0; angles < 256; angles++) {
    const slots = ordering.map((glyph, index) => ({ pieceId: `piece-${glyph}`, glyphId: glyph,
      rotation: (((angles >> (index * 2)) & 3) * 90) as PieceItem['rotation'] }));
    if (isCircuitClosed(slots)) solutions++;
  }
  assert.equal(solutions, 1);
});

test('placing a known imprint is immutable and moving it never duplicates one fragment in two slots', () => {
  const original = emptyPuzzleSlots();
  const known = { ...piece('A'), isFlipped: true };
  assert.throws(() => placePuzzlePiece(original, piece('A'), 0));
  assert.throws(() => placePuzzlePiece(original, { ...piece('NONE'), isFlipped: true }, 0));
  const placed = placePuzzlePiece(original, known, 0);
  const moved = placePuzzlePiece(placed, known, 3);
  assert.equal(placed[0]!.glyphId, 'A');
  assert.equal(moved[0]!.glyphId, null);
  assert.equal(moved[3]!.glyphId, 'A');
  assert.deepEqual(original, emptyPuzzleSlots());
  assert.throws(() => placePuzzlePiece(original, known, -1));
});

test('slot rotation advances clockwise in exact ninety-degree steps and removal preserves other cells', () => {
  const original = closedSlots();
  let rotating = original;
  for (const angle of [90, 180, 270, 0]) {
    rotating = rotatePuzzleSlot(rotating, 0);
    assert.equal(rotating[0]!.rotation, angle);
  }
  assert.deepEqual(rotating, original);
  const removed = removePuzzleSlot(rotating, 1);
  assert.equal(removed[1]!.pieceId, null);
  assert.deepEqual(removed[2], original[2]);
  assert.throws(() => rotatePuzzleSlot(removed, 1));
  assert.throws(() => rotatePuzzleSlot(rotating, 4));
});

test('override codes are exactly four unambiguous characters and stable per distinct save identity', () => {
  const first = generateOverrideCode('save-alpha');
  assert.match(first, /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}$/);
  assert.equal(first, generateOverrideCode('save-alpha'));
  assert.notEqual(first, generateOverrideCode('save-beta'));
  assert.throws(() => generateOverrideCode(''));
});

test('observing real currency preserves every physical count, source, id and flip flag while backing up one copy per glyph', () => {
  const store = createMetaStore({ storage: null, saveId: 'physical' });
  const coins = [piece('NONE'), piece('A'), piece('A', 'another-a')];
  const original = structuredClone(coins);
  store.getState().observePieces(coins);
  store.getState().observePieces(coins);
  assert.equal(store.getState().imprints.length, 1);
  assert.equal(store.getState().imprints[0]!.id, 'imprint-A');
  assert.equal(store.getState().imprints[0]!.isFlipped, false);
  assert.deepEqual(coins, original);
  assert.equal(coins.length, 3);
});

test('the first save identity persists even before the player has obtained a single piece', () => {
  const storage = new MemoryStorage();
  const first = createMetaStore({ storage, saveId: 'stable-first' });
  const second = createMetaStore({ storage, saveId: 'discarded-reload-fallback' });
  assert.equal(second.getState().saveId, first.getState().saveId);
  assert.equal(second.getState().overrideCode, first.getState().overrideCode);
  assert.equal(second.getState().imprints.length, 0);
  assert.ok(storage.getItem(META_STORAGE_KEY));
});

test('cross-season imprints survive the original coin being spent, transferred or absent after reload', () => {
  const storage = new MemoryStorage();
  const first = createMetaStore({ storage, saveId: 'cross-season' });
  first.getState().observePieces([piece('A'), piece('B')]);
  first.getState().observePieces([]);
  const next = createMetaStore({ storage, saveId: 'new-fallback' });
  assert.deepEqual(next.getState().imprints.map((entry) => entry.glyphId), ['A', 'B']);
  assert.equal(next.getState().puzzleSolved, false);
});

test('flipping an original coin id records a permanent inspection without exposing uninspected fragments', () => {
  const store = createMetaStore({ storage: null, saveId: 'flip' });
  store.getState().observePieces([piece('A')]);
  assert.throws(() => store.getState().placeImprint('imprint-A', 0));
  store.getState().flipImprint('physical-A');
  assert.equal(store.getState().imprints[0]!.isFlipped, true);
  store.getState().flipImprint('imprint-A');
  assert.equal(store.getState().imprints[0]!.isFlipped, true);
  assert.throws(() => store.getState().flipImprint('missing'));
});

test('a solved circuit, inspected fragments and its code survive reload even if the physical faces are front-side again', () => {
  const storage = new MemoryStorage();
  const store = createMetaStore({ storage, saveId: 'solved' });
  const coins = GLYPH_ORDER.map((glyph) => piece(glyph));
  store.getState().observePieces(coins);
  GLYPH_ORDER.forEach((glyph, index) => {
    store.getState().flipImprint(`imprint-${glyph}`);
    store.getState().placeImprint(`imprint-${glyph}`, index);
    for (let turns = 0; turns < index; turns++) store.getState().rotateSlot(index);
  });
  assert.equal(store.getState().puzzleSolved, true);
  store.getState().observePieces(coins); // Original currency is allowed to stay on its front face.
  store.getState().flipImprint('imprint-D'); // An already inspected item remains inspected.
  const restored = createMetaStore({ storage, saveId: 'unused' });
  assert.equal(restored.getState().puzzleSolved, true);
  assert.equal(isCircuitClosed(restored.getState().puzzleSlots), true);
  assert.equal(restored.getState().overrideCode, store.getState().overrideCode);
  restored.getState().removeSlot(0);
  assert.equal(restored.getState().puzzleSolved, true, 'The already discovered code remains recorded after disassembly.');
});

test('archive recovery is ordered, one file per event, idempotent across reload and capped at four', () => {
  const storage = new MemoryStorage();
  const first = createMetaStore({ storage, saveId: 'archives' });
  assert.equal(first.getState().unlockNextArchive('night-1'), '01');
  assert.equal(first.getState().unlockNextArchive('night-1'), null);
  const restored = createMetaStore({ storage, saveId: 'ignored' });
  assert.equal(restored.getState().unlockNextArchive('night-1'), null);
  assert.equal(restored.getState().unlockNextArchive('night-2'), '02');
  assert.equal(restored.getState().unlockNextArchive('night-3'), '03');
  assert.equal(restored.getState().unlockNextArchive('night-4'), '04');
  assert.equal(restored.getState().unlockNextArchive('night-5'), null);
  assert.deepEqual(restored.getState().unlockedArchives, ['01', '02', '03', '04']);
  assert.equal(restored.getState().trueEndingUnlocked, false);
});

test('profile counters accept fractional bid aggression and deduplicate real events across storage reloads', () => {
  const storage = new MemoryStorage();
  const first = createMetaStore({ storage, saveId: 'profile' });
  const delta = { bidsPlaced: 2, bidAggressionTotal: 0.75, bidChipsSpent: 9, bluffOpportunities: 2, bluffsAttempted: 1 };
  first.getState().recordProfile(delta, 'main-1');
  first.getState().recordProfile(delta, 'main-1');
  const restored = createMetaStore({ storage });
  restored.getState().recordProfile(delta, 'main-1');
  restored.getState().recordProfile({ agreementsMade: 2, betrayalsCommitted: 1 }, 'pacts-1');
  assert.equal(restored.getState().playerProfile.bidAggressionTotal, 0.75);
  assert.equal(restored.getState().playerProfile.bidsPlaced, 2);
  assert.equal(restored.getState().playerProfile.bluffsAttempted, 1);
  assert.equal(restored.getState().playerProfile.agreementsMade, 2);
  assert.equal(restored.getState().playerProfile.betrayalsCommitted, 1);
});

test('invalid or inherited profile keys fail atomically, and all-zero observations create no event noise', () => {
  const store = createMetaStore({ storage: null, saveId: 'validation' });
  const initial = store.getState();
  assert.throws(() => initial.recordProfile({ bidsPlaced: -1 }, 'invalid'));
  assert.throws(() => initial.recordProfile({ bidAggressionTotal: Number.NaN }, 'invalid'));
  assert.throws(() => initial.recordProfile({ toString: 1 } as never, 'invalid'));
  assert.strictEqual(store.getState(), initial);
  initial.recordProfile({ bidsPlaced: 0, bidAggressionTotal: 0 }, 'empty-1');
  assert.strictEqual(store.getState(), initial);
  assert.deepEqual(store.getState().processedEventIds, []);
});

test('malformed JSON repairs to a safe fresh save without crashing game initialization', () => {
  const storage = new MemoryStorage();
  storage.setItem(META_STORAGE_KEY, '{broken');
  const store = createMetaStore({ storage, saveId: 'repair' });
  assert.equal(store.getState().saveId, 'repair');
  assert.deepEqual(store.getState().unlockedArchives, []);
  assert.doesNotThrow(() => JSON.parse(storage.getItem(META_STORAGE_KEY)!));
});

test('schema migration validates archives, fragments, rotations and numeric data instead of trusting corrupted fields', () => {
  const storage = new MemoryStorage();
  storage.setItem(META_STORAGE_KEY, JSON.stringify({ version: 0, state: {
    saveId: 'migrated', overrideCode: 'FAKE', trueEndingUnlocked: true,
    unlockedArchives: ['04'], playerProfile: { bidsPlaced: -12, bidAggressionTotal: 0.5 },
    imprints: [piece('A'), piece('A'), { ...piece('B'), glyphId: 'X' }],
    puzzleSlots: closedSlots(), processedEventIds: [null, '', 'event', 'event'],
  } }));
  const state = createMetaStore({ storage, saveId: 'fallback' }).getState();
  assert.equal(state.saveId, 'migrated');
  assert.equal(state.overrideCode, generateOverrideCode('migrated'));
  assert.deepEqual(state.unlockedArchives, []);
  assert.equal(state.playerProfile.bidsPlaced, 0);
  assert.equal(state.playerProfile.bidAggressionTotal, 0.5);
  assert.equal(state.imprints.length, 1);
  assert.deepEqual(state.puzzleSlots, emptyPuzzleSlots());
  assert.deepEqual(state.processedEventIds, ['event']);
  assert.equal(state.trueEndingUnlocked, false);
});

test('browser storage denial retains usable in-memory progress and never prevents the application from playing', () => {
  const storage: StateStorage = {
    getItem() { throw new Error('SecurityError'); },
    setItem() { throw new Error('QuotaExceededError'); },
    removeItem() { throw new Error('SecurityError'); },
  };
  const store = createMetaStore({ storage, saveId: 'blocked' });
  assert.doesNotThrow(() => store.getState().observePieces([piece('C')]));
  assert.equal(store.getState().unlockNextArchive('night-1'), '01');
  store.getState().recordProfile({ seasonsPlayed: 1 }, 'season-1');
  assert.equal(store.getState().imprints[0]!.glyphId, 'C');
  assert.equal(store.getState().playerProfile.seasonsPlayed, 1);
});

test('archive text follows the four PRD titles and remains a compact 150-to-200-character experiment log', () => {
  assert.deepEqual(BLACK_BOX_ARCHIVES.map((entry) => entry.title), ['道具异常报修单', '01号受试者漂移记录', '黑箱观测协议', '管理员覆写指令']);
  assert.ok(BLACK_BOX_ARCHIVES.every((entry) => entry.content.length >= 150 && entry.content.length <= 200),
    BLACK_BOX_ARCHIVES.map((entry) => `${entry.id}: ${entry.content.length}`).join(', '));
});

test('the tray keeps uninspected glyphs off visible control labels and never changes physical inventory', (context) => {
  // Zustand's server snapshot is intentionally its empty hydration state. This client-only
  // app must be rendered with the current client snapshot to exercise earned inventory.
  context.mock.method(React, 'useSyncExternalStore', useClientSnapshot);
  const coins = [piece('D')];
  const before = structuredClone(coins);
  useMetaStore.getState().observePieces(coins);
  const html = renderToStaticMarkup(createElement(PieceTrayModal, { pieces: coins, onClose: () => undefined }));
  assert.match(html, /翻转暗纹拓印 1/);
  assert.doesNotMatch(html, /翻转并选择残片 D/);
  assert.deepEqual(coins, before);
});

test('the archive reader renders only recovered content while unopened files remain encrypted', (context) => {
  context.mock.method(React, 'useSyncExternalStore', useClientSnapshot);
  const locked = renderToStaticMarkup(createElement(ArchiveReader, { onClose: () => undefined }));
  assert.doesNotMatch(locked, /送检批次/);
  useMetaStore.getState().unlockNextArchive('reader-test');
  const html = renderToStaticMarkup(createElement(ArchiveReader, { onClose: () => undefined }));
  assert.match(html, /送检批次/);
  assert.doesNotMatch(html, /第七十三次循环/);
});
