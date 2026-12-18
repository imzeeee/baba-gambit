import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {STORY_ART_FRAMES,storyImagePlacement,finalStorySeat,FINAL_STORY_SEATS} from '../src/v48/storyArtLayout';
import {PIXEL_STORY_SLOTS,pixelStorySource} from '../src/v48/artAssets';
import {SPRITE_ASSETS} from '../src/coldroom/pixelAssets';

test('all ten supplied JPEG masters use the numbered jpg/jpeg art contract without missing URL probes',()=>{
 const available=PIXEL_STORY_SLOTS.map(slot=>slot.path.replace(/\.jpg$/,'.jpeg'));
 for(const slot of PIXEL_STORY_SLOTS){
  assert.equal(pixelStorySource(slot.id,available,'/baba-gambit/'),'/baba-gambit/'+slot.path.replace(/\.jpg$/,'.jpeg'));
  assert.equal(pixelStorySource(slot.id,[slot.path,...available],'/baba-gambit/'),'/baba-gambit/'+slot.path);
  assert.equal(pixelStorySource(slot.id,[]),undefined);
 }
});
for(const slot of PIXEL_STORY_SLOTS)test(`${slot.id} removes the uniform matte and fills a 2:1 frame without stretching`,()=>{
 const f=STORY_ART_FRAMES[slot.id]!,p=storyImagePlacement(slot.id);
 assert.ok(f.top>200&&f.bottom<f.sourceHeight-200);
 assert.ok(p.crop.left>=0&&p.crop.top>=0&&p.crop.left+p.crop.width<=f.sourceWidth+.01&&p.crop.top+p.crop.height<=f.sourceHeight+.01);
 assert.equal(p.crop.width/p.crop.height,2);
 assert.ok(Math.abs(p.width/p.height-f.sourceWidth/f.sourceHeight)<1e-10);
 assert.ok(p.x<=0&&p.y<0&&p.x+p.width>=960&&p.y+p.height>=480);
 assert.ok(Math.abs(p.y+p.crop.top*(p.width/f.sourceWidth))<1e-10);
});
test('unknown or hidden story art retains the original uncropped native coordinate system',()=>{
 assert.deepEqual(storyImagePlacement('ending_root_sprout'),{x:0,y:0,width:960,height:480,crop:{left:0,top:0,width:960,height:480}});
});
for(const [number,asset]of Object.entries(SPRITE_ASSETS))test(`NO.${number} feet align with the two real final-room seats without clipping`,()=>{
 for(const side of ['human','opponent'] as const){const p=finalStorySeat(asset,side),seat=FINAL_STORY_SEATS[side];
  assert.ok(p.x>=0&&p.y>=0&&p.x+p.width<=960&&p.y+p.height<480);
  assert.ok(Math.abs(p.x+asset.footX*p.scale-seat.x)<1e-10);
  assert.ok(Math.abs(p.y+asset.footY*p.scale-seat.footY)<1e-10);
  assert.ok(p.height<=188&&p.width<=158);
 }
});
test('the real story overlay preserves its controls while giving the picture a dedicated aspect-ratio stage',()=>{
 const tsx=readFileSync('src/components/StoryOverlay.tsx','utf8'),css=readFileSync('src/story/overlay.css','utf8');
 assert.match(tsx,/potato-story-picture-stage/);assert.match(tsx,/data-potato-next/);assert.match(tsx,/继续本幕/);
 assert.match(css,/container-type:size/);assert.match(css,/aspect-ratio:2\s*\/\s*1/);
});
