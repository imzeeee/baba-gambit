import test from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {readFileSync} from 'node:fs';
import FoodPortrait,{FoodGlyph,FOOD_MOODS,FOOD_PORTRAIT_LABELS,resolveFoodMood,type FoodMood} from '../src/story/FoodPortrait';
import {FOOD_CONTOURS} from '../src/art/foodDesigns';
import {BACKGROUND_IDS} from '../src/v32/backgrounds';
const render=(props:Parameters<typeof FoodPortrait>[0])=>renderToStaticMarkup(createElement(FoodPortrait,props));

for(let number=1;number<=17;number++)test(`riso NO.${String(number).padStart(2,'0')} has four visibly distinct original expressions and a public label`,()=>{
 const expressions=FOOD_MOODS.map(mood=>{
  const html=render({foodNumber:number,mood});
  assert.match(html,/<svg/);assert.match(html,new RegExp(`data-food-number="${String(number).padStart(2,'0')}"`));
  assert.match(html,new RegExp(`data-food-mood="${mood}"`));assert.match(html,new RegExp(`data-food-expression="${mood}"`));
  assert.match(html,/riso-color-plate/);assert.match(html,/translate\(1\.7 1\.7\)/);assert.match(html,/stroke-linecap="round"/);assert.match(html,/stroke-linejoin="round"/);
  assert.match(html,/class="food-barcode"/);assert.match(html,new RegExp(`NO\\.${String(number).padStart(2,'0')}`));
  assert.match(html,new RegExp(FOOD_PORTRAIT_LABELS[number-1]!));assert.ok(html.length>1500);
  assert.doesNotMatch(html,/<circle\b|<ellipse\b|<rect\b|<linearGradient|<radialGradient|feGaussianBlur|<image|<img|https?:/);
  if(mood==='panic')assert.match(html,/food-sweat/);
  if(mood==='eliminated')assert.match(html,/data-elimination-stamp="OUT"/);
  return html;
 });assert.equal(new Set(expressions).size,4);
});
for(const stage of [0,1,2] as const)for(const qualityId of BACKGROUND_IDS)test(`NO.09 stage ${stage} and ${qualityId} retain every expression without changing identity`,()=>{
 const all=FOOD_MOODS.map(mood=>render({foodNumber:9,stage,qualityId,mood}));
 assert.equal(new Set(all).size,4);for(const html of all){assert.match(html,new RegExp(`data-potato-stage="${stage}"`));assert.match(html,/NO\.09/);assert.match(html,/data-quality-mark=/);if(stage===2)assert.match(html,/upright-sprout/);if(stage===1)assert.match(html,/green-overprint/);}
});
test('all food silhouettes use asymmetrical freehand curves rather than geometric primitives',()=>{
 assert.equal(Object.keys(FOOD_CONTOURS).length,17);
 assert.equal(new Set(Object.values(FOOD_CONTOURS)).size,17);
 for(const contour of Object.values(FOOD_CONTOURS)){assert.match(contour,/[CQ]/);assert.match(contour,/Z$/);}
 const html=render({foodNumber:16});assert.equal([...html.matchAll(/data-lotus-hole=/g)].length,9);
});
test('the requested characteristic accessories are actually rendered, not configuration-only labels',()=>{
 const features:{number:number;token:string}[]=[{number:1,token:'gold-fork'},{number:2,token:'monocle'},{number:3,token:'crocodile-tear'},{number:4,token:'anger-steam'},{number:5,token:'two-leaves'},{number:6,token:'reading-glasses'},{number:7,token:'food-egg-crack'},{number:8,token:'dead-fish-eye'},{number:10,token:'raised-claws'},{number:11,token:'bitter-ridges'},{number:12,token:'folded-arms'},{number:13,token:'durian-spikes'},{number:14,token:'tofu-devil-grin'},{number:15,token:'blue-veins'},{number:16,token:'nine-holes'},{number:17,token:'lemon-pores'}];
 for(const item of features)assert.ok(render({foodNumber:item.number,mood:item.number===7?'panic':item.number===14?'smug':'idle'}).includes(item.token),`${item.number} ${item.token}`);
});
test('public mood mapping has explicit-preview, eliminated, peril, win and idle precedence',()=>{
 assert.equal(resolveFoodMood({}), 'idle');assert.equal(resolveFoodMood({panic:65}), 'idle');assert.equal(resolveFoodMood({panic:66}), 'panic');assert.equal(resolveFoodMood({panic:NaN}), 'idle');assert.equal(resolveFoodMood({chips:1}), 'panic');assert.equal(resolveFoodMood({chips:NaN}), 'idle');assert.equal(resolveFoodMood({isNominated:true,won:true}), 'panic');assert.equal(resolveFoodMood({eliminated:true,panic:99}), 'eliminated');assert.equal(resolveFoodMood({won:true}), 'smug');assert.equal(resolveFoodMood({mood:'idle',eliminated:true}), 'idle');
 for(const emotion of ['sweat','tilt','hesitant','shaken'])assert.equal(resolveFoodMood({emotion}), 'panic');
 for(const emotion of ['smirk','happy','smug'])assert.equal(resolveFoodMood({emotion}), 'smug');
 assert.equal(resolveFoodMood({emotion:'calm'}), 'idle');
});
test('legacy emotion metadata remains distinct even when the canonical art mood is shared',()=>{
 const sweat=render({foodNumber:7,emotion:'sweat'}),tilt=render({foodNumber:7,emotion:'tilt'});
 assert.match(sweat,/data-emotion="sweat"/);assert.match(tilt,/data-emotion="tilt"/);assert.notEqual(sweat,tilt);
});
test('art may enter another SVG without duplicate IDs and each accessible portrait owns its own title',()=>{
 const html=renderToStaticMarkup(createElement('div',null,...FOOD_MOODS.map((mood:FoodMood)=>createElement(FoodPortrait,{key:mood,foodNumber:9,mood}))));
 const ids=[...html.matchAll(/ id="([^"]+)"/g)].map(m=>m[1]);assert.equal(new Set(ids).size,ids.length);
 const glyph=renderToStaticMarkup(createElement('svg',null,createElement(FoodGlyph,{number:9,mood:'idle',badge:false})));assert.doesNotMatch(glyph,/food-barcode| id=/);
 assert.doesNotMatch(render({foodNumber:9,decorative:true}),/aria-labelledby|<title/);
});
test('paper-puppet movement has both reduced-motion safeguards and no runtime randomness',()=>{
 const css=readFileSync('src/art/portraits.css','utf8');assert.match(css,/prefers-reduced-motion/);assert.match(css,/data-reduced-motion=true/);assert.match(css,/riso-food-breathe/);assert.match(css,/riso-food-nerves/);
 for(const file of ['src/art/foodMood.ts','src/art/foodDesigns.tsx','src/art/risoArt.tsx'])assert.doesNotMatch(readFileSync(file,'utf8'),/Math\.random|fetch\(|performance\.now|localStorage|opponent\.hand/);
});
