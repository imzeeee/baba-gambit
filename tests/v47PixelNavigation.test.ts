import assert from 'node:assert/strict';
import test from 'node:test';
import {
  PIXEL_DOORS, PIXEL_ROOM_HEIGHT, PIXEL_ROOM_WIDTH, PIXEL_SECRETS, PIXEL_TABLE,
  findPixelPath, getPixelRoom, movePixelWithCollision, nearestPixelWalkable,
  pixelArrival, pixelIsWalkable, readPixelLocation, withPixelLocation,
} from '../src/coldroom/pixelRooms';
import { COLDROOM_ROOMS, getColdroomRoom, isColdroomWalkable, type ColdroomRoomId, type Point } from '../src/coldroom/coldroomMap';
import { COLDROOM_SECRETS } from '../src/coldroom/coldroomSecrets';
import { readExploreState, type ColdroomExploreState } from '../src/coldroom/exploreState';
import { seasonColdroomPlacements, seasonPixelPlacements } from '../src/coldroom/formalActions';
import { createConfiguredSeason } from '../src/season/engine';
import { INGREDIENT_BANTER } from '../src/story/ingredientBanter';
import { createSeasonConfig } from '../src/v2/types';

const roomIds = COLDROOM_ROOMS.map(room => room.id);
const topology: Record<ColdroomRoomId, readonly ColdroomRoomId[]> = {
  central_hall: ['shelf_alcove', 'kitchen_door', 'waiting_room', 'potato_box'],
  shelf_alcove: ['central_hall'], waiting_room: ['central_hall'], kitchen_door: ['central_hall'],
  potato_box: ['central_hall', 'waiting_room'],
};
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
function assertClearPath(roomId: ColdroomRoomId, from: Point, to: Point): Point[] {
  const path = findPixelPath(roomId, from, to);
  assert.ok(path.length >= 2, `${roomId}: ${JSON.stringify(from)} → ${JSON.stringify(to)}`);
  assert.deepEqual(path[0], from); assert.deepEqual(path.at(-1), to);
  for (let index = 1; index < path.length; index++) {
    const a = path[index - 1], b = path[index], steps = Math.max(1, Math.ceil(distance(a, b) * 2));
    // Independently sample more densely than the navigation engine's line checks.
    for (let step = 0; step <= steps; step++) {
      const point = { x: a.x + (b.x - a.x) * step / steps, y: a.y + (b.y - a.y) * step / steps };
      assert.ok(pixelIsWalkable(roomId, point), `${roomId}: blocked path segment ${index} at ${JSON.stringify(point)}`);
    }
  }
  return path;
}
function season(seed = 47) { return createConfiguredSeason('pixel-navigation', createSeasonConfig('grand_5d', 'pro', seed)); }

test('five local pixel scenes use the 960×540 world and the authored directed door topology', () => {
  assert.equal(PIXEL_ROOM_WIDTH, 960); assert.equal(PIXEL_ROOM_HEIGHT, 540);
  assert.equal(roomIds.length, 5); assert.deepEqual(new Set(Object.keys(PIXEL_DOORS)), new Set(roomIds));
  const ids = new Set<string>();
  for (const roomId of roomIds) {
    const room = getPixelRoom(roomId);
    assert.equal(room.id, roomId); assert.deepEqual(room.doors, PIXEL_DOORS[roomId]);
    assert.deepEqual(new Set(room.doors.map(door => door.target)), new Set(topology[roomId]), roomId);
    assert.ok(room.walkbounds.x >= 0 && room.walkbounds.y >= 0);
    assert.ok(room.walkbounds.x + room.walkbounds.width <= PIXEL_ROOM_WIDTH);
    assert.ok(room.walkbounds.y + room.walkbounds.height <= PIXEL_ROOM_HEIGHT);
    for (const door of room.doors) {
      assert.equal(ids.has(door.id), false, `duplicate door ${door.id}`); ids.add(door.id);
      assert.ok(door.point.x >= 0 && door.point.x <= PIXEL_ROOM_WIDTH);
      assert.ok(door.point.y >= 0 && door.point.y <= PIXEL_ROOM_HEIGHT);
      assert.ok(pixelIsWalkable(roomId, door.approach), `${door.id} approach`);
    }
  }
});

test('all 25 ordered room pairs remain reachable through actual doors', () => {
  let checked = 0;
  for (const from of roomIds) for (const to of roomIds) {
    const seen = new Set<ColdroomRoomId>([from]), queue: ColdroomRoomId[] = [from];
    for (let cursor = 0; cursor < queue.length; cursor++) for (const door of PIXEL_DOORS[queue[cursor]]) {
      if (!seen.has(door.target)) { seen.add(door.target); queue.push(door.target); }
    }
    assert.ok(seen.has(to), `${from} → ${to}`); checked++;
  }
  assert.equal(checked, 25);
});

test('every real door arrives on legal floor with a clear route to the next room exit', () => {
  for (const from of roomIds) for (const door of PIXEL_DOORS[from]) {
    const arrival = pixelArrival(from, door.target);
    assert.ok(pixelIsWalkable(door.target, arrival), `${door.id} arrival`);
    assert.deepEqual(pixelArrival(from, door.target), arrival);
    for (const exit of PIXEL_DOORS[door.target]) assertClearPath(door.target, arrival, exit.approach);
  }
});

test('central-hall navigation walks around the table ellipse with continuous clearance', () => {
  assert.deepEqual(PIXEL_TABLE.center, { x: 480, y: 355 });
  assert.equal(PIXEL_TABLE.rx, 86); assert.equal(PIXEL_TABLE.ry, 30);
  assert.equal(pixelIsWalkable('central_hall', PIXEL_TABLE.center), false);
  const path = assertClearPath('central_hall', { x: 200, y: 362 }, { x: 760, y: 362 });
  assert.ok(path.length > 2, 'an east-west route must detour above or below the ellipse');
  assert.deepEqual(findPixelPath('central_hall', path[0], path.at(-1)!), path);
  assert.ok(path.slice(1, -1).some(point => Math.abs(point.y - PIXEL_TABLE.center.y) > PIXEL_TABLE.ry));
});

test('pixel movement stops at the ellipse and floor boundaries and slides along blocked axes', () => {
  const hit = movePixelWithCollision('central_hall', { x: 200, y: 362 }, 600, 0);
  assert.ok(hit.x < PIXEL_TABLE.center.x - PIXEL_TABLE.rx); assert.equal(hit.y, 362);
  assert.ok(pixelIsWalkable('central_hall', hit));
  const slide = movePixelWithCollision('central_hall', { x: 325, y: 362 }, 100, 35);
  assert.ok(slide.x > 325); assert.ok(slide.y > 392); assert.ok(pixelIsWalkable('central_hall', slide));
  for (const roomId of roomIds) {
    const edge = movePixelWithCollision(roomId, { x: 480, y: 410 }, 2000, 2000);
    assert.ok(pixelIsWalkable(roomId, edge)); assert.ok(edge.x <= 870 && edge.y <= 444);
    assert.deepEqual(movePixelWithCollision(roomId, { x: 600, y: 410 }, Infinity, 0), { x: 600, y: 410 });
  }
});

test('blocked or malformed pixel targets project to safe floor without mutating caller points', () => {
  for (const roomId of roomIds) for (const candidate of [{ x: -500, y: -500 }, { x: 2000, y: 2000 }, { x: NaN, y: 0 }, PIXEL_TABLE.center]) {
    const before = { ...candidate }, result = nearestPixelWalkable(roomId, candidate);
    assert.ok(pixelIsWalkable(roomId, result)); assert.deepEqual(candidate, before);
    assert.deepEqual(nearestPixelWalkable(roomId, result), result);
  }
  for (const roomId of roomIds) {
    assert.equal(pixelIsWalkable(roomId, { x: NaN, y: 400 }), false);
    assert.equal(pixelIsWalkable(roomId, { x: 480, y: Infinity }), false);
    assert.equal(pixelIsWalkable(roomId, { x: 0, y: 0 }), false);
  }
});

test('all twelve secret icons have separate reachable foot approaches in the correct scene', () => {
  assert.equal(Object.keys(PIXEL_SECRETS).length, 12);
  assert.deepEqual(new Set(Object.keys(PIXEL_SECRETS)), new Set(COLDROOM_SECRETS.map(secret => secret.id)));
  for (const secret of COLDROOM_SECRETS) {
    const anchor = PIXEL_SECRETS[secret.id];
    assert.equal(anchor.roomId, secret.roomId, secret.id);
    assert.notDeepEqual(anchor.point, anchor.approach, secret.id);
    assert.ok(anchor.point.x >= 0 && anchor.point.x <= PIXEL_ROOM_WIDTH, secret.id);
    assert.ok(anchor.point.y >= 0 && anchor.point.y <= PIXEL_ROOM_HEIGHT, secret.id);
    assert.ok(pixelIsWalkable(anchor.roomId, anchor.approach), secret.id);
    for (const from of roomIds.filter(id=>PIXEL_DOORS[id].some(door=>door.target===anchor.roomId))) {
      assertClearPath(anchor.roomId, pixelArrival(from, anchor.roomId), anchor.approach);
    }
  }
});

test('pixel NPC placement reproduces the public room allocation regardless of player order or unrelated draws', () => {
  for (const seed of [1, 47, 4701]) {
    const input = season(seed), before = JSON.stringify(input), placements = seasonPixelPlacements(input);
    assert.deepEqual(placements, seasonPixelPlacements(JSON.parse(before)));
    assert.deepEqual(placements, seasonPixelPlacements({ ...input, players: [...input.players].reverse() }));
    seasonPixelPlacements(season(999)); assert.deepEqual(placements, seasonPixelPlacements(input));
    const original = seasonColdroomPlacements(input);
    assert.deepEqual(new Set(placements.map(npc => npc.id)), new Set(original.map(npc => npc.id)));
    for (const npc of placements) {
      assert.equal(npc.roomId, original.find(other => other.id === npc.id)!.roomId);
      assert.ok(pixelIsWalkable(npc.roomId, npc.position), npc.id);
    }
    assert.equal(JSON.stringify(input), before);
  }
  const input = season(47);
  assert.notDeepEqual(seasonPixelPlacements(input), seasonPixelPlacements({ ...input, day: input.day + 1 }));
  assert.notDeepEqual(seasonPixelPlacements(input), seasonPixelPlacements(input, 1));
});

test('pixel NPCs keep the larger sprite spacing while the banter pair shares a reachable midpoint', () => {
  const placements = seasonPixelPlacements(season(47)), pair = placements.filter(npc => npc.banterId);
  assert.equal(pair.length, 2); assert.equal(pair[0].banterId, pair[1].banterId);
  assert.ok(pair.every(npc => npc.roomId === 'shelf_alcove'));
  assert.equal(pair[0].position.y, pair[1].position.y);
  assert.ok(distance(pair[0].position, pair[1].position) >= 135 && distance(pair[0].position, pair[1].position) <= 145);
  const midpoint = { x: (pair[0].position.x + pair[1].position.x) / 2, y: pair[0].position.y };
  assert.ok(pixelIsWalkable('shelf_alcove', midpoint));
  assert.ok(pair.every(npc => distance(npc.position, midpoint) <= 110));
  for (let i = 0; i < placements.length; i++) for (const other of placements.slice(i + 1)) {
    if (placements[i].roomId === other.roomId) {
      assert.ok(distance(placements[i].position, other.position) >= 104, `${placements[i].id}/${other.id} overlap at ${distance(placements[i].position, other.position)}`);
    }
  }
});

test('a full living roster retains every NPC after all banter has been seen', () => {
  const input = season(47), state = { ...input, ingredientBanter: { seenIds: INGREDIENT_BANTER.map(item => item.id), lastTriggeredRound: input.day } };
  const global = seasonColdroomPlacements(state), local = seasonPixelPlacements(state);
  assert.equal(global.length, state.players.filter(player => !player.isHuman && player.isAlive).length);
  assert.equal(local.length, global.length);
  assert.deepEqual(new Set(local.map(npc => npc.id)), new Set(global.map(npc => npc.id)));
  for (const npc of local) assert.ok(pixelIsWalkable(npc.roomId, npc.position), npc.id);
});

test('normalized old exploration restores the same room and never fabricates additional discoveries', () => {
  const legacy = [
    { roomId: 'central_hall', x: 600, y: 380 }, { roomId: 'shelf_alcove', x: 200, y: 220 },
    { roomId: 'waiting_room', x: 1000, y: 220 }, { roomId: 'kitchen_door', x: 1000, y: 560 },
    { roomId: 'potato_box', x: 200, y: 560 },
  ] as const;
  for (const previous of legacy) {
    const raw = { version: 1 as const, scope: 'old-pixel-save', position: { x: previous.x, y: previous.y }, revealedRooms: [previous.roomId] };
    const saved = readExploreState(raw), before = JSON.stringify(saved), location = readPixelLocation(saved);
    assert.equal(location.roomId, previous.roomId); assert.ok(pixelIsWalkable(location.roomId, location.position));
    assert.equal(JSON.stringify(saved), before);
    assert.deepEqual(readPixelLocation(readExploreState(JSON.parse(JSON.stringify(saved)))), location);
  }
  const initial = readPixelLocation();
  assert.equal(initial.roomId, 'potato_box'); assert.ok(pixelIsWalkable(initial.roomId, initial.position));
});

test('reading a raw pre-remake exploration directly also migrates the old room coordinates', () => {
  for (const old of [{ roomId: 'waiting_room', x: 1000, y: 220 }, { roomId: 'kitchen_door', x: 1000, y: 560 }] as const) {
    const saved: ColdroomExploreState = { version: 1, scope: 'raw-legacy', position: { x: old.x, y: old.y }, revealedRooms: [old.roomId] };
    const location = readPixelLocation(saved);
    assert.equal(location.roomId, old.roomId); assert.ok(pixelIsWalkable(location.roomId, location.position));
  }
});

test('pixel checkpoints round-trip exact local feet and legal global compatibility coordinates for every room', () => {
  const original = { ...readExploreState(undefined, 'pixel-roundtrip'), placementDay: 3, placementSeenIds: ['wagyu_radish'] };
  const before = JSON.stringify(original);
  for (const roomId of roomIds) {
    const pixel = { roomId, position: { x: 600.125, y: 410.375 } };
    const state = withPixelLocation(original, pixel);
    assert.deepEqual(readPixelLocation(state), pixel);
    assert.deepEqual(readPixelLocation(readExploreState(JSON.parse(JSON.stringify(state)), original.scope)), pixel);
    assert.equal(state.mapRevision, 2); assert.equal(state.scope, original.scope);
    assert.equal(getColdroomRoom(state.position)?.id, roomId); assert.ok(isColdroomWalkable(state.position));
    assert.ok(state.revealedRooms.includes(roomId)); assert.ok(state.revealedRooms.includes('potato_box'));
    assert.equal(state.placementDay, 3); assert.deepEqual(state.placementSeenIds, ['wagyu_radish']);
    assert.deepEqual(withPixelLocation(state, pixel), state);
  }
  assert.equal(JSON.stringify(original), before);
});

test('writing a pixel checkpoint from a raw legacy save writes the current global map revision', () => {
  const old: ColdroomExploreState = { version: 1, scope: 'pixel-from-old', position: { x: 1000, y: 560 }, revealedRooms: ['kitchen_door'] };
  const pixel = { roomId: 'kitchen_door' as const, position: { x: 480, y: 440 } };
  const state = withPixelLocation(old, pixel);
  assert.equal(state.mapRevision, 2);
  assert.deepEqual(readPixelLocation(readExploreState(state)), pixel);
  assert.equal(getColdroomRoom(readExploreState(state).position)?.id, pixel.roomId);
});
