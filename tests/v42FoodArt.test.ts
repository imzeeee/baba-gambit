import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import FoodPortrait,{FOOD_PORTRAIT_LABELS,parseFoodNumber,type FoodNumber} from '../src/story/FoodPortrait';
import StorySceneArt,{STORY_ART_IDS,STORY_ART_LABELS} from '../src/story/StorySceneArt';
import {FOOD_NPC_PRESETS} from '../src/story/foodRoster';
import TitleArt from '../src/v33/TitleArt';

for(let number=1;number<=17;number++)test(`NO.${String(number).padStart(2,'0')} has a self-contained identifiable food portrait`,()=>{
 const markup=renderToStaticMarkup(createElement(FoodPortrait,{foodNumber:number,name:FOOD_PORTRAIT_LABELS[number-1]}));
 assert.match(markup,new RegExp(`data-food-number="${String(number).padStart(2,'0')}"`));
 assert.match(markup,/class="food-barcode"/);assert.match(markup,new RegExp(`NO\\.${String(number).padStart(2,'0')}`));
 assert.match(markup,/<svg/);assert.doesNotMatch(markup,/<image|<img|https?:|data:image/);
 assert.ok(markup.length>1500,`${number} must be drawn, not an empty placeholder`);
});

test('all persistent food IDs map to the same portrait number without a human fallback',()=>{
 for(const preset of FOOD_NPC_PRESETS){const markup=renderToStaticMarkup(createElement(FoodPortrait,{actorId:preset.id}));assert.match(markup,new RegExp(`data-food-number="${preset.number}"`),preset.id);}
 assert.equal(parseFoodNumber('NO.09'),9);assert.equal(parseFoodNumber(0),undefined);assert.equal(parseFoodNumber(18),undefined);assert.equal(parseFoodNumber('human'),9);
});
test('potato stages have different artwork, with a persistent NO.09 barcode',()=>{
 const renders=([0,1,2] as const).map(stage=>renderToStaticMarkup(createElement(FoodPortrait,{foodNumber:9,stage})));
 assert.equal(new Set(renders).size,3);for(const markup of renders)assert.match(markup,/NO\.09/);
 assert.match(renders[2]!,/potato-stage-2/);assert.notEqual(renders[0],renders[1]);
});
test('egg panic cracks and food expressions respond without changing identity',()=>{
 const calm=renderToStaticMarkup(createElement(FoodPortrait,{foodNumber:7,panic:0})),panic=renderToStaticMarkup(createElement(FoodPortrait,{foodNumber:7,panic:90,emotion:'sweat'}));
 assert.notEqual(calm,panic);assert.match(panic,/data-food-number="07"/);assert.match(panic,/food-sweat/);
});

for(const sceneId of STORY_ART_IDS)test(`coldroom scene ${sceneId} has original native vector artwork and a useful accessible label`,()=>{
 const markup=renderToStaticMarkup(createElement(StorySceneArt,{sceneId}));
 assert.match(markup,new RegExp(`data-story-art="${sceneId}"`));assert.ok(STORY_ART_LABELS[sceneId].length>12);
 assert.match(markup,/<title[^>]*>.+<\/title>/);assert.doesNotMatch(markup,/<image|<img|https?:|data:image/);
 assert.ok(markup.length>5000);assert.match(markup,/viewBox="0 0 960 480"/);
});
test('final eve draws the actual last opponent, including new roster IDs',()=>{
 for(const preset of FOOD_NPC_PRESETS){const markup=renderToStaticMarkup(createElement(StorySceneArt,{sceneId:'intermission_final_eve',opponentId:preset.id,opponentName:preset.name}));assert.match(markup,new RegExp(`data-opponent-food="${preset.number}"`));assert.match(markup,new RegExp(`data-final-opponent="${preset.id}"`));}
 const direct=renderToStaticMarkup(createElement(StorySceneArt,{sceneId:'intermission_final_eve',opponentFoodNumber:12 as FoodNumber}));assert.match(direct,/data-opponent-food="12"/);
});
test('many scene instances have unique paint and title IDs',()=>{
 const markup=renderToStaticMarkup(createElement('div',null,...STORY_ART_IDS.map(sceneId=>createElement(StorySceneArt,{key:sceneId,sceneId}))));
 const ids=[...markup.matchAll(/ id="([^"]+)"/g)].map(match=>match[1]);assert.equal(new Set(ids).size,ids.length);
 for(const reference of markup.matchAll(/url\(#([^)]*)\)/g))assert.ok(ids.includes(reference[1]));
});
test('title cover is a fully drawn coldroom with NO.09 and food seats',()=>{
 const markup=renderToStaticMarkup(createElement(TitleArt));assert.match(markup,/data-title-art="drawn"/);assert.match(markup,/NO\.09/);assert.match(markup,/food-species-1/);assert.match(markup,/coldroom-title-sweep/);assert.doesNotMatch(markup,/<image|<img|https?:|data:image/);
});
