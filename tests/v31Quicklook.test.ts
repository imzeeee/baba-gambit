import test from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {QUICK_LOOK_CARDS,getQuickLookCard,quickLookCopyLength} from '../src/v31/quicklookData';
import {QUICK_LOOK_STORAGE_KEY,createQuickLookStore,emptyQuickLookPreferences,readQuickLookPreferences,shouldShowQuickLook,acknowledgeQuickLook,quickLookScope,type QuickLookStorage} from '../src/v31/quicklook';
import QuickLook from '../src/v31/QuickLookPanel';

const ids=['blindAuction','minorityGame','commonsPlunder','goldenMean','darkHorseRace','silentContact','formulaRush','blackAndWhite','indianPoker','dualCipher','limitedRps','liarsDice','twelveShogi','nineGridFlip'];
function memory(){const values=new Map<string,string>();const storage:QuickLookStorage={getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)};return {values,storage};}
test('quicklook contains the complete unchanged seven main and seven death game roster',()=>{
  assert.deepEqual(QUICK_LOOK_CARDS.map(card=>card.gameId),ids);assert.equal(new Set(ids).size,14);assert.equal(QUICK_LOOK_CARDS.filter(card=>card.kind==='main').length,7);assert.equal(QUICK_LOOK_CARDS.filter(card=>card.kind==='death').length,7);assert.equal(getQuickLookCard('unknown'),undefined);
});
for(const card of QUICK_LOOK_CARDS)test(`quicklook ${card.gameId} has a short goal, three ordered steps and a concrete diagram`,()=>{
  assert.ok(card.name.length>0&&card.goal.length>10);assert.deepEqual(card.steps.map(step=>step.icon),['①','②','③']);assert.ok(card.steps.every(step=>step.text.length>=3&&step.text.length<=18));
  assert.ok(card.example.left.length>0&&card.example.right.length>0&&card.example.outcome.length>6);const count=quickLookCopyLength(card);assert.ok(count>=60&&count<=80,`${card.gameId} explanation has ${count} characters`);
  const markup=renderToStaticMarkup(createElement(QuickLook,{gameId:card.gameId,matchId:'quick-look-test',open:true,onClose:()=>undefined,preferences:createQuickLookStore({storage:null})}));
  assert.equal((markup.match(/<section class="quick-look-/g)??[]).length,3);assert.ok(markup.includes('我懂了'));assert.ok(markup.includes('10秒速览'));assert.ok(markup.includes('role="dialog"'));assert.ok(markup.includes('本局不再自动弹出'));
  const body=markup.slice(markup.indexOf('<div class="quick-look-cards"'),markup.indexOf('<div class="quick-look-preferences"')).replace(/<[^>]+>/g,'');assert.equal(Array.from(body).length,count);
});
test('quicklook examples preserve key v3.0 boundary rules rather than promising automatic wins',()=>{
  assert.match(getQuickLookCard('indianPoker')!.example.outcome,/最多.*3筹码/);assert.equal(getQuickLookCard('indianPoker')!.example.left,'弃10');
  assert.match(getQuickLookCard('minorityGame')!.steps[2].text,/按赔率计分/);assert.match(getQuickLookCard('minorityGame')!.example.outcome,/平票.*扣2分/);
  assert.match(getQuickLookCard('liarsDice')!.steps[2].text,/1点不万能/);assert.match(getQuickLookCard('limitedRps')!.example.outcome,/弃牌也.*耗牌/);
  assert.match(getQuickLookCard('dualCipher')!.steps[2].text,/后手可追平/);assert.match(getQuickLookCard('nineGridFlip')!.example.outcome,/数值相同不翻/);
});
test('first encounter opens once per game and run after acknowledgement',()=>{
  const store=createQuickLookStore({storage:null});assert.equal(store.shouldAutoOpen('blindAuction','season-a-main-1'),true);store.acknowledge('blindAuction','season-a-main-1');
  assert.equal(store.shouldAutoOpen('blindAuction','season-a-main-4'),false);assert.equal(store.shouldAutoOpen('minorityGame','season-a-main-2'),true);assert.equal(store.shouldAutoOpen('blindAuction','season-b-main-1'),true);
});
test('run scope handles ordinary seasons, death matches and endless layers without sharing unrelated runs',()=>{
  assert.equal(quickLookScope('season-a-main-2'),'season-a');assert.equal(quickLookScope('season-a-duel-3'),'season-a');assert.equal(quickLookScope('endless-91-round-12'),'endless-91');assert.equal(quickLookScope('practice-567-1234'),'practice-567-1234');assert.equal(quickLookScope('opaque-match','explicit-scope'),'explicit-scope');
});
test('run suppression prevents other games in that run and survives factory recreation',()=>{
  const m=memory(),store=createQuickLookStore({storage:m.storage});store.acknowledge('blindAuction','run-one-main-1',{suppressRun:true});const restored=createQuickLookStore({storage:m.storage});
  assert.equal(restored.shouldAutoOpen('minorityGame','run-one-main-2'),false);assert.equal(restored.shouldAutoOpen('blackAndWhite','run-one-duel-1'),false);assert.equal(restored.shouldAutoOpen('minorityGame','run-two-main-2'),true);
});
test('global preference persists across new games and can be re-enabled from a manually opened card',()=>{
  const m=memory(),store=createQuickLookStore({storage:m.storage});store.acknowledge('blindAuction','run-one-main-1',{suppressGlobal:true});const restored=createQuickLookStore({storage:m.storage});
  assert.equal(restored.shouldAutoOpen('liarsDice','run-two-duel-1'),false);restored.acknowledge('liarsDice','run-two-duel-1',{suppressGlobal:false});assert.equal(restored.shouldAutoOpen('goldenMean','run-three-main-1'),true);assert.equal(restored.shouldAutoOpen('liarsDice','run-two-duel-2'),false);
});
test('manual card remains available while all automatic guidance is suppressed',()=>{
  const store=createQuickLookStore({storage:null});store.acknowledge('blackAndWhite','run-a-duel-1',{suppressGlobal:true,suppressRun:true});
  const markup=renderToStaticMarkup(createElement(QuickLook,{gameId:'goldenMean',matchId:'run-b-main-1',open:true,onClose:()=>undefined,preferences:store}));assert.ok(markup.includes('黄金均数'));assert.ok(markup.includes('checked=""'));assert.equal(store.shouldAutoOpen('goldenMean','run-b-main-1'),false);
});
test('closing or opening the card does not pre-acknowledge during rendering',()=>{
  const store=createQuickLookStore({storage:null});assert.equal(renderToStaticMarkup(createElement(QuickLook,{gameId:'blackAndWhite',matchId:'fresh',open:false,onClose:()=>undefined,preferences:store})),'' );
  renderToStaticMarkup(createElement(QuickLook,{gameId:'blackAndWhite',matchId:'fresh',open:true,onClose:()=>undefined,preferences:store}));assert.equal(store.shouldAutoOpen('blackAndWhite','fresh'),true);
});
test('missing, malformed and unsupported old preference values safely use defaults',()=>{
  assert.deepEqual(readQuickLookPreferences(undefined),emptyQuickLookPreferences());assert.deepEqual(readQuickLookPreferences({seen:'bad',suppressedRuns:[0],suppressGlobal:'yes'}),emptyQuickLookPreferences());
  for(const raw of ['{bad','null',JSON.stringify({version:999,state:{suppressGlobal:true}})]){const m=memory();m.values.set(QUICK_LOOK_STORAGE_KEY,raw);assert.equal(createQuickLookStore({storage:m.storage}).shouldAutoOpen('blindAuction','old-save-main-1'),true);}
});
test('preference sanitization whitelists game IDs and strips malformed or duplicate receipts',()=>{
  assert.deepEqual(readQuickLookPreferences({seen:['run\u0000blindAuction','run\u0000blindAuction','run\u0000secretGame','run\u0000blindAuction\u0000hidden'],suppressedRuns:['run','run',null,'bad\u0000id'],cards:[8],suppressGlobal:true}),{version:1,suppressGlobal:true,seen:['run\u0000blindAuction'],suppressedRuns:['run']});
});
test('invalid game and run identifiers cannot record preferences or open a false card',()=>{
  const store=createQuickLookStore({storage:null}),before=store.getState();for(const [game,match] of [['unknown','run'],['blindAuction',''],['blindAuction','-main-1'],['blindAuction','bad\u0000id']]){assert.equal(store.shouldAutoOpen(game!,match!),false);assert.equal(store.acknowledge(game!,match!),false);}assert.deepEqual(store.getState(),before);
  assert.equal(shouldShowQuickLook(undefined,'unknown','run'),false);assert.equal(renderToStaticMarkup(createElement(QuickLook,{gameId:'unknown',matchId:'run',open:true,onClose:()=>undefined})),'' );
});
test('receipt writes are deterministic, idempotent and do not mutate the previous state',()=>{
  const current=emptyQuickLookPreferences(),before=JSON.stringify(current),first=acknowledgeQuickLook(current,'blindAuction','run-main-1',{suppressRun:true});assert.equal(JSON.stringify(current),before);assert.deepEqual(acknowledgeQuickLook(first,'blindAuction','run-main-1'),first);
  const snapshot=readQuickLookPreferences(first);snapshot.seen.push('foreign');assert.equal(first.seen.length,1);
});
test('storage failures preserve session preference without throwing or touching season storage',()=>{
  const keys:string[]=[],storage:QuickLookStorage={getItem:()=>{throw Error('locked');},setItem:key=>{keys.push(key);throw Error('full');},removeItem:key=>{keys.push(key);throw Error('locked');}};
  const store=createQuickLookStore({storage});assert.doesNotThrow(()=>store.acknowledge('blindAuction','run',{suppressGlobal:true}));assert.equal(store.shouldAutoOpen('liarsDice','other'),false);assert.doesNotThrow(()=>store.reset());assert.equal(store.shouldAutoOpen('liarsDice','other'),true);assert.ok(keys.every(key=>key===QUICK_LOOK_STORAGE_KEY));
});
test('reset removes only the quicklook namespace and preserves old game archives/preferences',()=>{
  const m=memory();m.values.set('black-box-protocol-meta-v1','archives');m.values.set('black-box-protocol-settings-v1','sound');const store=createQuickLookStore({storage:m.storage});store.acknowledge('blindAuction','run',{suppressGlobal:true});assert.ok(m.values.has(QUICK_LOOK_STORAGE_KEY));store.reset();assert.equal(m.values.has(QUICK_LOOK_STORAGE_KEY),false);assert.equal(m.values.get('black-box-protocol-meta-v1'),'archives');assert.equal(m.values.get('black-box-protocol-settings-v1'),'sound');
});
test('bounded preference history cannot grow with arbitrary endless layers',()=>{
  const seen=Array.from({length:2200},(_,i)=>`r${i}\u0000blindAuction`),suppressedRuns=Array.from({length:300},(_,i)=>`r${i}`),read=readQuickLookPreferences({seen,suppressedRuns});assert.equal(read.seen.length,2048);assert.equal(read.suppressedRuns.length,256);
});
