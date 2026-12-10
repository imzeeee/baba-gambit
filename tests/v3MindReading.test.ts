import assert from 'node:assert/strict';
import test from 'node:test';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import type {StateStorage} from 'zustand/middleware';
import {createPsyche,evolvePsyche,recordTellObservation} from '../src/v3/psychology/engine';
import {createInsightRuntime,readInsightRuntime,performMindAction,physicalCue,type MindActor,type MindAction} from '../src/v3/psychology/mindReading';
import {createObservationStore,visibleHabitNotebook,restoreObservationProgress,OBSERVATION_STORAGE_KEY} from '../src/v3/psychology/mindNotes';
import {MindReadingProvider} from '../src/v3/psychology/context';
import MindReadingPanel from '../src/v3/psychology/MindReadingPanel';
import PixelAvatar from '../src/components/pixel/PixelAvatar';
import {playHeartbeatCue,setSoundEnabled,unlockAudio} from '../src/utils/sfx';

function actor(id='lu-xiao'):MindActor {const a={id,name:id==='lu-xiao'?'老K':'周明远',avatarSeed:`v3-${id}`,personality:{logic:.5,risk:.85,loyalty:.5,vengeance:.6}};return {...a,psyche:createPsyche(a)};}
const action=(kind:'INSIGHT'|'PROBE'='INSIGHT',round=1,token=`${kind}:${round}`):MindAction=>({kind,round,token,actorId:'lu-xiao',day:2,gameId:'indianPoker',gameName:'印第安扑克',seed:738,betweenRounds:true,probeType:'question_hand'});
class MemoryStorage implements StateStorage {values=new Map<string,string>();getItem(k:string){return this.values.get(k)??null;}setItem(k:string,v:string){this.values.set(k,v);}removeItem(k:string){this.values.delete(k);}}

test('mind reading grants independent per-match insight allowances by difficulty',()=>{
  assert.equal(createInsightRuntime('match','rookie').insightRemaining,3);
  for(const d of ['pro','god'] as const)assert.equal(createInsightRuntime('match',d).insightRemaining,2);
  assert.equal(createInsightRuntime('match').probeRemaining,2);assert.equal(createInsightRuntime('match').clues.length,0);
});
test('old or foreign match checkpoints safely start an independent allowance',()=>{
  for(const value of [undefined,null,{},[],{version:1,matchId:'another',insightRemaining:0}])assert.deepEqual(readInsightRuntime(value,'match','rookie'),createInsightRuntime('match','rookie'));
});
test('insight receipts prevent reset refunds and discard unrelated hidden checkpoint fields',()=>{
  const used=performMindAction(createInsightRuntime('match'),action(),actor())!.runtime;
  const restored=readInsightRuntime({...used,insightRemaining:3,hiddenDice:[6,6],panic:99},'match','pro');
  assert.equal(restored.insightRemaining,1);assert.equal(restored.clues.length,1);assert.ok(!JSON.stringify(restored).includes('hiddenDice'));assert.ok(!('panic'in restored));
});
test('active insight spends exactly one point, no psyche or pieces, and duplicate tokens never charge again',()=>{
  const a=actor(),before=JSON.stringify(a),initial=createInsightRuntime('match'),next=performMindAction(initial,action(),a)!;
  assert.equal(initial.insightRemaining,2);assert.equal(next.runtime.insightRemaining,1);assert.equal(next.psyche,undefined);assert.equal(JSON.stringify(a),before);
  assert.equal(performMindAction(next.runtime,action(),a),null);
  assert.equal(performMindAction(next.runtime,action('INSIGHT',1,'different-click'),a),null);
});
test('exhausted insights cannot overspend even when new rounds use fresh tokens',()=>{
  let r=createInsightRuntime('match');for(let round=1;round<=2;round++)r=performMindAction(r,action('INSIGHT',round),actor())!.runtime;
  assert.equal(r.insightRemaining,0);assert.equal(performMindAction(r,action('INSIGHT',3),actor()),null);assert.equal(r.probeRemaining,2);
});
test('insight clue boundary never reads or serializes hidden cards, dice, passwords or infection',()=>{
  const a=actor();for(const field of ['cards','ownHiddenCard','dice','secret','infected','hiddenEvents'])Object.defineProperty(a,field,{enumerable:true,get(){throw new Error(`forbidden ${field}`);}});
  const result=performMindAction(createInsightRuntime('fair'),action(),a,{bluff:true,concealing:true})!;
  const clue=result.runtime.clues[0]!;assert.equal(clue.kind,'INSIGHT');assert.ok(clue.estimatedBpm>=55&&clue.estimatedBpm<=160);
  assert.match(clue.behavioralHint,/可能|不代表/);
  for(const key of ['panic','greed','trust','grudge','cards','dice','secret','infected','bluff','concealing'])assert.equal(key in clue,false,key);
});
test('physical cues are ambiguous bands and do not expose exact psych values or intentions',()=>{
  const a=actor();a.psyche!.panic=91;const high=physicalCue(a);assert.deepEqual(high,{intensity:'critical',glance:false,sweat:true,tremble:true});
  a.psyche!.panic=24;const liar=physicalCue(a,{bluff:true}),concealing=physicalCue(a,{concealing:true});assert.deepEqual(liar,concealing);assert.equal(liar.intensity,'uneasy');assert.equal(physicalCue(a).intensity,'calm');
});
test('verbal probes are allowed only in safe round gaps and cannot consume insight points',()=>{
  const r=createInsightRuntime('probe'),a=actor();assert.equal(performMindAction(r,{...action('PROBE'),betweenRounds:false},a),null);
  assert.equal(performMindAction(r,{...action('PROBE'),probeType:'peek_cards' as never},a),null);
  const next=performMindAction(r,action('PROBE'),a)!;assert.equal(next.runtime.insightRemaining,2);assert.equal(next.runtime.probeRemaining,1);assert.ok(next.psyche);
});
test('provocation changes panic/grudge, writes exact event memory and preserves deterministic dialogue',()=>{
  const a=actor('zhou-mingyuan'),input={...action('PROBE'),actorId:a.id,probeType:'taunt_ego' as const};
  const first=performMindAction(createInsightRuntime('taunt'),input,a)!,second=performMindAction(createInsightRuntime('taunt'),input,a)!;
  assert.deepEqual(first,second);assert.ok(first.psyche!.panic>a.psyche!.panic);assert.ok(first.psyche!.grudge>a.psyche!.grudge);assert.equal(first.psyche!.lastProvokedRound,1);
  const memory=first.psyche!.memoryTags.find(m=>m.kind==='pushed_under_pressure')!;assert.equal(memory.day,2);assert.equal(memory.gameId,'indianPoker');assert.equal(memory.targetId,'human');
  assert.equal(first.runtime.clues[0]!.probeType,'taunt_ego');
});
test('probes can recall an actual betrayal and retain language de-dup state across rounds',()=>{
  const a=actor();a.psyche=evolvePsyche(a.psyche!,a,{id:'old-betrayal',kind:'BETRAYED',day:1,round:3,gameId:'commonsPlunder',gameName:'公地掠夺',severity:95,targetId:'human'});
  const one=performMindAction(createInsightRuntime('memory'),action('PROBE'),a)!;
  assert.match(one.runtime.clues[0]!.reply!,/第1天《公地掠夺》/);
  const two=performMindAction(one.runtime,action('PROBE',2),{...a,psyche:one.psyche})!;
  assert.notEqual(one.runtime.clues[0]!.reply,two.runtime.clues[1]!.reply);assert.equal(two.psyche!.dialogue.cursor,2);
  assert.equal(two.runtime.probeRemaining,0);assert.equal(performMindAction(two.runtime,action('PROBE',3),a),null);
});
test('malformed, foreign-target or repeated probe actions cannot affect actor psychology',()=>{
  const r=createInsightRuntime('safe'),a=actor();for(const input of [{...action('PROBE'),actorId:'other'},{...action('PROBE'),round:0},{...action('PROBE'),token:''},{...action('PROBE'),day:-1}])assert.equal(performMindAction(r,input,a),null);
  assert.deepEqual(r,createInsightRuntime('safe'));
});
test('insight serialization restores clues and budgets without private objects or RNG steps',()=>{
  const a=actor(),first=performMindAction(createInsightRuntime('restore','rookie'),action(),a)!,second=performMindAction(first.runtime,action('PROBE',2),a)!;
  const restored=readInsightRuntime(JSON.parse(JSON.stringify(second.runtime)),'restore','rookie');assert.deepEqual(restored,second.runtime);
  assert.equal('rngStep'in restored,false);assert.equal('psyche'in restored,false);
});
test('habit notebook hides unknown titles and text, but dossier unlocks supply corresponding observations',()=>{
  const unknown=visibleHabitNotebook('lu-xiao',[]);assert.ok(unknown.every(n=>!n.known));assert.ok(unknown.every(n=>!n.text.includes('连输两轮')));
  const dossier=visibleHabitNotebook('lu-xiao',[],2);assert.ok(dossier.every(n=>n.known));assert.ok(dossier.some(n=>n.text.includes('连输两轮')));
});
test('habit observations persist only public note metadata, accumulate distinct encounters and never double count rerenders',()=>{
  const storage=new MemoryStorage(),store=createObservationStore({storage}),a=actor();a.psyche=recordTellObservation(a.psyche!,a,{id:'k-loss-bluff',day:1,gameId:'indianPoker',eventId:'public-one'});
  store.getState().observe([a],'match-one');store.getState().observe([a],'match-one');assert.equal(store.getState().entries[0]!.samples,1);assert.equal(visibleHabitNotebook(a.id,store.getState().entries)[0]!.known,false);
  store.getState().observe([a],'match-two');assert.equal(store.getState().entries[0]!.samples,2);assert.equal(visibleHabitNotebook(a.id,store.getState().entries)[0]!.known,true);
  const restored=createObservationStore({storage});assert.deepEqual(restored.getState().entries,store.getState().entries);
  const raw=storage.getItem(OBSERVATION_STORAGE_KEY)!;for(const key of ['panic','greed','memoryTags','text','cards'])assert.ok(!raw.includes(`"${key}"`),key);
});
test('invalid habit progress safely ignores invented habits and private payloads',()=>{
  const p=restoreObservationProgress({version:1,entries:[{actorId:'lu-xiao',habitId:'peek-secret',samples:99,firstDay:1,lastDay:1,gameId:'x',cards:[8]}],counters:{}});assert.deepEqual(p.entries,[]);
  assert.deepEqual(restoreObservationProgress(null),{version:1,entries:[],counters:{}});
});
test('resetting observation notes preserves dossiers, mute preference and unrelated origin data',()=>{
  const storage=new MemoryStorage();storage.setItem('black-box-protocol-dossiers-v2','dossier');storage.setItem('black-box-protocol-settings-v1','mute');storage.setItem('other-app','keep');
  const store=createObservationStore({storage}),a=actor();a.psyche=recordTellObservation(a.psyche!,a,{id:'k-loss-bluff',day:1,gameId:'liarsDice'});store.getState().observe([a],'round');store.getState().resetAll();
  assert.equal(storage.getItem(OBSERVATION_STORAGE_KEY),null);assert.equal(storage.getItem('black-box-protocol-dossiers-v2'),'dossier');assert.equal(storage.getItem('black-box-protocol-settings-v1'),'mute');assert.equal(storage.getItem('other-app'),'keep');
});
test('unavailable note storage degrades to session observations without throwing',()=>{
  const denied:StateStorage={getItem(){throw new Error('denied');},setItem(){throw new Error('denied');},removeItem(){throw new Error('denied');}},store=createObservationStore({storage:denied}),a=actor();
  a.psyche=recordTellObservation(a.psyche!,a,{id:'k-loss-bluff',day:1,gameId:'x'});assert.doesNotThrow(()=>store.getState().observe([a],'safe'));assert.equal(store.getState().entries.length,1);assert.ok(store.getState().notice);assert.doesNotThrow(()=>store.getState().resetAll());
});
test('mind panel SSR separates insight/probe/piece resources and never renders exact hidden stats',()=>{
  const a=actor();a.psyche!.panic=94;const html=renderToStaticMarkup(createElement(MindReadingPanel,{matchId:'render',round:1,day:1,gameId:'indianPoker',seed:1,difficulty:'pro',actors:[a],runtime:createInsightRuntime('render'),betweenRounds:false,onChange:()=>undefined}));
  assert.match(html,/主动洞察/);assert.match(html,/语言试探/);assert.match(html,/烧匹斯特权/);assert.ok(!html.includes('94'));assert.ok(!html.includes('panic'));assert.match(html,/等待下一回合间隙/);
});
test('portrait microdetails use only contextual cue bands and keep legacy accessible labels',()=>{
  const a=actor();a.psyche!.panic=95;a.truth={bluff:true};
  const html=renderToStaticMarkup(createElement(MindReadingProvider,{actors:[a],difficulty:'rookie',children:createElement(PixelAvatar,{seed:a.avatarSeed,name:a.name,emotion:'calm'})}));
  assert.match(html,/mind-critical/);assert.match(html,/mind-rookie/);assert.match(html,/mind-sweat/);assert.match(html,/mind-glance/);assert.match(html,/aria-label="老K，冷静"/);
  // The public expression enum may say "panic"; the exact private statistic may not.
  assert.match(html,/data-food-mood="panic"/);assert.doesNotMatch(html,/data-panic=|["']panic["']\s*:/);assert.ok(!html.replace(/<svg[\s\S]*?<\/svg>/g,'').includes('95'));
});
test('heartbeats require prior audio unlock, obey mute and throttle repeated requests',async()=>{
  setSoundEnabled(true);assert.equal(playHeartbeatCue(),false);
  let oscillators=0;const gain=()=>({gain:{value:0,setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){},cancelScheduledValues(){},setTargetAtTime(){}},connect(){},disconnect(){}});
  class FakeAudio {currentTime=0;state='running';destination={};createGain(){return gain();}createOscillator(){oscillators++;return {type:'sine',frequency:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){},disconnect(){},start(){},stop(){},onended:null};}async resume(){}}
  const prior=Object.getOwnPropertyDescriptor(globalThis,'window');Object.defineProperty(globalThis,'window',{configurable:true,value:{AudioContext:FakeAudio}});
  try{await unlockAudio();assert.equal(playHeartbeatCue(),true);assert.equal(oscillators,2);assert.equal(playHeartbeatCue(),false);setSoundEnabled(false);assert.equal(playHeartbeatCue(),false);assert.equal(oscillators,2);}finally{setSoundEnabled(true);if(prior)Object.defineProperty(globalThis,'window',prior);else Reflect.deleteProperty(globalThis,'window');}
});
