import assert from 'node:assert/strict';
import test from 'node:test';
import {createSeason,createConfiguredSeason} from '../src/season/engine';
import {createSeasonConfig} from '../src/v2/types';
import {enableM5Plugins} from '../src/m5/register';
import {ensureM2} from '../src/m2/engine';
import {createOpeningStory} from '../src/m2/story';
import {readCampaignPresentation,startCampaignPresentation,syncCampaignPresentation,finishCampaignPresentation} from '../src/v3/presentation/campaign';
import type {SeasonState} from '../src/types/season';
enableM5Plugins();
const fixture=(skipStory=false,pure=false)=>ensureM2(createConfiguredSeason('presentation-campaign',createSeasonConfig({mode:'grand_5d',difficulty:'pro',rngSeed:52,skipStory,playMode:pure?'pure':'story'})));

test('presentation campaign old optional state receives empty queue without fabricating intro',()=>{
  for(const old of [undefined,null,{},'legacy',{seenIds:'bad',queue:null}])assert.deepEqual(readCampaignPresentation(old),{version:1,seenIds:[],queue:[]});
  const old=fixture(),loaded={...old,presentation:readCampaignPresentation(old.presentation)};assert.equal(loaded.presentation.queue.length,0);assert.equal(loaded.rngStep,old.rngStep);assert.deepEqual(loaded.players,old.players);
});
test('presentation campaign queue drops unknown event payloads, duplicate IDs and completed items',()=>{
  const loaded=readCampaignPresentation({version:1,seenIds:['old'],queue:[{id:'old',kind:'INTRO'},{id:'active',kind:'BROADCAST',privateHand:[8]},{id:'active',kind:'ELIMINATION'},{id:'bad',kind:'PAYMENT'},null]});
  assert.deepEqual(loaded,{version:1,seenIds:['old'],queue:[{id:'active',kind:'BROADCAST'}]});
});
test('presentation campaign new story season queues one five-frame comic and does not advance RNG',()=>{
  const s=fixture(),started=startCampaignPresentation(s),again=startCampaignPresentation(started);
  assert.equal(started.presentation!.queue.length,1);assert.equal(started.presentation!.queue[0]!.kind,'INTRO');assert.deepEqual(again.presentation,started.presentation);
  assert.equal(started.rngSeed,s.rngSeed);assert.equal(started.rngStep,s.rngStep);assert.equal(started.actionPoints,s.actionPoints);assert.deepEqual(started.players,s.players);
});
test('presentation campaign skip-story and pure seasons mark intro read with no overlay',()=>{
  for(const s of [fixture(true),fixture(false,true)]){const started=startCampaignPresentation(s);assert.equal(started.presentation!.queue.length,0);assert.deepEqual(started.presentation!.seenIds,[`${s.sessionId}:opening-comic`]);}
});
test('presentation campaign v1 unconfigured entry preserves exact compatibility identity',()=>{
  const old=createSeason('v1');assert.equal(startCampaignPresentation(old),old);assert.equal(syncCampaignPresentation(old,{...old,phase:'MAIN_MATCH'}).presentation,undefined);
});
test('presentation campaign formal phase transitions each queue a bounded broadcast receipt',()=>{
  for(const phase of ['MAIN_MATCH','DEATH_MATCH','NIGHT_SHIFT','OVERRIDE'] as const){const previous=fixture(),next={...previous,phase},synced=syncCampaignPresentation(previous,next);assert.equal(synced.presentation!.queue.length,1);assert.equal(synced.presentation!.queue[0]!.kind,'BROADCAST');assert.ok(synced.presentation!.queue[0]!.id.includes(phase));assert.equal(synced.rngStep,next.rngStep);assert.deepEqual(synced.relationships,next.relationships);}
});
test('presentation campaign a second same-phase duel receives a distinct public broadcast',()=>{
  const first={...fixture(),phase:'DEATH_MATCH' as const,duelId:1},second={...first,duelId:2};
  const synced=syncCampaignPresentation(first,second);assert.equal(synced.presentation!.queue.length,1);assert.ok(synced.presentation!.queue[0]!.id.endsWith(':2'));
});
test('presentation campaign real NPC elimination queues red stamp before the night broadcast',()=>{
  const before={...fixture(),phase:'DEATH_MATCH' as const,duelId:2},npc=before.players.find(p=>!p.isHuman)!;
  const after:SeasonState={...before,phase:'NIGHT_SHIFT',players:before.players.map(p=>p.id===npc.id?{...p,isAlive:false,pieces:[]}:p)};
  const next=syncCampaignPresentation(before,after);assert.deepEqual(next.presentation!.queue.map(e=>e.kind),['ELIMINATION','BROADCAST']);
  assert.equal(next.presentation!.queue[0]!.codename,npc.codename);assert.equal(next.presentation!.queue[0]!.name,npc.name);assert.deepEqual(next.players,after.players);
});
test('presentation campaign human defeat stamps the player once without awarding anything',()=>{
  const before={...fixture(),phase:'DEATH_MATCH' as const,duelId:3},after:SeasonState={...before,phase:'SEASON_END',players:before.players.map(p=>p.isHuman?{...p,isAlive:false,pieces:[]}:p)};
  const next=syncCampaignPresentation(before,after),repeated=syncCampaignPresentation(next,{...next});assert.equal(next.presentation!.queue.length,1);assert.equal(next.presentation!.queue[0]!.name,'黄皮土豆');assert.deepEqual(repeated.presentation,next.presentation);assert.deepEqual(next.players,after.players);
});
test('presentation campaign a repeated checkpoint cannot create another stage transition',()=>{
  const before=fixture(),next=syncCampaignPresentation(before,{...before,phase:'MAIN_MATCH'}),again=syncCampaignPresentation(next,{...next});
  assert.deepEqual(again.presentation,next.presentation);assert.equal(syncCampaignPresentation(next,next),next);
});
test('presentation campaign completing or skipping an intro consumes only its queued event',()=>{
  const s=startCampaignPresentation(fixture()),opening=createOpeningStory(s),encounter={...opening,id:'encounter:1',kind:'encounter' as const};
  const queued={...s,m2:{...s.m2!,storyQueue:[opening,encounter],seenStoryIds:['existing']},presentation:{...s.presentation!,queue:[...s.presentation!.queue,{id:'later:broadcast',kind:'BROADCAST' as const}]}};
  const next=finishCampaignPresentation(queued,`${s.sessionId}:opening-comic`);assert.deepEqual(next.presentation!.queue.map(e=>e.id),['later:broadcast']);assert.ok(next.presentation!.seenIds.includes(`${s.sessionId}:opening-comic`));
  assert.deepEqual(next.m2!.storyQueue?.map(e=>e.id),['encounter:1']);assert.deepEqual(next.m2!.seenStoryIds,['existing',opening.id]);assert.equal(finishCampaignPresentation(next,`${s.sessionId}:opening-comic`),next);
});
test('presentation campaign a stale or foreign finish receipt cannot mutate this run',()=>{
  const s=startCampaignPresentation(fixture());assert.equal(finishCampaignPresentation(s,'another-run:intro'),s);assert.equal(finishCampaignPresentation(s,''),s);
});
test('presentation campaign pure mode bypasses broadcasts and stamps but retains their receipts',()=>{
  const before=fixture(false,true),npc=before.players.find(p=>!p.isHuman)!,after:SeasonState={...before,phase:'NIGHT_SHIFT',players:before.players.map(p=>p.id===npc.id?{...p,isAlive:false}:p)};
  const next=syncCampaignPresentation(before,after);assert.equal(next.presentation!.queue.length,0);assert.equal(next.presentation!.seenIds.length,2);assert.deepEqual(next.players,after.players);
});
test('presentation campaign serialized stage queue survives restore and keeps independent legacy fields',()=>{
  const before=fixture(),next=syncCampaignPresentation(before,{...before,phase:'MAIN_MATCH'}),saved=JSON.parse(JSON.stringify(next));
  assert.deepEqual(readCampaignPresentation(saved.presentation),next.presentation);assert.deepEqual(saved.intrigue,next.intrigue);assert.deepEqual(saved.mainSchedule,next.mainSchedule);assert.equal(saved.rngSeed,next.rngSeed);
});
