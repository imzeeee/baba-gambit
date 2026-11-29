import assert from 'node:assert/strict';
import test from 'node:test';
import type { StateStorage } from 'zustand/middleware';
import {
  debugEnabledFromSearch, registerVersionClick, VERSION_CLICK_WINDOW_MS, type DebugUnlockState,
} from '../src/release/debug';
import {
  createPreferencesStore, PREFERENCES_STORAGE_KEY,
} from '../src/store/usePreferencesStore';
import {
  createMetaStore, EMPTY_PLAYER_PROFILE, META_STORAGE_KEY,
} from '../src/store/useMetaStore';
import { emptyPuzzleSlots, generateOverrideCode } from '../src/meta/pieces';

class MemoryStorage implements StateStorage {
  values = new Map<string, string>();
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, value); }
  removeItem(key: string) { this.values.delete(key); }
}

const locked = (): DebugUnlockState => ({ count: 0, lastClickAt: null, unlocked: false });

test('release debug access requires the exact opt-in query value', () => {
  assert.equal(debugEnabledFromSearch('?debug=1'), true);
  assert.equal(debugEnabledFromSearch('?mode=season&debug=1&sound=off'), true);
  for (const search of ['', '?debug=0', '?debug=true', '?debug=01', '?DEBUG=1', '?debug=', '?x=debug%3D1', '?debug=0&debug=1']) {
    assert.equal(debugEnabledFromSearch(search), false, search);
  }
});

test('the fifth consecutive version activation unlocks debug for this page, including the 1500ms boundary', () => {
  let state = locked();
  for (let index = 0; index < 5; index++) {
    const before = state;
    state = registerVersionClick(state, index * VERSION_CLICK_WINDOW_MS);
    assert.equal(state.count, index + 1);
    assert.equal(state.unlocked, index === 4);
    assert.notStrictEqual(state, before);
  }
  assert.strictEqual(registerVersionClick(state, 100_000), state);
  assert.equal(locked().unlocked, false, 'A new page starts locked; access has no persistent preference.');
});

test('a delayed or reversed click sequence restarts instead of combining unrelated interactions', () => {
  let state = locked();
  state = registerVersionClick(state, 100);
  state = registerVersionClick(state, 200);
  state = registerVersionClick(state, 200 + VERSION_CLICK_WINDOW_MS + 1);
  assert.equal(state.count, 1); assert.equal(state.unlocked, false);
  state = registerVersionClick(state, 50);
  assert.equal(state.count, 1);
  const before = state;
  assert.strictEqual(registerVersionClick(state, Number.NaN), before);
  assert.strictEqual(registerVersionClick(state, Number.POSITIVE_INFINITY), before);
  assert.strictEqual(registerVersionClick(state, -1), before);
});

test('global sound preference persists through a new store and preserves the existing game-save key', () => {
  const storage = new MemoryStorage();
  storage.setItem(META_STORAGE_KEY, 'existing-game-save');
  const first = createPreferencesStore({storage});
  assert.equal(first.getState().soundEnabled, true);
  first.getState().setSoundEnabled(false);
  const restored = createPreferencesStore({storage});
  assert.equal(restored.getState().soundEnabled, false);
  restored.getState().setSoundEnabled(true);
  assert.equal(createPreferencesStore({storage}).getState().soundEnabled, true);
  assert.equal(storage.getItem(META_STORAGE_KEY), 'existing-game-save');
  assert.deepEqual(JSON.parse(storage.getItem(PREFERENCES_STORAGE_KEY)!).state, {soundEnabled: true});
});

test('malformed JSON and invalid preference schemas recover to audible defaults without blocking initialization', () => {
  for (const value of ['{broken', JSON.stringify({version: 1, state: {soundEnabled: 'false'}}), JSON.stringify({version: 1, state: null}), JSON.stringify({version: 1, state: []})]) {
    const storage = new MemoryStorage();
    storage.setItem(PREFERENCES_STORAGE_KEY, value);
    const store = createPreferencesStore({storage});
    assert.equal(store.getState().soundEnabled, true);
    assert.deepEqual(JSON.parse(storage.getItem(PREFERENCES_STORAGE_KEY)!).state, {soundEnabled: true});
  }
});

test('settings storage denial falls back to usable in-memory mute and reset controls', () => {
  const denied: StateStorage = {
    getItem() { throw new Error('SecurityError'); },
    setItem() { throw new Error('QuotaExceededError'); },
    removeItem() { throw new Error('SecurityError'); },
  };
  const store = createPreferencesStore({storage: denied});
  assert.doesNotThrow(() => store.getState().setSoundEnabled(false));
  assert.equal(store.getState().soundEnabled, false);
  assert.doesNotThrow(() => store.getState().resetPreferences());
  assert.equal(store.getState().soundEnabled, true);
  assert.throws(() => store.getState().setSoundEnabled('false' as never));
  assert.equal(store.getState().soundEnabled, true);
});

test('resetting settings affects only this project settings key and keeps unrelated origin data', () => {
  const storage = new MemoryStorage();
  storage.setItem('unrelated-app', 'keep-me');
  storage.setItem(META_STORAGE_KEY, 'keep-progress');
  const store = createPreferencesStore({storage});
  store.getState().setSoundEnabled(false);
  store.getState().resetPreferences();
  assert.equal(createPreferencesStore({storage}).getState().soundEnabled, true);
  assert.equal(storage.getItem('unrelated-app'), 'keep-me');
  assert.equal(storage.getItem(META_STORAGE_KEY), 'keep-progress');
});

test('complete progress reset removes every earned field and badge but preserves live action references', () => {
  const store = createMetaStore({storage: null, saveId: 'previous-life'});
  const beforeActions = store.getState();
  beforeActions.observePieces([{id: 'old-piece', source: 'DEATH_MATCH', glyphId: 'A', isFlipped: true, rotation: 0}]);
  beforeActions.placeImprint('imprint-A', 0);
  beforeActions.unlockNextArchive('old-night');
  beforeActions.recordProfile({cardsPlayed: 17, bidsPlaced: 8}, 'old-profile');
  beforeActions.unlockTrueEnding('old-run', 1000);
  const earned = store.getState();
  earned.resetAllProgress();
  const reset = store.getState();
  assert.notEqual(reset.saveId, earned.saveId);
  assert.equal(reset.overrideCode, generateOverrideCode(reset.saveId));
  assert.deepEqual(reset.unlockedArchives, []);
  assert.deepEqual(reset.imprints, []);
  assert.deepEqual(reset.imprintSourceIds, {});
  assert.deepEqual(reset.puzzleSlots, emptyPuzzleSlots());
  assert.equal(reset.puzzleSolved, false);
  assert.equal(reset.trueEndingUnlocked, false);
  assert.equal(reset.trueEndingBadge, undefined);
  assert.deepEqual(reset.playerProfile, EMPTY_PLAYER_PROFILE);
  assert.deepEqual(reset.processedEventIds, []);
  assert.strictEqual(reset.resetAllProgress, beforeActions.resetAllProgress);
  assert.strictEqual(reset.unlockNextArchive, beforeActions.unlockNextArchive);
  assert.strictEqual(reset.recordProfile, beforeActions.recordProfile);
  assert.equal(reset.unlockNextArchive('old-night'), '01', 'A fresh life has no stale award ledger.');
  assert.equal(earned.trueEndingUnlocked, true, 'Old immutable snapshots are not mutated by reset.');
});

test('complete reset persists the fresh identity and cannot resurrect archives or a badge on reload', () => {
  const storage = new MemoryStorage();
  storage.setItem('unrelated-origin-entry', 'preserve');
  const preferences = createPreferencesStore({storage});
  preferences.getState().setSoundEnabled(false);
  const store = createMetaStore({storage, saveId: 'old-life'});
  store.getState().unlockNextArchive('old-archive');
  store.getState().unlockTrueEnding('previous-run', 500);
  store.getState().recordProfile({seasonsPlayed: 3, piecesBurned: 10}, 'past-career');
  store.getState().resetAllProgress();
  const fresh = store.getState();
  const reloaded = createMetaStore({storage, saveId: 'ignored-fallback'}).getState();
  assert.equal(reloaded.saveId, fresh.saveId);
  assert.equal(reloaded.overrideCode, fresh.overrideCode);
  assert.equal(reloaded.trueEndingUnlocked, false);
  assert.equal(reloaded.trueEndingBadge, undefined);
  assert.deepEqual(reloaded.unlockedArchives, []);
  assert.deepEqual(reloaded.playerProfile, EMPTY_PLAYER_PROFILE);
  assert.deepEqual(reloaded.processedEventIds, []);
  assert.equal(createPreferencesStore({storage}).getState().soundEnabled, false, 'Meta reset does not silently change the independent setting.');
  assert.equal(storage.getItem('unrelated-origin-entry'), 'preserve');
  assert.equal(JSON.parse(storage.getItem(META_STORAGE_KEY)!).state.trueEndingBadge, undefined);
});

test('complete progress reset remains usable when the browser denies storage access', () => {
  const denied: StateStorage = {
    getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); }, removeItem() { throw new Error('denied'); },
  };
  const store = createMetaStore({storage: denied, saveId: 'denied-life'});
  store.getState().unlockTrueEnding('old-win', 100);
  assert.doesNotThrow(() => store.getState().resetAllProgress());
  assert.equal(store.getState().trueEndingUnlocked, false);
  assert.notEqual(store.getState().saveId, 'denied-life');
});
