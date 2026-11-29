import assert from 'node:assert/strict';
import test from 'node:test';
import {emptyProgress,recordSeasonProgress,recordEndlessProgress,sanitizeProgress,importLegacyProgress,pureTournamentScore,getHonorFrameClass} from '../src/m6/progression';
import {createProgressStore,PROGRESS_STORAGE_KEY} from '../src/store/useProgressStore';
import {createSeason,createConfiguredSeason} from '../src/season/engine';
import {createSeasonConfig} from '../src/v2/types';
import type {SeasonState} from '../src/types/season';

class MemoryStorage {data=new Map<string,string>();getItem(k:string){return this.data.get(k)??null;}setItem(k:string,v:string){this.data.set(k,v);}removeItem(k:string){this.data.delete(k);}}
function champion(id='winner',mode:'compact_3d'|'grand_5d'='compact_3d',difficulty:'pro'|'god'='pro'):SeasonState {
  const s=createConfiguredSeason(id,createSeasonConfig({mode,difficulty,playMode:'pure',rngSeed:77}));return {...s,day:s.config!.days,phase:'SEASON_END',championId:'human',endReason:'CHAMPION',ending:'NORMAL'};
}
test('regular champion permanently unlocks pure play and ordinary honor without claiming the true ending',()=>{
  const before=emptyProgress(),after=recordSeasonProgress(before,champion(),100);
  assert.equal(after.pureUnlocked,true);assert.deepEqual(after.honors.normal_clear,{runId:'winner',unlockedAt:100});assert.equal(after.honors.true_clear,undefined);assert.equal(before.pureUnlocked,false);
});
test('five-day god champion earns grand and ironman golden honors',()=>{
  const after=recordSeasonProgress(emptyProgress(),champion('gold','grand_5d','god'),200);
  assert.ok(after.honors.normal_clear);assert.ok(after.honors.grand_champion);assert.ok(after.honors.god_champion);assert.equal(getHonorFrameClass(after.honors),'m6-frame-gold');
});
test('classic pro champion cannot mint the grand or god badge',()=>{
  const after=recordSeasonProgress(emptyProgress(),champion());assert.equal(after.honors.grand_champion,undefined);assert.equal(after.honors.god_champion,undefined);assert.equal(getHonorFrameClass(after.honors),'m6-frame-clear');
});
test('mirror victory adds true honor while retaining the earlier regular crown and timestamp',()=>{
  const s=champion(),first=recordSeasonProgress(emptyProgress(),{...s,day:4,phase:'OVERRIDE',ending:undefined},100);
  assert.equal(first.pureUnlocked,true);assert.equal(first.pureStats.runs,0);
  const won=recordSeasonProgress(first,{...s,day:4,ending:'TRUE'},200);
  assert.deepEqual(won.honors.normal_clear,first.honors.normal_clear);assert.ok(won.honors.true_clear);assert.equal(getHonorFrameClass(won.honors),'m6-frame-override');assert.equal(won.pureStats.runs,1);
});
test('mirror loss still recognizes the genuine regular champion but never claims a true honor',()=>{
  const result=recordSeasonProgress(emptyProgress(),{...champion(),day:4,ending:'MIRROR_DEFEAT'});assert.equal(result.pureUnlocked,true);assert.ok(result.honors.normal_clear);assert.equal(result.honors.true_clear,undefined);
});
test('early elimination and fabricated ending labels do not unlock pure play or champions',()=>{
  const s=champion();const result=recordSeasonProgress(emptyProgress(),{...s,championId:null,endReason:'HUMAN_ELIMINATED',ending:'TRUE'});assert.equal(result.pureUnlocked,false);assert.deepEqual(result.honors,{});assert.deepEqual(result.pureStats,{runs:1,wins:0,bestScore:20});
  assert.deepEqual(recordSeasonProgress(emptyProgress(),createSeason()),emptyProgress());
});
test('pure tournament public score uses survived days, championship and actual unspent pieces',()=>{
  const s=champion('score','grand_5d');assert.equal(pureTournamentScore(s),150);
  assert.equal(pureTournamentScore({...s,day:6,ending:'TRUE'}),150);
  assert.equal(pureTournamentScore({...s,day:2,championId:null,endReason:'HUMAN_ELIMINATED'}),10);
});
test('pure standings are idempotent across refresh and old saves cannot lower the personal best',()=>{
  const storage=new MemoryStorage(),first=createProgressStore({storage,now:()=>100});first.getState().recordSeasonHonor(champion('one','grand_5d'));
  const restored=createProgressStore({storage,now:()=>200});restored.getState().recordSeasonHonor(champion('one','grand_5d'));
  assert.deepEqual(restored.getState().pureStats,{runs:1,wins:1,bestScore:150});restored.getState().recordSeasonHonor(champion('two'));
  assert.deepEqual(restored.getState().pureStats,{runs:2,wins:2,bestScore:150});
});
test('story tournaments earn honors without changing pure tournament standings',()=>{
  const s=champion(),story={...s,config:{...s.config!,playMode:'story' as const}};const after=recordSeasonProgress(emptyProgress(),story);assert.equal(after.pureUnlocked,true);assert.equal(after.pureStats.runs,0);
});
test('endless five and ten milestones unlock exactly at their thresholds and remain monotonic',()=>{
  const four=recordEndlessProgress(emptyProgress(),'endless',4,100);assert.deepEqual(four.honors,{});
  const five=recordEndlessProgress(four,'endless',5,200);assert.ok(five.honors.endless_5);assert.equal(five.honors.endless_10,undefined);
  const ten=recordEndlessProgress(five,'endless',10,300);assert.ok(ten.honors.endless_10);assert.deepEqual(recordEndlessProgress(ten,'old',2,400),ten);assert.equal(ten.pureUnlocked,false);
});
test('invalid streak values and timestamps cannot mint records',()=>{
  const empty=emptyProgress();for(const value of [-1,1.5,Infinity,NaN])assert.strictEqual(recordEndlessProgress(empty,'bad',value),empty);assert.strictEqual(recordEndlessProgress(empty,'',10),empty);assert.strictEqual(recordEndlessProgress(empty,'bad',10,NaN),empty);
});
test('progress sanitizer rejects invalid honors, clamps records and removes duplicate run IDs',()=>{
  const result=sanitizeProgress({pureUnlocked:true,honors:{god_champion:{runId:'',unlockedAt:10},normal_clear:{runId:'old',unlockedAt:1}},pureStats:{runs:2,wins:99,bestScore:Infinity},pureRunIds:['x','x',null],bestEndlessStreak:-8});
  assert.equal(result.honors.god_champion,undefined);assert.ok(result.honors.normal_clear);assert.deepEqual(result.pureStats,{runs:2,wins:2,bestScore:0});assert.deepEqual(result.pureRunIds,['x']);assert.equal(result.bestEndlessStreak,0);
});
test('existing v1 true badge migrates non-destructively and debug lock toggle persists after refresh',()=>{
  const storage=new MemoryStorage();const oldMeta=JSON.stringify({version:2,state:{unlockedArchives:['01','02','03','04'],trueEndingUnlocked:true,trueEndingBadge:{runId:'v1-winner',unlockedAt:12},puzzleSolved:true}});
  storage.setItem('black-box-protocol-meta-v1',oldMeta);storage.setItem('black-box-protocol-settings-v1','{"soundEnabled":false}');
  const first=createProgressStore({storage});assert.ok(first.getState().honors.true_clear);assert.equal(first.getState().pureUnlocked,true);assert.equal(storage.getItem('black-box-protocol-meta-v1'),oldMeta);
  first.getState().setPureUnlocked(false);assert.equal(createProgressStore({storage}).getState().pureUnlocked,false);assert.equal(storage.getItem('black-box-protocol-settings-v1'),'{"soundEnabled":false}');
});
test('a legacy ordinary champion slot unlocks pure play without rewriting its campaign or meta bytes',()=>{
  const storage=new MemoryStorage(),s=champion('old','grand_5d','god'),legacy=JSON.stringify({schemaVersion:2,slots:{slot_1:{meta:{schemaVersion:2,runId:s.sessionId},snapshot:{season:s}}}});
  storage.setItem('black-box-protocol-saves-v2',legacy);const progress=createProgressStore({storage}).getState();assert.equal(progress.pureUnlocked,true);assert.ok(progress.honors.grand_champion);assert.ok(progress.honors.god_champion);assert.equal(storage.getItem('black-box-protocol-saves-v2'),legacy);
});
test('legacy seasons played alone and malformed badges cannot fabricate proof of completion',()=>{
  assert.equal(importLegacyProgress(emptyProgress(),{state:{trueEndingUnlocked:true,playerProfile:{seasonsPlayed:30}}},null).pureUnlocked,false);
  assert.equal(importLegacyProgress(emptyProgress(),null,{slots:{autosave:{meta:{schemaVersion:2},snapshot:{season:{...champion(),championId:'absent'}}}}}).pureUnlocked,false);
});
test('malformed progress namespace does not erase good v1 archives, settings or other applications',()=>{
  const storage=new MemoryStorage();storage.setItem(PROGRESS_STORAGE_KEY,'{broken');storage.setItem('black-box-protocol-meta-v1','{unreadable');storage.setItem('other-app','keep');
  const store=createProgressStore({storage});assert.ok(store.getState().notice);store.getState().recordEndlessStreak('new',5);store.getState().resetAllProgress();assert.equal(storage.getItem(PROGRESS_STORAGE_KEY),null);assert.equal(storage.getItem('black-box-protocol-meta-v1'),'{unreadable');assert.equal(storage.getItem('other-app'),'keep');
});
test('unavailable local storage falls back to a working in-memory honor ledger',()=>{
  const broken={getItem:()=>{throw new Error('denied');},setItem:()=>{throw new Error('denied');},removeItem:()=>{throw new Error('denied');}};
  const store=createProgressStore({storage:broken});assert.doesNotThrow(()=>store.getState().recordSeasonHonor(champion()));assert.equal(store.getState().pureUnlocked,true);assert.ok(store.getState().notice);assert.doesNotThrow(()=>store.getState().resetAllProgress());assert.equal(store.getState().pureUnlocked,false);
});
