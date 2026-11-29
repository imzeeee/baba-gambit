import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { createParticipants, useGameStore } from '../src/store/useGameStore';
import type { MinigameResult } from '../src/types/minigame';

function resultFor(winnerId: string, loserId: string): MinigameResult {
  return {
    winnerIds: [winnerId],
    loserId,
    pieceRewards: {},
    playerStatsDelta: {
      bluffsAttempted: 0,
      bluffsCaught: 0,
      betrayalsCommitted: 0,
      piecesBurned: 1,
    },
    summaryLog: ['规则对决结束。'],
  };
}

beforeEach(() => {
  useGameStore.getState().startDuel('standard');
});

test('standard duel starts on day one with zero pieces and cannot burn currency', () => {
  const initial = useGameStore.getState();
  assert.equal(initial.mode, 'standard');
  assert.equal(initial.day, 1);
  assert.equal(initial.phase, 'DEATH_MATCH');
  assert.equal(initial.result, null);
  assert.ok(initial.players.every((player) => player.pieces.length === 0));
  for (const player of initial.players) {
    assert.equal(initial.burnPiece(player.id, '透视'), false);
  }
  assert.strictEqual(useGameStore.getState(), initial);
});

test('practice grants exactly one piece to each participant and spending cannot go negative', () => {
  useGameStore.getState().startDuel('practice');
  const initial = useGameStore.getState();
  assert.equal(initial.day, 2);
  assert.deepEqual(initial.players.map((player) => player.pieces.length), [1, 1]);
  assert.notEqual(initial.players[0]!.pieces[0]!.id, initial.players[1]!.pieces[0]!.id);
  const humanId = initial.players.find((player) => player.isHuman)!.id;

  assert.equal(initial.burnPiece(humanId, '透视对手扣牌'), true);
  assert.deepEqual(useGameStore.getState().players.map((player) => player.pieces.length), [0, 1]);
  assert.equal(initial.burnPiece(humanId, '再次透视'), false);
  assert.equal(initial.burnPiece(humanId, '再次透视'), false);
  assert.deepEqual(useGameStore.getState().players.map((player) => player.pieces.length), [0, 1]);
  // A prior state snapshot must retain its original inventory.
  assert.equal(initial.players[0]!.pieces.length, 1);
});

test('unknown participants or missing spend reasons cannot consume pieces', () => {
  useGameStore.getState().startDuel('practice');
  const initial = useGameStore.getState();
  assert.equal(initial.burnPiece('missing-player', '透视'), false);
  assert.equal(initial.burnPiece('human', '   '), false);
  assert.strictEqual(useGameStore.getState(), initial);
});

test('winner inherits only the loser’s unspent pieces and duplicate completion is idempotent', () => {
  useGameStore.getState().startDuel('practice');
  const initial = useGameStore.getState();
  const human = initial.players.find((player) => player.isHuman)!;
  const opponent = initial.players.find((player) => !player.isHuman)!;
  const inheritedId = opponent.pieces[0]!.id;
  assert.equal(initial.burnPiece(human.id, '透视'), true);

  const result = resultFor(human.id, opponent.id);
  initial.completeDuel(result);
  const settled = useGameStore.getState();
  const winner = settled.players.find((player) => player.id === human.id)!;
  const loser = settled.players.find((player) => player.id === opponent.id)!;
  assert.equal(settled.phase, 'SEASON_END');
  assert.strictEqual(settled.result, result);
  assert.deepEqual(winner.pieces.map((piece) => piece.id), [inheritedId]);
  assert.equal(winner.isAlive, true);
  assert.equal(winner.emotion, 'smirk');
  assert.equal(loser.isAlive, false);
  assert.equal(loser.emotion, 'tilt');
  assert.equal(loser.pieces.length, 0);
  assert.ok(settled.players.every((player) => player.tempChips === 0));

  initial.completeDuel(result);
  initial.completeDuel(resultFor(opponent.id, human.id));
  assert.strictEqual(useGameStore.getState(), settled);
  assert.equal(settled.burnPiece(human.id, '已结束对局不可透视'), false);
});

test('AI victory transfers remaining human currency while burned AI currency stays removed', () => {
  useGameStore.getState().startDuel('practice');
  const initial = useGameStore.getState();
  const human = initial.players.find((player) => player.isHuman)!;
  const opponent = initial.players.find((player) => !player.isHuman)!;
  assert.equal(initial.burnPiece(opponent.id, 'AI 透视'), true);
  initial.completeDuel(resultFor(opponent.id, human.id));
  const settled = useGameStore.getState();
  assert.equal(settled.players.find((player) => player.isHuman)!.isAlive, false);
  assert.deepEqual(
    settled.players.find((player) => !player.isHuman)!.pieces.map((piece) => piece.id),
    human.pieces.map((piece) => piece.id),
  );
});

test('restart creates a fresh session without old inventories, elimination or results', () => {
  useGameStore.getState().startDuel('practice');
  const previous = useGameStore.getState();
  previous.burnPiece('human', '透视');
  previous.completeDuel(resultFor('lu-xiao', 'human'));
  const completed = useGameStore.getState();
  completed.startDuel('standard');
  const next = useGameStore.getState();

  assert.equal(next.session, completed.session + 1);
  assert.equal(next.mode, 'standard');
  assert.equal(next.day, 1);
  assert.equal(next.result, null);
  assert.equal(next.phase, 'DEATH_MATCH');
  assert.ok(next.players.every((player) => player.isAlive && player.pieces.length === 0));
  assert.notStrictEqual(next.players, completed.players);
  assert.notStrictEqual(next.players[0], completed.players[0]);
  assert.notStrictEqual(next.players[0]!.memory, completed.players[0]!.memory);
  assert.equal(completed.players.find((player) => player.id === 'human')!.isAlive, false);
  assert.notEqual(completed.result, null);

  next.startDuel('practice');
  assert.deepEqual(useGameStore.getState().players.map((player) => player.pieces.length), [1, 1]);
});

test('participant factories and settlement preserve independent memories and base personality', () => {
  const first = createParticipants('practice');
  const second = createParticipants('practice');
  assert.notStrictEqual(first[0]!.memory, first[1]!.memory);
  assert.notStrictEqual(first[0]!.memory, second[0]!.memory);
  assert.notStrictEqual(first[0]!.pieces, second[0]!.pieces);
  first[0]!.memory.grudgeByTarget['lu-xiao'] = 90;
  assert.deepEqual(second[0]!.memory.grudgeByTarget, {});
  assert.deepEqual(first[1]!.memory.grudgeByTarget, {});

  useGameStore.getState().startDuel('practice');
  const before = structuredClone(useGameStore.getState().players.map((player) => player.personality));
  useGameStore.getState().burnPiece('human', '透视');
  useGameStore.getState().completeDuel(resultFor('human', 'lu-xiao'));
  assert.deepEqual(useGameStore.getState().players.map((player) => player.personality), before);
});
