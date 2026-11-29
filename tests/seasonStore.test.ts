import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { getEligibleOpponents } from '../src/season/engine';
import { useSeasonStore } from '../src/store/useSeasonStore';
import type { MinigameResult } from '../src/types/minigame';

beforeEach(() => useSeasonStore.getState().restart());

function beginHumanDuel() {
  useSeasonStore.getState().enterMain();
  useSeasonStore.getState().simulateMain('human');
  const target = getEligibleOpponents(useSeasonStore.getState().season)[0]!;
  useSeasonStore.getState().nominate(target.id);
  const { season } = useSeasonStore.getState();
  assert.equal(season.phase, 'DEATH_MATCH');
  return season;
}

function humanWins(loserId: string): MinigameResult {
  return {
    winnerIds: ['human'], loserId, pieceRewards: {}, summaryLog: ['你赢下了黑与白。'],
    playerStatsDelta: { bluffsAttempted: 0, bluffsCaught: 0, betrayalsCommitted: 0, piecesBurned: 0 },
  };
}

test('season store starts fresh with six alive players and three social AP', () => {
  const state = useSeasonStore.getState();
  assert.equal(state.season.phase, 'PRE_MATCH_SOCIAL');
  assert.equal(state.season.actionPoints, 3);
  assert.equal(state.season.players.length, 6);
  assert.ok(state.season.players.every((player) => player.isAlive && !player.pieces.length));
});

test('invalid store actions surface errors without advancing phase, AP or inventory', () => {
  const original = useSeasonStore.getState().season;
  useSeasonStore.getState().purchaseImmunity();
  assert.strictEqual(useSeasonStore.getState().season, original);
  assert.match(useSeasonStore.getState().error!, /2 枚/);
  useSeasonStore.getState().advance();
  assert.strictEqual(useSeasonStore.getState().season, original);
  useSeasonStore.getState().act({ kind: 'ALLIANCE', actorId: 'su-wan', targetId: 'lin-mo', scope: 'NO_ATTACK' });
  assert.strictEqual(useSeasonStore.getState().season, original);
});

test('valid social action consumes one AP and clears an earlier error', () => {
  useSeasonStore.getState().purchaseImmunity();
  useSeasonStore.getState().act({ kind: 'PROBE', targetId: 'lin-mo', paid: false });
  const state = useSeasonStore.getState();
  assert.equal(state.error, null);
  assert.equal(state.season.actionPoints, 2);
  assert.match(state.season.log.at(-1)!, /林默.*意图线索/);
});

test('cross-season callbacks cannot settle a new duel with an overlapping duel id', () => {
  const old = beginHumanDuel();
  const result = humanWins(old.eliminationPair!.find((id) => id !== 'human')!);
  useSeasonStore.getState().restart();
  const current = beginHumanDuel();
  assert.equal(current.duelId, old.duelId);
  assert.notEqual(current.sessionId, old.sessionId);
  useSeasonStore.getState().complete(result, old.sessionId, old.duelId);
  assert.strictEqual(useSeasonStore.getState().season, current);
  assert.equal(useSeasonStore.getState().burn('human', '透视', old.sessionId, old.duelId), false);
  useSeasonStore.getState().simulateDuel(old.sessionId, old.duelId);
  assert.strictEqual(useSeasonStore.getState().season, current);
});

test('live plugin result settles once and preserves all unspent pieces across the day boundary', () => {
  const duel = beginHumanDuel();
  const result = humanWins(duel.eliminationPair!.find((id) => id !== 'human')!);
  const total = duel.players.reduce((sum, player) => sum + player.pieces.length, 0);
  useSeasonStore.getState().complete(result, duel.sessionId, duel.duelId);
  const settled = useSeasonStore.getState().season;
  assert.equal(settled.phase, 'NIGHT_SHIFT');
  assert.equal(settled.players.filter((player) => player.isAlive).length, 5);
  assert.equal(settled.players.reduce((sum, player) => sum + player.pieces.length, 0), total);
  useSeasonStore.getState().complete(result, duel.sessionId, duel.duelId);
  assert.strictEqual(useSeasonStore.getState().season, settled);
  useSeasonStore.getState().advance();
  const next = useSeasonStore.getState().season;
  assert.equal(next.day, 2);
  assert.equal(next.phase, 'PRE_MATCH_SOCIAL');
  assert.equal(next.players.reduce((sum, player) => sum + player.pieces.length, 0), total);
});

test('human duel cannot be bypassed with the NPC simulation action', () => {
  const duel = beginHumanDuel();
  useSeasonStore.getState().simulateDuel(duel.sessionId, duel.duelId);
  assert.strictEqual(useSeasonStore.getState().season, duel);
  assert.match(useSeasonStore.getState().error!, /人类参赛/);
});
