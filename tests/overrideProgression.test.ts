import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import type { StateStorage } from 'zustand/middleware';
import { createSeason, completeSeasonDuel } from '../src/season/engine';
import { GLYPH_ORDER, GLYPH_TARGET_ROTATIONS, emptyPuzzleSlots } from '../src/meta/pieces';
import { applyEndingProgression, completeOverrideEnding, hasOverrideKey, addProfile } from '../src/override/progression';
import { lockOverrideCard } from '../src/override/engine';
import { createMetaStore, EMPTY_PLAYER_PROFILE, META_STORAGE_KEY, useMetaStore } from '../src/store/useMetaStore';
import { useSeasonStore } from '../src/store/useSeasonStore';
import type { SeasonState } from '../src/types/season';
import type { PieceItem } from '../src/types/game';

class MemoryStorage implements StateStorage {
  values = new Map<string, string>();
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, value); }
  removeItem(key: string) { this.values.delete(key); }
}

function prepareKey(store = createMetaStore({storage: null, saveId: 'p3-key'})) {
  const meta = store.getState();
  meta.observePieces(GLYPH_ORDER.map((glyphId): PieceItem => ({
    id: `physical-${glyphId}`, source: 'MAIN_MATCH', glyphId, isFlipped: false, rotation: 0,
  })));
  for (const [index, glyph] of GLYPH_ORDER.entries()) {
    meta.flipImprint(`imprint-${glyph}`); meta.placeImprint(`imprint-${glyph}`, index);
    for (let angle = 0; angle < GLYPH_TARGET_ROTATIONS[glyph]; angle += 90) meta.rotateSlot(index);
    meta.unlockNextArchive(`prepare-${index}`);
  }
  return store;
}

function finalState(qualified = true): SeasonState {
  const state = createSeason('ending-test');
  return { ...state, day: 3, phase: 'DEATH_MATCH', finalStage: 'FINAL', duelId: 4,
    overrideEligibleAtFinal: qualified, eliminationPair: ['human', 'lu-xiao'],
    players: state.players.map((player) => ({ ...player, isAlive: player.id === 'human' || player.id === 'lu-xiao' })),
  };
}

function championResult(state = finalState(), humanWins = true) {
  return completeSeasonDuel(state, {
    winnerIds: [humanWins ? 'human' : 'lu-xiao'], loserId: humanWins ? 'lu-xiao' : 'human', pieceRewards: {},
    playerStatsDelta: {bluffsAttempted: 0, bluffsCaught: 0, betrayalsCommitted: 0, piecesBurned: 0}, summaryLog: [],
  }, state.duelId);
}

beforeEach(() => {
  useSeasonStore.getState().restart();
  useMetaStore.setState({ unlockedArchives: [], playerProfile: {...EMPTY_PLAYER_PROFILE}, trueEndingUnlocked: false,
    trueEndingBadge: undefined, imprints: [], imprintSourceIds: {}, puzzleSlots: emptyPuzzleSlots(), puzzleSolved: false, processedEventIds: [] });
});

test('the complete key requires each distinct archive, inspected impressions and a currently closed circuit', () => {
  const store = prepareKey();
  const meta = store.getState();
  assert.equal(hasOverrideKey(meta), true);
  assert.equal(hasOverrideKey({...meta, unlockedArchives: ['01', '01', '01', '01']}), false);
  assert.equal(hasOverrideKey({...meta, imprints: meta.imprints.map((piece) => ({...piece, isFlipped: false}))}), false);
  meta.removeSlot(0);
  assert.equal(store.getState().puzzleSolved, true, 'The P2 discovered code remains available.');
  assert.equal(hasOverrideKey(store.getState()), false, 'A remembered code alone cannot hijack the final.');
});

test('the retained P2 impression key qualifies without restoring spent physical currency', () => {
  const meta = prepareKey().getState();
  const previous = {...finalState(), phase: 'NIGHT_SHIFT' as const, finalStage: 'SEMIFINAL' as const};
  const raw = {...finalState(), overrideEligibleAtFinal: undefined};
  const qualified = applyEndingProgression(previous, raw, meta);
  assert.equal(qualified.overrideEligibleAtFinal, true);
  assert.equal(qualified.players.find((player) => player.isHuman)!.pieces.length, 0);
  assert.notStrictEqual(qualified, raw);
});

test('a qualified real third-day human champion is hijacked into Day 4 without a normal victory page', () => {
  const meta = prepareKey().getState();
  const previous = finalState();
  const raw = championResult(previous);
  const next = applyEndingProgression(previous, raw, meta);
  assert.equal(next.phase, 'OVERRIDE'); assert.equal(next.day, 4); assert.equal(next.overrideStage, 'HIJACK');
  assert.equal(next.ending, undefined); assert.equal(next.championId, 'human');
  assert.equal(raw.phase, 'SEASON_END'); assert.equal(raw.day, 3);
});

test('missing entry qualification, a broken final-time circuit, loss or an earlier semifinal never triggers Day 4', () => {
  const meta = prepareKey().getState();
  const cases = [
    { previous: finalState(false), key: meta, win: true },
    { previous: finalState(), key: {...meta, puzzleSlots: emptyPuzzleSlots()}, win: true },
    { previous: finalState(), key: meta, win: false },
    { previous: {...finalState(), finalStage: 'SEMIFINAL' as const}, key: meta, win: true },
  ];
  for (const {previous, key, win} of cases) {
    const raw = championResult(previous, win);
    const next = applyEndingProgression(previous, raw, key);
    assert.notEqual(next.phase, 'OVERRIDE');
    if (next.phase === 'SEASON_END') assert.equal(next.ending, 'NORMAL');
  }
});

test('ordinary first-to-third-day transitions and repeated settlement snapshots remain untouched', () => {
  const state = createSeason('ordinary');
  assert.strictEqual(applyEndingProgression(state, state, prepareKey().getState()), state);
  const raw = {...state, actionPoints: 2};
  assert.strictEqual(applyEndingProgression(state, raw, prepareKey().getState()), raw);
  const ending = {...championResult(), ending: 'NORMAL' as const};
  assert.strictEqual(applyEndingProgression(ending, {...ending}, prepareKey().getState()).ending, 'NORMAL');
});

test('mirror success and failure produce distinct endings and cannot settle outside the actual battle', () => {
  const state: SeasonState = {...finalState(), day: 4, phase: 'OVERRIDE', overrideStage: 'BATTLE'};
  const victory = completeOverrideEnding(state, 'human', {human: 6, ai: 3});
  assert.equal(victory.ending, 'TRUE'); assert.equal(victory.overrideStage, 'COMPLETE'); assert.equal(victory.phase, 'SEASON_END');
  assert.equal(completeOverrideEnding(state, 'ai', {human: 3, ai: 6}).ending, 'MIRROR_DEFEAT');
  assert.throws(() => completeOverrideEnding(victory, 'human', {human: 6, ai: 3}));
  assert.throws(() => completeOverrideEnding(finalState(), 'human', {human: 6, ai: 3}));
});

test('run profile aggregation keeps fractional bid intensity and ignores absent or invalid increments', () => {
  const original = { bidsPlaced: 2, bidAggressionTotal: 0.4 };
  assert.deepEqual(addProfile(original, {bidsPlaced: 1, bidAggressionTotal: 0.2, cardsPlayed: -1}), {bidsPlaced: 3, bidAggressionTotal: 0.6000000000000001});
  assert.deepEqual(original, {bidsPlaced: 2, bidAggressionTotal: 0.4});
});

test('P2 version-one saves migrate with their code, archives and profile intact, while new color sampling starts empty', () => {
  const storage = new MemoryStorage();
  const original = prepareKey(createMetaStore({storage, saveId: 'old-p2'}));
  const saved = JSON.parse(storage.getItem(META_STORAGE_KEY)!);
  saved.version = 1; saved.state.playerProfile = {cardsPlayed: 48, highCardsPlayed: 16};
  delete saved.state.trueEndingBadge;
  storage.setItem(META_STORAGE_KEY, JSON.stringify(saved));
  const restored = createMetaStore({storage, saveId: 'ignored'}).getState();
  assert.equal(restored.overrideCode, original.getState().overrideCode);
  assert.equal(restored.unlockedArchives.length, 4); assert.equal(hasOverrideKey(restored), true);
  assert.equal(restored.playerProfile.cardsPlayed, 48); assert.equal(restored.playerProfile.colorCardsObserved, 0);
  assert.equal(restored.trueEndingUnlocked, false);
});

test('a permanent true-ending badge survives storage reload and repeated unlocks preserve the first achievement', () => {
  const storage = new MemoryStorage();
  const store = prepareKey(createMetaStore({storage, saveId: 'badge'}));
  store.getState().unlockTrueEnding('first-run', 1234);
  store.getState().unlockTrueEnding('second-run', 2345);
  const restored = createMetaStore({storage}).getState();
  assert.equal(restored.trueEndingUnlocked, true); assert.deepEqual(restored.trueEndingBadge, {runId: 'first-run', unlockedAt: 1234});
  assert.equal(restored.unlockedArchives.length, 4); assert.equal(hasOverrideKey(restored), true);
  assert.throws(() => restored.unlockTrueEnding('', 1));
});

test('developer endings are unavailable by default; the explicit fixture uses the same key and champion hijack', () => {
  const initial = useSeasonStore.getState().season;
  useSeasonStore.getState().startEndingPreview('OVERRIDE');
  assert.strictEqual(useSeasonStore.getState().season, initial);
  assert.equal(useMetaStore.getState().unlockedArchives.length, 0);
  useSeasonStore.getState().setDeveloperSkipMain(true);
  useSeasonStore.getState().startEndingPreview('OVERRIDE');
  const state = useSeasonStore.getState().season;
  assert.equal(state.day, 4); assert.equal(state.phase, 'OVERRIDE'); assert.equal(state.overrideStage, 'HIJACK');
  assert.equal(hasOverrideKey(useMetaStore.getState()), true);
  assert.equal(state.players.find((player) => player.isHuman)!.pieces.length, 24);
});

function previewBattle() {
  useSeasonStore.getState().setDeveloperSkipMain(true);
  useSeasonStore.getState().startEndingPreview('OVERRIDE');
  const id = useSeasonStore.getState().season.sessionId;
  useSeasonStore.getState().beginOverride(id);
  return id;
}

test('the host rejects stale sessions/revisions and duplicate purchases without charging inventory again', () => {
  const id = previewBattle();
  const store = useSeasonStore.getState();
  assert.equal(store.mirrorModel?.fallback, true);
  const before = store.overrideBattle!;
  store.dispatchOverride({kind: 'PURCHASE', rule: 'INVERT'}, 'old-session', before.revision);
  assert.strictEqual(useSeasonStore.getState().overrideBattle, before);
  store.dispatchOverride({kind: 'PURCHASE', rule: 'INVERT'}, id, before.revision);
  const purchased = useSeasonStore.getState().overrideBattle!;
  assert.equal(purchased.pieces.length, 22);
  store.dispatchOverride({kind: 'PURCHASE', rule: 'INVERT'}, id, before.revision);
  store.dispatchOverride({kind: 'PURCHASE', rule: 'INVERT'}, id, purchased.revision);
  assert.strictEqual(useSeasonStore.getState().overrideBattle, purchased);
  assert.equal(useSeasonStore.getState().season.players.find((player) => player.isHuman)!.pieces.length, 22);
});

test('actual mirror rule settlement awards the true badge/profile once, and restart preserves all meta progress', () => {
  const id = previewBattle();
  useSeasonStore.getState().dispatchOverride({kind: 'PURCHASE', rule: 'DOUBLE'}, id, 0);
  let battle = useSeasonStore.getState().overrideBattle!;
  battle = {...battle, match: {...battle.match, scores: {human: 3, ai: 0}}};
  battle = lockOverrideCard(lockOverrideCard(battle, 'human', 8), 'ai', 0);
  useSeasonStore.setState({overrideBattle: battle});
  useSeasonStore.getState().dispatchOverride({kind: 'REVEAL'}, id, battle.revision);
  assert.equal(useSeasonStore.getState().season.ending, 'TRUE');
  assert.equal(useMetaStore.getState().trueEndingUnlocked, true);
  assert.equal(useMetaStore.getState().playerProfile.piecesBurned, 2);
  assert.equal(useMetaStore.getState().playerProfile.cardsPlayed, 1);
  assert.equal(useSeasonStore.getState().season.runProfile?.seasonsPlayed, 1);
  assert.ok(useSeasonStore.getState().season.log.some((line) => line.includes('覆写 R1') && line.includes('5:0')));
  useSeasonStore.getState().dispatchOverride({kind: 'REVEAL'}, id, battle.revision);
  assert.equal(useMetaStore.getState().playerProfile.piecesBurned, 2);
  const badge = useMetaStore.getState().trueEndingBadge;
  useSeasonStore.getState().restart();
  const next = useSeasonStore.getState();
  assert.equal(next.season.day, 1); assert.equal(next.season.phase, 'PRE_MATCH_SOCIAL');
  assert.equal(next.season.players.find((player) => player.isHuman)!.pieces.length, 0);
  assert.equal(next.overrideBattle, null); assert.notEqual(next.season.sessionId, id);
  assert.equal(useMetaStore.getState().unlockedArchives.length, 4);
  assert.equal(useMetaStore.getState().trueEndingUnlocked, true); assert.deepEqual(useMetaStore.getState().trueEndingBadge, badge);
  assert.equal(useMetaStore.getState().playerProfile.cardsPlayed, 1);
});

test('mirror defeat closes Day 4 without minting a victory badge or losing archived evidence', () => {
  const id = previewBattle();
  let battle = useSeasonStore.getState().overrideBattle!;
  battle = {...battle, match: {...battle.match, scores: {human: 0, ai: 4}}};
  battle = lockOverrideCard(lockOverrideCard(battle, 'human', 0), 'ai', 8);
  useSeasonStore.setState({overrideBattle: battle});
  useSeasonStore.getState().dispatchOverride({kind: 'REVEAL'}, id, battle.revision);
  assert.equal(useSeasonStore.getState().season.ending, 'MIRROR_DEFEAT');
  assert.equal(useMetaStore.getState().trueEndingUnlocked, false);
  assert.equal(useMetaStore.getState().unlockedArchives.length, 4);
});

test('P2 physical inspections during the mirror battle survive later currency transactions', () => {
  const id = previewBattle();
  const coin = useSeasonStore.getState().overrideBattle!.pieces[5]!;
  assert.equal(coin.isFlipped, false);
  useSeasonStore.getState().inspectPiece(coin.id);
  const revision = useSeasonStore.getState().overrideBattle!.revision;
  useSeasonStore.getState().dispatchOverride({kind: 'PURCHASE', rule: 'DOUBLE'}, id, revision);
  const physical = useSeasonStore.getState().season.players.find((player) => player.isHuman)!.pieces.find((piece) => piece.id === coin.id)!;
  assert.equal(physical.isFlipped, true);
  assert.equal(useSeasonStore.getState().overrideBattle!.pieces.length, 22);
});

test('the ordinary champion fixture still closes at Day 3 even when permanent evidence already exists', () => {
  prepareKey(useMetaStore);
  useSeasonStore.getState().setDeveloperSkipMain(true);
  useSeasonStore.getState().startEndingPreview('NORMAL');
  assert.equal(useSeasonStore.getState().season.day, 3);
  assert.equal(useSeasonStore.getState().season.phase, 'SEASON_END');
  assert.equal(useSeasonStore.getState().season.ending, 'NORMAL');
  assert.equal(useSeasonStore.getState().overrideBattle, null);
});
