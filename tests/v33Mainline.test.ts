import test from 'node:test';
import assert from 'node:assert/strict';
import {createConfiguredSeason} from '../src/season/engine';
import {createSeasonConfig} from '../src/v2/types';
import {enableM5Plugins} from '../src/m5/register';
import {syncMainline,advanceMainline,readMainline,emptyMainline,createMainlinePreview,mainlineRecords,hasMainlineMidpoint} from '../src/v33/mainline';
import {MAINLINE_DEFINITIONS,mainlineForMode,type MainlineMode} from '../src/v33/mainlineData';
import {ZHOU_LEDGER_ARCHIVES} from '../src/v33/archiveData';
import {BLACK_BOX_ARCHIVES} from '../src/data/archives';
import {createMetaStore,META_STORAGE_KEY} from '../src/store/useMetaStore';
import {emptySaveSlots,createSaveRecord,serializeSaveSlots,parseSaveSlots,type RunSnapshot} from '../src/v2/saves';
import type {PluginRuntimeSnapshot} from '../src/v2/pluginTypes';

enableM5Plugins();
const season=(mode:MainlineMode='grand_5d')=>createConfiguredSeason('audit-story',createSeasonConfig({mode,difficulty:'pro',rngSeed:330,modifierMode:'off'}));
const runtime=(matchId:string,count=1):PluginRuntimeSnapshot=>({pluginId:'blindAuction',matchId,state:{history:Array.from({length:count},()=>({}))},rngStep:123,profileDelta:{}});
const windows=(mode:MainlineMode)=>mode==='grand_5d'?
  [{day:1,phase:'NIGHT_SHIFT'}, {day:2,phase:'PRE_MATCH_SOCIAL'}, {day:3,phase:'MAIN_MATCH'}, {day:4,phase:'NIGHT_SHIFT'}, {day:5,phase:'PRE_MATCH_SOCIAL'}] as const:
  [{day:1,phase:'NIGHT_SHIFT'}, {day:2,phase:'PRE_MATCH_SOCIAL'}, {day:3,phase:'PRE_MATCH_SOCIAL'}] as const;

test('the full and compact case have exactly five and three ordered daily records',()=>{
  assert.equal(MAINLINE_DEFINITIONS.length,8);assert.deepEqual(mainlineForMode('grand_5d').map(n=>n.day),[1,2,3,4,5]);assert.deepEqual(mainlineForMode('compact_3d').map(n=>n.day),[1,2,3]);
  for(const node of MAINLINE_DEFINITIONS){assert.ok(node.lines.length>=3&&node.lines.length<=5);assert.ok(node.lines.every(line=>line.text.length>10&&line.text.length<120));}
});

for(const mode of ['grand_5d','compact_3d'] as const)for(const point of windows(mode))test(`${mode} day ${point.day} only triggers at its authored current window and never a second time`,()=>{
  const before=season(mode),current={...before,...point,mainMatchId:'mid-match'};
  const next=syncMainline(before,current,runtime('mid-match'));
  assert.equal(next.mainline!.records.length,1);assert.equal(next.mainline!.queue.length,1);assert.equal(next.mainline!.records[0]!.day,point.day);
  assert.equal(syncMainline(current,next,runtime('mid-match')),next);assert.equal(syncMainline(null,next,runtime('mid-match')),next);
  assert.equal(next.rngStep,current.rngStep);assert.equal(next.actionPoints,current.actionPoints);assert.deepEqual(next.players,current.players);assert.deepEqual(next.relationships,current.relationships);
});

test('the first coin clue cannot appear in daytime, a deathmatch, a closed ending or another night',()=>{
  const before=season();
  for(const phase of ['PRE_MATCH_SOCIAL','MAIN_MATCH','DEATH_MATCH_SELECT','DEATH_MATCH','SEASON_END','OVERRIDE'] as const){const current={...before,phase};assert.equal(syncMainline(null,current),current);}
  const secondNight={...before,day:2,phase:'NIGHT_SHIFT' as const};assert.equal(syncMainline(null,secondNight),secondNight);
});

test('the third-day reveal waits for a published round, accepts its settlement fallback and rejects other matches',()=>{
  const current={...season(),day:3,phase:'MAIN_MATCH' as const,mainMatchId:'correct-match'};
  assert.equal(syncMainline(null,current),current);assert.equal(syncMainline(null,current,runtime('correct-match',0)),current);assert.equal(syncMainline(null,current,runtime('stale-match')),current);
  assert.equal(hasMainlineMidpoint(runtime('correct-match'),'correct-match'),true);
  const pick={...current,phase:'ELIMINATION_PICK' as const,mainResult:{rankingIds:current.players.map(p=>p.id),winnerId:'human',loserId:current.players[1]!.id,detainedPlayerId:current.players[2]!.id}};
  assert.equal(syncMainline(current,pick).mainline!.queue[0]!.nodeId,'grand-d3-guarantee');
  assert.equal(syncMainline(null,{...pick,mainResult:null}).mainline,undefined);
});

test('third-day timing reads only matching-id published history length and never sealed content',()=>{
  const state={get history(){return [{}];},get hands(){throw Error('private hands');},get choices(){throw Error('private choices');},get infection(){throw Error('private identity');}};
  const current={...season(),day:3,phase:'MAIN_MATCH' as const,mainMatchId:'public-midpoint'};
  const next=syncMainline(null,current,{...runtime('public-midpoint'),state});assert.equal(next.mainline!.queue.length,1);
  assert.ok(!JSON.stringify(next.mainline).includes('hands'));
});

for(const mode of ['grand_5d','compact_3d'] as const)test(`${mode} final warning supports both semi-final and final entries and never an override ending`,()=>{
  const before={...season(mode),day:mode==='grand_5d'?5:3};
  for(const finalStage of ['SEMIFINAL','FINAL'] as const)for(const phase of ['DEATH_MATCH_SELECT','DEATH_MATCH','NIGHT_SHIFT'] as const){const next=syncMainline(null,{...before,finalStage,phase});assert.ok(next.mainline!.records[0]!.nodeId.endsWith('final'));}
  for(const phase of ['MAIN_MATCH','SEASON_END','OVERRIDE'] as const){const current={...before,phase};assert.equal(syncMainline(null,current),current);}
});

test('day-two witness selection is deterministic, public and limited to living rivals',()=>{
  const original={...season(),day:2},first=syncMainline(null,original).mainline!.queue[0]!;assert.equal(first.speakerId,'xia-zhi');assert.ok(first.lines.some(line=>line.speaker==='苏晴'));
  const noReporter={...original,players:original.players.map(p=>p.id==='xia-zhi'?{...p,isAlive:false}:p)},second=syncMainline(null,noReporter).mainline!.queue[0]!;assert.notEqual(second.speakerId,'xia-zhi');assert.ok(noReporter.players.some(p=>p.id===second.speakerId&&p.isAlive));assert.ok(!JSON.stringify(second.lines).includes('苏晴'));
  const alone={...original,players:original.players.map(p=>p.isHuman?p:{...p,isAlive:false})};assert.equal(syncMainline(null,alone).mainline!.queue[0]!.speakerId,undefined);
});

for(const mode of ['grand_5d','compact_3d'] as const)for(const skip of ['skipStory','pure'] as const)test(`${mode} ${skip} suppresses popups while leaving every triggered case available to review`,()=>{
  let previous=season(mode);previous.config={...previous.config!,skipStory:true,...(skip==='pure'?{playMode:'pure'}:{})};
  for(const point of windows(mode)){const current={...previous,...point,mainMatchId:'skip-midpoint'},next=syncMainline(previous,current,runtime('skip-midpoint'));assert.equal(next.mainline!.queue.length,0);assert.ok(next.mainline!.completedIds.length>0);previous=next;}
  assert.equal(mainlineRecords(previous).length,mode==='grand_5d'?5:3);
});

test('changing to skip-story also clears an existing popup once and leaves its review record',()=>{
  const pending=syncMainline(null,{...season(),phase:'NIGHT_SHIFT'}),skipped={...pending,config:{...pending.config!,skipStory:true}};
  const result=syncMainline(pending,skipped);assert.equal(result.mainline!.queue.length,0);assert.equal(result.mainline!.records.length,1);assert.equal(result.mainline!.completedIds.length,1);assert.equal(syncMainline(result,result),result);
});

test('explicit line advance and skip preserve receipts, reject stale callbacks and never replay a completed scene',()=>{
  let current=syncMainline(null,{...season(),phase:'NIGHT_SHIFT'});const id=current.mainline!.queue[0]!.id;
  assert.equal(advanceMainline(current,'stale'),current);
  for(let index=1;index<4;index++){current=advanceMainline(current,id);assert.equal(current.mainline!.queue[0]!.line,index);assert.equal(readMainline(JSON.parse(JSON.stringify(current.mainline))).queue[0]!.line,index);}
  current=advanceMainline(current,id);assert.equal(current.mainline!.queue.length,0);assert.equal(current.mainline!.completedIds.length,1);assert.equal(syncMainline(null,current),current);assert.equal(advanceMainline(current,id),current);
  const pending=syncMainline(null,{...season(),phase:'NIGHT_SHIFT'});assert.equal(advanceMainline(pending,pending.mainline!.queue[0]!.id,true).mainline!.queue.length,0);
  const stale={...pending,sessionId:'other'};assert.equal(advanceMainline(stale,id),stale);
});

test('optional old state upgrades at the current day without fabricating a backlog or mutating old records',()=>{
  for(const version of ['v3.0','v3.1','v3.2.0','v3.2.1']){
    const old={...season(),day:4,phase:'NIGHT_SHIFT' as const,log:[version]},copy=structuredClone(old),next=syncMainline(null,old);
    assert.deepEqual(next.mainline!.triggeredIds,['grand-d4-mirror']);assert.equal(next.mainline!.records.length,1);assert.deepEqual(old,copy);assert.deepEqual(next.players,old.players);assert.equal(next.rngStep,old.rngStep);
  }
});

test('malformed optional progress safely drops unknown ids, prose injection and duplicate queue entries',()=>{
  for(const value of [null,undefined,false,[],{version:8,triggeredIds:['grand-d1-coin']}])assert.deepEqual(readMainline(value),emptyMainline());
  const valid=syncMainline(null,{...season(),phase:'NIGHT_SHIFT'}).mainline!,raw=JSON.parse(JSON.stringify(valid));
  raw.records[0].lines=[{speaker:'Injected',text:'PRIVATE_HAND_9'}];raw.records[0].title='PRIVATE';raw.records.push({...raw.records[0]});raw.queue.push({...raw.queue[0]});raw.triggeredIds.push('invented');
  const repaired=readMainline(raw);assert.equal(repaired.records.length,1);assert.equal(repaired.queue.length,1);assert.ok(!JSON.stringify(repaired).includes('PRIVATE'));assert.deepEqual(repaired.triggeredIds,['grand-d1-coin']);
});

test('all four run slots preserve triggered ids, exact dialogue cursor and completion receipts',()=>{
  let state=syncMainline(null,{...season(),phase:'NIGHT_SHIFT'});state=advanceMainline(state,state.mainline!.queue[0]!.id);
  const snapshot:RunSnapshot={season:state,runtimeSnapshots:{},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:1},slots=emptySaveSlots();
  for(const id of ['autosave','slot_1','slot_2','slot_3'] as const)slots[id]=createSaveRecord(id,snapshot);
  const restored=parseSaveSlots(serializeSaveSlots(slots));assert.equal(restored.notice,null);
  for(const record of Object.values(restored.slots)){assert.deepEqual(record!.snapshot.season.mainline,state.mainline);assert.equal(syncMainline(null,record!.snapshot.season),record!.snapshot.season);}
});

for(const day of [1,2,3,4,5] as const)test(`single-day debug preview ${day} creates only that daily record without advancing resources or RNG`,()=>{
  const before=season('compact_3d'),copy=structuredClone(before),next=createMainlinePreview(before,day);
  assert.equal(next.mainline!.queue.length,1);assert.equal(next.mainline!.queue[0]!.day,day);assert.equal(next.mainline!.records.length,1);assert.equal(next.mainline!.queue[0]!.line,0);assert.deepEqual(next.players,before.players);assert.equal(next.rngStep,before.rngStep);assert.deepEqual(before,copy);
});

test('four rewritten Zhou ledgers retain stable unlock ids, title compatibility and compact original-length text',()=>{
  assert.deepEqual(ZHOU_LEDGER_ARCHIVES.map(a=>a.id),['01','02','03','04']);assert.deepEqual(BLACK_BOX_ARCHIVES.map(a=>a.title),['道具异常报修单','01号受试者漂移记录','黑箱观测协议','管理员覆写指令']);
  for(const a of BLACK_BOX_ARCHIVES){assert.ok(a.displayTitle.includes('老周备忘录'));assert.ok(a.content.length>=150&&a.content.length<=200);assert.match(a.content,/老周/);assert.match(a.content,/07/);}
  assert.match(ZHOU_LEDGER_ARCHIVES[0]!.content,/四笔坏账各60万元，合计240万元/);assert.match(ZHOU_LEDGER_ARCHIVES[1]!.content,/出库栏空白/);assert.match(ZHOU_LEDGER_ARCHIVES[2]!.content,/镜像观测单元/);assert.match(ZHOU_LEDGER_ARCHIVES[3]!.content,/冠军结算/);
});

test('rewritten files use the unchanged ordered decryption persistence and never reset old archive ownership',()=>{
  const values=new Map<string,string>(),storage={getItem:(key:string)=>values.get(key)??null,setItem:(key:string,value:string)=>{values.set(key,value);},removeItem:(key:string)=>{values.delete(key);}};
  const store=createMetaStore({storage,saveId:'zhou-ledger'});for(let index=0;index<4;index++)store.getState().unlockNextArchive(`decode-${index}`);
  assert.deepEqual(store.getState().unlockedArchives,['01','02','03','04']);const before=values.get(META_STORAGE_KEY);store.getState().unlockNextArchive('decode-0');assert.equal(values.get(META_STORAGE_KEY),before);
  const restored=createMetaStore({storage});assert.deepEqual(restored.getState().unlockedArchives,['01','02','03','04']);assert.equal(restored.getState().overrideCode,store.getState().overrideCode);
});

test('case copy stays concrete and rejects retired melodrama, trailer slogans and developer language',()=>{
  const text=JSON.stringify({MAINLINE_DEFINITIONS,ZHOU_LEDGER_ARCHIVES});
  for(const phrase of ['这张纸，能换回什么','别人的签名，成了我的债','那扇门后，还有人等我开工','快进至末格','命运','黑暗中的光','灵魂','最后的希望','本地AI','Utility AI','插件','系统引擎','API','玩家','测试','实验日志'])assert.equal(text.includes(phrase),false,phrase);
  for(const token of ['陈砚','老周','灰鲸保理','4912','240万','三号冷库','NO.07'])assert.ok(text.includes(token),token);
});
