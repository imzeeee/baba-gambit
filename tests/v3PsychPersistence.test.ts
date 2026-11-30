import assert from 'node:assert/strict';
import test from 'node:test';
import {createV2SeasonPlayers} from '../src/data/npcs';
import {createSeededRng} from '../src/utils/rng';
import {createPsyche} from '../src/v3/psychology/engine';
import {archiveMindReceipt,readMindReceipts,readPsycheRoster} from '../src/v3/psychology/persistence';
import {createInsightRuntime,type InsightRuntime,type MindClue} from '../src/v3/psychology/mindReading';
import type {PluginRuntimeSnapshot} from '../src/v2/pluginTypes';

const players=()=>createV2SeasonPlayers(8,createSeededRng(994));
const clue=(id='one',actorId='lin-mo',kind:MindClue['kind']='INSIGHT'):MindClue=>({id,actorId,actorName:'林晚',round:1,day:1,gameId:'indianPoker',kind,intensity:'uneasy',estimatedBpm:120,physicalTell:'吞咽增多，呼吸较浅。',behavioralHint:'承压后的停顿变多，不能据此确定出牌。'});
const runtime=(matchId='run-1',reading:InsightRuntime={...createInsightRuntime(matchId),insightRemaining:1,actionIds:['spent'],clues:[clue()]}):PluginRuntimeSnapshot=>({pluginId:'indianPoker',matchId,state:{cards:{human:8},hiddenDice:[6]},rngStep:33,profileDelta:{cardsPlayed:1},ui:{mindReading:reading,privatePlan:'SECRET',psycheActors:[{id:'lin-mo',psyche:{panic:70}}]}});
const reading=(r:PluginRuntimeSnapshot)=>r.ui!.mindReading as InsightRuntime;

test('v3 mind receipt archive never reads private runtime state or hidden psycheActors fields',()=>{
  const r=runtime();Object.defineProperty(r,'state',{get(){throw new Error('private state read');}});Object.defineProperty(r.ui!,'psycheActors',{get(){throw new Error('private roster read');}});
  const [saved]=archiveMindReceipt([],r,players(),'pro');assert.ok(saved);assert.equal(saved.state,null);assert.equal(saved.rngStep,0);assert.deepEqual(saved.profileDelta,{});assert.deepEqual(Object.keys(saved.ui!).sort(),['mindReading','psychologyVersion']);assert.ok(!JSON.stringify(saved).includes('SECRET'));
});
test('v3 optional mind receipt histories missing in old saves safely default to empty',()=>{
  for(const value of [undefined,null,{},'bad'])assert.deepEqual(readMindReceipts(value),[]);assert.deepEqual(archiveMindReceipt(undefined,null,players(),'pro'),[]);
});
test('v3 mind receipt projection filters clues to known NPC actors and retains spent point counts',()=>{
  const r=runtime('one',{...createInsightRuntime('one'),insightRemaining:0,probeRemaining:1,actionIds:['a','b'],clues:[clue('known'),clue('unknown','stranger'),clue('human','human')]}),[saved]=archiveMindReceipt([],r,players(),'pro');
  assert.deepEqual(reading(saved!).clues.map(c=>c.actorId),['lin-mo']);assert.equal(reading(saved!).insightRemaining,0);assert.equal(reading(saved!).probeRemaining,1);
});
test('v3 receipt reader strips raw state and extra hidden fields instead of spreading saved objects',()=>{
  const r=runtime(),c={...clue(),hiddenCard:9};r.ui!.mindReading={...createInsightRuntime('run-1'),clues:[c],secretPassword:'1234'};
  const [clean]=readMindReceipts([r]);assert.deepEqual(Object.keys(clean!).sort(),['matchId','pluginId','profileDelta','rngStep','state','ui']);assert.ok(!JSON.stringify(clean).includes('hiddenCard'));assert.ok(!JSON.stringify(clean).includes('secretPassword'));assert.equal(clean!.state,null);
});
test('v3 stale duplicate mind receipts never refund resources or erase already acquired clues',()=>{
  const spent=runtime('same',{...createInsightRuntime('same'),insightRemaining:0,probeRemaining:0,actionIds:['spent'],clues:[clue('observed')]}),stale=runtime('same',createInsightRuntime('same'));
  const restored=readMindReceipts([spent,stale]);assert.equal(restored.length,1);assert.equal(reading(restored[0]!).insightRemaining,0);assert.equal(reading(restored[0]!).probeRemaining,0);assert.equal(reading(restored[0]!).clues.length,1);assert.deepEqual(reading(restored[0]!).actionIds,['spent']);
});
test('v3 receipt filter rejects other matches, mismatched inner ids, unregistered games and invalid versions',()=>{
  const valid=runtime('allowed'),mismatch=runtime('outer',createInsightRuntime('inner')),future={...runtime('future'),pluginId:'not-a-game'},bad=runtime('bad',{...createInsightRuntime('bad'),version:2 as 1});
  const result=readMindReceipts([valid,runtime('other'),mismatch,future,bad],new Set(['allowed']));assert.deepEqual(result.map(r=>r.matchId),['allowed']);assert.deepEqual(readMindReceipts([mismatch,future,bad]),[]);
});
test('v3 malformed optional receipts are isolated without dropping neighboring valid receipt or mutating input',()=>{
  const broken={...runtime('throw'),ui:{}};Object.defineProperty(broken.ui,'mindReading',{get(){throw new Error('bad optional data');}});const cycle:unknown[]=[];cycle.push(cycle);const r=runtime('valid'),before=JSON.stringify(r),result=readMindReceipts([null,{},broken,cycle,r]);
  assert.equal(result.length,1);assert.equal(result[0]!.matchId,'valid');assert.equal(JSON.stringify(r),before);
});
test('v3 historical receipt archive remains bounded to the most recent 128 distinct matches',()=>{
  const result=readMindReceipts(Array.from({length:140},(_,i)=>runtime(`run-${i}`)));assert.equal(result.length,128);assert.equal(result[0]!.matchId,'run-12');assert.equal(result.at(-1)!.matchId,'run-139');
});
test('v3 clues with mismatched game context are omitted without refunding the saved balance',()=>{
  const r=runtime('game',{...createInsightRuntime('game'),insightRemaining:0,clues:[{...clue(),gameId:'liarsDice'}]}),[saved]=archiveMindReceipt([],r,players(),'pro');assert.deepEqual(reading(saved!).clues,[]);assert.equal(reading(saved!).insightRemaining,0);
});
test('v3 psychology roster restores known identities with allowlisted defaults and rejects unknown actors',()=>{
  const all=players(),saved={...createPsyche(all[1]!),panic:89,unknownSecret:'SECRET'},roster=readPsycheRoster({'lin-mo':saved,stranger:{panic:100}},all);
  assert.equal(Object.keys(roster).length,8);assert.equal(roster['lin-mo']!.panic,89);assert.ok(!('stranger' in roster));assert.ok(!JSON.stringify(roster).includes('SECRET'));assert.equal(roster['gu-an']!.trust,50);
});
test('v3 psychology roster supports checkpoint arrays, JSON round trips and isolated corrupted actor data',()=>{
  const all=players(),a={...createPsyche(all[1]!),panic:77},restored=readPsycheRoster(JSON.parse(JSON.stringify([{id:'lin-mo',psyche:a}])),all);assert.equal(restored['lin-mo']!.panic,77);
  const bad:Record<string,unknown>={};Object.defineProperty(bad,'lin-mo',{get(){throw new Error('bad cognition');}});bad['gu-an']={...createPsyche(all.at(-1)!),panic:68};const partial=readPsycheRoster(bad,all);assert.equal(partial['lin-mo']!.panic,createPsyche(all[1]!).panic);assert.equal(partial['gu-an']!.panic,68);assert.deepEqual(readPsycheRoster(undefined,all),Object.fromEntries(all.map(p=>[p.id,createPsyche(p)])));
});
