import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { attachContract } from '../src/ai/relationships';
import { getMainGameId, getMainGameTitle } from '../src/minigames/schedule';
import {
  burnMainPiece, buyImmunity, completeMainMatch, completeSeasonDuel, createSeason,
  debugMainMatch, enterMainMatch, getEligibleOpponents, nextDay, pickEliminationOpponent,
  setDeveloperSkipMain, social,
} from '../src/season/engine';
import { useSeasonStore } from '../src/store/useSeasonStore';
import type { PieceItem } from '../src/types/game';
import type { MainMatchResult } from '../src/types/mainMatch';
import type { MinigameResult } from '../src/types/minigame';
import type { SeasonState } from '../src/types/season';
import type { SecretContract } from '../src/types/social';
import { createSeededRng } from '../src/utils/rng';

function funded(state: SeasonState, amount = 5): SeasonState {
  return { ...state, players: state.players.map((player) => ({
    ...player,
    pieces: Array.from({ length: amount }, (_, index): PieceItem => ({
      id: `${state.sessionId}-${player.id}-fund-${index}`, source: 'MAIN_MATCH', glyphId: 'NONE', isFlipped: false, rotation: 0,
    })),
  })) };
}

function fixture(state: SeasonState, rankingIds = state.players.filter((player) => player.isAlive).map((player) => player.id), winnerCount = 1): MainMatchResult {
  return {
    gameId: getMainGameId(state.day), matchId: state.mainMatchId, rankingIds,
    winnerIds: rankingIds.slice(0, winnerCount), loserId: rankingIds.at(-1)!, detainedPlayerId: rankingIds.at(-2),
    pieceRewards: {}, breaches: [], summaryLog: ['正式主赛插件已完成。'],
    playerStatsDelta: { bluffsAttempted: 0, bluffsCaught: 0, betrayalsCommitted: 0, piecesBurned: 0 },
  };
}

function duelResult(winnerId: string, loserId: string): MinigameResult {
  return {
    winnerIds: [winnerId], loserId, pieceRewards: {}, summaryLog: ['黑与白已结束。'],
    playerStatsDelta: { bluffsAttempted: 0, bluffsCaught: 0, betrayalsCommitted: 0, piecesBurned: 0 },
  };
}

function totalPieces(state: SeasonState): number {
  return state.players.reduce((sum, player) => sum + player.pieces.length, 0);
}

test('default three-day schedule mounts auction, minority and auction while developer skip stays off', () => {
  const initial = createSeason('schedule');
  assert.equal(initial.developerSkipMain, false);
  assert.equal(initial.mainMatchId, '');
  assert.deepEqual([1, 2, 3].map(getMainGameId), ['blindAuction', 'minorityGame', 'blindAuction']);
  assert.deepEqual([1, 2, 3].map(getMainGameTitle), ['盲注竞拍', '少数决', '盲注竞拍']);
  assert.throws(() => getMainGameId(0));
  assert.throws(() => getMainGameId(4));
  const main = enterMainMatch(initial, createSeededRng(0));
  assert.equal(main.mainMatchId, 'schedule-main-1');
  assert.ok(main.players.every((player) => player.tempChips === 30));
  assert.match(main.log.at(-1)!, /正式主赛《盲注竞拍》/);
  assert.throws(() => setDeveloperSkipMain(main, true));
});

test('developer skip is explicit, social-phase only, and leaves the legacy ranking fixture usable', () => {
  const initial = createSeason();
  const enabled = setDeveloperSkipMain(initial, true);
  assert.equal(initial.developerSkipMain, false);
  const main = enterMainMatch(enabled, createSeededRng('skip'));
  assert.match(main.log.at(-1)!, /开发者跳过/);
  assert.throws(() => completeMainMatch(main, fixture(main), main.mainMatchId));
  assert.throws(() => burnMainPiece(funded(main), 'human', 'AUCTION_CHIPS', main.mainMatchId));
  const debug = debugMainMatch(main, { loserId: 'human' }, createSeededRng(1));
  assert.equal(debug.phase, 'ELIMINATION_PICK');
  assert.ok(debug.settledMainMatchIds.includes(main.mainMatchId));
  assert.strictEqual(completeMainMatch(debug, fixture(main), main.mainMatchId), debug);
});

test('auction currency authorization enforces separate 2x chip and 1x peek limits atomically', () => {
  let state = enterMainMatch(funded(createSeason()), createSeededRng(1));
  const initial = state;
  state = burnMainPiece(state, 'human', 'AUCTION_CHIPS', state.mainMatchId);
  state = burnMainPiece(state, 'human', 'AUCTION_CHIPS', state.mainMatchId);
  state = burnMainPiece(state, 'human', 'AUCTION_PEEK', state.mainMatchId);
  assert.equal(initial.players.find((player) => player.isHuman)!.pieces.length, 5);
  assert.equal(state.players.find((player) => player.isHuman)!.pieces.length, 2);
  assert.equal(state.players.find((player) => player.isHuman)!.tempChips, 30, 'The local plugin, not the currency host, applies temporary benefits.');
  assert.deepEqual(state.mainBurnCounts.human, { AUCTION_CHIPS: 2, AUCTION_PEEK: 1 });
  const before = structuredClone(state);
  assert.throws(() => burnMainPiece(state, 'human', 'AUCTION_CHIPS', state.mainMatchId));
  assert.throws(() => burnMainPiece(state, 'human', 'AUCTION_PEEK', state.mainMatchId));
  assert.throws(() => burnMainPiece(state, 'human', 'MINORITY_GHOST', state.mainMatchId));
  for (const inheritedKey of ['toString', 'constructor', '__proto__', 'valueOf']) {
    assert.throws(() => burnMainPiece(state, 'human', inheritedKey, state.mainMatchId));
  }
  assert.throws(() => burnMainPiece(state, 'human', 'AUCTION_CHIPS', 'old-main'));
  assert.throws(() => burnMainPiece(state, 'missing', 'AUCTION_CHIPS', state.mainMatchId));
  assert.deepEqual(state, before);
  const empty = enterMainMatch(createSeason(), createSeededRng(1));
  assert.throws(() => burnMainPiece(empty, 'human', 'AUCTION_CHIPS', empty.mainMatchId));
});

test('minority ghost burns only one current piece without publicly revealing its owner', () => {
  const initial = funded({ ...createSeason(), day: 2 });
  const main = enterMainMatch(initial, createSeededRng(1));
  const burned = burnMainPiece(main, 'human', 'MINORITY_GHOST', main.mainMatchId);
  assert.equal(totalPieces(burned), totalPieces(main) - 1);
  assert.deepEqual(burned.log, main.log);
  assert.throws(() => burnMainPiece(burned, 'human', 'MINORITY_GHOST', burned.mainMatchId));
  assert.throws(() => burnMainPiece(main, 'human', 'AUCTION_CHIPS', main.mainMatchId));
});

test('formal result settlement validates exact participants and game before awarding anything', () => {
  const main = enterMainMatch(createSeason(), createSeededRng(1));
  const valid = fixture(main);
  const before = structuredClone(main);
  assert.throws(() => completeMainMatch(main, { ...valid, gameId: 'minorityGame' }, main.mainMatchId));
  assert.throws(() => completeMainMatch(main, { ...valid, matchId: 'other' }, main.mainMatchId));
  assert.throws(() => completeMainMatch(main, { ...valid, rankingIds: valid.rankingIds.slice(1) }, main.mainMatchId));
  assert.throws(() => completeMainMatch(main, { ...valid, rankingIds: [...valid.rankingIds.slice(1), valid.rankingIds[1]!] }, main.mainMatchId));
  assert.throws(() => completeMainMatch(main, { ...valid, winnerIds: ['su-wan'] }, main.mainMatchId));
  assert.throws(() => completeMainMatch(main, { ...valid, loserId: valid.winnerIds[0]! }, main.mainMatchId));
  assert.throws(() => completeMainMatch(main, { ...valid, detainedPlayerId: valid.winnerIds[0]! }, main.mainMatchId));
  assert.deepEqual(main, before);
  assert.strictEqual(completeMainMatch(main, valid, 'expired-token'), main);
});

test('formal auction rewards come from the host exactly once and temporary chips always clear', () => {
  const main = enterMainMatch(createSeason(), createSeededRng(1));
  const result = fixture(main);
  result.pieceRewards = { human: [{ id: 'untrusted-extra', source: 'MAIN_MATCH', glyphId: 'A', isFlipped: false, rotation: 0 }] };
  const settled = completeMainMatch(main, result, main.mainMatchId);
  assert.equal(settled.phase, 'ELIMINATION_PICK');
  assert.equal(totalPieces(settled), 3);
  assert.deepEqual(settled.players.filter((player) => player.pieces.length).map((player) => player.pieces.length), [2, 1]);
  assert.equal(settled.players.some((player) => player.pieces.some((piece) => piece.id === 'untrusted-extra')), false);
  assert.ok(settled.players.every((player) => player.tempChips === 0));
  assert.equal(settled.mainResult!.winnerId, 'human');
  assert.equal(getEligibleOpponents(settled).some((player) => player.id === 'human'), false);
  assert.strictEqual(completeMainMatch(settled, result, main.mainMatchId), settled);
});

test('a prepaid bottom entrant remains protected and actual elimination bottom advances up raw standings', () => {
  let initial = funded(createSeason());
  initial = buyImmunity(initial);
  const main = enterMainMatch(initial, createSeededRng(1));
  const ranking = [...main.players.filter((player) => !player.isHuman).map((player) => player.id), 'human'];
  const settled = completeMainMatch(main, fixture(main, ranking), main.mainMatchId);
  assert.equal(settled.players.find((player) => player.isHuman)!.hasImmunity, true);
  assert.equal(settled.mainResult!.originalLoserId, 'human');
  assert.equal(settled.mainResult!.loserId, ranking.at(-2));
  assert.deepEqual(settled.mainResult!.rankingIds, ranking);
  assert.equal(getEligibleOpponents(settled).some((player) => player.id === 'human'), false);
});

test('shared minority winner rewards survive the immunity safeguard with two legal nomination entrants', () => {
  let initial = funded({ ...createSeason(), day: 2 });
  initial = { ...initial, players: initial.players.map((player, index) => index >= 4 ? { ...player, isAlive: false, pieces: [] } : player) };
  initial = buyImmunity(initial, 'human');
  const main = enterMainMatch(initial, createSeededRng(5));
  const ranking = ['lin-mo', 'lu-xiao', 'su-wan', 'human'];
  const settled = completeMainMatch(main, fixture(main, ranking, 2), main.mainMatchId);
  assert.equal(totalPieces(settled), totalPieces(main) + 4);
  assert.deepEqual(settled.mainResult!.winnerIds, ['lin-mo', 'lu-xiao']);
  assert.deepEqual(settled.mainResult!.immunityWinnerIds, ['lin-mo']);
  assert.equal(settled.players.filter((player) => player.isAlive && !player.hasImmunity).length, 2);
  assert.equal(settled.mainResult!.loserId, 'su-wan');
  assert.ok(getEligibleOpponents(settled).length >= 1);
  assert.match(settled.log.join(''), /候选保护规则/);
});

test('all remaining candidates still produce a legal duel even when prepaid immunity protects every non-winner', () => {
  let initial = funded({ ...createSeason(), day: 2 });
  initial = { ...initial, players: initial.players.map((player, index) => index >= 4 ? { ...player, isAlive: false, pieces: [] } : player) };
  initial = buyImmunity(buyImmunity(initial, 'human'), 'su-wan');
  const main = enterMainMatch(initial, createSeededRng(6));
  const settled = completeMainMatch(main, fixture(main, ['lin-mo', 'lu-xiao', 'su-wan', 'human'], 2), main.mainMatchId);
  assert.equal(settled.mainResult!.loserId, 'lu-xiao');
  assert.deepEqual(getEligibleOpponents(settled).map((player) => player.id), ['lin-mo']);
  assert.equal(settled.players.find((player) => player.id === 'human')!.hasImmunity, true);
  assert.equal(settled.players.find((player) => player.id === 'su-wan')!.hasImmunity, true);
});

test('main contract breaches update directional trust, grudge and original player memory exactly once in both plugins', () => {
  for (const [day, scope] of [[1, 'NO_ATTACK'], [2, 'COOP_VOTE']] as const) {
    let initial = createSeason(`breach-${day}`);
    initial = { ...initial, day };
    const contract: SecretContract = {
      id: `promise-${day}`, members: ['human', 'chen-yu'], dayCreated: day, scope,
      isBroken: false, plannedBetrayerIds: [],
    };
    initial = { ...initial, contracts: [contract], relationships: attachContract(initial.relationships, contract) };
    const main = enterMainMatch(initial, createSeededRng(7));
    const result = fixture(main);
    result.breaches = [{ contractId: contract.id, betrayerId: 'human', round: 1 }, { contractId: contract.id, betrayerId: 'human', round: 2 }];
    const settled = completeMainMatch(main, result, main.mainMatchId);
    const victim = settled.players.find((player) => player.id === 'chen-yu')!;
    assert.equal(settled.contracts.find((entry) => entry.id === contract.id)!.isBroken, true);
    assert.equal(settled.relationships['chen-yu']!.human!.trust, -45);
    assert.equal(settled.relationships['chen-yu']!.human!.grudge, 36);
    assert.equal(victim.memory.observedPlayerBetrayals, 1);
    assert.equal(victim.memory.trustTowardPlayer, -45);
    assert.equal(victim.isTilted, true);
    assert.equal(victim.emotion, 'tilt');
    assert.strictEqual(completeMainMatch(settled, result, main.mainMatchId), settled);
    assert.equal(initial.relationships['chen-yu']!.human!.trust, 0);
  }
});

test('foreign, expired and conflicting breach reports fail without settling rewards', () => {
  const main = enterMainMatch(createSeason(), createSeededRng(1));
  const result = fixture(main);
  result.breaches = [{ contractId: 'unknown', betrayerId: 'human', round: 1 }];
  assert.throws(() => completeMainMatch(main, result, main.mainMatchId));
  assert.equal(totalPieces(main), 0);
  assert.equal(main.phase, 'MAIN_MATCH');
});

test('social intentions enter the formal plugin context and reset after their scheduled day', () => {
  let state = social(createSeason(), { kind: 'PROBE', targetId: 'lin-mo', paid: false }, () => 0);
  assert.ok(state.socialSignals.length > 0);
  state = enterMainMatch(state, createSeededRng(7));
  assert.ok(state.socialSignals.every((signal) => signal.day === 1));
  state = completeMainMatch(state, fixture(state), state.mainMatchId);
  state = pickEliminationOpponent(state, undefined, createSeededRng(1));
  const loserId = state.eliminationPair!.find((id) => id !== 'human')!;
  const winnerId = state.eliminationPair!.find((id) => id !== loserId)!;
  state = completeSeasonDuel(state, duelResult(winnerId, loserId), state.duelId);
  assert.equal(state.phase, 'NIGHT_SHIFT');
  state = nextDay(state);
  assert.deepEqual(state.socialSignals, []);
  assert.deepEqual(state.mainBurnCounts, {});
  assert.equal(state.mainMatchId, '');
});

test('formal standings preserve the six-five-four-three player progression and same-day final bracket', () => {
  let state = createSeason('formal-three-day');
  for (let day = 1; day <= 3; day++) {
    assert.equal(state.players.filter((player) => player.isAlive).length, 7 - day);
    state = enterMainMatch(state, createSeededRng(`main-${day}`));
    const ranking = ['human', ...state.players.filter((player) => player.isAlive && !player.isHuman).map((player) => player.id)];
    state = completeMainMatch(state, fixture(state, ranking, day === 2 ? 2 : 1), state.mainMatchId);
    state = pickEliminationOpponent(state, undefined, createSeededRng(day));
    assert.equal(state.eliminationPair!.includes('human'), false);
    state = completeSeasonDuel(state, duelResult(...state.eliminationPair!), state.duelId);
    assert.equal(state.players.filter((player) => player.isAlive).length, 6 - day);
    state = nextDay(state);
  }
  assert.equal(state.day, 3);
  assert.equal(state.finalStage, 'SEMIFINAL');
  assert.equal(state.finalByeId, 'human');
  state = completeSeasonDuel(state, duelResult(...state.eliminationPair!), state.duelId);
  state = nextDay(state);
  const finalOpponent = state.eliminationPair!.find((id) => id !== 'human')!;
  state = completeSeasonDuel(state, duelResult('human', finalOpponent), state.duelId);
  assert.equal(state.phase, 'SEASON_END');
  assert.equal(state.championId, 'human');
  assert.equal(state.day, 3);
  assert.equal(state.settledMainMatchIds.length, 3);
  assert.equal(state.players.filter((player) => player.isAlive).length, 1);
});

beforeEach(() => useSeasonStore.getState().restart());

test('main store rejects stale sessions even when the day and plugin match id suffix coincide', () => {
  useSeasonStore.getState().enterMain();
  const previous = useSeasonStore.getState().season;
  const result = fixture(previous);
  useSeasonStore.getState().restart();
  useSeasonStore.getState().enterMain();
  const current = useSeasonStore.getState().season;
  assert.notEqual(previous.sessionId, current.sessionId);
  assert.equal(useSeasonStore.getState().burnMain('human', 'AUCTION_CHIPS', previous.sessionId, previous.mainMatchId), false);
  useSeasonStore.getState().completeMain(result, previous.sessionId, previous.mainMatchId);
  assert.strictEqual(useSeasonStore.getState().season, current);
  assert.equal(useSeasonStore.getState().season.developerSkipMain, false);
});
