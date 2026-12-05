import assert from 'node:assert/strict';
import test from 'node:test';
import type { StateStorage } from 'zustand/middleware';
import { V2_CONTESTANT_PRESETS } from '../src/data/npcs';
import { adjustRelationship, breakContract } from '../src/ai/relationships';
import { createConfiguredSeason, completeSeasonDuel, social } from '../src/season/engine';
import { createSeasonConfig } from '../src/v2/types';
import type { PieceItem } from '../src/types/game';
import type { SeasonState } from '../src/types/season';
import type { MinigameResult } from '../src/types/minigame';
import { applyDossierUnlocks, emptyDossierProgress, getVisibleDossierStages, processDossierTransition, sanitizeDossierProgress } from '../src/m2/dossiers';
import { DOSSIER_STORAGE_KEY, createDossierStore } from '../src/store/useDossierStore';
import { createOpeningStory, createEncounterStory, deriveStoryEvents, sanitizeStoryEvent } from '../src/m2/story';
import { ensureM2 } from '../src/m2/engine';
import { createSeededRng } from '../src/utils/rng';

class MemoryStorage implements StateStorage {
  values = new Map<string, string>(); writes = 0;
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.writes++; this.values.set(key, value); }
  removeItem(key: string) { this.values.delete(key); }
}
const season = (compact = false) => createConfiguredSeason('dossier-test', createSeasonConfig(compact ? 'compact_3d' : 'grand_5d', 'pro', 901));
const piece = (id: string): PieceItem => ({id, glyphId: 'NONE', rotation: 0, isFlipped: false, source: 'MAIN_MATCH'});
const result = (winner: string, loser: string): MinigameResult => ({winnerIds: [winner], loserId: loser, pieceRewards: {}, summaryLog: [],
  playerStatsDelta: {bluffsAttempted: 0, bluffsCaught: 0, betrayalsCommitted: 0, piecesBurned: 0}});
function duel(state: SeasonState, winner = 'human', loser = 'lin-mo'): {before: SeasonState; after: SeasonState} {
  const before: SeasonState = {...state, phase: 'DEATH_MATCH', duelId: 1, eliminationPair: [winner, loser]};
  return {before, after: completeSeasonDuel(before, result(winner, loser), 1)};
}

test('all historic dossiers expose surface records within the expanded ingredient archive while locked text is absent', () => {
  const empty = emptyDossierProgress();
  assert.equal(Object.keys(empty.entries).length, 17);
  for (const player of V2_CONTESTANT_PRESETS) {
    const visible = getVisibleDossierStages(player.id, empty);
    assert.equal(visible.length, 3); assert.equal(visible[0]!.text, player.profileStages!.surface);
    assert.equal(visible[1]!.unlocked, false); assert.equal(Object.hasOwn(visible[1]!, 'text'), false);
    assert.equal(visible[2]!.unlocked, false); assert.equal(Object.hasOwn(visible[2]!, 'text'), false);
    assert.ok(!JSON.stringify(visible).includes(player.profileStages!.weakness));
    assert.ok(!JSON.stringify(visible).includes(player.profileStages!.relic));
  }
  assert.deepEqual(getVisibleDossierStages('unknown', empty), []);
});

test('weakness trust uses the NPC-to-human direction and the exact 60 threshold', () => {
  const initial = season();
  const ownTrust = {...initial, relationships: adjustRelationship(initial.relationships, 'human', 'lin-mo', {trust: 100})};
  assert.equal(processDossierTransition(initial, ownTrust).length, 0);
  const lower = {...initial, relationships: adjustRelationship(initial.relationships, 'lin-mo', 'human', {trust: 59})};
  assert.equal(processDossierTransition(initial, lower).length, 0);
  const met = {...initial, relationships: adjustRelationship(initial.relationships, 'lin-mo', 'human', {trust: 60})};
  const events = processDossierTransition(lower, met);
  assert.ok(events.some((entry) => entry.characterId === 'lin-mo' && entry.stage === 'weakness' && entry.reason === 'TRUST'));
  assert.ok(events.some((entry) => entry.characterId === 'human' && entry.stage === 'weakness'));
  assert.ok(processDossierTransition(null, met).some((entry) => entry.characterId === 'lin-mo'));
});

test('an actual successful pre-match currency trade reveals both participants and never changes the supplied snapshots', () => {
  const initial = season();
  initial.players[0]!.pieces = [piece('gift')];
  const immutable = structuredClone(initial);
  let accepted: SeasonState | null = null;
  for (let seed = 0; seed < 100; seed++) {
    const candidate = social(initial, {kind: 'TRADE', targetId: 'chen-yu', direction: 'GIVE', scope: 'SHARE_INFO'}, createSeededRng(seed));
    if (candidate.players.find((player) => player.id === 'chen-yu')!.pieces.some((coin) => coin.id === 'gift')) { accepted = candidate; break; }
  }
  assert.ok(accepted);
  assert.ok(processDossierTransition(initial, accepted).some((entry) => entry.characterId === 'chen-yu' && entry.reason === 'TRADE'));
  assert.deepEqual(initial, immutable);
});

test('coin burns, independent income, NPC transfers and different sessions do not masquerade as a human trade', () => {
  const initial = season(); initial.players[0]!.pieces = [piece('owned')];
  const burned = structuredClone(initial); burned.players[0]!.pieces = [];
  assert.equal(processDossierTransition(initial, burned).length, 0);
  const income = structuredClone(initial); income.players[1]!.pieces = [piece('new-income')];
  assert.equal(processDossierTransition(initial, income).length, 0);
  const otherSession = structuredClone(initial); otherSession.sessionId = 'new-run';
  otherSession.players[0]!.pieces = []; otherSession.players[1]!.pieces = [piece('owned')];
  assert.equal(processDossierTransition(initial, otherSession).length, 0);
});

test('listening reveals an anomalous occupant, and a successful poach is an independent permanent clue', () => {
  const initial = ensureM2(season());
  const listening = structuredClone(initial);
  listening.m2!.locations['lin-mo'] = 'data_wall';
  listening.m2!.anomalies['lin-mo'] = {kind: 'ZERO_PIECES'};
  assert.ok(!processDossierTransition(initial, listening).some((entry) => entry.characterId === 'lin-mo'));
  listening.m2!.listenedRoomIds = ['data_wall'];
  assert.ok(processDossierTransition(initial, listening).some((entry) => entry.characterId === 'lin-mo' && entry.reason === 'ENCOUNTER'));
  const poached = structuredClone(initial); poached.m2!.poachedIds = ['gu-an'];
  poached.contracts.push({id: 'actual-poach', dayCreated: 1, members: ['human', 'gu-an'], scope: 'NO_ATTACK', isBroken: false,
    plannedBetrayerIds: [], tactical: {proposalId: 'poach-1-gu-an', type: 'auction_pressure', roundsCovered: 5}});
  assert.ok(processDossierTransition(initial, poached).some((entry) => entry.characterId === 'gu-an' && entry.stage === 'weakness'));
});

test('a refused poach and a later arrival into an already-listened room do not reveal an unobserved weakness', () => {
  const initial = ensureM2(season());
  const refused = structuredClone(initial); refused.m2!.poachedIds = ['gu-an'];
  assert.ok(!processDossierTransition(initial, refused).some((entry) => entry.characterId === 'gu-an'));
  const listened = structuredClone(initial); listened.m2!.listenedRoomIds = ['data_wall'];
  const arrived = structuredClone(listened); arrived.m2!.locations['gu-an'] = 'data_wall'; arrived.m2!.anomalies['gu-an'] = {kind: 'ZERO_PIECES'};
  assert.ok(!processDossierTransition(listened, arrived).some((entry) => entry.characterId === 'gu-an'));
});

test('only a settled personal death-match victory unlocks the defeated NPC relic', () => {
  const {before, after} = duel(season());
  const events = processDossierTransition(before, after);
  assert.deepEqual(events.filter((entry) => entry.stage === 'relic').map((entry) => entry.characterId), ['lin-mo']);
  const npcDuel = duel(season(), 'lu-xiao', 'lin-mo');
  assert.equal(processDossierTransition(npcDuel.before, npcDuel.after).filter((entry) => entry.stage === 'relic').length, 0);
  const humanLoss = duel(season(), 'lin-mo', 'human');
  assert.equal(processDossierTransition(humanLoss.before, humanLoss.after).filter((entry) => entry.stage === 'relic').length, 0);
  assert.equal(processDossierTransition(before, {...after, settledDuelIds: []}).filter((entry) => entry.stage === 'relic').length, 0);
});

test('entering the last-day final bracket reveals relics of all surviving finalists including a human bye', () => {
  const before = season();
  const finals: SeasonState = {...before, day: 5, finalStage: 'SEMIFINAL', finalByeId: 'human', phase: 'DEATH_MATCH',
    eliminationPair: ['lin-mo', 'lu-xiao'], players: before.players.map((player) => ({...player, isAlive: ['human', 'lin-mo', 'lu-xiao'].includes(player.id)}))};
  assert.deepEqual(processDossierTransition(before, finals).filter((entry) => entry.stage === 'relic').map((entry) => entry.characterId).sort(), ['human', 'lin-mo', 'lu-xiao']);
  assert.equal(processDossierTransition(before, {...finals, day: 4}).filter((entry) => entry.stage === 'relic').length, 0);
  assert.equal(processDossierTransition(before, {...finals, finalStage: 'NONE'}).filter((entry) => entry.stage === 'relic').length, 0);
});

test('the compact season awards final relics on Day 3 and a final defeat does not retract prior records', () => {
  const initial = season(true), survivors = initial.players.slice(0, 3).map((player) => player.id);
  const finals: SeasonState = {...initial, day: 3, finalStage: 'FINAL', phase: 'DEATH_MATCH', duelId: 1,
    eliminationPair: ['human', survivors[1]!], players: initial.players.map((player) => ({...player, isAlive: survivors.includes(player.id)}))};
  const store = createDossierStore({storage: null}); store.getState().observe(initial, finals);
  const before = structuredClone(store.getState().entries);
  const loss = completeSeasonDuel(finals, result(survivors[1]!, 'human'), 1);
  store.getState().observe(finals, loss);
  for (const id of survivors) assert.equal(store.getState().entries[id]!.relic, true);
  assert.deepEqual(store.getState().entries, before);
});

test('dead participants do not expose weakness from leftover trust or room metadata', () => {
  const initial = ensureM2(season());
  const next = {...initial, players: initial.players.map((player) => player.id === 'lin-mo' ? {...player, isAlive: false} : player),
    relationships: adjustRelationship(initial.relationships, 'lin-mo', 'human', {trust: 100})};
  next.m2!.poachedIds = ['lin-mo'];
  assert.ok(!processDossierTransition(initial, next).some((entry) => entry.characterId === 'lin-mo'));
});

test('permanent unlock application is idempotent and stage permissions are independent', () => {
  const initial = emptyDossierProgress(), event = {characterId: 'lin-mo', stage: 'relic' as const, reason: 'DEFEATED' as const, eventId: 'unique-duel'};
  const once = applyDossierUnlocks(initial, [event, event]), twice = applyDossierUnlocks(once, [event]);
  assert.deepEqual(once, twice); assert.equal(once.processedEventIds.length, 1);
  assert.equal(initial.entries['lin-mo']!.relic, false);
  const view = getVisibleDossierStages('lin-mo', once);
  assert.equal(view[1]!.unlocked, false); assert.equal(view[2]!.text, V2_CONTESTANT_PRESETS[1]!.profileStages!.relic);
});

test('dossier persistence reloads its own namespace while old archives, audio preferences and season slots remain byte-for-byte intact', () => {
  const storage = new MemoryStorage();
  const oldKeys = ['black-box-protocol-meta-v1', 'black-box-protocol-settings-v1', 'black-box-protocol-saves-v2'];
  for (const key of oldKeys) storage.values.set(key, `unchanged-${key}`);
  const store = createDossierStore({storage});
  store.getState().unlock([{characterId: 'gu-an', stage: 'weakness', reason: 'TRADE', eventId: 'paid'}]);
  const restored = createDossierStore({storage});
  assert.equal(restored.getState().entries['gu-an']!.weakness, true);
  restored.getState().observe(null, season());
  assert.equal(restored.getState().entries['gu-an']!.weakness, true);
  for (const key of oldKeys) assert.equal(storage.values.get(key), `unchanged-${key}`);
  assert.ok(storage.values.has(DOSSIER_STORAGE_KEY));
});

test('repeated facts do not produce additional persistent writes or rewind permanent progress on earlier saves', () => {
  const storage = new MemoryStorage(), store = createDossierStore({storage}), initial = season();
  const known = {...initial, relationships: adjustRelationship(initial.relationships, 'lin-mo', 'human', {trust: 60})};
  store.getState().observe(initial, known); const writes = storage.writes;
  store.getState().observe(initial, known); store.getState().observe(known, initial); store.getState().observe(null, season(true));
  assert.equal(storage.writes, writes); assert.equal(store.getState().entries['lin-mo']!.weakness, true);
});

test('malformed, unknown and future dossier storage fails safely without clearing neighboring progress', () => {
  for (const raw of ['{broken', 'null', '[]', '{"version":99,"state":{"entries":{}}}']) {
    const storage = new MemoryStorage(); storage.values.set(DOSSIER_STORAGE_KEY, raw); storage.values.set('black-box-protocol-meta-v1', 'precious');
    const store = createDossierStore({storage});
    assert.ok(store.getState().notice); assert.equal(store.getState().entries.human!.relic, false);
    assert.equal(storage.values.get('black-box-protocol-meta-v1'), 'precious');
    assert.equal(storage.values.get(DOSSIER_STORAGE_KEY), raw);
  }
});

test('sanitization accepts only real character IDs and literal boolean permissions, dropping prototype and imported text', () => {
  const dirty = JSON.parse('{"entries":{"human":{"weakness":true,"relic":1,"text":"secret"},"lin-mo":{"weakness":"yes","relic":true},"__proto__":{"relic":true},"unknown":{"relic":true}},"processedEventIds":["ok","ok",null,42,""]}');
  const clean = sanitizeDossierProgress(dirty);
  assert.equal(Object.keys(clean.entries).length, 17); assert.deepEqual(clean.entries.human, {weakness: true, relic: false});
  assert.deepEqual(clean.entries['lin-mo'], {weakness: false, relic: true}); assert.equal(Object.hasOwn(clean.entries, '__proto__'), false);
  assert.deepEqual(clean.processedEventIds, ['ok']); assert.ok(!JSON.stringify(clean).includes('secret'));
});

test('storage denial keeps dossier rewards usable in the current session and reset only clears the dossier namespace', () => {
  const denied: StateStorage = {getItem: () => {throw new Error('blocked');}, setItem: () => {throw new Error('quota');}, removeItem: () => {throw new Error('blocked');}};
  const store = createDossierStore({storage: denied});
  store.getState().unlock([{characterId: 'human', stage: 'weakness', reason: 'TRUST', eventId: 'reward'}]);
  assert.equal(store.getState().entries.human!.weakness, true); assert.ok(store.getState().notice);
  assert.doesNotThrow(() => store.getState().resetAllProgress()); assert.equal(store.getState().entries.human!.weakness, false);
  const storage = new MemoryStorage(), normal = createDossierStore({storage}); storage.values.set('unrelated', 'keep');
  normal.getState().unlock([{characterId: 'human', stage: 'relic', reason: 'FINALISTS', eventId: 'final'}]);
  normal.getState().resetAllProgress(); assert.equal(storage.values.has(DOSSIER_STORAGE_KEY), false); assert.equal(storage.values.get('unrelated'), 'keep');
});

test('opening contains five debt-background beats with expressions and does not consume the fixed random stream', () => {
  const initial = season(), immutable = structuredClone(initial), opening = createOpeningStory(initial);
  assert.equal(opening.kind, 'opening'); assert.equal(opening.lines.length, 5);
  assert.ok(opening.lines.some((line) => line.emotion === 'sweat')); assert.ok(opening.lines.some((line) => line.emotion === 'calm'));
  assert.deepEqual(sanitizeStoryEvent(opening), opening); assert.deepEqual(initial, immutable);
  assert.deepEqual(deriveStoryEvents(null, initial), [opening]);
  assert.deepEqual(deriveStoryEvents(initial, initial), []);
});

test('elimination and night encounter dialogue occurs only for a newly settled death-match, with stable IDs for deduplication', () => {
  const {before, after} = duel(season());
  const events = deriveStoryEvents(before, after);
  assert.equal(events.filter((entry) => entry.kind === 'elimination').length, 1);
  assert.equal(events.filter((entry) => entry.kind === 'encounter').length, 1);
  assert.ok(events.every((entry) => entry.lines.length >= 3 && entry.lines.length <= 5 && sanitizeStoryEvent(entry)));
  assert.deepEqual(deriveStoryEvents(before, after).map((entry) => entry.id), events.map((entry) => entry.id));
  assert.deepEqual(deriveStoryEvents(after, after), []);
  assert.equal(createEncounterStory(after, 'lin-mo'), null); assert.equal(createEncounterStory(after, 'human'), null);
});

test('betrayal scenes reflect a realized relationship change, never a hidden future intention or unrelated secret pact', () => {
  const initial = season();
  initial.contracts = [{id: 'promise', members: ['human', 'lin-mo'], dayCreated: 1, scope: 'NO_ATTACK', isBroken: false, plannedBetrayerIds: ['lin-mo']}];
  assert.deepEqual(deriveStoryEvents(initial, structuredClone(initial)), []);
  const betrayed = breakContract(initial, 'promise', 'lin-mo');
  const scene = deriveStoryEvents(initial, betrayed).find((entry) => entry.kind === 'betrayal')!;
  assert.equal(scene.lines[0]!.speakerId, 'human'); assert.equal(scene.lines[0]!.emotion, 'tilt'); assert.equal(scene.lines[1]!.speakerId, 'lin-mo');
  assert.ok(!JSON.stringify(scene).includes('plannedBetrayerIds'));
  assert.deepEqual(deriveStoryEvents(betrayed, betrayed), []);
  const unrelated = season(); unrelated.contracts = [{...initial.contracts[0]!, members: ['lin-mo', 'lu-xiao']}];
  assert.deepEqual(deriveStoryEvents(unrelated, breakContract(unrelated, 'promise', 'lin-mo')), []);
});

test('observed room departures generate character-specific encounters without disclosing hidden squad plans', () => {
  const initial = ensureM2(season()), next = structuredClone(initial);
  next.m2!.currentRoomId = 'data_wall'; next.m2!.locations['lin-mo'] = 'data_wall'; next.m2!.anomalies['lin-mo'] = {kind: 'ZERO_PIECES'};
  const scene = deriveStoryEvents(initial, next).find((entry) => entry.kind === 'encounter');
  assert.ok(scene); assert.equal(scene.lines[0]!.speakerId, 'lin-mo'); assert.equal(scene.lines[0]!.emotion, 'sweat');
  assert.ok(!JSON.stringify(scene).includes('secretWillBetray')); assert.deepEqual(deriveStoryEvents(next, next), []);
});

test('saved story sanitation rejects broken dialogue and strips unexpected imported private data', () => {
  const opening = createOpeningStory(season());
  assert.equal(sanitizeStoryEvent({...opening, kind: 'unknown'}), null);
  assert.equal(sanitizeStoryEvent({...opening, lines: [opening.lines[0]]}), null);
  assert.equal(sanitizeStoryEvent({...opening, lines: [{...opening.lines[0], emotion: 'angry'}, ...opening.lines.slice(1)]}), null);
  assert.equal(sanitizeStoryEvent({...opening, lines: [{...opening.lines[0], accent: 'url(secret)'}, ...opening.lines.slice(1)]}), null);
  assert.deepEqual(sanitizeStoryEvent({...opening, secretWillBetray: true}), opening);
});
