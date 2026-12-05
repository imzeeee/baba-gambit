import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import FoodPortrait from '../src/story/FoodPortrait';
import QualityBadge,{QualityPotatoPortrait} from '../src/story/QualityBadge';
import {BACKGROUND_IDS} from '../src/v32/backgrounds';

const marks=['mud','price','bruise'];
for(const [index,backgroundId] of BACKGROUND_IDS.entries())test(`${backgroundId} has an original native origin mark on a stage-zero NO.09 potato`,()=>{
  const portrait=renderToStaticMarkup(createElement(QualityPotatoPortrait,{backgroundId}));
  const original=renderToStaticMarkup(createElement(FoodPortrait,{foodNumber:9,stage:0}));
  const baseGlyph=original.slice(original.indexOf('<g class="food-glyph'),original.lastIndexOf('</svg>'));
  assert.ok(portrait.includes(baseGlyph),'the original stage-zero glyph and barcode remain intact');
  assert.match(portrait,/data-potato-stage="0"/);
  assert.match(portrait,/NO\.09/);
  assert.match(portrait,new RegExp(`data-quality-mark="${marks[index]}"`));
  assert.doesNotMatch(portrait,/potato-stage-[12]|<image|<img|https?:|data:image/);
  assert.match(portrait,/<title[^>]*>NO\.09 · .+ · 入库原始品相<\/title>/);
});

test('origin badges are independent SVG stamps and never imply a story stage',()=>{
  const badges=BACKGROUND_IDS.map(backgroundId=>renderToStaticMarkup(createElement(QualityBadge,{backgroundId,compact:true})));
  assert.equal(new Set(badges).size,3);
  for(const [index,badge] of badges.entries()){
    assert.match(badge,/viewBox="0 0 48 48"/);
    assert.match(badge,/width="22" height="22"/);
    assert.match(badge,new RegExp(`data-quality-badge="${marks[index]}"`));
    assert.doesNotMatch(badge,/data-potato-stage|food-glyph|<image|<img|https?:|data:image/);
  }
  assert.equal(renderToStaticMarkup(createElement(QualityBadge,{backgroundId:undefined})), '');
});

test('multiple choice portraits and badges have unique accessible titles with a decorative opt-out',()=>{
  const markup=renderToStaticMarkup(createElement('div',null,...BACKGROUND_IDS.flatMap(backgroundId=>[
    createElement(QualityPotatoPortrait,{key:`portrait-${backgroundId}`,backgroundId}),
    createElement(QualityBadge,{key:`badge-${backgroundId}`,backgroundId}),
  ])));
  const ids=[...markup.matchAll(/ id="([^"]+)"/g)].map(match=>match[1]);
  assert.equal(ids.length,6);
  assert.equal(new Set(ids).size,6);
  for(const reference of markup.matchAll(/aria-labelledby="([^"]+)"/g))assert.ok(ids.includes(reference[1]));
  for(const component of [
    createElement(QualityBadge,{backgroundId:'forensic_auditor',decorative:true}),
    createElement(QualityPotatoPortrait,{backgroundId:'forensic_auditor',decorative:true}),
  ]){
    const decorative=renderToStaticMarkup(component);
    assert.match(decorative,/aria-hidden="true"/);
    assert.doesNotMatch(decorative,/<title|aria-labelledby/);
  }
});

test('origin choices leave all three existing story-driven potato stages distinct',()=>{
  const stages=([0,1,2] as const).map(stage=>renderToStaticMarkup(createElement(FoodPortrait,{foodNumber:9,stage})));
  assert.equal(new Set(stages).size,3);
  for(const [stage,markup] of stages.entries()){
    assert.match(markup,new RegExp(`data-potato-stage="${stage}"`));
    assert.doesNotMatch(markup,/data-quality-mark|data-quality-badge/);
  }
});
