import assert from 'node:assert/strict';
import test from 'node:test';
import {
  burnSeasonPiece, buyImmunity, completeSeasonDuel, createSeason, debugMainMatch,
  enterMainMatch, getEligibleOpponents, nextDay, pickEliminationOpponent,
  simulateSeasonDuel, social,
} from '../src/season/engine';
import type { MinigameResult } from '../src/types/minigame';
import type { PieceItem } from '../src/types/game';
import type { SeasonState } from '../src/types/season';
import { createSeededRng } from '../src/utils/rng';

function funded(state: SeasonState, amount = 3): SeasonState {
  return { ...state, players: state.players.map((player) => ({
    ...player, pieces: Array.from({ length: amount }, (_, index): PieceItem => ({
      id: `${player.id}-${index}`, source: 'MAIN_MATCH', glyphId: 'NONE', isFlipped: false, rotation: 0,
    })),
  })) };
}

function resultFor(winnerId: string, loserId: string): MinigameResult {
  return {
    winnerIds: [winnerId], loserId, pieceRewards: {},
    playerStatsDelta: { bluffsAttempted: 0, bluffsCaught: 0, betrayalsCommitted: 0, piecesBurned: 0 },
    summaryLog: ['对局结束。'],
  };
}

function aliveCount(state: SeasonState): number {
  return state.players.filter((player) => player.isAlive).length;
}

/** Makes only the main ranking deterministic; eliminations still use the actual nomination rule. */
function mainWith(state: SeasonState, loserId: string, matches: (next: SeasonState) => boolean): SeasonState {
  const main = enterMainMatch(state, createSeededRng('private-chat'));
  for (let seed = 0; seed < 200; seed++) {
    const next = debugMainMatch(main, { loserId }, createSeededRng(seed));
    if (matches(next)) return next;
  }
  throw new Error('测试未找到需要的主赛排名。');
}

test('season starts with six fresh participants, thirty directed relations, three AP and zero pieces', () => {
  const state = createSeason('first');
  const second = createSeason('second');
  assert.equal(state.day, 1);
  assert.equal(state.phase, 'PRE_MATCH_SOCIAL');
  assert.equal(state.actionPoints, 3);
  assert.equal(state.players.length, 6);
  assert.equal(state.players.filter((player) => player.isHuman).length, 1);
  assert.ok(state.players.every((player) => player.isAlive && !player.hasImmunity && player.pieces.length === 0));
  assert.equal(Object.values(state.relationships).reduce((sum, row) => sum + Object.keys(row).length, 0), 30);
  assert.notStrictEqual(state.players[0]!.memory, second.players[0]!.memory);
  assert.notStrictEqual(state.relationships.human!['lu-xiao'], second.relationships.human!['lu-xiao']);
});

test('phase guards reject skipping matches, buying with no pieces and acting out of social phase', () => {
  const initial = createSeason();
  const before = structuredClone(initial);
  assert.throws(() => nextDay(initial));
  assert.throws(() => debugMainMatch(initial));
  assert.throws(() => buyImmunity(initial));
  assert.throws(() => pickEliminationOpponent(initial, 'lu-xiao'));
  const main = enterMainMatch(initial, createSeededRng(1));
  assert.throws(() => social(main, { kind: 'PROBE', targetId: 'lu-xiao', paid: false }));
  assert.throws(() => enterMainMatch(main));
  assert.throws(() => buyImmunity(main));
  assert.deepEqual(initial, before);
});

test('season social wrapper spends one AP, keeps private decisions out of public log, and cannot impersonate NPCs', () => {
  const initial = createSeason();
  const next = social(initial, { kind: 'ALLIANCE', targetId: 'su-wan', scope: 'NO_ATTACK' }, createSeededRng(4));
  assert.equal(next.actionPoints, 2);
  assert.equal(initial.actionPoints, 3);
  assert.equal('decision' in next, false);
  assert.equal(next.log.some((entry) => /DECEIVE|plannedBetrayerIds/.test(entry)), false);
  assert.throws(() => social(initial, { kind: 'PROBE', targetId: 'su-wan', actorId: 'lu-xiao', paid: false }));
});

test('NPC private conversations change relations without consuming human AP twice or exposing their partners', () => {
  const initial = createSeason();
  const main = enterMainMatch(initial, createSeededRng('chat-seed'));
  assert.equal(main.actionPoints, 0);
  assert.equal(initial.actionPoints, 3);
  assert.ok(main.contracts.some((contract) => !contract.members.includes('human')));
  const additions = main.log.slice(initial.log.length).join('');
  assert.equal(/苏晚|陈屿|夏栀|林默|陆骁/.test(additions), false);
  assert.deepEqual(initial.contracts, []);
});

test('immunity costs exactly two pieces, does not cost AP, rejects repeat and expires next day', () => {
  const initial = funded(createSeason());
  const next = buyImmunity(initial);
  const human = next.players.find((player) => player.isHuman)!;
  assert.equal(human.pieces.length, 1);
  assert.equal(human.hasImmunity, true);
  assert.equal(next.actionPoints, 3);
  assert.equal(initial.players.find((player) => player.isHuman)!.pieces.length, 3);
  assert.throws(() => buyImmunity(next));
  const main = enterMainMatch(next, createSeededRng(6));
  assert.throws(() => debugMainMatch(main, { loserId: 'human' }));
  const picked = debugMainMatch(main, { loserId: 'lu-xiao' }, createSeededRng(5));
  assert.ok(getEligibleOpponents(picked).every((player) => player.id !== 'human'));
  const duel = pickEliminationOpponent(picked, undefined, createSeededRng(3));
  const settled = completeSeasonDuel(duel, resultFor(duel.eliminationPair![0], duel.eliminationPair![1]), duel.duelId);
  const dayTwo = nextDay(settled);
  assert.ok(dayTwo.players.every((player) => !player.hasImmunity));
});

test('immunity cannot exhaust valid duel candidates, including the later main winner reward', () => {
  let state = funded(createSeason());
  for (const player of state.players.slice(0, 4)) state = buyImmunity(state, player.id);
  const unprotected = state.players.filter((player) => !player.hasImmunity);
  assert.equal(unprotected.length, 2);
  assert.throws(() => buyImmunity(state, unprotected[0]!.id));
  const main = debugMainMatch(enterMainMatch(state, createSeededRng(1)), { loserId: unprotected[0]!.id }, createSeededRng(2));
  assert.equal(getEligibleOpponents(main).length, 1);
  assert.ok(main.players.find((player) => player.id === main.mainResult!.winnerId)!.hasImmunity);
  assert.equal(main.players.filter((player) => player.isAlive && !player.hasImmunity).length, 2);
});

test('debug ranking rewards only live entrants once and grants winner immunity with a legal loser', () => {
  const initial = enterMainMatch(createSeason('prizes'), createSeededRng(1));
  const main = debugMainMatch(initial, { loserId: 'human' }, createSeededRng(2));
  assert.equal(main.phase, 'ELIMINATION_PICK');
  assert.equal(main.mainResult!.rankingIds.length, 6);
  assert.equal(new Set(main.mainResult!.rankingIds).size, 6);
  assert.equal(main.players.reduce((sum, player) => sum + player.pieces.length, 0), 3);
  assert.equal(main.players.find((player) => player.id === main.mainResult!.winnerId)!.pieces.length, 2);
  assert.equal(main.players.find((player) => player.id === main.mainResult!.winnerId)!.hasImmunity, true);
  assert.equal(main.players.find((player) => player.isHuman)!.hasImmunity, false);
  assert.throws(() => debugMainMatch(main));
  assert.throws(() => pickEliminationOpponent(main, 'human'));
  assert.throws(() => pickEliminationOpponent(main, main.mainResult!.winnerId));
  assert.throws(() => pickEliminationOpponent(main));
});

test('human selects a legal opponent; NPC selection is local AI and respects a loyal honest alliance', () => {
  let state = mainWith(createSeason(), 'chen-yu', () => true);
  const target = getEligibleOpponents(state).find((player) => player.id !== 'human')!;
  state = {
    ...state,
    players: state.players.map((player) => ({ ...player, hasImmunity: !['chen-yu', 'human', target.id].includes(player.id) })),
    contracts: [{ id: 'promise', members: ['chen-yu', 'human'], dayCreated: 1, scope: 'NO_ATTACK', isBroken: false, plannedBetrayerIds: [] }],
  };
  assert.throws(() => pickEliminationOpponent(state, target.id));
  const duel = pickEliminationOpponent(state, undefined, () => 0);
  assert.deepEqual(duel.eliminationPair, ['chen-yu', target.id]);
  assert.equal(duel.contracts[0]!.isBroken, false);
});

test('a deceptive NO_ATTACK nomination breaks the contract and evolves victim trust and grudge', () => {
  let state = mainWith(createSeason(), 'su-wan', () => true);
  state = {
    ...state,
    players: state.players.map((player) => ({ ...player, hasImmunity: !['su-wan', 'human'].includes(player.id) })),
    contracts: [{ id: 'fake-promise', members: ['su-wan', 'human'], dayCreated: 1, scope: 'NO_ATTACK', isBroken: false, plannedBetrayerIds: ['su-wan'] }],
  };
  const previous = state.relationships.human!['su-wan']!;
  const duel = pickEliminationOpponent(state, undefined, createSeededRng(1));
  assert.equal(duel.contracts[0]!.isBroken, true);
  assert.ok(duel.relationships.human!['su-wan']!.trust < previous.trust);
  assert.ok(duel.relationships.human!['su-wan']!.grudge > previous.grudge);
  assert.equal(state.contracts[0]!.isBroken, false);
});

test('burn is restricted to an active duelist once, then settlement transfers all remaining pieces exactly once', () => {
  const initial = funded(createSeason());
  const main = debugMainMatch(enterMainMatch(initial, createSeededRng(1)), { loserId: 'human' }, createSeededRng(2));
  const opponent = getEligibleOpponents(main)[0]!;
  const duel = pickEliminationOpponent(main, opponent.id);
  const spectator = duel.players.find((player) => !duel.eliminationPair!.includes(player.id))!;
  assert.throws(() => burnSeasonPiece(duel, spectator.id, '透视'));
  const burned = burnSeasonPiece(duel, 'human', '透视');
  assert.throws(() => burnSeasonPiece(burned, 'human', '再次透视'));
  const humanBefore = burned.players.find((player) => player.isHuman)!;
  const npcBefore = burned.players.find((player) => player.id === opponent.id)!;
  const totalBefore = burned.players.reduce((sum, player) => sum + player.pieces.length, 0);
  const result = resultFor('human', opponent.id);
  const settled = completeSeasonDuel(burned, result, burned.duelId);
  assert.equal(settled.phase, 'NIGHT_SHIFT');
  assert.equal(aliveCount(settled), 5);
  assert.equal(settled.players.find((player) => player.isHuman)!.pieces.length, humanBefore.pieces.length + npcBefore.pieces.length);
  assert.equal(settled.players.find((player) => player.id === opponent.id)!.pieces.length, 0);
  assert.equal(settled.players.reduce((sum, player) => sum + player.pieces.length, 0), totalBefore);
  assert.strictEqual(completeSeasonDuel(settled, result, burned.duelId), settled);
  assert.strictEqual(completeSeasonDuel(burned, result, burned.duelId - 1), burned);
  assert.throws(() => completeSeasonDuel(burned, resultFor(spectator.id, opponent.id), burned.duelId));
});

test('human elimination ends immediately without inventing a champion for surviving NPCs', () => {
  const main = debugMainMatch(enterMainMatch(createSeason(), createSeededRng(1)), { loserId: 'human' }, createSeededRng(2));
  const opponent = getEligibleOpponents(main)[0]!;
  const duel = pickEliminationOpponent(main, opponent.id);
  const settled = completeSeasonDuel(duel, resultFor(opponent.id, 'human'), duel.duelId);
  assert.equal(settled.phase, 'SEASON_END');
  assert.equal(settled.endReason, 'HUMAN_ELIMINATED');
  assert.equal(settled.championId, null);
  assert.throws(() => nextDay(settled));
});

test('a surviving penultimate entrant is detained for exactly the next social period', () => {
  const main = mainWith(createSeason(), 'lu-xiao', (state) => state.mainResult!.detainedPlayerId === 'human');
  let duel: SeasonState | undefined;
  for (let seed = 0; seed < 200; seed++) {
    const candidate = pickEliminationOpponent(main, undefined, createSeededRng(seed));
    if (!candidate.eliminationPair!.includes('human')) { duel = candidate; break; }
  }
  assert.ok(duel);
  const settled = completeSeasonDuel(duel, resultFor(duel.eliminationPair![0], duel.eliminationPair![1]), duel.duelId);
  const dayTwo = nextDay(settled);
  assert.equal(dayTwo.day, 2);
  assert.equal(dayTwo.actionPoints, 2);
  assert.equal(dayTwo.players.find((player) => player.isHuman)!.isDetained, false);
  // A new night without a fresh penalty restores the regular AP budget.
  const dayThree = nextDay({ ...dayTwo, phase: 'NIGHT_SHIFT' });
  assert.equal(dayThree.actionPoints, 3);
});

test('penultimate entrant selected into the duel does not also receive detention', () => {
  const main = debugMainMatch(enterMainMatch(createSeason(), createSeededRng(1)), { loserId: 'human' }, createSeededRng(2));
  const detainedId = main.mainResult!.detainedPlayerId;
  const detained = main.players.find((player) => player.id === detainedId)!;
  // A protected penultimate entrant cannot be selected, so use an unprotected ranking seed.
  assert.equal(detained.hasImmunity, false);
  const duel = pickEliminationOpponent(main, detainedId);
  assert.equal(duel.players.find((player) => player.id === detainedId)!.isDetained, false);
});

test('NPC vs NPC uses full Black & White rounds and forbids skipping a human duel', () => {
  const main = mainWith(createSeason(), 'lu-xiao', (state) => state.mainResult!.winnerId === 'human');
  const duel = pickEliminationOpponent(main, undefined, createSeededRng(10));
  const result = simulateSeasonDuel(duel, createSeededRng('npc-duel'));
  assert.ok(duel.eliminationPair!.includes(result.winnerIds[0]!));
  assert.ok(duel.eliminationPair!.includes(result.loserId));
  assert.notEqual(result.winnerIds[0], result.loserId);
  assert.ok(result.summaryLog.filter((entry) => /^R\d+：/.test(entry)).length >= 5);
  assert.equal(result.summaryLog.some((entry) => /扣下\s*\d|点数\s*\d/.test(entry)), false);
  const humanMain = debugMainMatch(enterMainMatch(createSeason(), createSeededRng(1)), { loserId: 'human' }, createSeededRng(2));
  const humanDuel = pickEliminationOpponent(humanMain, getEligibleOpponents(humanMain)[0]!.id);
  assert.throws(() => simulateSeasonDuel(humanDuel));
});

test('three full days feed a same-day semifinal and final with one champion and no resurrected entrants', () => {
  let state = createSeason('full-season');
  const eliminated = new Set<string>();
  for (let day = 1; day <= 3; day++) {
    assert.equal(state.day, day);
    const loser = state.players.find((player) => player.isAlive && !player.isHuman)!;
    const main = mainWith(state, loser.id, (next) => next.mainResult!.winnerId === 'human');
    assert.ok(main.mainResult!.rankingIds.every((id) => !eliminated.has(id)));
    const duel = pickEliminationOpponent(main, undefined, createSeededRng(day));
    const [winnerId, loserId] = duel.eliminationPair!;
    eliminated.add(loserId);
    state = completeSeasonDuel(duel, resultFor(winnerId, loserId), duel.duelId);
    assert.equal(aliveCount(state), 6 - day);
    if (day < 3) state = nextDay(state);
  }
  state = nextDay(state);
  assert.equal(state.day, 3);
  assert.equal(state.finalStage, 'SEMIFINAL');
  assert.ok(state.finalByeId);
  assert.equal(state.eliminationPair!.includes(state.finalByeId), false);
  let [first, second] = state.eliminationPair!;
  const semifinalWinner = first === 'human' || second === 'human' ? 'human' : first;
  const semifinalLoser = semifinalWinner === first ? second : first;
  state = completeSeasonDuel(state, resultFor(semifinalWinner, semifinalLoser), state.duelId);
  assert.equal(aliveCount(state), 2);
  state = nextDay(state);
  assert.equal(state.day, 3);
  assert.equal(state.finalStage, 'FINAL');
  [first, second] = state.eliminationPair!;
  assert.ok([first, second].includes('human'));
  state = completeSeasonDuel(state, resultFor('human', first === 'human' ? second : first), state.duelId);
  assert.equal(state.phase, 'SEASON_END');
  assert.equal(state.championId, 'human');
  assert.equal(state.endReason, 'CHAMPION');
  assert.equal(aliveCount(state), 1);
  assert.equal(state.settledDuelIds.length, 5);
  assert.equal(state.players.filter((player) => !player.isAlive).every((player) => player.pieces.length === 0), true);
});
