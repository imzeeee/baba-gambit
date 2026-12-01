import test from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import MainlineScene from '../src/v33/MainlineScene';
import {MAINLINE_DEFINITIONS,MAINLINE_ART_PATHS} from '../src/v33/mainlineData';
import type {MainlineRecord} from '../src/v33/mainline';

function record(index=0,line=0):MainlineRecord {
  const definition=MAINLINE_DEFINITIONS[index]!;
  return {id:`scene:mainline:${definition.id}`,nodeId:definition.id,day:definition.day,title:definition.title,location:definition.location,artId:definition.artId,lines:definition.lines.map(entry=>({...entry})),line};
}

test('all authored daily scenes render one panel, current line, skip and explicit continuation without side effects',()=>{
  let calls=0;
  for(let index=0;index<MAINLINE_DEFINITIONS.length;index++){
    const value=record(index),markup=renderToStaticMarkup(createElement(MainlineScene,{record:value,onNext:()=>calls++,onSkip:()=>calls++}));
    assert.ok(markup.includes(`data-mainline-id="${value.nodeId}"`));assert.ok(markup.includes(`data-mainline-day="${value.day}"`));
    assert.ok(markup.includes('role="dialog"'));assert.ok(markup.includes('aria-modal="true"'));assert.ok(markup.includes('data-mainline-next="true"'));assert.ok(markup.includes('data-mainline-skip="true"'));
    assert.ok(markup.includes(value.title));assert.ok(markup.includes(value.location));assert.ok(markup.includes(value.lines[0]!.text));
    assert.equal(markup.includes(value.lines[1]!.text),false);assert.equal((markup.match(/<article/g)??[]).length,1);
  }
  assert.equal(calls,0);
});

test('the final short line offers return to settlement and preserves record presentation',()=>{
  const value=record(0,3),before=JSON.stringify(value),markup=renderToStaticMarkup(createElement(MainlineScene,{record:value,onNext:()=>{},onSkip:()=>{}}));
  assert.ok(markup.includes('继续清算'));assert.ok(markup.includes(value.lines[3]!.text));assert.equal(markup.includes(value.lines[0]!.text),false);assert.equal(JSON.stringify(value),before);
});

test('mainline presentation renders the shared pixel drawing without requiring external art',()=>{
  assert.deepEqual(MAINLINE_ART_PATHS,{});
  const markup=renderToStaticMarkup(createElement(MainlineScene,{record:record(),onNext:()=>{},onSkip:()=>{},reducedMotion:true}));
  assert.ok(markup.includes('<svg'));assert.ok(markup.includes('data-reduced-motion="true"'));assert.equal(markup.includes('<img'),false);
  MAINLINE_ART_PATHS.coin='./art/coin-evidence.png';
  try{const custom=renderToStaticMarkup(createElement(MainlineScene,{record:record(),onNext:()=>{},onSkip:()=>{}}));assert.ok(custom.includes('src="./art/coin-evidence.png"'));}
  finally{delete MAINLINE_ART_PATHS.coin;}
});
