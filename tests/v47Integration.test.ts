import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, test } from 'node:test';
import { useSeasonStore } from '../src/store/useSeasonStore';
import { useSaveStore, createSaveStore } from '../src/store/useSaveStore';
import { createConfiguredSeason } from '../src/season/engine';
import { ensureM2, proposeTactic, respondNegotiation } from '../src/m2/engine';
import type { NegotiationRecord, TacticalProposal } from '../src/m2/types';
import { createSeasonConfig } from '../src/v2/types';
import { cloneRunSnapshot, createSaveRecord, emptySaveSlots, isRunSnapshot, parseSaveSlots, serializeSaveSlots, type RunSnapshot } from '../src/v2/saves';
import { createAuction } from '../src/minigames/blindAuction/engine';
import { COLDROOM_SPAWN } from '../src/coldroom/coldroomMap';
import { readExploreState, moveExploreState } from '../src/coldroom/exploreState';
import { seasonColdroomPlacements, withColdroomFormalContext } from '../src/coldroom/formalActions';
import { coldroomSmallTalk } from '../src/coldroom/smallTalk';
import { EXPLORE_PREFERENCE_KEY, useExplorePreferences } from '../src/coldroom/preferences';
import { resolveSeasonEnding } from '../src/story/seasonEndings';
import type { SeasonState } from '../src/types/season';

const originalState = useSeasonStore.getState();
const originalView = useExplorePreferences.getState().view;
const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
const flush = async () => { await new Promise<void>(resolve => queueMicrotask(resolve)); };
const snapshot = (season: SeasonState, saveRevision = 1): RunSnapshot => ({ season, saveRevision,
  runtimeSnapshots: {}, nightAttempts: {}, nightRuntimes: {}, overrideBattle: null, mirrorModel: null, mirrorLog: [] });
function fresh(seed = 4701): SeasonState {
  const season = { ...ensureM2(createConfiguredSeason(`v47-integration-${seed}`, createSeasonConfig('grand_5d', 'pro', seed))), coldroom: true as const };
  return { ...season, exploration: { ...readExploreState(undefined, season.runInstanceId ?? season.sessionId),
    placementSeenIds: [], placementDay: season.day } };
}
function install(season = fresh()) {
  useSeasonStore.setState({ season, hasRun: true, debugSession: false, error: null,
    loadEpoch: useSeasonStore.getState().loadEpoch + 1, runtimeSnapshots: {}, nightAttempts: {}, nightRuntimes: {}, overrideBattle: null });
  return useSeasonStore.getState();
}
function mechanics(season: SeasonState) {
  const { exploration: _exploration, ingredientBanter: _banter, ...mechanics } = season;
  return mechanics;
}
beforeEach(async () => { await flush(); useSaveStore.getState().clearAll(); });
afterEach(async () => {
  await flush(); useSeasonStore.setState(originalState); useExplorePreferences.setState({ view: originalView });
  if (originalStorage) Object.defineProperty(globalThis, 'localStorage', originalStorage);
  else Reflect.deleteProperty(globalThis, 'localStorage');
  await flush();
});

test('exploration checkpoints reject another run or load epoch and leave every game mechanic untouched', () => {
  const current = install(), original = current.season;
  const moved = moveExploreState(original.exploration, 12, 0);
  current.checkpointExplore(moved, current.loadEpoch - 1);
  assert.equal(useSeasonStore.getState().season, original);
  current.checkpointExplore({ ...moved, scope: 'another-run' }, current.loadEpoch);
  assert.equal(useSeasonStore.getState().season, original);
  current.checkpointExplore(moved, current.loadEpoch);
  const after = useSeasonStore.getState().season;
  assert.deepEqual(after.exploration, readExploreState(moved, original.sessionId));
  assert.deepEqual(mechanics(after), mechanics(original));
  assert.equal(after.rngStep, original.rngStep); assert.equal(after.m2!.rngStep, original.m2!.rngStep);
  useSeasonStore.setState({ hasRun: false });
  current.checkpointExplore(moveExploreState(moved, 10, 0), current.loadEpoch);
  assert.equal(useSeasonStore.getState().season, after);
});

test('AP-zero idle conversations and view changes do not alter relationships, cognition, resources or hidden-ending facts', () => {
  const current = install({ ...fresh(), actionPoints: 0 }), before = structuredClone(current.season);
  const npc = before.players.find(player => !player.isHuman)!;
  const lines = Array.from({ length: 40 }, (_, index) => coldroomSmallTalk(npc.id, before.day, index, npc.emotion));
  assert.ok(lines.every(line => typeof line === 'string' && line.length > 0));
  assert.equal(coldroomSmallTalk(npc.id, before.day, 1, npc.emotion), lines[1]);
  useExplorePreferences.getState().setView('classic'); useExplorePreferences.getState().setView('roam');
  current.checkpointExplore(moveExploreState(before.exploration, 10, 0), current.loadEpoch);
  const after = useSeasonStore.getState().season;
  assert.deepEqual(mechanics(after), mechanics(before));
  const terminal: SeasonState = { ...after, phase: 'SEASON_END', day: 5, championId: 'human', endReason: 'CHAMPION',
    players: after.players.map(player => ({ ...player, isAlive: player.isHuman })) };
  assert.equal(resolveSeasonEnding(terminal), 'hidden_forgotten_root');
});

test('nearby banter records its one public receipt without consuming AP, rule RNG or low-profile telemetry', () => {
  const initial = fresh(), pair = seasonColdroomPlacements(initial).filter(placement => placement.banterId);
  assert.equal(pair.length, 2);
  const current = install({ ...initial, actionPoints: 0, exploration: { ...initial.exploration!, position: { ...pair[0].position } } });
  const before = structuredClone(current.season), result = current.playNearbyBanter(pair[0].banterId!);
  assert.equal(result?.id, pair[0].banterId);
  const after = useSeasonStore.getState().season;
  assert.deepEqual(mechanics(after), mechanics(before)); assert.deepEqual(after.ingredientBanter?.seenIds, [result!.id]);
  assert.deepEqual(seasonColdroomPlacements(after), seasonColdroomPlacements(before));
  assert.equal(current.playNearbyBanter(result!.id), null);
  assert.equal(useSeasonStore.getState().season, after);
});

test('between-round banter uses the exact displayed round-specific public placement', () => {
  for (const round of [1, 2, 5]) {
    const initial = fresh(4700 + round), placements = seasonColdroomPlacements(initial, round);
    const pair = placements.filter(placement => placement.banterId); assert.equal(pair.length, 2);
    const current = install({ ...initial, phase: 'MAIN_MATCH', exploration: { ...initial.exploration!, position: { ...pair[0].position } } });
    const before = structuredClone(current.season), played = current.playNearbyBanter(pair[0].banterId!, round);
    assert.equal(played?.id, pair[0].banterId, `round ${round}`);
    assert.deepEqual(seasonColdroomPlacements(useSeasonStore.getState().season, round), placements);
    assert.deepEqual(mechanics(useSeasonStore.getState().season), mechanics(before));
  }
});

test('presentation autosaves preserve all manual slots and an in-progress game checkpoint byte for byte', async () => {
  const initial = fresh(), current = install({ ...initial, phase: 'MAIN_MATCH', mainMatchId: `${initial.sessionId}-main-1`, mainSchedule: ['blindAuction', ...initial.mainSchedule!.slice(1)] });
  const runtime = { pluginId: 'blindAuction', matchId: current.season.mainMatchId, rngStep: 27, profileDelta: {},
    state: createAuction({ players: initial.players, relationships: initial.relationships, contracts: initial.contracts,
      socialSignals: [], day: initial.day, matchId: current.season.mainMatchId, allowExpandedPlayers: true }) };
  useSeasonStore.setState({ runtimeSnapshots: { [runtime.matchId]: runtime } });
  assert.equal(current.saveRun('slot_1'), true); assert.equal(current.saveRun('slot_2'), true); assert.equal(current.saveRun('slot_3'), true);
  const manual = JSON.stringify([useSaveStore.getState().slots.slot_1, useSaveStore.getState().slots.slot_2, useSaveStore.getState().slots.slot_3]);
  const liveRuntime = useSeasonStore.getState().runtimeSnapshots;
  current.checkpointExplore(moveExploreState(initial.exploration, 14, 0), current.loadEpoch);
  await flush();
  assert.equal(useSeasonStore.getState().runtimeSnapshots, liveRuntime);
  assert.deepEqual(useSeasonStore.getState().runtimeSnapshots[runtime.matchId], runtime);
  assert.equal(JSON.stringify([useSaveStore.getState().slots.slot_1, useSaveStore.getState().slots.slot_2, useSaveStore.getState().slots.slot_3]), manual);
  const resumed = useSaveStore.getState().load('autosave')!;
  assert.deepEqual(resumed.runtimeSnapshots[runtime.matchId], runtime); assert.equal(resumed.season.rngStep, initial.rngStep);
  assert.deepEqual(resumed.season.exploration, useSeasonStore.getState().season.exploration);
});

test('all four slots round-trip exploration, while old snapshots receive no invented fog or discoveries', () => {
  const season = fresh(); season.exploration = { ...season.exploration!, position: { x: 200, y: 220 }, revealedRooms: ['potato_box', 'shelf_alcove'], placementSeenIds: ['wagyu_radish'] };
  const slots = emptySaveSlots();
  for (const id of ['autosave', 'slot_1', 'slot_2', 'slot_3'] as const) slots[id] = createSaveRecord(id, snapshot(season));
  const restored = parseSaveSlots(serializeSaveSlots(slots)); assert.equal(restored.notice, null);
  for (const record of Object.values(restored.slots)) {
    assert.deepEqual(record!.snapshot.season.exploration, readExploreState(season.exploration));
    assert.deepEqual(mechanics(record!.snapshot.season), mechanics(cloneRunSnapshot(snapshot(season)).season));
  }
  const old = { ...season }; delete old.exploration;
  assert.ok(isRunSnapshot(snapshot(old))); assert.equal(cloneRunSnapshot(snapshot(old)).season.exploration, undefined);
  assert.deepEqual(readExploreState(undefined, old.sessionId).revealedRooms, ['potato_box']);
  const store = createSaveStore({ storage: null }); assert.equal(store.getState().save('slot_1', snapshot(old)), true);
  assert.equal(store.getState().load('slot_1')!.season.exploration, undefined);
});

test('the roam/classic preference persists in its own key and survives unavailable storage', () => {
  const values = new Map<string, string>([['black-box-protocol-saves-v2', 'historic-manual-slots']]);
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  } });
  useExplorePreferences.getState().setView('classic'); assert.equal(values.get(EXPLORE_PREFERENCE_KEY), 'classic');
  useExplorePreferences.getState().setView('roam'); assert.equal(values.get(EXPLORE_PREFERENCE_KEY), 'roam');
  useExplorePreferences.getState().reset(); assert.equal(values.has(EXPLORE_PREFERENCE_KEY), false);
  assert.equal(values.get('black-box-protocol-saves-v2'), 'historic-manual-slots');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('denied'); } });
  assert.doesNotThrow(() => useExplorePreferences.getState().setView('classic'));
  assert.equal(useExplorePreferences.getState().view, 'classic');
  assert.doesNotThrow(() => useExplorePreferences.getState().reset()); assert.equal(useExplorePreferences.getState().view, 'roam');
});

function genuineRoamCounter(): { state: SeasonState; targetId: string; expected: SeasonState } {
  let base = fresh(4788);
  base = { ...base, mainSchedule: ['blindAuction', ...base.mainSchedule!.slice(1)], players: base.players.map(player => player.isHuman
    ? { ...player, pieces: Array.from({ length: 3 }, (_, index) => ({ id: `roam-deposit-${index}`, source: 'TRADE' as const, glyphId: 'NONE' as const, isFlipped: false, rotation: 0 as const })) } : player) };
  const target = seasonColdroomPlacements(base).find(placement => placement.banterId)!;
  base = { ...base, exploration: { ...base.exploration!, position: { ...target.position } } };
  for (let step = 0; step < 100; step++) {
    const state = { ...base, m2: { ...base.m2!, rngStep: step } };
    const expected = withColdroomFormalContext(state, target.id, context => proposeTactic(context, { type: 'auction_yield', targetIds: [target.id] }));
    const record = expected.m2!.negotiations.at(-1)!;
    if (record.state === 'pending' && record.outcome.counterCondition !== 'third_member') return { state, targetId: target.id, expected };
  }
  throw new Error('Unable to find a deterministic real roaming counterproposal.');
}

test('a real roaming counterproposal survives save/load and can be answered in the classic hall', () => {
  const { state, targetId, expected } = genuineRoamCounter(), current = install(state);
  current.roamPropose({ type: 'auction_yield', targetIds: [targetId] });
  const pending = useSeasonStore.getState().season, id = pending.m2!.pendingNegotiationId!;
  assert.ok(id); assert.deepEqual(pending.m2!.roamingNegotiationIds, [id]);
  assert.equal(id, expected.m2!.pendingNegotiationId);
  assert.equal(pending.m2!.negotiations.at(-1)!.proposal.id, expected.m2!.negotiations.at(-1)!.proposal.id);
  assert.equal(pending.actionPoints, expected.actionPoints); assert.equal(pending.rngStep, expected.rngStep);
  assert.equal(pending.m2!.rngStep, expected.m2!.rngStep);
  assert.equal(pending.m2!.currentRoomId, state.m2!.currentRoomId);
  assert.deepEqual(pending.m2!.locations, state.m2!.locations);
  assert.equal(current.saveRun('slot_1'), true); const restored = useSaveStore.getState().load('slot_1')!;
  assert.deepEqual(restored.season.m2!.roamingNegotiationIds, [id]);
  const resumed = install(restored.season); useExplorePreferences.getState().setView('classic');
  resumed.checkpointExplore({ ...restored.season.exploration!, position: { ...COLDROOM_SPAWN } }, resumed.loadEpoch);
  const before = useSeasonStore.getState().season;
  assert.throws(() => respondNegotiation(before, 'accept'), /房间/);
  resumed.respondNegotiation('accept'); const signed = useSeasonStore.getState().season;
  assert.equal(useSeasonStore.getState().error, null); assert.equal(signed.m2!.pendingNegotiationId, null);
  assert.equal(signed.m2!.negotiations.find(record => record.id === id)!.state, 'signed');
  assert.ok(signed.contracts.some(contract => contract.tactical?.proposalId === id));
  assert.equal(signed.actionPoints, before.actionPoints); assert.equal(signed.rngStep, before.rngStep);
  assert.equal(signed.m2!.rngStep, before.m2!.rngStep);
  assert.equal(signed.m2!.currentRoomId, before.m2!.currentRoomId);
});

function classicCounter(sameClassicRoom: boolean): SeasonState {
  const state = fresh(4799), pair = seasonColdroomPlacements(state).filter(placement => placement.banterId);
  const [target, third] = pair;
  const proposal: TacticalProposal = { id: 'classic-counter', matchId: `${state.sessionId}-main-1`, type: 'auction_yield',
    proposerId: 'human', targetIds: [target.id], depositPieces: 0, roundsCovered: 5 };
  const record: NegotiationRecord = { id: proposal.id, proposal, targetId: target.id, attempts: 0, state: 'pending',
    privateIntentsById: { [target.id]: false, [third.id]: false }, outcome: { status: 'countered', dialogueLine: '把另一位也拉进来。', expression: 'calm',
      counterCondition: 'third_member', counterProposal: { ...proposal, targetIds: [target.id, third.id] } } };
  return { ...state, actionPoints: 0, mainSchedule: ['blindAuction', ...state.mainSchedule!.slice(1)], m2: { ...state.m2!, currentRoomId: 'hall',
    locations: { ...state.m2!.locations, [target.id]: 'hall', [third.id]: sameClassicRoom ? 'hall' : 'smoking' },
    negotiations: [record], pendingNegotiationId: record.id } };
}

test('answering a classic counterproposal from roaming retains its original room outcome', () => {
  const state = classicCounter(true), expected = respondNegotiation(state, 'accept'), current = install(state);
  assert.equal(state.m2!.roamingNegotiationIds, undefined); useExplorePreferences.getState().setView('roam');
  current.roamRespond('accept'); const actual = useSeasonStore.getState().season;
  assert.equal(useSeasonStore.getState().error, null);
  assert.equal(actual.m2!.negotiations[0].state, expected.m2!.negotiations[0].state);
  assert.equal(actual.m2!.pendingNegotiationId, expected.m2!.pendingNegotiationId);
  assert.equal(actual.actionPoints, expected.actionPoints); assert.equal(actual.rngStep, expected.rngStep);
  assert.equal(actual.m2!.rngStep, expected.m2!.rngStep); assert.equal(actual.m2!.currentRoomId, 'hall');
  assert.equal(actual.m2!.roamingNegotiationIds, undefined);
});

test('roaming cannot admit a classic counterproposal third member who failed the original room check', () => {
  const state = classicCounter(false), current = install(state);
  assert.throws(() => respondNegotiation(state, 'accept'), /房间/);
  for (const respond of [current.roamRespond, current.respondNegotiation]) {
    respond('accept'); assert.equal(useSeasonStore.getState().season, state);
    assert.match(useSeasonStore.getState().error!, /房间/);
    assert.equal(useSeasonStore.getState().season.actionPoints, 0);
    assert.equal(useSeasonStore.getState().season.rngStep, state.rngStep);
  }
});

test('package, lockfile and all visible release triggers agree on 4.7.0', () => {
  const read = (file: string) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
  const manifest = JSON.parse(read('package.json')), lock = JSON.parse(read('package-lock.json'));
  assert.equal(manifest.version, '4.7.0'); assert.equal(lock.version, manifest.version); assert.equal(lock.packages[''].version, manifest.version);
  for (const file of ['src/App.tsx', 'src/coldroom/ColdroomExploreView.tsx', 'src/release/GlobalDebugOverlay.tsx']) {
    const triggers = [...read(file).matchAll(/aria-label="版本 v([\d.]+)"/g)].map(match => match[1]);
    assert.ok(triggers.length, file); assert.ok(triggers.every(version => version === manifest.version), file);
  }
  assert.deepEqual(readExploreState(undefined).position, COLDROOM_SPAWN);
});
