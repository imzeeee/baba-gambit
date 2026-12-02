import assert from 'node:assert/strict';
import test from 'node:test';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import type {StateStorage} from 'zustand/middleware';
import Rulebook from '../src/v3/intrigue/RulebookPanel';
import {RULEBOOKS,LOOPHOLE_DEFINITIONS,getRulebookDefinition} from '../src/v3/intrigue/rulebookData';
import {discoverRuleClue,emptyBookState,isLoopholeKnown,markRuleClause,pickRuleClue,readBookState} from '../src/v3/intrigue/rulebook';
import {LOOPHOLE_STORAGE_KEY,createLoopholeRecordStore,emptyLoopholeProgress,readLoopholeProgress,recordLoopholeBenefit} from '../src/v3/intrigue/records';

const memoryStorage=()=>{const values=new Map<string,string>();const storage:StateStorage={getItem:key=>values.get(key)??null,setItem:(key,value)=>{values.set(key,value);},removeItem:key=>{values.delete(key);}};return {values,storage};};
test('M3 all fourteen standard plugins have numbered full rulebooks',()=>{
  assert.equal(RULEBOOKS.length,14);assert.equal(RULEBOOKS.filter(book=>book.kind==='main').length,7);assert.equal(RULEBOOKS.filter(book=>book.kind==='death').length,7);
  assert.equal(new Set(RULEBOOKS.map(book=>book.gameId)).size,14);
  for(const book of RULEBOOKS){assert.ok(book.clauses.length>=6);assert.deepEqual(book.clauses.map(clause=>clause.id),book.clauses.map((_,i)=>`${book.gameId}:clause-${i+1}`));assert.ok(book.clauses.every(clause=>clause.text.length>=20));}
});
test('M3 exactly the PRD six games expose a blind clause, including formula instead of poker',()=>{
  const games=['blindAuction','darkHorseRace','minorityGame','commonsPlunder','silentContact','formulaRush'];
  assert.deepEqual(LOOPHOLE_DEFINITIONS.map(loophole=>loophole.gameId).sort(),games.sort());
  assert.equal(RULEBOOKS.flatMap(book=>book.clauses).filter(clause=>clause.isLoopholeClause).length,6);
  assert.ok(getRulebookDefinition('indianPoker')!.clauses.every(clause=>!clause.isLoopholeClause));
});
for(const definition of LOOPHOLE_DEFINITIONS)test(`M3 ${definition.gameId} exact blind clause marks and unlocks its own hint only`,()=>{
  const state=emptyBookState(),before=JSON.stringify(state),marked=markRuleClause(state,definition.gameId,definition.clauseId);
  assert.equal(JSON.stringify(state),before);assert.equal(marked.hit,true);assert.equal(marked.changed,true);
  assert.deepEqual(marked.state.clues,[definition.gameId]);assert.deepEqual(marked.state.marks,[definition.clauseId]);assert.ok(isLoopholeKnown(marked.state,definition.gameId));assert.match(marked.message,/潜在规则盲区/);
  const again=markRuleClause(marked.state,definition.gameId,definition.clauseId);assert.equal(again.changed,false);assert.deepEqual(again.state,marked.state);
});
test('M3 ordinary clause marking creates no secret clue or permanent success',()=>{
  const result=markRuleClause(emptyBookState(),'liarsDice','liarsDice:clause-1');
  assert.equal(result.hit,false);assert.equal(result.changed,true);assert.deepEqual(result.state.clues,[]);assert.match(result.message,/字面严密/);assert.equal(isLoopholeKnown(result.state,'liarsDice'),false);
});
test('M3 foreign or fabricated clause cannot be marked for the current game',()=>{
  for(const clause of ['blindAuction:clause-3','secret-events','minorityGame:clause-999']){const result=markRuleClause(undefined,'minorityGame',clause);assert.equal(result.hit,false);assert.equal(result.changed,false);assert.deepEqual(result.state,emptyBookState());}
});
test('M3 old run saves receive independent empty book fields and invalid IDs are stripped',()=>{
  assert.deepEqual(readBookState(undefined),emptyBookState());assert.deepEqual(readBookState(null),emptyBookState());
  const raw={marks:['blindAuction:clause-3','blindAuction:clause-3','hidden-password'],clues:['formulaRush','formulaRush','indianPoker'],secretCards:[9]};
  assert.deepEqual(readBookState(raw),{version:1,marks:['blindAuction:clause-3'],clues:['formulaRush']});
  const clean=readBookState(raw);clean.clues.push('silentContact');assert.equal(raw.clues.length,3);
});
test('M3 room and isolation notes use a deterministic independent clue stream',()=>{
  const input={seed:9938,day:2,source:'room' as const,roomId:'data-wall'},a=pickRuleClue(input,undefined),b=pickRuleClue(input,undefined);
  assert.ok(a);assert.deepEqual(a,b);assert.equal(pickRuleClue(input,a.state),null);assert.equal(input.seed,9938);
  const night=pickRuleClue({...input,source:'night'},undefined);assert.ok(night);assert.match(night.text,/残缺笔记/);assert.ok(isLoopholeKnown(night.state,night.gameId));
});
test('M3 discovery accepts only six known loopholes and never marks arbitrary clauses',()=>{
  assert.deepEqual(discoverRuleClue(undefined,'liarsDice'),emptyBookState());
  const state=discoverRuleClue(undefined,'darkHorseRace');assert.deepEqual(state.marks,[]);assert.deepEqual(state.clues,['darkHorseRace']);assert.deepEqual(discoverRuleClue(state,'darkHorseRace'),state);
});
test('M3 every rulebook has a constant visible entry without reading hidden runtime',()=>{
  for(const book of RULEBOOKS){const markup=renderToStaticMarkup(createElement(Rulebook,{gameId:book.gameId}));assert.match(markup,/本局规则书/);assert.match(markup,/aria-haspopup="dialog"/);assert.ok(!markup.includes('role="dialog"'));}
});
test('M3 printed tie, privacy and resource boundaries match existing game mechanics',()=>{
  const printed=(gameId:string)=>getRulebookDefinition(gameId)!.clauses.map(clause=>clause.text).join('\n');
  assert.match(printed('commonsPlunder'),/达到或超过2人/);assert.match(printed('minorityGame'),/完全没有真实成员/);assert.match(printed('indianPoker'),/10号牌.*最多3筹码/);
  assert.match(printed('liarsDice'),/1点不万能/);assert.match(printed('nineGridFlip'),/严格大于/);assert.match(printed('limitedRps'),/退还各自下注/);
  assert.match(printed('dualCipher'),/后手保留.*平等追平/);assert.match(printed('twelveShogi'),/对方下一手无法立即吃将/);assert.match(printed('formulaRush'),/三轮蛇形轮抽/);assert.match(printed('formulaRush'),/每次取1张且立即移出可选池/);assert.match(printed('formulaRush'),/底牌及封存算式在本轮结算前不向他人开放/);assert.doesNotMatch(printed('formulaRush'),/默认全支付暗标/);
});
test('M3 reading rules and finding a clue do not prematurely light a permanent exploit record',()=>{
  const result=markRuleClause(undefined,'blindAuction','blindAuction:clause-3');assert.ok(result.hit);
  assert.deepEqual(recordLoopholeBenefit(undefined,'blindAuction',{matchId:'m',day:1,benefit:0}),emptyLoopholeProgress());
  for(const benefit of [-1,NaN,Infinity])assert.deepEqual(recordLoopholeBenefit(undefined,'blindAuction',{matchId:'m',day:1,benefit}),emptyLoopholeProgress());
});
test('M3 successful loophole benefit has an immutable idempotent permanent receipt',()=>{
  const state=emptyLoopholeProgress(),evidence={matchId:'real-match-2',day:3,benefit:4};
  const next=recordLoopholeBenefit(state,'commonsPlunder',evidence);assert.deepEqual(state,emptyLoopholeProgress());assert.equal(next.entries.commonsPlunder?.firstDay,3);assert.equal(next.entries.commonsPlunder?.successes,1);
  assert.deepEqual(recordLoopholeBenefit(next,'commonsPlunder',evidence),next);
  const later=recordLoopholeBenefit(next,'commonsPlunder',{matchId:'another-match',day:5,benefit:1});assert.equal(later.entries.commonsPlunder?.firstDay,3);assert.equal(later.entries.commonsPlunder?.benefit,5);assert.equal(later.entries.commonsPlunder?.successes,2);
});
test('M3 maximum-length valid match receipts remain idempotent after serialization',()=>{
  const evidence={matchId:'m'.repeat(400),day:1,benefit:1},first=recordLoopholeBenefit(undefined,'commonsPlunder',evidence),restored=readLoopholeProgress(JSON.parse(JSON.stringify(first)));
  assert.deepEqual(recordLoopholeBenefit(restored,'commonsPlunder',evidence),restored);assert.equal(restored.entries.commonsPlunder?.successes,1);
});
test('M3 fabricated game and malformed benefit evidence cannot unlock collection entries',()=>{
  assert.deepEqual(recordLoopholeBenefit(undefined,'indianPoker',{matchId:'m',day:1,benefit:2}),emptyLoopholeProgress());
  for(const evidence of [{matchId:'',day:1,benefit:2},{matchId:'m',day:0,benefit:2},{matchId:'m',day:1.5,benefit:2}])assert.deepEqual(recordLoopholeBenefit(undefined,'blindAuction',evidence),emptyLoopholeProgress());
});
test('M3 blindspot progress survives localStorage reload without altering other namespaces',()=>{
  const {storage,values}=memoryStorage();values.set('black-box-protocol-meta-v1','old-key-and-archives');values.set('black-box-protocol-settings-v1','muted');
  const store=createLoopholeRecordStore({storage});store.getState().unlock('formulaRush',{matchId:'season-4:match-1',day:4,benefit:2});
  assert.ok(values.has(LOOPHOLE_STORAGE_KEY));const restored=createLoopholeRecordStore({storage});assert.equal(restored.getState().entries.formulaRush?.successes,1);
  restored.getState().unlock('formulaRush',{matchId:'season-4:match-1',day:4,benefit:2});assert.equal(restored.getState().entries.formulaRush?.successes,1);
  assert.equal(values.get('black-box-protocol-meta-v1'),'old-key-and-archives');assert.equal(values.get('black-box-protocol-settings-v1'),'muted');
});
test('M3 reset only clears the owned blindspot namespace',()=>{
  const {storage,values}=memoryStorage();values.set('unrelated-app','keep');const store=createLoopholeRecordStore({storage});store.getState().unlock('silentContact',{matchId:'s',day:1,benefit:1});store.getState().resetAllProgress();assert.equal(values.has(LOOPHOLE_STORAGE_KEY),false);assert.equal(values.get('unrelated-app'),'keep');assert.deepEqual(store.getState().entries,{});
});
test('M3 corrupt and unavailable blindspot storage degrade independently',()=>{
  const {storage,values}=memoryStorage();values.set(LOOPHOLE_STORAGE_KEY,'{broken');const corrupt=createLoopholeRecordStore({storage});assert.ok(corrupt.getState().notice);assert.deepEqual(corrupt.getState().entries,{});
  const unavailable=createLoopholeRecordStore({storage:{getItem:()=>{throw new Error('blocked');},setItem:()=>{throw new Error('blocked');},removeItem:()=>{throw new Error('blocked');}}});
  unavailable.getState().unlock('minorityGame',{matchId:'session',day:1,benefit:1});assert.equal(unavailable.getState().entries.minorityGame?.successes,1);assert.ok(unavailable.getState().notice);
});
test('M3 old or malformed record fields recover without copying foreign hidden fields',()=>{
  assert.deepEqual(readLoopholeProgress(undefined),emptyLoopholeProgress());
  const clean=readLoopholeProgress({entries:{blindAuction:{gameId:'blindAuction',firstDay:1,firstMatchId:'m',benefit:2,successes:1,hiddenDice:[6]},indianPoker:{gameId:'indianPoker',firstDay:1,firstMatchId:'m',benefit:2,successes:1}},processedIds:['blindAuction:m','hidden-password','blindAuction:m'],hiddenCards:[8]});
  assert.deepEqual(Object.keys(clean.entries),['blindAuction']);assert.deepEqual(clean.processedIds,['blindAuction:m']);assert.ok(!JSON.stringify(clean).includes('hidden'));
});
