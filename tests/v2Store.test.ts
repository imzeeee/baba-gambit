import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { createConfiguredSeason, getSeasonMainGameId } from '../src/season/engine';
import { createAuction, declareAuctionInterest, lockAuctionBid, prepareAuctionBids } from '../src/minigames/blindAuction/engine';
import { useSeasonStore } from '../src/store/useSeasonStore';
import { useSaveStore } from '../src/store/useSaveStore';
import { useMetaStore } from '../src/store/useMetaStore';
import { createSeasonConfig, type DifficultyLevel } from '../src/v2/types';
import { createTrackedRng, deriveRngSeed } from '../src/v2/random';
import type { PluginRuntimeSnapshot } from '../src/v2/pluginTypes';

const flush = async () => { await Promise.resolve(); await Promise.resolve(); };

test('legacy test-night debug fixtures remain durable from a configured v2 menu season', async () => {
  useSeasonStore.getState().startSeason(createSeasonConfig('grand_5d', 'pro', 101));
  useSeasonStore.getState().setDeveloperSkipMain(true);
  useSeasonStore.getState().startNightPreview(true);
  await flush();
  assert.equal(useSeasonStore.getState().error, null);
  assert.equal(useSaveStore.getState().slots.autosave!.meta.phase, 'NIGHT_SHIFT');
  assert.equal(useSaveStore.getState().slots.autosave!.meta.mode, 'compact_3d');
  assert.equal(useSeasonStore.getState().saveRun('slot_1'), true);
  assert.equal(useSeasonStore.getState().loadRun('slot_1'), true);
  assert.equal(useSeasonStore.getState().season.players.find((player) => player.isHuman)!.pieces.length, 4);
});

test('legacy hidden-ending debug fixtures autosave the hijack and seeded mirror battle', async () => {
  useSeasonStore.getState().startSeason(createSeasonConfig('grand_5d', 'pro', 102));
  useSeasonStore.getState().setDeveloperSkipMain(true);
  useSeasonStore.getState().startEndingPreview('OVERRIDE');
  await flush();
  const sessionId = useSeasonStore.getState().season.sessionId;
  assert.equal(useSeasonStore.getState().error, null);
  assert.equal(useSaveStore.getState().slots.autosave!.meta.day, 4);
  assert.equal(useSaveStore.getState().slots.autosave!.meta.phase, 'OVERRIDE');
  useSeasonStore.getState().beginOverride(sessionId);
  await flush();
  assert.equal(useSeasonStore.getState().error, null);
  assert.ok(useSaveStore.getState().slots.autosave!.snapshot.overrideBattle);
});
beforeEach(async () => {
  useSeasonStore.getState().discardRun();
  useSaveStore.getState().clearAll();
  useMetaStore.getState().resetAllProgress();
  await flush();
});
afterEach(async () => {
  useSeasonStore.getState().discardRun();
  useSaveStore.getState().clearAll();
  await flush();
});

function startAuction(difficulty: DifficultyLevel = 'pro') {
  let seed = 0;
  for (; seed < 100; seed++) {
    if (getSeasonMainGameId(createConfiguredSeason('probe', createSeasonConfig('grand_5d', difficulty, seed))) === 'blindAuction') break;
  }
  useSeasonStore.getState().startSeason(createSeasonConfig('grand_5d', difficulty, seed));
  useSeasonStore.getState().enterMain();
  const host = useSeasonStore.getState();
  const season = host.season;
  const stream = createTrackedRng(deriveRngSeed(season.rngSeed!, season.mainMatchId));
  let auction = createAuction({players: season.players.filter((player) => player.isAlive), relationships: season.relationships,
    contracts: season.contracts, socialSignals: season.socialSignals, day: season.day, matchId: season.mainMatchId, allowExpandedPlayers: true});
  auction = prepareAuctionBids(declareAuctionInterest(auction, 'human', true), stream.next);
  const runtime: PluginRuntimeSnapshot = {pluginId: 'blindAuction', matchId: season.mainMatchId, state: auction, rngStep: stream.getStep(), profileDelta: {}};
  return {host, season, runtime};
}

test('configured new seasons automatically save mode, difficulty, seeded schedule and all eight entrants', async () => {
  useSeasonStore.getState().startSeason(createSeasonConfig('grand_5d', 'rookie', 3434));
  await flush();
  const host = useSeasonStore.getState();
  const auto = useSaveStore.getState().slots.autosave!;
  assert.equal(host.hasRun, true); assert.equal(auto.meta.mode, 'grand_5d'); assert.equal(auto.meta.difficulty, 'rookie');
  assert.equal(auto.meta.day, 1); assert.equal(auto.meta.aliveCount, 8); assert.equal(auto.meta.playerPieces, 0);
  assert.equal(auto.snapshot.season.rngSeed, 3434);
  assert.equal(auto.snapshot.season.rngStep, host.season.rngStep, 'The checkpoint includes random draws already consumed by schedule generation.');
  assert.ok(Number.isSafeInteger(auto.snapshot.season.rngStep));
  assert.deepEqual(auto.snapshot.season.mainSchedule, host.season.mainSchedule);
  assert.equal(auto.snapshot.season.actionPoints, 4); assert.ok(auto.meta.revision > 0);
});

test('normal manual saves restore an earlier decision while keeping the seed fixed and monotonic durable revisions', async () => {
  useSeasonStore.getState().startSeason(createSeasonConfig('grand_5d', 'pro', 20));
  await flush();
  assert.equal(useSeasonStore.getState().saveRun('slot_1'), true);
  const saved = useSaveStore.getState().slots.slot_1!;
  const target = useSeasonStore.getState().season.players.find((player) => !player.isHuman)!.id;
  useSeasonStore.getState().act({kind: 'PROBE', targetId: target, paid: false});
  await flush();
  assert.equal(useSeasonStore.getState().season.actionPoints, 3);
  const advancedRevision = useSaveStore.getState().slots.autosave!.meta.revision;
  assert.equal(useSeasonStore.getState().loadRun('slot_1'), true);
  await flush();
  const loaded = useSeasonStore.getState();
  assert.equal(loaded.season.rngSeed, saved.snapshot.season.rngSeed);
  assert.equal(loaded.season.rngStep, saved.snapshot.season.rngStep);
  assert.equal(loaded.season.actionPoints, 4);
  assert.ok(useSaveStore.getState().slots.autosave!.meta.revision > advancedRevision);
});

test('same checkpoint plus the same seeded social action reproduces the actual AI decision and relation changes', async () => {
  useSeasonStore.getState().startSeason(createSeasonConfig('grand_5d', 'pro', 1122));
  await flush(); useSeasonStore.getState().saveRun('slot_1');
  const target = useSeasonStore.getState().season.players.find((player) => !player.isHuman)!.id;
  const action = {kind: 'ALLIANCE' as const, targetId: target, scope: 'NO_ATTACK' as const};
  useSeasonStore.getState().act(action); await flush();
  const first = structuredClone(useSeasonStore.getState().season);
  assert.equal(useSeasonStore.getState().loadRun('slot_1'), true);
  useSeasonStore.getState().act(action); await flush();
  const repeated = useSeasonStore.getState().season;
  assert.deepEqual(repeated.relationships, first.relationships);
  assert.deepEqual(repeated.contracts, first.contracts);
  assert.deepEqual(repeated.socialSignals, first.socialSignals);
  assert.deepEqual(repeated.log, first.log);
  assert.equal(repeated.rngStep, first.rngStep);
});

test('main-stage automatic checkpoints restore private bids, telemetry and consumed plugin randomness', async () => {
  const {host, season, runtime} = startAuction();
  host.checkpointRuntime(runtime, host.loadEpoch); await flush();
  assert.equal(useSaveStore.getState().slots.autosave!.meta.phase, 'MAIN_MATCH');
  assert.equal(useSeasonStore.getState().saveRun('slot_2'), true);
  const future = {...runtime, rngStep: runtime.rngStep + 4, profileDelta: {bidsPlaced: 2}};
  useSeasonStore.getState().checkpointRuntime(future, host.loadEpoch); await flush();
  assert.equal(useSeasonStore.getState().loadRun('slot_2'), true);
  await flush();
  const restored = useSeasonStore.getState();
  assert.equal(restored.season.sessionId, season.sessionId);
  assert.equal(restored.runtimeSnapshots[season.mainMatchId]!.rngStep, runtime.rngStep);
  assert.deepEqual(restored.runtimeSnapshots[season.mainMatchId]!.state, runtime.state);
  assert.deepEqual(restored.runtimeSnapshots[season.mainMatchId]!.profileDelta, {});
});

test('loading a save changes epoch so late runtime callbacks from the previous mounted view are ignored', async () => {
  const {host, season, runtime} = startAuction();
  host.checkpointRuntime(runtime, host.loadEpoch); await flush();
  useSeasonStore.getState().saveRun('slot_1');
  assert.equal(useSeasonStore.getState().loadRun('slot_1'), true);
  const restored = useSeasonStore.getState();
  assert.ok(restored.loadEpoch > host.loadEpoch);
  const checkpoint = restored.runtimeSnapshots[season.mainMatchId]!;
  restored.checkpointRuntime({...runtime, rngStep: 999}, host.loadEpoch);
  assert.strictEqual(useSeasonStore.getState().runtimeSnapshots[season.mainMatchId], checkpoint);
});

test('manual saving waits for reveal settlement while the automatic slot still durably keeps sealed decisions', async () => {
  const {host, season, runtime} = startAuction();
  const auction = lockAuctionBid(runtime.state as ReturnType<typeof createAuction>, 'human', 0);
  host.checkpointRuntime({...runtime, state: auction, profileDelta: {bidsPlaced: 1}}, host.loadEpoch);
  await flush();
  assert.equal(useSeasonStore.getState().saveRun('slot_1'), false);
  assert.match(useSeasonStore.getState().error!, /揭晓|结算/);
  const saved = useSaveStore.getState().slots.autosave!.snapshot.runtimeSnapshots[season.mainMatchId]!.state as ReturnType<typeof createAuction>;
  assert.equal(saved.status, 'AWAITING_REVEAL'); assert.deepEqual(saved.bids, auction.bids);
  assert.equal(useSaveStore.getState().slots.slot_1, null);
});

test('god campaigns reject all manual clones and overwrite the single seeded automatic slot after every decision', async () => {
  useSeasonStore.getState().startSeason(createSeasonConfig('grand_5d', 'god', 100)); await flush();
  const first = useSaveStore.getState().slots.autosave!;
  assert.equal(first.meta.ironmanLocked, true);
  const target = useSeasonStore.getState().season.players.find((player) => !player.isHuman)!.id;
  useSeasonStore.getState().act({kind: 'PROBE', targetId: target, paid: false}); await flush();
  const second = useSaveStore.getState().slots.autosave!;
  assert.ok(second.meta.revision > first.meta.revision); assert.equal(second.snapshot.season.actionPoints, 3);
  assert.ok(second.snapshot.season.rngStep! > first.snapshot.season.rngStep!);
  assert.equal(second.snapshot.season.rngSeed, 100);
  for (const id of ['slot_1', 'slot_2', 'slot_3'] as const) assert.equal(useSeasonStore.getState().saveRun(id), false);
  assert.equal(useSaveStore.getState().slots.slot_1, null);
  assert.equal(useSeasonStore.getState().loadRun('autosave'), true); await flush();
  assert.equal(useSeasonStore.getState().season.rngSeed, 100);
  assert.equal(useSeasonStore.getState().season.rngStep, second.snapshot.season.rngStep);
});

test('starting another cycle clears single-run checkpoints but leaves v1 archived progress and mute namespaces alone', async () => {
  useMetaStore.getState().unlockNextArchive('historic-night');
  useMetaStore.getState().unlockTrueEnding('historic-run', 123);
  const {host, runtime} = startAuction(); host.checkpointRuntime(runtime, host.loadEpoch); await flush();
  const previous = useSeasonStore.getState().season.sessionId;
  useSeasonStore.getState().restart(); await flush();
  const next = useSeasonStore.getState();
  assert.notEqual(next.season.sessionId, previous); assert.equal(next.season.config!.mode, 'grand_5d');
  assert.equal(next.season.day, 1); assert.equal(next.season.players.length, 8); assert.deepEqual(next.runtimeSnapshots, {});
  assert.equal(next.season.players.find((player) => player.isHuman)!.pieces.length, 0);
  assert.equal(useMetaStore.getState().unlockedArchives.length, 1); assert.equal(useMetaStore.getState().trueEndingUnlocked, true);
});
