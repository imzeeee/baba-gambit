import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ArtGallery,{ART_MOODS,ART_SCENES,ART_STAGES,FoodStudyCard} from '../src/art/ArtGallery';
import {FOOD_PROTAGONIST,FOOD_NPC_PRESETS} from '../src/story/foodRoster';
import {STORY_ART_IDS} from '../src/story/StorySceneArt';
import {BACKGROUND_IDS} from '../src/v32/backgrounds';

test('art proof controls cover the four moods, three stages and ten scene IDs exactly',()=>{
 assert.deepEqual(ART_MOODS.map(([id])=>id),['idle','smug','panic','eliminated']);
 assert.deepEqual(ART_STAGES.map(([id])=>id),['0','1','2']);
 assert.deepEqual(ART_SCENES.map(([id])=>id),[...STORY_ART_IDS]);
 assert.equal(new Set(ART_SCENES.map(([id])=>id)).size,10);
});
for(const food of [FOOD_PROTAGONIST,...FOOD_NPC_PRESETS])test(`archive proof card ${food.number} retains its identity and four independently operable mood controls`,()=>{
 const html=renderToStaticMarkup(createElement(FoodStudyCard,{food,appearances:7,eliminations:2}));
 assert.ok(html.includes(`data-food-record="${food.id}"`));
 assert.ok(html.includes(`data-art-food="${food.id}"`));
 assert.ok(html.includes(`NO.${food.number}`));
 assert.ok(html.includes(food.name));
 for(const[id,label]of ART_MOODS){assert.ok(html.includes(`data-art-mood="${id}"`));assert.ok(html.includes(label));}
 assert.match(html,/data-food-mood="idle"/);assert.match(html,/出场 7 · 风味处理 2/);
 assert.equal((html.match(/data-art-stage=/g)??[]).length,food.id==='human'?3:0);
 assert.equal((html.match(/data-art-quality/g)??[]).length,food.id==='human'?1:0);
});
test('NO.09 proof starts from the saved quality ID while exposing all three sticker alternatives',()=>{
 for(const id of BACKGROUND_IDS){const html=renderToStaticMarkup(createElement(FoodStudyCard,{food:FOOD_PROTAGONIST,appearances:0,eliminations:0,qualityValue:{id,active:true}}));
  assert.ok(html.includes(`value="${id}" selected=""`),id);
  for(const quality of BACKGROUND_IDS)assert.ok(html.includes(`value="${quality}"`));
  assert.match(html,/data-art-stage="0" aria-pressed="true"/);
 }
});
test('hidden-console gallery starts with a food proof and ten choices, without eagerly rendering scene art',()=>{
 const html=renderToStaticMarkup(createElement(ArtGallery,{onClose:()=>assert.fail('render must not dispatch')}));
 assert.match(html,/data-art-gallery="debug"/);assert.match(html,/data-art-proof="portrait"/);assert.match(html,/data-art-close/);
 assert.equal((html.match(/data-art-scene=/g)??[]).length,10);
 for(const food of [FOOD_PROTAGONIST,...FOOD_NPC_PRESETS])assert.ok(html.includes(`value="${food.id}"`));
 assert.doesNotMatch(html,/data-story-art=/);
});
test('art controls have no save, campaign or permanent-progress mutation path',()=>{
 const source=readFileSync('src/art/ArtGallery.tsx','utf8');
 assert.doesNotMatch(source,/localStorage|sessionStorage|use(?:Save|Season|Meta|ColdroomLibrary)Store|onReplay|onAction|saveRun|writeModeSaves|setItem|recordProfile/);
 assert.match(source,/lazy\(\(\)=>import\('\.\.\/story\/StorySceneArt'\)\)/);
 const debug=readFileSync('src/release/GlobalDebugOverlay.tsx','utf8');
 assert.match(debug,/lazy\(\(\)=>import\('\.\.\/art\/ArtGallery'\)\)/);
 assert.match(debug,/if\(!props\.open\)setArtOpen\(false\)/);
 assert.match(debug,/data-debug-art/);assert.match(debug,/select:not\(:disabled\)/);
 const archive=readFileSync('src/story/ColdroomArchive.tsx','utf8');
 assert.match(archive,/data-art-gallery="archive"/);assert.match(archive,/disabled=\{!unlocked\}/);assert.match(archive,/onReplay\(node\)/);
});
