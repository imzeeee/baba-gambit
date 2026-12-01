import test from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {emptyPrologueProgress,readPrologueProgress,advancePrologue,mergePrologueProgress,prologuePage,panelsOnPage} from '../src/v32/storyState';
import {PROLOGUE_PANELS,PROLOGUE_QUOTE,EPILOGUE_PANELS,STORY_ART_PATHS,PROTAGONIST} from '../src/v32/storyData';
import {BACKGROUND_IDS} from '../src/v32/backgrounds';
import DossierFolder from '../src/v32/DossierFolder';
import PrologueBook from '../src/v32/PrologueBook';
import PanelArt from '../src/v32/PanelArt';
import EndingCG from '../src/v3/presentation/EndingCG';
import CinematicOverlay from '../src/v3/presentation/CinematicOverlay';

test('new prologue starts at the black quote and has no clock or auto advancement',()=>{
  const before=emptyPrologueProgress();assert.deepEqual(before,{version:1,stage:'quote',panel:0});assert.deepEqual(JSON.parse(JSON.stringify(before)),before);
  let calls=0;const markup=renderToStaticMarkup(createElement(PrologueBook,{eventId:'new',progress:before,onComplete:()=>calls++,onProgressChange:()=>calls++}));
  assert.ok(markup.includes(PROLOGUE_QUOTE));assert.ok(markup.includes('data-prologue-stage="quote"'));assert.equal(calls,0);assert.equal(markup.includes('v32-story-scene'),false);
});
test('quote then eight panels require explicit turns before the rule hall',()=>{
  let state=advancePrologue(emptyPrologueProgress());assert.deepEqual(state,{version:1,stage:'comic',panel:0});
  for(let panel=1;panel<=7;panel++){state=advancePrologue(state);assert.equal(state.stage,'comic');assert.equal(state.panel,panel);}
  state=advancePrologue(state);assert.deepEqual(state,{version:1,stage:'complete',panel:7});assert.deepEqual(advancePrologue(state),state);
});
test('three pages use the specified three, three and two panel composition',()=>{
  assert.deepEqual([panelsOnPage(1),panelsOnPage(2),panelsOnPage(3)],[[0,1,2],[3,4,5],[6,7]]);
  assert.deepEqual(PROLOGUE_PANELS.map(p=>p.page),[1,1,1,2,2,2,3,3]);assert.deepEqual(PROLOGUE_PANELS.map((_,n)=>prologuePage(n)),[1,1,1,2,2,2,3,3]);
});
test('skip is available before, during and after every page without rewriting gameplay data',()=>{
  for(const value of [emptyPrologueProgress(),...Array.from({length:8},(_,panel)=>({version:1,stage:'comic',panel}))]){
    const next=advancePrologue(value,'SKIP');assert.deepEqual(next,{version:1,stage:'complete',panel:7});assert.deepEqual(Object.keys(next),['version','stage','panel']);
  }
});
test('prologue progress restores malformed optional data with bounded cursors',()=>{
  for(const value of [undefined,null,[],false,{version:8,stage:'comic',panel:3},{version:1,stage:'secret',panel:4}])assert.deepEqual(readPrologueProgress(value),emptyPrologueProgress());
  assert.equal(readPrologueProgress({version:1,stage:'comic',panel:999}).panel,7);assert.equal(readPrologueProgress({version:1,stage:'comic',panel:-3}).panel,0);
  assert.equal(readPrologueProgress({version:1,stage:'comic',panel:NaN}).panel,0);assert.equal(readPrologueProgress({version:1,stage:'quote',panel:7}).panel,0);
  assert.equal(readPrologueProgress({version:1,stage:'complete',panel:0}).panel,7);
});
test('legacy completed and partial books migrate without replaying or damaging the old payload',()=>{
  const old={version:1,introStep:7,motivation:'surgery',signed:true,endings:{TRUE:2}},copy=JSON.stringify(old);
  assert.equal(readPrologueProgress(undefined,old).stage,'complete');assert.equal(JSON.stringify(old),copy);
  assert.deepEqual(readPrologueProgress(undefined,{...old,introStep:5}),{version:1,stage:'comic',panel:5});
  assert.deepEqual(readPrologueProgress(undefined,{version:1,introStep:NaN}),emptyPrologueProgress());
});
test('stale callbacks cannot rewind quoted, viewed or completed prologue progress',()=>{
  const end={version:1,stage:'complete',panel:7},mid={version:1,stage:'comic',panel:4};assert.deepEqual(mergePrologueProgress(end,mid),end);assert.deepEqual(mergePrologueProgress(mid,emptyPrologueProgress()),mid);
  assert.deepEqual(mergePrologueProgress(mid,{version:1,stage:'comic',panel:6}),{version:1,stage:'comic',panel:6});
});
test('story progress reads only authored presentation fields and no sealed data',()=>{
  const raw={version:1,stage:'comic',panel:2,get hiddenHands(){throw Error('sealed');},get rngSeed(){throw Error('RNG');}};assert.equal(readPrologueProgress(raw).panel,2);assert.equal('hiddenHands' in readPrologueProgress(raw),false);
});
test('dossier has one fixed protagonist, three experience files and explicit positive/negative/specialty columns',()=>{
  let calls=0;const markup=renderToStaticMarkup(createElement(DossierFolder,{onStart:()=>calls++,onBack:()=>calls++}));
  for(const label of ['陈砚','NO.07','¥2,400,000','正面能力','负面效果','初始专长','开始','返回'])assert.ok(markup.includes(label),label);
  for(const id of BACKGROUND_IDS)assert.ok(markup.includes(`data-background-id="${id}"`));
  assert.equal(markup.includes('manual-fingerprint'),false);assert.equal(markup.includes('manual-debt-choices'),false);assert.equal(calls,0);
});
test('dossier selects backgrounds rather than changing the protagonist or fixed case',()=>{
  for(const selectedBackground of BACKGROUND_IDS){const markup=renderToStaticMarkup(createElement(DossierFolder,{selectedBackground,onStart:()=>{}}));assert.ok(markup.includes(`data-dossier-selected="${selectedBackground}"`));assert.ok(markup.includes('核销伪造连带担保债'));assert.equal(PROTAGONIST.debt,2400000);}
});
test('authored opening preserves exact dates, amounts, identity and missing-partner clues',()=>{
  const text=JSON.stringify(PROLOGUE_PANELS);for(const value of ['11 月 14 日 22:40','灰鲸保理','四笔烂账','老周','4912','两百四十万','23:00','东区三号冷库','07 号已到齐','行。先赢出去，再算老周那笔账。'])assert.ok(text.includes(value),value);
  assert.equal(PROLOGUE_PANELS.filter(p=>p.portrait).length,2);assert.equal(PROLOGUE_PANELS.filter(p=>p.broadcast).length,1);
});
test('modern opening only reveals viewed panels and never renders retired signature controls',()=>{
  for(const panel of [0,2,3,5,6,7]){const progress=readPrologueProgress({version:1,stage:'comic',panel}),markup=renderToStaticMarkup(createElement(CinematicOverlay,{event:{id:'new',kind:'INTRO'},progress,onComplete:()=>{}}));
    assert.ok(markup.includes(`data-comic-page="${prologuePage(panel)}"`));assert.equal((markup.match(/v32-story-scene[^\"]*revealed/g)??[]).length,panelsOnPage(prologuePage(panel)).filter(n=>n<=panel).length);
    assert.equal(markup.includes('manual-fingerprint'),false);assert.equal(markup.includes('快进至末格'),false);assert.equal(markup.includes('选择参赛执念'),false);
  }
});
test('every opening and ending panel has an empty replaceable art slot and complete SVG fallback',()=>{
  const ids=new Set([...PROLOGUE_PANELS,...Object.values(EPILOGUE_PANELS).flat()].map(p=>p.id));for(const id of ids){assert.equal(STORY_ART_PATHS[id],undefined);const markup=renderToStaticMarkup(createElement(PanelArt,{id}));assert.ok(markup.includes('<svg'));assert.equal(markup.includes('<img'),false);}
});
test('modern epilogues keep the objective receipts, Zhou evidence and public balance without legacy sadness',()=>{
  for(const kind of ['NORMAL','TRUE','MIRROR_DEFEAT'] as const){const markup=renderToStaticMarkup(createElement(EndingCG,{kind,modern:true,facts:{pieces:17,survivors:2}}));assert.ok(markup.includes('存活编号 2'));assert.ok(markup.includes('持有匹斯 17'));assert.ok(markup.includes('data-modern-book="true"'));assert.equal((markup.match(/data-layer=/g)??[]).length,3);assert.ok(markup.includes('跳过'));}
  assert.ok(EPILOGUE_PANELS.NORMAL[0]!.warning!.includes('¥2,400,000 连带担保已核销'));assert.ok(EPILOGUE_PANELS.TRUE[1]!.narration!.includes('老周的失踪记录'));
});
test('modern authored copy cannot regress to retired melodramatic lines or mechanical fast-forward words',()=>{
  const text=JSON.stringify({PROLOGUE_PANELS,EPILOGUE_PANELS});for(const forbidden of ['这张纸，能换回什么','别人的签名，成了我的债','那扇门后，还有人等我开工','快进至末格','按下指纹签字','筹措至亲手术费'])assert.equal(text.includes(forbidden),false,forbidden);
});
