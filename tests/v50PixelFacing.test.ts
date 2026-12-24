import assert from 'node:assert/strict';
import test from 'node:test';
import {facingAfterStep, keyboardDirection, potatoScaleX, POTATO_NATIVE_FACING} from '../src/coldroom/pixelMotion';
import {findPixelPath, movePixelWithCollision} from '../src/coldroom/pixelRooms';
import {pixelStageRect, projectPixelPoint, unprojectPixelPoint} from '../src/coldroom/pixelRendering';

const start = {x:480, y:410};

// The sprite looks left with the red number tag on the viewer's right.
// Lock the actual canvas scale independently of how the direction is named.
for (const [key, sign] of [['a',-1], ['arrowleft',-1], ['d',1], ['arrowright',1]] as const) {
  test('NO.09 follows '+key+' horizontally and diagonally, then holds that pose', () => {
    for (const vertical of [[], ['w'], ['arrowdown']]) {
      const axis = keyboardDirection(new Set([key,...vertical]));
      assert.ok(Math.abs(Math.hypot(axis.x,axis.y)-1)<1e-10);
      const to = movePixelWithCollision('potato_box',start,axis.x*5,axis.y*5);
      assert.equal(Math.sign(to.x-start.x),sign);
      const direction = facingAfterStep(sign<0?'right':'left',to.x-start.x);
      assert.equal(direction,sign<0?'left':'right');
      assert.equal(potatoScaleX(direction),sign<0?1:-1);
      assert.equal(facingAfterStep(direction,0),direction);
    }
  });
}

for (const [width,height] of [[1280,650],[320,720]]) {
  test('NO.09 follows floor taps in both directions despite camera offset at '+width+'px', () => {
    const stage = pixelStageRect(width,height,start.x);
    for (const offset of [-64,64]) {
      const point = projectPixelPoint({x:start.x+offset,y:start.y},stage);
      const route = findPixelPath('potato_box',start,unprojectPixelPoint(point,stage));
      const to = movePixelWithCollision('potato_box',start,route[1].x-start.x,route[1].y-start.y);
      assert.equal(potatoScaleX(facingAfterStep(offset<0?'right':'left',to.x-start.x)),offset<0?1:-1);
    }
  });
}

test('NO.09 retains the last horizontal direction when sliding against a wall, moving vertically or releasing input', () => {
  assert.equal(POTATO_NATIVE_FACING,'left');
  const wall = {x:100,y:360};
  const slide = movePixelWithCollision('potato_box',wall,-5,5);
  assert.ok(slide.y>wall.y);
  assert.equal(facingAfterStep('right',slide.x-wall.x),'right');
  for (const keys of [[],['a','d'],['s'],['arrowup'],['arrowleft','d']]) {
    const axis = keyboardDirection(new Set(keys));
    for (const previous of ['left','right'] as const) assert.equal(facingAfterStep(previous,axis.x),previous);
  }
  assert.equal(facingAfterStep('right',-.01),'right');
  assert.equal(facingAfterStep('left',.01),'left');
});
