import assert from 'node:assert/strict';
import test from 'node:test';
import type { StateStorage } from 'zustand/middleware';
import { createSeason, createConfiguredSeason } from '../src/season/engine';
import { createMatch, lockCard } from '../src/minigames/blackAndWhite/engine';
import { createAuction, declareAuctionInterest, prepareAuctionBids } from '../src/minigames/blindAuction/engine';
import { createSaveStore } from '../src/store/useSaveStore';
import { createSeasonConfig } from '../src/v2/types';
import {
  SAVE_STORAGE_KEY, SAVE_SLOT_IDS, createSaveRecord, emptySaveSlots, isRunSnapshot, parseSaveSlots, serializeSaveSlots,
  type RunSnapshot,
} from '../src/v2/saves';
import { createSeededRng } from '../src/utils/rng';
import { createLightsOutGame, createMastermindGame, pressLight, scoreMastermind, submitMastermindGuess, toggleLightsOut } from '../src/meta/puzzles';
import { readNightRuntime, type NightTerminalSnapshot } from '../src/v2/nightRuntime';

class MemoryStorage implements StateStorage {
  values = new Map<string, string>();
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, value); }
  removeItem(key: string) { this.values.delete(key); }
}

function snapshot({god = false, grand = false, id = 'saved-run', revision = 1} = {}): RunSnapshot {
  return {season: createConfiguredSeason(id, createSeasonConfig(grand ? 'grand_5d' : 'compact_3d', god ? 'god' : 'pro', 129)),
    runtimeSnapshots: {}, nightAttempts: {}, nightRuntimes: {}, overrideBattle: null, mirrorModel: null, mirrorLog: [], saveRevision: revision};
}

test('v2 save files provide one automatic and three independent manual slots with truthful card metadata', () => {
  const storage = new MemoryStorage();
  const store = createSaveStore({storage, now: () => Date.UTC(2026, 10, 29, 12)});
  assert.deepEqual(store.getState().slots, emptySaveSlots());
  for (const [index, slot] of SAVE_SLOT_IDS.entries()) assert.equal(store.getState().save(slot, snapshot({id: `run-${index}`, grand: index % 2 === 0})), true);
  const restored = createSaveStore({storage}).getState();
  assert.equal(Object.values(restored.slots).filter(Boolean).length, 4);
  const card = restored.slots.autosave!.meta;
  assert.deepEqual(card, {slotId: 'autosave', schemaVersion: 2, savedAt: '2026-11-29T12:00:00.000Z', mode: 'grand_5d', difficulty: 'pro',
    day: 1, phase: 'PRE_MATCH_SOCIAL', aliveCount: 8, playerPieces: 0, ironmanLocked: false, runId: 'run-0', revision: 1, terminal: false});
  assert.equal(restored.slots.slot_1!.meta.mode, 'compact_3d');
});

test('manual slots and automatic snapshots are deep copies, including private sealed cards and RNG counters', () => {
  const storage = new MemoryStorage();
  const store = createSaveStore({storage});
  const saved = snapshot();
  saved.season.rngStep = 31;
  const token = `${saved.season.sessionId}-duel-1`;
  saved.runtimeSnapshots[token] = {pluginId: 'blackAndWhite', matchId: token, state: lockCard(createMatch(), 'human', 7), rngStep: 12,
    profileDelta: {cardsPlayed: 1}, ui: {selected: null}};
  assert.equal(store.getState().save('slot_1', saved), true);
  saved.runtimeSnapshots[token]!.rngStep = 999;
  saved.season.players[0]!.name = 'mutated source';
  const first = createSaveStore({storage}).getState().load('slot_1')!;
  assert.equal(first.season.rngStep, 31); assert.equal(first.runtimeSnapshots[token]!.rngStep, 12);
  assert.equal((first.runtimeSnapshots[token]!.state as ReturnType<typeof createMatch>).committed.human, 7);
  assert.notEqual(first.season.players[0]!.name, 'mutated source');
  first.runtimeSnapshots[token]!.rngStep = 111;
  assert.equal(store.getState().load('slot_1')!.runtimeSnapshots[token]!.rngStep, 12);
});

test('real auction checkpoints preserve sealed bids, economy, telemetry and the consumed random step', () => {
  const store = createSaveStore({storage: null});
  const saved = snapshot({grand: true});
  const token = `${saved.season.sessionId}-main-1`;
  let auction = createAuction({players: saved.season.players, relationships: saved.season.relationships,
    contracts: [], socialSignals: [], day: 1, matchId: token, allowExpandedPlayers: true});
  auction = prepareAuctionBids(declareAuctionInterest(auction, 'human', true), createSeededRng('locked-bids'));
  saved.runtimeSnapshots[token] = {pluginId: 'blindAuction', matchId: token, state: auction, rngStep: 22, profileDelta: {bidsPlaced: 1}};
  assert.equal(store.getState().save('autosave', saved), true);
  const restored = store.getState().load('autosave')!;
  assert.deepEqual(restored.runtimeSnapshots[token]!.state, auction);
  assert.equal(restored.runtimeSnapshots[token]!.rngStep, 22);
});

test('night deadlines and in-progress puzzle data survive reload without resetting the challenge', () => {
  const storage = new MemoryStorage();
  const store = createSaveStore({storage});
  const saved = snapshot();
  saved.season.phase = 'NIGHT_SHIFT'; saved.season.day = 2;
  const night = `${saved.season.sessionId}-night-2`;
  saved.nightAttempts[night] = {id: night, nightId: night, sessionId: saved.season.sessionId, detained: false, deadlineAt: 123456, status: 'ACTIVE'};
  saved.nightRuntimes[night] = {codeInput: 'ABCD', unlocked: true, challenge: {...createLightsOutGame(createSeededRng(12)), stepsUsed: 3},
    guess: [0, 1, 2, 3], notice: '', hintVisible: false};
  assert.equal(store.getState().save('autosave', saved), true);
  const restored = createSaveStore({storage}).getState().load('autosave')!;
  assert.equal(restored.nightAttempts[night]!.deadlineAt, 123456);
  assert.deepEqual(restored.nightRuntimes, saved.nightRuntimes);
});

test('latest continues the current automatic save and falls back to the newest manual slot only if needed', () => {
  let now = 1000;
  const store = createSaveStore({storage: null, now: () => now++});
  assert.equal(store.getState().latest(), null);
  store.getState().save('slot_1', snapshot({id: 'manual-old'}));
  store.getState().save('slot_2', snapshot({id: 'manual-new'}));
  assert.equal(store.getState().latest()!.season.sessionId, 'manual-new');
  store.getState().save('autosave', snapshot({id: 'active-run'}));
  store.getState().save('slot_3', snapshot({id: 'later-manual'}));
  assert.equal(store.getState().latest()!.season.sessionId, 'active-run');
});

test('legacy v1 meta, puzzle, badge and mute keys are byte-for-byte untouched by save creation and reset', () => {
  const storage = new MemoryStorage();
  const oldMeta = JSON.stringify({version: 2, state: {trueEndingUnlocked: true, puzzleSolved: true, overrideCode: 'ABCD', unlockedArchives: ['01', '02', '03', '04']}});
  const oldSettings = JSON.stringify({version: 1, state: {soundEnabled: false}});
  storage.setItem('black-box-protocol-meta-v1', oldMeta);
  storage.setItem('black-box-protocol-settings-v1', oldSettings);
  storage.setItem('another-app', 'keep');
  const store = createSaveStore({storage});
  store.getState().save('autosave', snapshot()); store.getState().clearAll();
  assert.equal(storage.getItem(SAVE_STORAGE_KEY), null);
  assert.equal(storage.getItem('black-box-protocol-meta-v1'), oldMeta);
  assert.equal(storage.getItem('black-box-protocol-settings-v1'), oldSettings);
  assert.equal(storage.getItem('another-app'), 'keep');
});

test('a legacy season snapshot can be serialized as compact/pro without mutating its v1 fields', () => {
  const saved = {...snapshot(), season: createSeason('legacy-v1')};
  const original = structuredClone(saved.season);
  const record = createSaveRecord('slot_1', saved, '2026-11-29T12:00:00.000Z');
  assert.equal(record.meta.mode, 'compact_3d'); assert.equal(record.meta.difficulty, 'pro');
  assert.deepEqual(saved.season, original); assert.equal(record.snapshot.season.config, undefined);
});

test('malformed or future-version save files safely downgrade without touching older storage namespaces', () => {
  for (const raw of ['{bad-json', JSON.stringify({schemaVersion: 99, slots: {}}), JSON.stringify({schemaVersion: 1, slots: {}})]) {
    const storage = new MemoryStorage(); storage.setItem(SAVE_STORAGE_KEY, raw); storage.setItem('black-box-protocol-meta-v1', 'old-state');
    const store = createSaveStore({storage});
    assert.deepEqual(store.getState().slots, emptySaveSlots()); assert.match(store.getState().notice!, /损坏|不兼容/);
    assert.equal(storage.getItem('black-box-protocol-meta-v1'), 'old-state');
  }
});

test('one corrupt slot does not hide or delete the other three and forged summary cards are rejected', () => {
  const slots = emptySaveSlots();
  for (const id of SAVE_SLOT_IDS) slots[id] = createSaveRecord(id, snapshot({id}), '2026-11-29T12:00:00.000Z');
  slots.slot_2!.meta.playerPieces = 999;
  const parsed = parseSaveSlots(serializeSaveSlots(slots));
  assert.equal(parsed.slots.slot_2, null); assert.ok(parsed.slots.autosave); assert.ok(parsed.slots.slot_1); assert.ok(parsed.slots.slot_3);
  assert.match(parsed.notice!, /slot_2/);
});

test('invalid directed matrices, duplicate players or pieces, bad counters and malformed private runtime cannot be saved', () => {
  const mutations: ((saved: RunSnapshot) => void)[] = [
    (saved) => { delete saved.season.relationships.human![saved.season.players.find((player) => !player.isHuman)!.id]; },
    (saved) => { saved.season.players[1]!.id = saved.season.players[0]!.id; },
    (saved) => { saved.season.rngStep = -1; },
    (saved) => { saved.season.rngStep = 1_000_001; },
    (saved) => { delete saved.season.rngSeed; },
    (saved) => { saved.season.mainSchedule![0] = 'unregistered' as never; },
    (saved) => { (saved.season as unknown as Record<string, unknown>).blackBoxCards = [null]; },
    (saved) => { saved.saveRevision = Number.NaN; },
    (saved) => { (saved.season as unknown as Record<string, unknown>).lastDuelResult = {summaryLog: null}; },
    (saved) => { (saved.season.players[0] as unknown as Record<string, unknown>).roleTitle = {}; },
    (saved) => { saved.runtimeSnapshots.bad = {pluginId: 'blackAndWhite', matchId: 'bad', state: {round: 1}, rngStep: 0, profileDelta: {}}; },
    (saved) => { saved.runtimeSnapshots.bad = {pluginId: 'unregistered-game', matchId: 'bad', state: {}, rngStep: 0, profileDelta: {}}; },
  ];
  const store = createSaveStore({storage: null});
  for (const mutate of mutations) {
    const saved = snapshot(); mutate(saved);
    assert.equal(isRunSnapshot(saved), false); assert.equal(store.getState().save('slot_1', saved), false);
  }
  assert.equal(store.getState().slots.slot_1, null);
});

test('functions, cycles and non-finite values are rejected instead of being silently erased by JSON', () => {
  const store = createSaveStore({storage: null});
  const saved = snapshot(); saved.nightRuntimes.bad = () => undefined;
  assert.equal(store.getState().save('slot_1', saved), false);
  saved.nightRuntimes.bad = saved;
  assert.equal(store.getState().save('slot_1', saved), false);
  saved.nightRuntimes.bad = Number.POSITIVE_INFINITY;
  assert.equal(store.getState().save('slot_1', saved), false);
});

test('god difficulty has only one overwriting auto slot and cannot be copied to any manual slot', () => {
  const storage = new MemoryStorage();
  const store = createSaveStore({storage});
  store.getState().save('slot_1', snapshot({id: 'previous-pro'}));
  const god = snapshot({god: true});
  for (const slot of ['slot_1', 'slot_2', 'slot_3'] as const) assert.equal(store.getState().save(slot, god), false);
  assert.equal(store.getState().slots.slot_1!.meta.runId, 'previous-pro');
  assert.equal(store.getState().save('autosave', god), true);
  god.saveRevision++; god.season.rngStep = 8;
  assert.equal(store.getState().save('autosave', god), true);
  const restored = createSaveStore({storage}).getState();
  assert.equal(restored.load('autosave')!.season.rngStep, 8); assert.equal(restored.slots.autosave!.meta.ironmanLocked, true);
});

test('older revisions and same-revision divergent snapshots cannot replace the latest automatic decision', () => {
  const store = createSaveStore({storage: null});
  const saved = snapshot({god: true, revision: 7}); saved.season.rngStep = 26;
  assert.equal(store.getState().save('autosave', saved), true);
  assert.equal(store.getState().save('autosave', {...saved, saveRevision: 6}), false);
  const changed = structuredClone(saved); changed.season.actionPoints--;
  assert.equal(store.getState().save('autosave', changed), false);
  assert.equal(store.getState().slots.autosave!.meta.revision, 7);
  assert.equal(store.getState().slots.autosave!.snapshot.season.rngStep, 26);
});

test('an archived ironman ending cannot be overwritten by an earlier phase even with a larger revision', () => {
  const storage = new MemoryStorage();
  const store = createSaveStore({storage});
  const ended = snapshot({god: true, revision: 12}); ended.season.phase = 'SEASON_END'; ended.season.endReason = 'HUMAN_ELIMINATED';
  assert.equal(store.getState().save('autosave', ended), true);
  const rewind = snapshot({god: true, revision: 99});
  assert.equal(store.getState().save('autosave', rewind), false);
  const restored = createSaveStore({storage}).getState();
  assert.equal(restored.slots.autosave!.meta.terminal, true); assert.equal(restored.load('autosave')!.season.phase, 'SEASON_END');
});

test('even an imported god snapshot in a manual slot is rejected instead of bypassing ironman rules', () => {
  const record = createSaveRecord('autosave', snapshot({god: true}), '2026-11-29T12:00:00.000Z');
  record.meta.slotId = 'slot_3';
  const parsed = parseSaveSlots(JSON.stringify({schemaVersion: 2, slots: {...emptySaveSlots(), slot_3: record}}));
  assert.equal(parsed.slots.slot_3, null); assert.match(parsed.notice!, /slot_3/);
});

test('blocked browser storage preserves a usable in-memory run and never crashes menu initialization', () => {
  const denied: StateStorage = {getItem() {throw new Error('denied');}, setItem() {throw new Error('quota');}, removeItem() {throw new Error('denied');}};
  const store = createSaveStore({storage: denied});
  assert.equal(store.getState().save('autosave', snapshot()), true);
  assert.equal(store.getState().load('autosave')!.season.sessionId, 'saved-run');
  assert.doesNotThrow(() => store.getState().refresh()); assert.ok(store.getState().slots.autosave);
  assert.doesNotThrow(() => store.getState().clearAll()); assert.deepEqual(store.getState().slots, emptySaveSlots());
});

test('refresh observes externally removed save data and never resurrects a cleared run from fallback memory', () => {
  const storage = new MemoryStorage();
  const store = createSaveStore({storage}); store.getState().save('autosave', snapshot());
  storage.removeItem(SAVE_STORAGE_KEY); store.getState().refresh();
  assert.equal(store.getState().latest(), null); assert.deepEqual(store.getState().slots, emptySaveSlots());
});

test('two open tabs cannot replace a newer ironman decision with an old cached automatic snapshot', () => {
  const storage = new MemoryStorage();
  const first = createSaveStore({storage}), second = createSaveStore({storage});
  assert.equal(first.getState().save('autosave', snapshot({god: true, revision: 5})), true);
  assert.equal(second.getState().save('autosave', snapshot({god: true, revision: 6})), true);
  assert.equal(first.getState().save('autosave', snapshot({god: true, revision: 5})), false);
  assert.equal(first.getState().load('autosave')!.saveRevision, 6);
});

test('quota failure does not reload stale disk data over the newer in-memory decision', () => {
  const storage = new MemoryStorage();
  const first = createSaveStore({storage});
  first.getState().save('autosave', snapshot({revision: 1}));
  const limited: StateStorage = {getItem: (key) => storage.getItem(key), setItem() {throw new Error('quota');}, removeItem() {throw new Error('denied');}};
  const active = createSaveStore({storage: limited});
  assert.equal(active.getState().save('autosave', snapshot({revision: 2})), true);
  assert.equal(active.getState().load('autosave')!.saveRevision, 2);
  assert.equal(active.getState().save('autosave', snapshot({revision: 3})), true);
  assert.equal(active.getState().load('autosave')!.saveRevision, 3);
  assert.match(active.getState().notice ?? '', /当前会话|^$/);
});

function terminal(challenge: NightTerminalSnapshot['challenge']): NightTerminalSnapshot {
  return {codeInput: 'ABCD', unlocked: true, challenge, guess: [0, 1, 2, 3], notice: '', hintVisible: false};
}

test('terminal runtime validates every Mastermind feedback and forbids duplicate guesses or attempts after victory', () => {
  const initial = {...createMastermindGame(createSeededRng(8)), secret: [0, 1, 2, 3]};
  const first = submitMastermindGuess(initial, [3, 2, 1, 0]);
  assert.deepEqual(scoreMastermind(initial.secret, first.attempts[0]!.guess), {bulls: 0, cows: 4});
  assert.ok(readNightRuntime(terminal(first)));
  const wrongFeedback = structuredClone(first); wrongFeedback.attempts[0]!.bulls = 4;
  assert.equal(readNightRuntime(terminal(wrongFeedback)), undefined);
  assert.equal(readNightRuntime(terminal({...first, attempts: [first.attempts[0]!, first.attempts[0]!]})), undefined);
  const won = submitMastermindGuess(first, initial.secret);
  assert.ok(readNightRuntime(terminal(won)));
  assert.equal(readNightRuntime(terminal({...won, attempts: [...won.attempts, first.attempts[0]!]})), undefined);
  assert.equal(readNightRuntime(terminal({...won, status: 'PLAYING'})), undefined);
  assert.equal(readNightRuntime(terminal({...won, attempts: []})), undefined);
});

test('terminal runtime enforces Mastermind six-attempt loss and preserves partially edited duplicate UI symbols', () => {
  let game = {...createMastermindGame(createSeededRng(2)), secret: [0, 1, 2, 3]};
  const guesses = [[0, 1, 3, 2], [0, 2, 1, 3], [1, 0, 2, 3], [3, 2, 1, 0], [4, 5, 0, 1], [5, 4, 3, 2]];
  for (const guess of guesses) game = submitMastermindGuess(game, guess);
  assert.equal(game.status, 'LOST'); assert.ok(readNightRuntime(terminal(game)));
  assert.equal(readNightRuntime(terminal({...game, status: 'PLAYING'})), undefined);
  assert.equal(readNightRuntime(terminal({...game, attempts: game.attempts.slice(0, 5)})), undefined);
  const editing = terminal(null); editing.guess = [0, 0, 2, 3];
  assert.ok(readNightRuntime(editing), 'Changing one select at a time can temporarily duplicate symbols before submission.');
  editing.unlocked = false;
  assert.equal(readNightRuntime({...editing, challenge: game}), undefined);
  assert.equal(readNightRuntime({...editing, challenge: undefined}), undefined);
});

test('terminal lights snapshots agree with board, step budget and win/loss status, including an eighth-step victory', () => {
  const nearWin = {...createLightsOutGame(createSeededRng(2)), board: toggleLightsOut(Array<boolean>(9).fill(false), 4), stepsUsed: 7};
  const won = pressLight(nearWin, 4);
  assert.equal(won.stepsUsed, 8); assert.equal(won.status, 'WON'); assert.ok(readNightRuntime(terminal(won)));
  assert.equal(readNightRuntime(terminal({...won, status: 'PLAYING'})), undefined);
  assert.equal(readNightRuntime(terminal({...nearWin, status: 'WON'})), undefined);
  assert.equal(readNightRuntime(terminal({...nearWin, status: 'LOST'})), undefined);
  assert.ok(readNightRuntime(terminal({...nearWin, stepsUsed: 8, status: 'LOST'})));
  assert.equal(readNightRuntime(terminal({...nearWin, stepsUsed: 8, status: 'PLAYING'})), undefined);
  assert.equal(readNightRuntime(terminal({...won, stepsUsed: 0})), undefined);
});

test('a corrupted or orphaned night lock rejects its entire save slot instead of granting a fresh isolation-room attempt', () => {
  const storage = new MemoryStorage();
  const store = createSaveStore({storage});
  const saved = snapshot(); saved.season.day = 2; saved.season.phase = 'NIGHT_SHIFT';
  const id = `${saved.season.sessionId}-night-2`;
  const game = {...createMastermindGame(createSeededRng(1)), secret: [0, 1, 2, 3]};
  const oneGuess = submitMastermindGuess(game, [3, 2, 1, 0]);
  saved.nightRuntimes[id] = terminal(oneGuess);
  assert.equal(isRunSnapshot(saved), false, 'A lock cannot exist without its corresponding once-per-night attempt.');
  saved.nightAttempts[id] = {id, nightId: id, sessionId: saved.season.sessionId, detained: true, deadlineAt: null, status: 'ACTIVE'};
  assert.equal(store.getState().save('autosave', saved), true);
  assert.equal(store.getState().save('slot_1', snapshot({id: 'unrelated-good-run'})), true);
  const file = JSON.parse(storage.getItem(SAVE_STORAGE_KEY)!);
  file.slots.autosave.snapshot.nightRuntimes[id].challenge.attempts[0].cows = 0;
  storage.setItem(SAVE_STORAGE_KEY, JSON.stringify(file));
  const restored = createSaveStore({storage}).getState();
  assert.equal(restored.slots.autosave, null); assert.ok(restored.slots.slot_1);
  assert.match(restored.notice!, /autosave/);
});
