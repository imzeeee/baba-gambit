import {coldroomFacing} from '../src/coldroom/viewSignals';
import assert from 'node:assert/strict';
import test from 'node:test';
import { COLDROOM_DOORWAYS, COLDROOM_HEIGHT, COLDROOM_OBSTACLES, COLDROOM_ROOMS, COLDROOM_SPAWN,
  COLDROOM_WIDTH, clampColdroomCamera, findColdroomPath, getColdroomRoom, isColdroomSegmentWalkable,
  isColdroomWalkable, moveColdroomWithCollision, nearestColdroomWalkable } from '../src/coldroom/coldroomMap';

test('all 25 ordered room pairs connect with continuous collision clearance', () => {
  assert.equal(COLDROOM_ROOMS.length, 5);
  let checked = 0;
  for (const from of COLDROOM_ROOMS) for (const to of COLDROOM_ROOMS) {
    const start = nearestColdroomWalkable(from.center), target = nearestColdroomWalkable(to.center);
    const path = findColdroomPath(start, target);
    assert.ok(path.length > 0, `${from.id} -> ${to.id}`);
    assert.deepEqual(path[0], start); assert.deepEqual(path.at(-1), target);
    for (let index = 1; index < path.length; index++) assert.ok(isColdroomSegmentWalkable(path[index - 1], path[index]), `${from.id} -> ${to.id}: ${index}`);
    checked++;
  }
  assert.equal(checked, 25);
});

test('the shared geometry rejects furniture, partitions and the outside while doors stay open', () => {
  assert.ok(isColdroomWalkable(COLDROOM_SPAWN));
  for (const obstacle of COLDROOM_OBSTACLES) assert.equal(isColdroomWalkable({ x: obstacle.bounds.x + obstacle.bounds.width / 2, y: obstacle.bounds.y + obstacle.bounds.height / 2 }), false, obstacle.id);
  for (const doorway of COLDROOM_DOORWAYS) assert.ok(isColdroomWalkable(doorway.center), doorway.id);
  for (const point of [{ x: -1, y: 200 }, { x: COLDROOM_WIDTH + 1, y: 200 }, { x: 200, y: 0 }, { x: 200, y: COLDROOM_HEIGHT }, { x: NaN, y: 200 }]) assert.equal(isColdroomWalkable(point), false);
  assert.equal(isColdroomSegmentWalkable({ x: 480, y: 240 }, { x: 576, y: 240 }), false);
  assert.ok(isColdroomSegmentWalkable({ x: 480, y: 408 }, { x: 576, y: 408 }));
  assert.equal(getColdroomRoom({ x: NaN, y: 400 }), undefined);
});

test('movement cannot tunnel through walls and slides along a blocked axis', () => {
  const hit = moveColdroomWithCollision({ x: 480, y: 240 }, 900, 0);
  assert.ok(hit.x <= 502); assert.equal(hit.y, 240); assert.ok(isColdroomWalkable(hit));
  const slide = moveColdroomWithCollision({ x: 490, y: 200 }, 90, 80);
  assert.ok(slide.x <= 502); assert.ok(slide.y > 270); assert.ok(isColdroomWalkable(slide));
  const tableHit = moveColdroomWithCollision({ x: 840, y: 560 }, 0, 300);
  assert.ok(tableHit.y <= 606); assert.ok(isColdroomWalkable(tableHit));
  const outside = moveColdroomWithCollision(COLDROOM_SPAWN, -100000, -100000);
  assert.ok(isColdroomWalkable(outside));
  assert.deepEqual(moveColdroomWithCollision(COLDROOM_SPAWN, Infinity, 0), COLDROOM_SPAWN);
});

test('solid click destinations resolve safely and deterministic paths never cross furniture', () => {
  const target = { x: 864, y: 680 };
  const path = findColdroomPath(COLDROOM_SPAWN, target);
  assert.deepEqual(path, findColdroomPath(COLDROOM_SPAWN, target));
  assert.ok(path.length); assert.ok(isColdroomWalkable(path.at(-1)!));
  assert.notDeepEqual(path.at(-1), target);
  for (let index = 1; index < path.length; index++) assert.ok(isColdroomSegmentWalkable(path[index - 1], path[index]));
  assert.deepEqual(findColdroomPath({ x: NaN, y: 0 }, target), []);
});

test('camera bounds remain valid for wide, narrow, zoomed and malformed viewports', () => {
  for (const viewport of [[1440, 900, 1], [375, 640, 1], [800, 400, 2], [Infinity, NaN, -1], [0, -10, 1]]) {
    for (const focus of [{ x: -100, y: -100 }, { x: 600, y: 400 }, { x: 2000, y: 2000 }, { x: NaN, y: 0 }]) {
      const camera = clampColdroomCamera(focus, viewport[0], viewport[1], viewport[2]);
      assert.ok(camera.x >= 0 && camera.y >= 0); assert.ok(camera.width > 0 && camera.height > 0);
      assert.ok(camera.x + camera.width <= COLDROOM_WIDTH); assert.ok(camera.y + camera.height <= COLDROOM_HEIGHT);
    }
  }
  assert.deepEqual(clampColdroomCamera({ x: COLDROOM_WIDTH, y: COLDROOM_HEIGHT }, 375, 640), { x: 1305, y: 480, width: 375, height: 640 });
});

// DOMPoint exposes coordinates through prototype getters, unlike a plain JSON point.
test('browser-style inherited point coordinates survive nearest-floor projection',()=>{
 const p=Object.create({get x(){return 600;},get y(){return 380;}});
 assert.deepEqual(nearestColdroomWalkable(p),{x:600,y:380});
 assert.ok(findColdroomPath({x:200,y:600},nearestColdroomWalkable(p)).length>1);
});

test('nearby food gently faces the visible potato without reading private game state',()=>{
 assert.equal(coldroomFacing({x:300,y:200},{x:250,y:200}),'left');
 assert.equal(coldroomFacing({x:300,y:200},{x:350,y:200}),'right');
 assert.equal(coldroomFacing({x:300,y:200},{x:410,y:200}),'front');
 assert.equal(coldroomFacing({x:NaN,y:200},{x:350,y:200}),'front');
});
