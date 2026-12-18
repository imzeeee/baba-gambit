import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {resolvePublicArtPath,pixelStorySource,PIXEL_STORY_SLOTS,TITLE_PIXEL_PATHS} from '../src/v48/artAssets';
import {STICKERS,emptyStickerBook} from '../src/archive/stickerBook';
import {STICKER_PIXEL_FOODS} from '../src/archive/pixelStickers';
import RisoStickerArt from '../src/archive/RisoStickerArt';
import StickerBook from '../src/archive/StickerBookPanel';
import {SPRITE_ASSETS,assetUrl} from '../src/coldroom/pixelAssets';
import {STORY_ART_IDS} from '../src/story/StorySceneArt';
import {POTATO_STORY_SCENES} from '../src/story/potatoStory';

test('pixel title paths prefer the requested jpg but preserve supplied jpeg without probing missing URLs',()=>{
 assert.equal(resolvePublicArtPath(TITLE_PIXEL_PATHS,[],'/baba-gambit/'),undefined);
 assert.equal(resolvePublicArtPath(TITLE_PIXEL_PATHS,['art/title/title_bg.jpeg'],'/baba-gambit/'),'/baba-gambit/art/title/title_bg.jpeg');
 assert.equal(resolvePublicArtPath(TITLE_PIXEL_PATHS,['art/title/title_bg.jpg','art/title/title_bg.jpeg'],'./'),'./art/title/title_bg.jpg');
 assert.equal(resolvePublicArtPath(['art/story/story_01.jpg'],['art/story/story_01.jpg'],'/baba-gambit'),'/baba-gambit/art/story/story_01.jpg');
 for(const unsafe of ['../story_01.jpg','/art/story/story_01.jpg','https://elsewhere/story_01.jpg','art/story/../private.jpg'])assert.equal(resolvePublicArtPath([unsafe],[unsafe]),undefined);
});
test('ten art hand-off slots retain exact original scene order and chapter titles',()=>{
 assert.equal(PIXEL_STORY_SLOTS.length,10);assert.deepEqual(PIXEL_STORY_SLOTS.map(s=>s.id),[...STORY_ART_IDS]);
 assert.equal(new Set(PIXEL_STORY_SLOTS.map(s=>s.path)).size,10);
 for(const [i,slot]of PIXEL_STORY_SLOTS.entries()){
  assert.equal(slot.path,`art/story/story_${String(i+1).padStart(2,'0')}.jpg`);
  assert.equal(slot.title,POTATO_STORY_SCENES.find(s=>s.id===slot.id)?.title);assert.ok(slot.summary.length>15);
  assert.equal(pixelStorySource(slot.id,[]),undefined,'an empty slot must not issue any image request');
  assert.equal(pixelStorySource(slot.id,[slot.path],'/baba-gambit/'),`/baba-gambit/${slot.path}`);
 }
 assert.equal(pixelStorySource('ending_root_sprout',['art/story/story_01.jpg']),undefined,'hidden ending art retains its own lazy fallback');
 assert.equal(pixelStorySource('unknown',[]),undefined);
});
test('all 24 existing achievement IDs reuse all 17 tight-cropped source sprites without new unlock rules',()=>{
 assert.deepEqual(Object.keys(STICKER_PIXEL_FOODS).sort(),STICKERS.map(s=>s.id).sort());
 assert.deepEqual([...new Set(Object.values(STICKER_PIXEL_FOODS))].sort((a,b)=>a-b),Array.from({length:17},(_,i)=>i+1));
 for(const sticker of STICKERS){
  const key=String(STICKER_PIXEL_FOODS[sticker.id]).padStart(2,'0')as keyof typeof SPRITE_ASSETS,asset=SPRITE_ASSETS[key];
  assert.ok(existsSync(`public/${asset.path}`));assert.equal(asset.footY,asset.height-4,'existing feet baseline is reused');
  for(const locked of [true,false]){
   const html=renderToStaticMarkup(createElement(RisoStickerArt,{id:sticker.id,locked}));
   assert.match(html,/data-sticker-frame="pixel"/);assert.ok(html.includes(`data-sticker-pixel-food="${key}"`));
   assert.ok(html.includes(`src="${assetUrl(asset.path)}"`));assert.equal((html.match(/<img\b/g)??[]).length,1);
   assert.equal(html.includes('v48-pixel-sticker-question'),locked);assert.ok(html.includes(`data-locked="${locked}"`));assert.doesNotMatch(html,/undefined|NaN/);
   if(locked)assert.doesNotMatch(html,/data-potato-stage="[12]"|主厨|龙葵素/);
  }
 }
});
test('pixel sticker book rendering is read-only and retains twenty-four independent achievements',()=>{
 const data=emptyStickerBook();data.unlocked.first_checkin={id:'first_checkin',unlockedAt:1,eventId:'round:1'};
 const before=JSON.stringify(data),html=renderToStaticMarkup(createElement(StickerBook,{data}));
 assert.equal((html.match(/data-sticker-id=/g)??[]).length,24);assert.equal((html.match(/data-sticker-frame="pixel"/g)??[]).length,24);
 assert.ok(html.includes('已收集 1 / 24'));assert.equal(JSON.stringify(data),before);
});
test('pixel portrait gallery and optional story images preserve native fallback and genuine final opponent',()=>{
 const gallery=readFileSync('src/art/ArtGallery.tsx','utf8'),story=readFileSync('src/story/StorySceneArt.tsx','utf8'),css=readFileSync('src/v48/art.css','utf8');
 assert.match(gallery,/<PixelPortrait actorId=\{food\.id\} mood=\{mood\} stage=\{stage\}/);
 assert.match(story,/data-story-native-fallback/);assert.match(story,/onError=\{\(\)=>\{setFailed\(true\);setReady\(false\);\}\}/);
 assert.match(story,/data-pixel-final-opponent/);assert.match(story,/SPRITE_ASSETS\[String\(opponent\)/);
 assert.match(css,/image-rendering:pixelated/);assert.match(css,/data-locked=true\] \.pixel-portrait\{filter:brightness\(0\)/);
 assert.match(css,/prefers-reduced-motion:reduce/);
});
