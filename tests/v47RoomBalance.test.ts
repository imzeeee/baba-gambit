import assert from 'node:assert/strict';
import test from 'node:test';
import {
  COLDROOM_NPC_SPACING, placeColdroomNpcs,
  type ColdroomNpcPlacement, type ColdroomPlacementContext, type ColdroomPublicNpc,
} from '../src/coldroom/roomPlacement';
import { getColdroomRoom, isColdroomWalkable, type ColdroomRoomId } from '../src/coldroom/coldroomMap';
import { seasonColdroomPlacements } from '../src/coldroom/formalActions';
import { INGREDIENT_BANTER } from '../src/story/ingredientBanter';
import { createConfiguredSeason } from '../src/season/engine';
import { createSeasonConfig } from '../src/v2/types';

const personality = { logic: .65, risk: .5, loyalty: .7, vengeance: .4 };
function roster(count = 7): ColdroomPublicNpc[] {
  return Array.from({ length: count }, (_, index) => ({ id: `balance-npc-${index}`, isAlive: true,
    personality: { ...personality }, publicRank: 1, pressure: 'low' }));
}
function context(players = roster(), rngSeed = 47): ColdroomPlacementContext {
  return { rngSeed, day: 2, round: 0, players };
}
const countRoom = (placements: readonly ColdroomNpcPlacement[], room: ColdroomRoomId) => placements.filter(npc => npc.roomId === room).length;
const roomFor = (placements: readonly ColdroomNpcPlacement[], id: string) => placements.find(npc => npc.id === id)!.roomId;

test('the seven-NPC opening keeps at least three at the main table instead of treating every tied first as last', () => {
  for (let seed = 0; seed < 60; seed++) {
    const season = createConfiguredSeason('room-balance', createSeasonConfig('grand_5d', 'pro', seed));
    assert.equal(season.players.filter(player => player.isAlive && !player.isHuman).length, 7);
    const placements = seasonColdroomPlacements(season);
    assert.equal(placements.length, 7);
    assert.ok(countRoom(placements, 'central_hall') >= 3, `hall opening seed ${seed}`);
    assert.ok(countRoom(placements, 'waiting_room') >= 1 && countRoom(placements, 'waiting_room') <= 2, `waiting opening seed ${seed}`);
  }
});

test('equal positive ranks and unknown ranks all carry no artificial last-place pressure', () => {
  for (const seed of [1, 47, 1024]) {
    const input = context(roster(), seed), tiedFirst = placeColdroomNpcs(input);
    const tiedEighth = placeColdroomNpcs({ ...input, players: input.players.map(player => ({ ...player, publicRank: 8 })) });
    const unknown = placeColdroomNpcs({ ...input, players: input.players.map(({ publicRank: _rank, ...player }) => player) });
    assert.deepEqual(tiedEighth, tiedFirst); assert.deepEqual(unknown, tiedFirst);
    assert.ok(countRoom(tiedFirst, 'central_hall') >= 3);
    assert.ok(countRoom(tiedFirst, 'waiting_room') >= 1 && countRoom(tiedFirst, 'waiting_room') <= 2);
  }
});

test('a single known rank among unknown ranks does not manufacture a losing rank', () => {
  const players = roster().map(({ publicRank: _rank, ...player }) => player);
  const input = context(players);
  assert.deepEqual(placeColdroomNpcs({ ...input, players: players.map((player, index) => index === 0 ? { ...player, publicRank: 8 } : player) }), placeColdroomNpcs(input));
});

test('only a genuinely differentiated last rank selects the waiting room, including tied last places', () => {
  for (const losingCount of [1, 2]) {
    const players = roster().map((player, index) => ({ ...player, publicRank: index < losingCount ? 7 : 1 }));
    for (const seed of [1, 47, 999]) {
      const placements = placeColdroomNpcs(context(players, seed));
      for (const player of players.slice(0, losingCount)) assert.equal(roomFor(placements, player.id), 'waiting_room');
      assert.ok(countRoom(placements, 'central_hall') >= 3); assert.equal(countRoom(placements, 'waiting_room'), losingCount);
    }
  }
});

test('one or two publicly pressured NPCs retain the ordinary waiting-room cap and spare the main table', () => {
  for (const reason of ['high', 'deathmatch', 'last'] as const) for (const pressured of [1, 2]) {
    const players = roster().map((player, index) => index >= pressured ? player : reason === 'high'
      ? { ...player, pressure: 'high' as const } : reason === 'deathmatch'
        ? { ...player, hasEnteredDeathmatch: true } : { ...player, publicRank: 7 });
    const placements = placeColdroomNpcs(context(players));
    assert.equal(countRoom(placements, 'waiting_room'), pressured, reason);
    assert.ok(countRoom(placements, 'central_hall') >= 3, reason);
    for (const player of players.slice(0, pressured)) assert.equal(roomFor(placements, player.id), 'waiting_room');
  }
});

test('many visible danger signals moderately expand waiting capacity while keeping at least two NPCs in the hall', () => {
  for (const pressured of [3, 4, 5, 6, 7]) {
    const players = roster().map((player, index) => index < pressured ? { ...player, pressure: 'high' as const } : player);
    const placements = placeColdroomNpcs(context(players));
    const limit = pressured >= 6 ? 4 : 3;
    assert.equal(placements.length, players.length);
    assert.ok(countRoom(placements, 'central_hall') >= 2, `hall with ${pressured} pressured`);
    assert.equal(countRoom(placements, 'waiting_room'), limit, `waiting with ${pressured} pressured`);
  }
  const medium = placeColdroomNpcs(context(roster().map(player => ({ ...player, pressure: 'medium' }))));
  assert.ok(countRoom(medium, 'central_hall') >= 3);
  assert.ok(countRoom(medium, 'waiting_room') <= 2, 'medium pressure alone cannot lift the cap');
});

test('unseen rivals retain their shelf pair while the remaining five support three hallway NPCs', () => {
  const participants = INGREDIENT_BANTER[0].participants;
  const players = [...participants.map(id => ({ id, isAlive: true, personality, publicRank: 1 })), ...roster(5)];
  for (const seed of [1, 47, 999]) {
    const placements = placeColdroomNpcs(context(players, seed)), pair = placements.filter(npc => npc.banterId);
    assert.equal(pair.length, 2); assert.equal(pair[0].banterId, INGREDIENT_BANTER[0].id);
    assert.ok(pair.every(npc => npc.roomId === 'shelf_alcove'));
    assert.ok(Math.hypot(pair[0].position.x - pair[1].position.x, pair[0].position.y - pair[1].position.y) <= 82);
    assert.ok(countRoom(placements, 'central_hall') >= 3);
    assert.ok(countRoom(placements, 'waiting_room') >= 1 && countRoom(placements, 'waiting_room') <= 2);
  }
});

test('small rosters reserve the unseen pair and reduce the hall quota only to the non-paired survivors', () => {
  const pair = INGREDIENT_BANTER[0].participants.map(id => ({ id, isAlive: true, personality, pressure: 'high' as const }));
  for (const extra of [0, 1, 2]) {
    const players = [...pair, ...roster(extra).map(player => ({ ...player, pressure: 'high' as const }))];
    const placements = placeColdroomNpcs(context(players));
    assert.equal(placements.filter(npc => npc.banterId).length, 2);
    assert.equal(countRoom(placements, 'shelf_alcove'), 2);
    assert.equal(countRoom(placements, 'central_hall'), extra);
    assert.equal(placements.length, players.length);
  }
});

test('a final single living NPC stays in the hall despite public danger or a historical rank', () => {
  const npc = roster(1)[0];
  for (const extra of [{}, { pressure: 'high' as const }, { hasEnteredDeathmatch: true }, { publicRank: 8 },
    { pressure: 'high' as const, hasEnteredDeathmatch: true, publicRank: 8 }]) {
    const input = context([{ ...npc, ...extra }, ...roster(2).map(player => ({ ...player, id: `dead-${player.id}`, isAlive: false }))]);
    const placements = placeColdroomNpcs(input);
    assert.equal(placements.length, 1); assert.equal(placements[0].id, npc.id); assert.equal(placements[0].roomId, 'central_hall');
  }
  assert.deepEqual(placeColdroomNpcs(context([])), []);
});

test('the same seed/day/round has reproducible balanced positions independent of reload, input order and unrelated draws', () => {
  const input = context(), before = JSON.stringify(input), expected = placeColdroomNpcs(input);
  assert.deepEqual(placeColdroomNpcs(JSON.parse(before)), expected);
  assert.deepEqual(placeColdroomNpcs({ ...input, players: [...input.players].reverse() }), expected);
  placeColdroomNpcs(context(roster(), 999)); assert.deepEqual(placeColdroomNpcs(input), expected);
  assert.notDeepEqual(placeColdroomNpcs({ ...input, rngSeed: 48 }), expected);
  assert.notDeepEqual(placeColdroomNpcs({ ...input, day: 3 }), expected);
  assert.notDeepEqual(placeColdroomNpcs({ ...input, round: 1 }), expected);
  assert.equal(JSON.stringify(input), before);
});

test('balanced placements stay collision-free, spaced and in their declared public room', () => {
  for (let seed = 0; seed < 30; seed++) {
    const placements = placeColdroomNpcs(context(roster(16).map((player, index) => ({ ...player,
      publicRank: 1 + index % 3, pressure: index % 4 === 0 ? 'high' : 'medium', hasEnteredDeathmatch: index % 5 === 0 })), seed));
    assert.equal(placements.length, 16); assert.ok(countRoom(placements, 'central_hall') >= 2);
    assert.ok(countRoom(placements, 'waiting_room') <= 4);
    for (let index = 0; index < placements.length; index++) {
      const npc = placements[index];
      assert.ok(isColdroomWalkable(npc.position)); assert.equal(getColdroomRoom(npc.position)?.id, npc.roomId);
      for (const other of placements.slice(index + 1)) assert.ok(Math.hypot(npc.position.x - other.position.x, npc.position.y - other.position.y) >= COLDROOM_NPC_SPACING);
    }
  }
});

test('full sixteen-NPC rosters stay within room capacity and allocate every living public participant', () => {
  const ingredientIds = [...new Set(INGREDIENT_BANTER.flatMap(entry => [...entry.participants]))];
  assert.equal(ingredientIds.length, 16);
  for (const withBanter of [false, true]) for (const highPressure of [false, true]) for (let seed = 0; seed < 30; seed++) {
    const players = roster(16).map((player, index) => ({ ...player,
      id: withBanter ? ingredientIds[index] : player.id, pressure: highPressure ? 'high' as const : 'low' as const }));
    const placements = placeColdroomNpcs(context(players, seed));
    assert.equal(placements.length, 16, `full roster ${withBanter}/${highPressure}/${seed}`);
    assert.deepEqual(new Set(placements.map(npc => npc.id)), new Set(players.map(npc => npc.id)));
    assert.ok(countRoom(placements, 'central_hall') <= 6);
    assert.ok(countRoom(placements, 'shelf_alcove') <= 5);
    assert.ok(countRoom(placements, 'kitchen_door') <= 5);
    assert.ok(countRoom(placements, 'waiting_room') <= (highPressure ? 4 : 2));
    assert.ok(countRoom(placements, 'central_hall') >= (highPressure ? 2 : 3));
    if (withBanter) assert.equal(placements.filter(npc => npc.banterId).length, 2);
  }
});

test('balancing reads only declared public fields and leaves rule RNG, AP and inputs untouched', () => {
  const original = context(), protectedPlayers = original.players.map(player => {
    const result = { ...player };
    for (const key of ['psyche', 'memory', 'aiBrain', 'foodPersona', 'hand', 'privateIntent']) {
      Object.defineProperty(result, key, { get() { throw new Error(`private field read: ${key}`); } });
    }
    return result;
  });
  const protectedContext = { ...original, players: protectedPlayers };
  for (const key of ['rngStep', 'm2', 'actionPoints', 'relationships', 'contracts']) {
    Object.defineProperty(protectedContext, key, { get() { throw new Error(`mechanic read: ${key}`); } });
  }
  assert.deepEqual(placeColdroomNpcs(protectedContext), placeColdroomNpcs(original));
  const season = createConfiguredSeason('room-balance-mechanics', createSeasonConfig('grand_5d', 'pro', 47));
  const before = JSON.stringify(season); seasonColdroomPlacements(season);
  assert.equal(JSON.stringify(season), before);
  assert.deepEqual(seasonColdroomPlacements({ ...season, actionPoints: 0, rngStep: 999 }), seasonColdroomPlacements(season));
});
