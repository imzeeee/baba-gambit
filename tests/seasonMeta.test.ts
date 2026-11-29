import assert from 'node:assert/strict';
import test from 'node:test';
import { attachContract } from '../src/ai/relationships';
import {
  applySeasonMeta, canEnterNightTerminal, getNightToken, getProfileDelta, grantBlackBoxCard, useBlackBoxCard,
} from '../src/meta/seasonMeta';
import {
  burnMainPiece, buyImmunity, completeSeasonDuel, createSeason, debugMainMatch,
  enterMainMatch, getEligibleOpponents, nextDay, pickEliminationOpponent, social,
} from '../src/season/engine';
import type { GlyphId, PieceItem } from '../src/types/game';
import type { MinigameResult } from '../src/types/minigame';
import type { SeasonState } from '../src/types/season';
import type { SecretContract } from '../src/types/social';
import { createSeededRng } from '../src/utils/rng';

function coin(id: string, glyphId: GlyphId = 'NONE'): PieceItem {
  return { id, source: 'MAIN_MATCH', glyphId, isFlipped: false, rotation: 0 };
}

function humanCoins(state: SeasonState): PieceItem[] {
  return state.players.find((player) => player.isHuman)!.pieces;
}

function fundHuman(state: SeasonState, pieces: PieceItem[]): SeasonState {
  return { ...state, players: state.players.map((player) => player.isHuman ? { ...player, pieces } : player) };
}

function result(winnerId: string, loserId: string): MinigameResult {
  return {
    winnerIds: [winnerId], loserId, pieceRewards: {}, summaryLog: ['黑与白已结算。'],
    playerStatsDelta: { bluffsAttempted: 0, bluffsCaught: 0, betrayalsCommitted: 0, piecesBurned: 0 },
  };
}

function duelAgainst(targetId = 'su-wan'): SeasonState {
  const main = enterMainMatch(createSeason('meta-duel'), createSeededRng(0));
  for (let seed = 0; seed < 100; seed++) {
    const nomination = debugMainMatch(main, { loserId: 'human' }, createSeededRng(seed));
    if (!getEligibleOpponents(nomination).some((player) => player.id === targetId)) continue;
    return pickEliminationOpponent(nomination, targetId);
  }
  throw new Error('No legal deterministic opponent.');
}

function ordinaryNight(sessionId = 'meta-night'): SeasonState {
  return { ...createSeason(sessionId), day: 2, phase: 'NIGHT_SHIFT' };
}

test('ordinary incoming pieces fill missing impressions without minting or rewriting currency identity', () => {
  const initial = createSeason();
  const paid = fundHuman(initial, [coin('one'), coin('two')]);
  const before = structuredClone(paid);
  const decorated = applySeasonMeta(initial, paid, []);
  assert.deepEqual(humanCoins(decorated).map((piece) => piece.glyphId), ['A', 'B']);
  assert.deepEqual(humanCoins(decorated).map((piece) => piece.id), ['one', 'two']);
  assert.equal(decorated.players.flatMap((player) => player.pieces).length, 2);
  assert.deepEqual(humanCoins(decorated).map(({ glyphId: _glyph, ...piece }) => piece),
    humanCoins(paid).map(({ glyphId: _glyph, ...piece }) => piece));
  assert.deepEqual(paid, before);
});

test('known cross-season impressions are skipped so a later normal reward completes the remaining set', () => {
  const initial = createSeason('second-season');
  const paid = fundHuman(initial, [coin('three'), coin('four'), coin('fifth')]);
  const decorated = applySeasonMeta(initial, paid, ['NONE', 'A', 'B']);
  assert.deepEqual(humanCoins(decorated).map((piece) => piece.glyphId), ['C', 'D', 'NONE']);
  assert.equal(humanCoins(decorated).length, 3);
});

test('zero-betrayal main victory prefers B on an existing normal reward and preserves the global award total', () => {
  const main = enterMainMatch(createSeason('main-meta'), createSeededRng('chat'));
  let won: SeasonState | undefined;
  for (let seed = 0; seed < 100; seed++) {
    const candidate = debugMainMatch(main, { loserId: 'su-wan' }, createSeededRng(seed));
    if (candidate.mainResult!.winnerId === 'human') { won = candidate; break; }
  }
  assert.ok(won);
  const decorated = applySeasonMeta(main, won, []);
  assert.deepEqual(humanCoins(decorated).map((piece) => piece.glyphId), ['B', 'A']);
  assert.equal(decorated.players.flatMap((player) => player.pieces).length, 3);
  assert.deepEqual(humanCoins(decorated).map((piece) => piece.id), humanCoins(won).map((piece) => piece.id));
});

test('a zero-piece duel win records pending A and redeems it on the next real income, without a bonus coin', () => {
  let duel = duelAgainst();
  duel = { ...duel, players: duel.players.map((player) => ({ ...player, pieces: [] })) };
  const settled = completeSeasonDuel(duel, result('human', 'su-wan'), duel.duelId);
  const decorated = applySeasonMeta(duel, settled, []);
  assert.equal(decorated.players.flatMap((player) => player.pieces).length, 0);
  assert.deepEqual(decorated.pendingGlyphs, ['A', 'D']);
  const paid = fundHuman(decorated, [coin('later-income')]);
  const redeemed = applySeasonMeta(decorated, paid, []);
  assert.equal(humanCoins(redeemed).length, 1);
  assert.equal(humanCoins(redeemed)[0]!.glyphId, 'A');
  assert.deepEqual(redeemed.pendingGlyphs, ['D']);
  assert.strictEqual(applySeasonMeta(redeemed, redeemed, []), redeemed);
  assert.deepEqual(applySeasonMeta(duel, decorated, []).pendingGlyphs, ['A', 'D']);
});

test('duel inheritance keeps the exact coin set, prefers A, and defers D instead of adding currency', () => {
  let duel = duelAgainst();
  duel = { ...duel, players: duel.players.map((player) => player.id === 'su-wan' ? { ...player, pieces: [coin('su-trophy')] } : { ...player, pieces: [] }) };
  const settled = completeSeasonDuel(duel, result('human', 'su-wan'), duel.duelId);
  const decorated = applySeasonMeta(duel, settled, []);
  assert.deepEqual(humanCoins(decorated).map((piece) => [piece.id, piece.glyphId]), [['su-trophy', 'A']]);
  assert.deepEqual(decorated.pendingGlyphs, ['D']);
  assert.equal(decorated.players.find((player) => player.id === 'su-wan')!.pieces.length, 0);
});

test('requesting a normal piece from Su Wan prefers D while an existing special piece is never overwritten', () => {
  let initial = createSeason('trade-meta');
  initial = { ...initial, players: initial.players.map((player) => player.id === 'su-wan' ? { ...player, pieces: [coin('su-normal')] } : player) };
  const traded = social(initial, { kind: 'TRADE', targetId: 'su-wan', direction: 'REQUEST', scope: 'SHARE_INFO' }, () => 0);
  const decorated = applySeasonMeta(initial, traded, []);
  assert.deepEqual(humanCoins(decorated).map((piece) => [piece.id, piece.glyphId]), [['su-normal', 'D']]);
  initial = { ...initial, players: initial.players.map((player) => player.id === 'su-wan' ? { ...player, pieces: [coin('su-already-B', 'B')] } : player) };
  const inherited = social(initial, { kind: 'TRADE', targetId: 'su-wan', direction: 'REQUEST', scope: 'SHARE_INFO' }, () => 0);
  const preserved = applySeasonMeta(initial, inherited, []);
  assert.equal(humanCoins(preserved)[0]!.glyphId, 'B');
  assert.deepEqual(preserved.pendingGlyphs, ['D']);
});

test('spending or trading away an observed special piece never restores a replacement coin or redraws it', () => {
  const initial = fundHuman(createSeason(), [coin('spent-A', 'A'), coin('spare')]);
  const bought = buyImmunity(initial);
  const decorated = applySeasonMeta(initial, bought, ['A']);
  assert.equal(humanCoins(decorated).length, 0);
  assert.strictEqual(decorated, bought);
  const paid = fundHuman(decorated, [coin('new-normal')]);
  const later = applySeasonMeta(decorated, paid, ['A']);
  assert.equal(humanCoins(later)[0]!.glyphId, 'B');
  assert.equal(humanCoins(later).length, 1);
});

test('night eligibility enforces actual night, day or detention and living-player boundaries', () => {
  const initial = createSeason();
  assert.equal(canEnterNightTerminal(initial), false);
  const dayOne = { ...initial, phase: 'NIGHT_SHIFT' as const };
  assert.equal(canEnterNightTerminal(dayOne), false);
  const isolated = { ...dayOne, players: dayOne.players.map((player) => player.isHuman ? { ...player, isDetained: true } : player) };
  assert.equal(canEnterNightTerminal(isolated), true);
  assert.equal(canEnterNightTerminal(ordinaryNight()), true);
  assert.equal(canEnterNightTerminal({ ...ordinaryNight(), phase: 'SEASON_END' }), false);
  const dead = { ...ordinaryNight(), players: ordinaryNight().players.map((player) => player.isHuman ? { ...player, isAlive: false } : player) };
  assert.equal(canEnterNightTerminal(dead), false);
});

test('next-day detention remains recognizable for a comeback without changing AP or granting extra currency', () => {
  let night = ordinaryNight('isolated');
  night = { ...night, day: 1, players: night.players.map((player) => player.isHuman ? { ...player, isDetained: true } : player) };
  const next = nextDay(night);
  assert.equal(next.actionPoints, 2);
  assert.equal(next.wasDetainedToday, true);
  assert.equal(next.players.find((player) => player.isHuman)!.isDetained, false);
  const main = enterMainMatch(next, createSeededRng(1));
  let won: SeasonState | undefined;
  for (let seed = 0; seed < 100; seed++) {
    const candidate = debugMainMatch(main, { loserId: 'su-wan' }, createSeededRng(seed));
    if (candidate.mainResult!.winnerId === 'human') { won = candidate; break; }
  }
  assert.ok(won);
  const decorated = applySeasonMeta(main, won, ['A', 'B', 'D']);
  assert.equal(humanCoins(decorated).filter((piece) => piece.glyphId === 'C').length, 1);
  assert.equal(humanCoins(decorated).length, humanCoins(won).length);
  assert.equal(nextDay({ ...decorated, phase: 'NIGHT_SHIFT' }).wasDetainedToday, false);
});

test('an already collected highlight is not duplicated and normal future income completes a three-day collection', () => {
  const initial = createSeason('collection');
  const first = applySeasonMeta(initial, fundHuman(initial, [coin('day1-1'), coin('day1-2')]), []);
  const cleared = fundHuman(first, []);
  const second = applySeasonMeta(cleared, fundHuman(cleared, [coin('day2-1'), coin('day3-1')]), ['A', 'B']);
  assert.deepEqual(humanCoins(second).map((piece) => piece.glyphId), ['C', 'D']);
  const complete = applySeasonMeta(second, fundHuman(second, [...humanCoins(second), coin('surplus')]), ['A', 'B', 'C', 'D']);
  assert.equal(humanCoins(complete).at(-1)!.glyphId, 'NONE');
});

test('the formal plugin low-chip comeback fact grants C even when the host still holds its initial chip snapshot', () => {
  const initial = fundHuman(createSeason('real-low-chip'), [coin('prior-piece')]);
  const main = enterMainMatch(initial, createSeededRng('chat'));
  assert.equal(main.players.find((player) => player.isHuman)!.tempChips, 30);
  let won: SeasonState | undefined;
  for (let seed = 0; seed < 100; seed++) {
    const candidate = debugMainMatch(main, { loserId: 'su-wan' }, createSeededRng(seed));
    if (candidate.mainResult!.winnerId === 'human') { won = candidate; break; }
  }
  assert.ok(won);
  won = { ...won, mainResult: { ...won.mainResult!, lowResourceComeback: true } };
  const decorated = applySeasonMeta(main, won, ['A', 'B', 'D']);
  assert.equal(humanCoins(decorated).filter((piece) => piece.glyphId === 'C').length, 1);
  assert.equal(humanCoins(decorated).length, 3);
});

test('black-box reward grants one card per actual night and semifinal nights cannot be farmed', () => {
  const initial = ordinaryNight('reward-night');
  const token = getNightToken(initial);
  assert.equal(token, 'reward-night-night-2');
  assert.throws(() => grantBlackBoxCard(initial, 'previous-night'));
  const claimed = grantBlackBoxCard(initial, token);
  assert.equal(claimed.blackBoxCards!.length, 1);
  assert.equal(humanCoins(claimed).length, 0);
  assert.throws(() => grantBlackBoxCard(claimed, token));
  const used = useBlackBoxCard(claimed, claimed.blackBoxCards![0]!.id);
  assert.throws(() => grantBlackBoxCard(used, token));
  const dayThree = { ...claimed, day: 3 };
  const third = grantBlackBoxCard(dayThree, getNightToken(dayThree));
  const afterSemifinal = { ...third, finalStage: 'SEMIFINAL' as const, duelId: third.duelId + 1 };
  assert.equal(getNightToken(afterSemifinal), getNightToken(dayThree));
  assert.throws(() => grantBlackBoxCard(afterSemifinal, getNightToken(afterSemifinal)));
});

test('resource cache converts into exactly two real pieces once in safe phases and may then receive missing glyphs', () => {
  const claimed = grantBlackBoxCard(ordinaryNight('cache'), 'cache-night-2');
  const cardId = claimed.blackBoxCards![0]!.id;
  for (const phase of ['PRE_MATCH_SOCIAL', 'ELIMINATION_PICK', 'NIGHT_SHIFT'] as const) {
    const safe = { ...claimed, phase };
    const used = useBlackBoxCard(safe, cardId);
    assert.equal(humanCoins(used).length, 2);
    assert.ok(humanCoins(used).every((piece) => piece.source === 'TRADE' && piece.glyphId === 'NONE'));
    assert.equal(new Set(humanCoins(used).map((piece) => piece.id)).size, 2);
    assert.equal(used.blackBoxCards![0]!.isUsed, true);
    assert.throws(() => useBlackBoxCard(used, cardId));
    const decorated = applySeasonMeta(safe, used, ['A', 'B']);
    assert.deepEqual(humanCoins(decorated).map((piece) => piece.glyphId), ['C', 'D']);
    assert.equal(humanCoins(decorated).length, 2);
  }
});

test('resource caches reject combat, active main matches, dead players and forged duplicate inventories atomically', () => {
  const claimed = grantBlackBoxCard(ordinaryNight('bad-cache'), 'bad-cache-night-2');
  const cardId = claimed.blackBoxCards![0]!.id;
  for (const phase of ['MAIN_MATCH', 'DEATH_MATCH', 'SEASON_END', 'TITLE'] as const) {
    assert.throws(() => useBlackBoxCard({ ...claimed, phase }, cardId));
  }
  assert.throws(() => useBlackBoxCard(claimed, 'missing-card'));
  const dead = { ...claimed, players: claimed.players.map((player) => player.isHuman ? { ...player, isAlive: false } : player) };
  assert.throws(() => useBlackBoxCard(dead, cardId));
  const forged = fundHuman(claimed, [coin(`${cardId}-piece-1`)]);
  const before = structuredClone(forged);
  assert.throws(() => useBlackBoxCard(forged, cardId));
  assert.deepEqual(forged, before);
});

test('profile ledgers distinguish main privilege burns from immunity purchases and count terminal season completion once', () => {
  const funded = fundHuman(createSeason('profile'), [coin('one'), coin('two'), coin('three')]);
  const purchase = buyImmunity(funded);
  assert.equal(getProfileDelta(funded, purchase).piecesBurned, 0);
  const main = enterMainMatch(funded, createSeededRng(0));
  const burned = burnMainPiece(main, 'human', 'AUCTION_CHIPS', main.mainMatchId);
  assert.equal(getProfileDelta(main, burned).piecesBurned, 1);
  assert.deepEqual(getProfileDelta(burned, burned), {});
  const finished = { ...burned, phase: 'SEASON_END' as const };
  assert.equal(getProfileDelta(burned, finished).seasonsPlayed, 1);
  assert.equal(getProfileDelta(finished, { ...finished }).seasonsPlayed, 0);
  assert.deepEqual(getProfileDelta(finished, createSeason('new-session')), {});
});

test('profile counts accepted human contracts and actual victim memories rather than unrelated NPC deals', () => {
  const initial = createSeason('profile-contract');
  const promised = social(initial, { kind: 'ALLIANCE', targetId: 'chen-yu', scope: 'NO_ATTACK' }, () => 0);
  assert.equal(getProfileDelta(initial, promised).agreementsMade, 1);
  const npcContract: SecretContract = {
    id: 'npc-only', members: ['lu-xiao', 'su-wan'], scope: 'NO_ATTACK', dayCreated: 1, isBroken: false, plannedBetrayerIds: [],
  };
  const npcOnly = { ...initial, contracts: [npcContract], relationships: attachContract(initial.relationships, npcContract) };
  assert.equal(getProfileDelta(initial, npcOnly).agreementsMade, 0);
  const betrayed = { ...promised, players: promised.players.map((player) => player.id === 'chen-yu' ? {
    ...player, memory: { ...player.memory, observedPlayerBetrayals: player.memory.observedPlayerBetrayals + 1 },
  } : player) };
  assert.equal(getProfileDelta(promised, betrayed).betrayalsCommitted, 1);
});
