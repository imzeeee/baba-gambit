import assert from 'node:assert/strict';
import test from 'node:test';
import { COLDROOM_NPC_SPACING, placeColdroomNpcs, type ColdroomPlacementContext, type ColdroomPublicNpc } from '../src/coldroom/roomPlacement';
import { COLDROOM_SPAWN, getColdroomRoom, isColdroomWalkable } from '../src/coldroom/coldroomMap';
import { seasonColdroomPlacements } from '../src/coldroom/formalActions';
import { INGREDIENT_BANTER } from '../src/story/ingredientBanter';
import { createConfiguredSeason } from '../src/season/engine';
import { createSeasonConfig } from '../src/v2/types';
import type { SeasonState } from '../src/types/season';

const personality = { logic: .65, risk: .5, loyalty: .7, vengeance: .4 };
function context(seed = 47): ColdroomPlacementContext {
  const ids = [...new Set(INGREDIENT_BANTER.flatMap(entry => [...entry.participants]))];
  return { rngSeed: seed, day: 2, round: 0, players: ids.map(id => ({ id, isAlive: true, personality, pressure: 'low' })) };
}
function season(): SeasonState { return createConfiguredSeason('placement-test', createSeasonConfig('grand_5d', 'pro', 47)); }

test('placements reproduce independently of input order, save reload and unrelated draws', () => {
  const input = context(), before = JSON.stringify(input), result = placeColdroomNpcs(input);
  assert.deepEqual(result, placeColdroomNpcs(JSON.parse(before)));
  assert.deepEqual(result, placeColdroomNpcs({ ...input, players: [...input.players].reverse() }));
  placeColdroomNpcs(context(999));
  assert.deepEqual(result, placeColdroomNpcs(input)); assert.equal(JSON.stringify(input), before);
  assert.notDeepEqual(result, placeColdroomNpcs({ ...input, day: 3 }));
  assert.notDeepEqual(result, placeColdroomNpcs({ ...input, round: 1 }));
  assert.notDeepEqual(result, placeColdroomNpcs(context(48)));
});

test('all living NPCs have collision-free seats with stable spacing away from NO.09', () => {
  for (let seed = 0; seed < 30; seed++) {
    const input = context(seed), placements = placeColdroomNpcs(input);
    assert.equal(placements.length, input.players.length);
    for (let index = 0; index < placements.length; index++) {
      const placement = placements[index];
      assert.ok(isColdroomWalkable(placement.position)); assert.equal(getColdroomRoom(placement.position)?.id, placement.roomId);
      assert.ok(Math.hypot(placement.position.x - COLDROOM_SPAWN.x, placement.position.y - COLDROOM_SPAWN.y) >= COLDROOM_NPC_SPACING);
      for (const other of placements.slice(index + 1)) assert.ok(Math.hypot(placement.position.x - other.position.x, placement.position.y - other.position.y) >= COLDROOM_NPC_SPACING);
    }
  }
});

test('unseen banter participants meet adjacently, while seen and eliminated pairs do not trigger', () => {
  const input = context(), placements = placeColdroomNpcs(input), pair = placements.filter(placement => placement.banterId);
  assert.equal(pair.length, 2); assert.equal(pair[0].banterId, pair[1].banterId);
  assert.ok(pair.every(placement => placement.roomId === 'shelf_alcove'));
  assert.ok(Math.hypot(pair[0].position.x - pair[1].position.x, pair[0].position.y - pair[1].position.y) <= 82);
  const seen = placeColdroomNpcs({ ...input, seenBanterIds: INGREDIENT_BANTER.map(entry => entry.id) });
  assert.equal(seen.some(placement => placement.banterId), false);
  const onlyPair = { ...input, players: input.players.filter(player => pair.some(placement => placement.id === player.id)) };
  const dead = placeColdroomNpcs({ ...onlyPair, players: onlyPair.players.map((player, index) => ({ ...player, isAlive: index === 1 })) });
  assert.equal(dead.length, 1); assert.equal(dead[0].banterId, undefined);
});

test('public pressure, genuine last place and known deathmatch participation can select the waiting room', () => {
  const npc: ColdroomPublicNpc = { id: 'public-pressure-fixture', isAlive: true, personality };
  for (const extra of [{ pressure: 'high' as const }, { hasEnteredDeathmatch: true }, { publicRank: 8 }]) {
    const players: ColdroomPublicNpc[] = [{ ...npc, ...extra }, ...Array.from({ length: 3 }, (_, index) => ({
      id: `calm-public-fixture-${index}`, isAlive: true, personality, publicRank: 1,
    }))];
    const placements = placeColdroomNpcs({ rngSeed: 2, day: 2, round: 0, players });
    assert.equal(placements.find(placement => placement.id === npc.id)!.roomId, 'waiting_room');
  }
});

test('season projection never reads cognition, memory, contracts or private engine intent', () => {
  const original = season(), expected = seasonColdroomPlacements(original);
  const protectedSeason = { ...original, players: original.players.map(player => {
    const result = { ...player };
    for (const field of ['psyche', 'memory', 'aiBrain', 'foodPersona']) Object.defineProperty(result, field, { get() { throw new Error(`private player field read: ${field}`); } });
    return result;
  }) };
  for (const field of ['relationships', 'contracts', 'socialSignals', 'm2']) Object.defineProperty(protectedSeason, field, { get() { throw new Error(`private season field read: ${field}`); } });
  assert.deepEqual(seasonColdroomPlacements(protectedSeason), expected);
  assert.deepEqual(seasonColdroomPlacements({ ...original, sessionId: 'different-public-run', rngStep: 999 }), expected);
});

test('placement uses a frozen daily seen snapshot after nearby banter is collected', () => {
  let state = season();
  state = { ...state, exploration: { version: 1, mapRevision: 2, scope: state.sessionId, position: { ...COLDROOM_SPAWN }, revealedRooms: ['potato_box'], placementDay: state.day, placementSeenIds: [] } };
  const before = seasonColdroomPlacements(state), played = before.find(placement => placement.banterId)!.banterId!;
  const after = { ...state, ingredientBanter: { seenIds: [played], lastTriggeredRound: 1 } };
  assert.deepEqual(seasonColdroomPlacements(after), before);
  const nextDay = { ...after, day: after.day + 1 };
  assert.equal(seasonColdroomPlacements(nextDay).some(placement => placement.banterId === played), false);
  const snapshot = JSON.stringify(state); seasonColdroomPlacements(state);
  assert.equal(JSON.stringify(state), snapshot);
});
