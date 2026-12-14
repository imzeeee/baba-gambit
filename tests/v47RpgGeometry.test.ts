import assert from 'node:assert/strict';
import test from 'node:test';
import {
  COLDROOM_DOORWAYS, COLDROOM_FLOOR, COLDROOM_GRID_SIZE, COLDROOM_HEIGHT, COLDROOM_MAP_REVISION,
  COLDROOM_OBSTACLES, COLDROOM_PLAYER_RADIUS, COLDROOM_ROOMS, COLDROOM_SPAWN, COLDROOM_WIDTH,
  findColdroomPath, getColdroomRoom, isColdroomSegmentWalkable, isColdroomWalkable, migrateLegacyColdroomPoint,
} from '../src/coldroom/coldroomMap';
import { readExploreState } from '../src/coldroom/exploreState';
import { seasonColdroomPlacements, withColdroomFormalContext } from '../src/coldroom/formalActions';
import { ensureM2 } from '../src/m2/engine';
import { createConfiguredSeason } from '../src/season/engine';
import { createSeasonConfig } from '../src/v2/types';

const legacyCenters = [
  { id: 'central_hall', x: 600, y: 380 }, { id: 'shelf_alcove', x: 200, y: 220 },
  { id: 'waiting_room', x: 1000, y: 220 }, { id: 'kitchen_door', x: 1000, y: 560 },
  { id: 'potato_box', x: 200, y: 560 },
] as const;

test('the larger map uses shared 48-unit art tiles, 18-unit feet and legal room centers', () => {
  assert.equal(COLDROOM_WIDTH, 1680); assert.equal(COLDROOM_HEIGHT, 1120);
  assert.equal(COLDROOM_GRID_SIZE, 48); assert.equal(COLDROOM_PLAYER_RADIUS, 18);
  assert.deepEqual(COLDROOM_FLOOR, { x: 48, y: 48, width: 1584, height: 1024 });
  assert.deepEqual(COLDROOM_SPAWN, { x: 288, y: 864 });
  for (const room of COLDROOM_ROOMS) {
    assert.ok(isColdroomWalkable(room.center), room.id);
    assert.equal(getColdroomRoom(room.center)?.id, room.id);
  }
});

test('all four wide doors admit the whole player disc at both sides of the partition', () => {
  for (const door of COLDROOM_DOORWAYS) {
    assert.equal(door.bounds.height, 144); assert.equal(door.bounds.width, 144);
    for (const y of [door.bounds.y + 20, door.center.y, door.bounds.y + door.bounds.height - 20]) {
      const left = { x: door.center.x - 48, y }, right = { x: door.center.x + 48, y };
      assert.ok(isColdroomSegmentWalkable(left, right), `${door.id}@${y}`);
    }
    assert.equal(isColdroomWalkable({ x: door.center.x, y: door.bounds.y + 17 }), false);
  }
});

test('each old room center migrates into its corresponding new room without changing fog progress', () => {
  for (const previous of legacyCenters) {
    const raw = { version: 1, scope: 'legacy-map', position: { x: previous.x, y: previous.y },
      revealedRooms: ['potato_box', previous.id], placementDay: 3, placementSeenIds: ['wagyu_radish'] };
    const before = JSON.stringify(raw), state = readExploreState(raw, 'legacy-map');
    assert.equal(state.mapRevision, COLDROOM_MAP_REVISION);
    assert.deepEqual(state.position, COLDROOM_ROOMS.find(room => room.id === previous.id)!.center);
    assert.equal(getColdroomRoom(state.position)?.id, previous.id);
    assert.deepEqual(new Set(state.revealedRooms), new Set(raw.revealedRooms));
    assert.deepEqual(state.placementSeenIds, raw.placementSeenIds); assert.equal(state.placementDay, 3);
    assert.deepEqual(readExploreState(JSON.parse(JSON.stringify(state)), 'legacy-map'), state);
    assert.equal(JSON.stringify(raw), before);
  }
});

test('moved furniture resolves old saves to nearby legal floor in the original room', () => {
  for (const previous of [{ x: 600, y: 480 }, { x: 100, y: 100 }, { x: 1000, y: 80 }, { x: 120, y: 670 }]) {
    const migrated = migrateLegacyColdroomPoint(previous);
    assert.ok(isColdroomWalkable(migrated));
    assert.equal(getColdroomRoom(migrated)?.id, previous.x >= 840 ? 'waiting_room' : previous.x >= 360 ? 'central_hall' : previous.y >= 400 ? 'potato_box' : 'shelf_alcove');
  }
  assert.deepEqual(migrateLegacyColdroomPoint({ x: NaN, y: 0 }), COLDROOM_SPAWN);
  assert.ok(isColdroomWalkable(migrateLegacyColdroomPoint({ x: -1000, y: 5000 })));
});

test('revision-two saves retain exact subpixel feet while invalid or stale checkpoints stay safe', () => {
  const raw = { version: 1, mapRevision: 2, scope: 'current-map', position: { x: 288.125, y: 864.375 }, revealedRooms: ['potato_box'] };
  const state = readExploreState(raw, raw.scope);
  assert.deepEqual(state.position, raw.position);
  assert.deepEqual(readExploreState(state), state);
  assert.deepEqual(readExploreState(raw, 'other-run').position, COLDROOM_SPAWN);
  const table = COLDROOM_OBSTACLES.find(obstacle => obstacle.id === 'main_table')!.bounds;
  const blocked = readExploreState({ ...raw, position: { x: table.x + 50, y: table.y + 50 } });
  assert.deepEqual(blocked.position, COLDROOM_SPAWN);
  assert.deepEqual(readExploreState({ ...raw, mapRevision: 999 }).position, COLDROOM_SPAWN);
});

test('NPC footpoints remain reachable from spawn in the enlarged five-room layout', () => {
  for (const seed of [1, 47, 4701]) {
    const season = createConfiguredSeason('rpg-reachable', createSeasonConfig('grand_5d', 'pro', seed));
    for (const npc of seasonColdroomPlacements(season)) {
      const path = findColdroomPath(COLDROOM_SPAWN, npc.position);
      assert.ok(path.length > 1, npc.id); assert.deepEqual(path.at(-1), npc.position);
      for (let i = 1; i < path.length; i++) assert.ok(isColdroomSegmentWalkable(path[i - 1], path[i]), npc.id);
    }
  }
});

test('the formal bridge uses the same old-save migration as the visible explorer', () => {
  const season = ensureM2(createConfiguredSeason('rpg-formal-migration', createSeasonConfig('grand_5d', 'pro', 47)));
  const target = seasonColdroomPlacements(season).find(npc => npc.roomId === 'shelf_alcove')!;
  const oldPosition = { x: 40 + (target.position.x - 48) * 320 / 480, y: 40 + (target.position.y - 48) * 360 / 480 };
  const exploration = { version: 1 as const, scope: season.runInstanceId ?? season.sessionId, position: oldPosition,
    revealedRooms: ['potato_box' as const, 'shelf_alcove' as const] };
  const input = { ...season, exploration }, before = JSON.stringify(input);
  const next = withColdroomFormalContext(input, target.id, context => {
    assert.deepEqual(context.exploration, readExploreState(exploration));
    return context;
  });
  assert.equal(next.exploration!.mapRevision, 2); assert.deepEqual(next.exploration!.position, target.position);
  assert.equal(next.actionPoints, input.actionPoints); assert.equal(next.rngStep, input.rngStep);
  assert.equal(next.m2!.rngStep, input.m2!.rngStep); assert.equal(next.m2!.locations, input.m2!.locations);
  assert.equal(JSON.stringify(input), before);
});
