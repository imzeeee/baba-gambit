import assert from 'node:assert/strict';
import test from 'node:test';
import { CONTESTANT_PRESETS, V2_CONTESTANT_PRESETS } from '../src/data/npcs';
import { createRelationshipMatrix } from '../src/ai/relationships';
import { createSeededRng } from '../src/utils/rng';
import { createSeasonConfig } from '../src/v2/types';
import { difficultyPersonality, getDifficultyConfig, leaderPressure } from '../src/v2/difficulty';
import { drawMainSchedule, drawDeathCandidates } from '../src/v2/season';
import {
  createSeason, createConfiguredSeason, enterMainMatch, completeMainMatch, completeSeasonDuel,
  getSeasonMainGameId, getSeasonDays, nextDay, pickEliminationOpponent, prepareDeathChoice, chooseDeathGame,
} from '../src/season/engine';
import { applyEndingProgression, completeOverrideEnding } from '../src/override/progression';
import { registerDeathMetadata } from '../src/minigames/catalog';
import type { MainMatchResult } from '../src/types/mainMatch';
import type { MinigameResult } from '../src/types/minigame';
import type { SeasonState } from '../src/types/season';
import type { PieceItem } from '../src/types/game';
import { GLYPH_ORDER, GLYPH_TARGET_ROTATIONS } from '../src/meta/pieces';

function resultFor(winner: string, loser: string): MinigameResult {
  return {winnerIds: [winner], loserId: loser, pieceRewards: {}, summaryLog: [],
    playerStatsDelta: {bluffsAttempted: 0, bluffsCaught: 0, betrayalsCommitted: 0, piecesBurned: 0}};
}
function mainResult(state: SeasonState): MainMatchResult {
  const ids = state.players.filter((player) => player.isAlive).map((player) => player.id);
  const rankingIds = ['human', ...ids.filter((id) => id !== 'human')];
  return {...resultFor('human', rankingIds.at(-1)!), gameId: getSeasonMainGameId(state), matchId: state.mainMatchId,
    rankingIds, detainedPlayerId: rankingIds.at(-2), breaches: []};
}
function winDuel(state: SeasonState): SeasonState {
  const pair = state.eliminationPair!;
  const winner = pair.includes('human') ? 'human' : pair[0];
  return completeSeasonDuel(state, resultFor(winner, pair.find((id) => id !== winner)!), state.duelId);
}

test('M1 configs normalize derived size and length, and reject future modes or invalid seeds', () => {
  assert.deepEqual(createSeasonConfig('grand_5d', 'god', 123), {mode: 'grand_5d', difficulty: 'god', rngSeed: 123, days: 5, initialPlayerCount: 8});
  assert.deepEqual(createSeasonConfig({mode: 'compact_3d', days: 999, initialPlayerCount: 999}), {mode: 'compact_3d', difficulty: 'pro', rngSeed: 1, days: 3, initialPlayerCount: 6});
  assert.throws(() => createSeasonConfig({mode: 'endless' as never}));
  assert.throws(() => createSeasonConfig('grand_5d', 'pro', -1));
  assert.throws(() => createSeasonConfig('grand_5d', 'pro', 2 ** 32));
});

test('legacy six-player presets stay unchanged while the v2 eight-person debt roster has distinct portraits and profile data', () => {
  assert.equal(CONTESTANT_PRESETS.length, 6);
  assert.equal(CONTESTANT_PRESETS.find((player) => player.id === 'lin-mo')!.name, '林默');
  assert.equal(V2_CONTESTANT_PRESETS.length, 8);
  assert.equal(new Set(V2_CONTESTANT_PRESETS.map((player) => player.avatarSeed)).size, 8);
  assert.equal(V2_CONTESTANT_PRESETS.filter((player) => player.isHuman).length, 1);
  for (const player of V2_CONTESTANT_PRESETS) {
    assert.ok(player.debtLabel && player.profileStages?.surface && player.profileStages.weakness && player.profileStages.relic);
    assert.equal(Object.keys(player.personality).length, 4);
    assert.ok(Object.values(player.personality).every((value) => value >= 0 && value <= 1));
  }
});

test('configured large and compact seasons have 56 and 30 directed relations with independent fresh states', () => {
  for (const [mode, expected] of [['grand_5d', 8], ['compact_3d', 6]] as const) {
    const first = createConfiguredSeason('first', createSeasonConfig(mode, 'pro', 47));
    const other = createConfiguredSeason('other', createSeasonConfig(mode, 'pro', 47));
    assert.equal(first.players.length, expected);
    assert.equal(Object.values(first.relationships).reduce((sum, row) => sum + Object.keys(row).length, 0), expected * (expected - 1));
    assert.deepEqual(first.relationships, createRelationshipMatrix(first.players));
    assert.equal(first.actionPoints, mode === 'grand_5d' ? 4 : 3);
    assert.ok(first.players.every((player) => player.pieces.length === 0 && player.isAlive));
    assert.notStrictEqual(first.players[0]!.personality, other.players[0]!.personality);
    assert.notStrictEqual(first.players[0]!.profileStages, other.players[0]!.profileStages);
  }
});

test('the opening seed deterministically selects the compact roster and shuffled match cycles', () => {
  const configuration = createSeasonConfig('compact_3d', 'pro', 782);
  const first = createConfiguredSeason('a', configuration);
  const second = createConfiguredSeason('b', configuration);
  assert.deepEqual(first.players, second.players);
  assert.deepEqual(first.mainSchedule, second.mainSchedule);
  assert.equal(first.mainSchedule!.length, 3);
  assert.equal(new Set(first.mainSchedule!.slice(0, 2)).size, 2);
  const other = createConfiguredSeason('c', createSeasonConfig('compact_3d', 'pro', 1));
  assert.notDeepEqual(first.players.map((player) => player.id), other.players.map((player) => player.id));
});

test('a two-game pool cycles without adjacent repeats and never invents unregistered future games', () => {
  const schedule = drawMainSchedule(5, createSeededRng(2));
  assert.equal(schedule.length, 5);
  assert.ok(schedule.every((id) => id === 'blindAuction' || id === 'minorityGame'));
  assert.ok(schedule.every((id, index) => index === 0 || id !== schedule[index - 1]));
  assert.deepEqual(drawMainSchedule(5, createSeededRng(2)), schedule);
  assert.throws(() => drawMainSchedule(5, createSeededRng(2), []));
});

test('three difficulty tiers map reasoning, noise, hints, resources and ironman without mutating personality', () => {
  const rookie = getDifficultyConfig('rookie'), pro = getDifficultyConfig('pro'), god = getDifficultyConfig('god');
  assert.deepEqual([rookie.thinkingDepth, pro.thinkingDepth, god.thinkingDepth], [1, 2, 3]);
  assert.deepEqual([rookie.initialChips, pro.initialChips, god.initialChips], [35, 30, 27]);
  assert.equal(rookie.hints, true); assert.equal(pro.hints, false); assert.equal(god.ironman, true);
  assert.equal(god.useCareerProfile, true); assert.equal(pro.useCareerProfile, false);
  const original = {...CONTESTANT_PRESETS[1]!.personality};
  assert.deepEqual(difficultyPersonality(original, 'pro'), original);
  assert.ok(difficultyPersonality(original, 'rookie').logic < original.logic);
  assert.ok(difficultyPersonality(original, 'god').logic >= 0.92);
  assert.deepEqual(original, CONTESTANT_PRESETS[1]!.personality);
});

test('host temporary economy follows difficulty while classic unconfigured gameplay keeps thirty chips', () => {
  for (const [difficulty, chips] of [['rookie', 35], ['pro', 30], ['god', 27]] as const) {
    const initial = createConfiguredSeason('economy', createSeasonConfig('grand_5d', difficulty, 9));
    initial.mainSchedule![0] = 'blindAuction';
    assert.ok(enterMainMatch(initial, createSeededRng(8)).players.every((player) => player.tempChips === chips));
  }
  assert.ok(enterMainMatch(createSeason('legacy'), createSeededRng(8)).players.every((player) => player.tempChips === 30));
});

test('leader targeting uses only public resources and scales from off to aggressive', () => {
  const state = createConfiguredSeason('target', createSeasonConfig('grand_5d', 'god', 1));
  const funded = state.players.map((player) => ({...player, pieces: player.isHuman ? Array.from({length: 4}, (_, index): PieceItem => ({id: `coin-${index}`, source: 'TRADE', glyphId: 'NONE', isFlipped: false, rotation: 0})) : []}));
  assert.equal(leaderPressure(funded, 'human', 'rookie'), 0);
  assert.ok(leaderPressure(funded, 'human', 'god') > leaderPressure(funded, 'human', 'pro'));
  assert.equal(leaderPressure(funded, 'missing', 'god'), 0);
});

test('difficulty mapping does not turn malformed legacy profile counters into invalid personality weights', () => {
  const personality = CONTESTANT_PRESETS[2]!.personality;
  for (const profile of [{bluffOpportunities: 1, bluffsAttempted: -1e50}, {bluffOpportunities: Number.NaN, bluffsAttempted: Number.POSITIVE_INFINITY}]) {
    assert.ok(Object.values(difficultyPersonality(personality, 'god', profile)).every((value) => Number.isFinite(value) && value >= 0 && value <= 1));
  }
  assert.throws(() => difficultyPersonality(personality, 'unknown' as never));
});

test('a one-plugin death pool proceeds directly and the nominated party owns future multi-candidate selection', () => {
  const state = createConfiguredSeason('choice', createSeasonConfig('grand_5d', 'pro', 1));
  const prepared: SeasonState = {...state, phase: 'DEATH_MATCH', eliminationPair: ['human', 'lu-xiao']};
  const single = prepareDeathChoice(prepared, 'lu-xiao', ['blackAndWhite'], createSeededRng(3));
  assert.equal(single.phase, 'DEATH_MATCH'); assert.equal(single.deathGameId, 'blackAndWhite');
  assert.equal(single.deathChooserId, 'lu-xiao');
  registerDeathMetadata({id: 'test-choice-a', name: '测试候选甲', title: '测试候选甲', kind: 'DEATH_MATCH', minPlayers: 2, maxPlayers: 2});
  registerDeathMetadata({id: 'test-choice-b', name: '测试候选乙', title: '测试候选乙', kind: 'DEATH_MATCH', minPlayers: 2, maxPlayers: 2});
  const multi = prepareDeathChoice(prepared, 'human', ['blackAndWhite', 'test-choice-a', 'test-choice-b'], createSeededRng(3));
  assert.equal(multi.phase, 'DEATH_MATCH_SELECT'); assert.equal(multi.deathCandidates!.length, 3);
  const chosen = chooseDeathGame(multi, multi.deathCandidates![0]!);
  assert.equal(chosen.phase, 'DEATH_MATCH'); assert.equal(chosen.deathChooserId, 'human');
  assert.throws(() => chooseDeathGame(multi, 'outside-pool'));
  assert.throws(() => prepareDeathChoice(prepared, 'gu-an', ['blackAndWhite'], createSeededRng(3)));
});

test('death candidates are unique, deterministic and never exceed the available pool or three', () => {
  assert.deepEqual(drawDeathCandidates(['a'], createSeededRng(1)), ['a']);
  assert.equal(drawDeathCandidates(['a', 'b'], createSeededRng(1)).length, 2);
  const candidates = drawDeathCandidates(['a', 'a', 'b', 'c', 'd'], createSeededRng(14));
  assert.equal(candidates.length, 3); assert.equal(new Set(candidates).size, 3);
  assert.deepEqual(candidates, drawDeathCandidates(['a', 'a', 'b', 'c', 'd'], createSeededRng(14)));
  assert.throws(() => drawDeathCandidates([], createSeededRng(14)));
});

test('large isolation deducts one from four AP, and compact isolation deducts one from three', () => {
  for (const [mode, expected] of [['grand_5d', 3], ['compact_3d', 2]] as const) {
    const state = createConfiguredSeason('isolation', createSeasonConfig(mode, 'pro', 4));
    const night: SeasonState = {...state, phase: 'NIGHT_SHIFT', players: state.players.map((player) => player.isHuman ? {...player, isDetained: true} : player)};
    const next = nextDay(night);
    assert.equal(next.actionPoints, expected); assert.equal(next.wasDetainedToday, true);
    assert.equal(next.players.find((player) => player.isHuman)!.isDetained, false);
  }
});

test('a full five-day eight-person season eliminates daily, then resolves semifinal and final on Day 5', () => {
  let state = createConfiguredSeason('five-days', createSeasonConfig('grand_5d', 'pro', 71));
  for (let day = 1; day <= 5; day++) {
    assert.equal(state.day, day); assert.equal(state.players.filter((player) => player.isAlive).length, 9 - day);
    state = enterMainMatch(state, createSeededRng(`social-${day}`));
    const result = mainResult(state);
    state = completeMainMatch(state, result, state.mainMatchId);
    state = pickEliminationOpponent(state, undefined, createSeededRng(`nomination-${day}`));
    // M1 production pool has one game; test-only registrations above are deliberately bypassed here.
    if (state.phase === 'DEATH_MATCH_SELECT') state = chooseDeathGame(state, 'blackAndWhite');
    state = winDuel(state);
    assert.equal(state.phase, 'NIGHT_SHIFT'); assert.equal(state.players.filter((player) => player.isAlive).length, 8 - day);
    if (day < 5) state = nextDay(state);
  }
  state = nextDay(state);
  if (state.phase === 'DEATH_MATCH_SELECT') state = chooseDeathGame(state, 'blackAndWhite');
  assert.equal(state.day, 5); assert.equal(state.finalStage, 'SEMIFINAL');
  state = winDuel(state);
  assert.equal(state.phase, 'NIGHT_SHIFT'); assert.equal(state.players.filter((player) => player.isAlive).length, 2);
  state = nextDay(state);
  if (state.phase === 'DEATH_MATCH_SELECT') state = chooseDeathGame(state, 'blackAndWhite');
  assert.equal(state.finalStage, 'FINAL');
  state = winDuel(state);
  assert.equal(state.phase, 'SEASON_END'); assert.equal(state.day, 5); assert.equal(state.championId, 'human');
  assert.equal(state.settledDuelIds.length, 7); assert.equal(state.settledMainMatchIds.length, 5);
});

test('the fifth-day qualified final hijacks dynamically into Day 6, while classic final-plus-one stays Day 4', () => {
  const imprints: PieceItem[] = GLYPH_ORDER.map((glyphId) => ({id: `imprint-${glyphId}`, source: 'TRADE', glyphId, isFlipped: true, rotation: 0}));
  const key = {unlockedArchives: ['01', '02', '03', '04'] as ('01'|'02'|'03'|'04')[], imprints,
    puzzleSlots: GLYPH_ORDER.map((glyphId) => ({pieceId: `imprint-${glyphId}`, glyphId, rotation: GLYPH_TARGET_ROTATIONS[glyphId]}))};
  for (const mode of ['grand_5d', 'compact_3d'] as const) {
    const initial = createConfiguredSeason('final-day', createSeasonConfig(mode, 'pro', 1));
    const finals: SeasonState = {...initial, day: getSeasonDays(initial), phase: 'DEATH_MATCH', finalStage: 'FINAL', duelId: 7,
      eliminationPair: ['human', 'lu-xiao'], overrideEligibleAtFinal: true,
      players: initial.players.map((player) => ({...player, isAlive: player.isHuman || player.id === 'lu-xiao'}))};
    const won = completeSeasonDuel(finals, resultFor('human', 'lu-xiao'), 7);
    const override = applyEndingProgression(finals, won, key);
    assert.equal(override.day, mode === 'grand_5d' ? 6 : 4); assert.equal(override.phase, 'OVERRIDE');
    const ending = completeOverrideEnding({...override, overrideStage: 'BATTLE'}, 'human', {human: 5, ai: 1});
    assert.equal(ending.ending, 'TRUE');
  }
});
