import test from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {readFileSync} from 'node:fs';
import StorySceneArt,{STORY_ART_IDS,STORY_ART_LABELS} from '../src/story/StorySceneArt';
import {FOOD_NPC_PRESETS} from '../src/story/foodRoster';

for(const sceneId of STORY_ART_IDS)test(`riso story ${sceneId} keeps native accessible artwork and three physical layers`,()=>{
 const markup=renderToStaticMarkup(createElement(StorySceneArt,{sceneId,potatoStage:2}));
 assert.match(markup,new RegExp(`data-story-art="${sceneId}"`));assert.match(markup,/data-riso-art="story"/);
 assert.match(markup,/viewBox="0 0 960 480"/);assert.ok(STORY_ART_LABELS[sceneId].length>12);
 for(const layer of ['background','midground','foreground'])assert.match(markup,new RegExp(`data-riso-layer="${layer}"`));
 assert.match(markup,/riso-color-plate/);assert.match(markup,/translate\(1\.7 1\.7\)/);assert.match(markup,/stroke-linecap="round"/);assert.match(markup,/stroke-linejoin="round"/);
 assert.match(markup,/<title[^>]*>.+<\/title>/);assert.ok(markup.length>5000,`${sceneId}: original illustration required`);
 assert.doesNotMatch(markup,/<linearGradient|<radialGradient|feGaussianBlur|https?:|data:image|<image/);
});

test('all sixteen final opponents keep real food identity, NO.09 and confrontation expression',()=>{
 for(const p of FOOD_NPC_PRESETS){
  const markup=renderToStaticMarkup(createElement(StorySceneArt,{sceneId:'intermission_final_eve',opponentId:p.id,opponentName:p.name}));
  assert.match(markup,new RegExp(`data-opponent-food="${p.number}"`));assert.match(markup,new RegExp(`data-final-opponent="${p.id}"`));
  assert.match(markup,new RegExp(`NO\\.${p.number}`));assert.match(markup,/NO\.09/);assert.match(markup,/potato-stage-2/);assert.ok(markup.includes(p.name));
 }
});
test('explicit final opponent number remains supported and unknown scene safely falls back',()=>{
 const direct=renderToStaticMarkup(createElement(StorySceneArt,{sceneId:'intermission_final_eve',opponentFoodNumber:12}));assert.match(direct,/data-opponent-food="12"/);
 const fallback=renderToStaticMarkup(createElement(StorySceneArt,{sceneId:'future-scene'}));assert.match(fallback,/data-story-art="prologue_coldroom"/);
});
test('each paper illustration has unique local paint servers and every reference resolves',()=>{
 const markup=renderToStaticMarkup(createElement('section',null,...STORY_ART_IDS.map(sceneId=>createElement(StorySceneArt,{key:sceneId,sceneId}))));
 const ids=[...markup.matchAll(/ id="([^"]+)"/g)].map(x=>x[1]);assert.equal(new Set(ids).size,ids.length);
 for(const ref of markup.matchAll(/url\(#([^)]*)\)/g))assert.ok(ids.includes(ref[1]),ref[1]);
});
test('climax and farewell preserve the specified visual counterpoint without adding narrative text',()=>{
 const climax=renderToStaticMarkup(createElement(StorySceneArt,{sceneId:'ending_solanine'}));assert.match(climax,/data-riso-chef="collapsed"/);assert.match(climax,/var\(--riso-poison\)/);assert.match(climax,/potato-stage-2/);
 const dealer=renderToStaticMarkup(createElement(StorySceneArt,{sceneId:'ending_dealer'}));assert.match(dealer,/The End\?/);
 const lost=renderToStaticMarkup(createElement(StorySceneArt,{sceneId:'ending_eliminated'}));assert.match(lost,/风味处理/);assert.match(lost,/data-riso-out-stamp/);
});
test('scene subjects use organic curves and a shared print contract, not circle icon assembly',()=>{
 const source=readFileSync('src/art/storyScenes.tsx','utf8');assert.match(source,/RisoShape/);assert.match(source,/RisoHatch/);assert.match(source,/C[\d-]|Q[\d-]/);assert.doesNotMatch(source,/<circle\b|<ellipse\b|<rect\b|#[\da-f]{3,8}\b|Math\.random|setInterval|requestAnimationFrame/);
 const css=readFileSync('src/art/scenes.css','utf8');assert.match(css,/prefers-reduced-motion/);assert.match(css,/data-reduced-motion=true/);assert.doesNotMatch(css,/blur\(|drop-shadow\(/);
});
