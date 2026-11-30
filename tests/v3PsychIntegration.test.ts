import assert from 'node:assert/strict';
import test from 'node:test';
import {enableM5Plugins} from '../src/m5/register';
import {getMainPlugin,getDeathPlugin} from '../src/minigames/registry';
import {createConfiguredSeason,getSeasonMainGameId} from '../src/season/engine';
import {createSeasonConfig} from '../src/v2/types';
import {ensureM2,proposeTactic,respondNegotiation,applyVerifiedReporterMemories} from '../src/m2/engine';
import {ensureCampaignPsychology} from '../src/v3/psychology/campaign';
import {evolvePsyche,getBehaviorPolicy} from '../src/v3/psychology/engine';
import {evolveMatchRuntime,mindActors,patchRuntimePsyche,runtimePsychPlayers} from '../src/v3/psychology/runtime';
import {createInsightRuntime,performMindAction,type InsightRuntime} from '../src/v3/psychology/mindReading';
import {createMatch} from '../src/minigames/blackAndWhite/engine';
import {createEndlessRun,startEndlessRound,settleEndless,advanceEndless,type ModeRound,type EndlessRun} from '../src/m6/modes';
import {emptyModeSaves,parseModeSaves,serializeModeSaves} from '../src/m6/modeSaves';
import {createRelationshipMatrix} from '../src/ai/relationships';
import {useSeasonStore} from '../src/store/useSeasonStore';
import {useSaveStore} from '../src/store/useSaveStore';
import type {PluginRuntimeSnapshot} from '../src/v2/pluginTypes';
import type {SeasonState} from '../src/types/season';
import type {MainSocialSignal} from '../src/types/social';
import type {MinigameResult} from '../src/types/minigame';

enableM5Plugins();
const flush=async()=>{await Promise.resolve();await Promise.resolve();};
function season(seed=77):SeasonState{return ensureM2(ensureCampaignPsychology(createConfiguredSeason('psych-integrated',createSeasonConfig('grand_5d','pro',seed))));}
function auctionSeason(seed=77):SeasonState{const raw=ensureCampaignPsychology(createConfiguredSeason('psych-negotiation',createSeasonConfig('grand_5d','pro',seed)));return ensureM2({...raw,mainSchedule:['blindAuction',...raw.mainSchedule!.filter(id=>id!=='blindAuction')].slice(0,5)});}
function room(s:SeasonState,id:string):SeasonState{return {...s,m2:{...s.m2!,currentRoomId:'dining',locations:{...s.m2!.locations,[id]:'dining'}}};}
const stats={bluffsAttempted:0,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:0};
function result(round:ModeRound,win=true):MinigameResult{const human=round.players.find(p=>p.isHuman)!.id,npc=round.players.find(p=>!p.isHuman)!.id;return {winnerIds:[win?human:npc],loserId:win?npc:human,pieceRewards:{},summaryLog:['公开结算'],playerStatsDelta:stats};}
function wrapped(round:ModeRound):PluginRuntimeSnapshot{
  const base={players:round.players,contracts:[],day:1,matchId:round.matchId,difficulty:round.difficulty,rngSeed:round.seed};
  const state=round.gameId==='blackAndWhite'?createMatch():round.kind==='MAIN_MATCH'?getMainPlugin(round.gameId).createInitialState({...base,relationships:createRelationshipMatrix(round.players),socialSignals:[]}):getDeathPlugin(round.gameId).createInitialState(base);
  const ctx={players:round.players,matchId:round.matchId,gameId:round.gameId,day:1,seed:round.seed},raw:PluginRuntimeSnapshot={pluginId:round.gameId,matchId:round.matchId,state,rngStep:9,profileDelta:{},ui:{participantIds:round.players.map(p=>p.id)}},runtime=evolveMatchRuntime(raw,ctx),actor=mindActors(runtime,ctx)[0]!;
  const action=performMindAction(createInsightRuntime(round.matchId,round.difficulty),{kind:'INSIGHT',actorId:actor.id,token:'actual-insight',round:1,day:1,gameId:round.gameId,seed:round.seed,betweenRounds:true},actor)!;
  const previous=runtimePsychPlayers(runtime,ctx).find(p=>p.id===actor.id)!,psyche=evolvePsyche(previous.psyche!,previous,{id:'carry-memory',kind:'DM_PRESSURE',day:1,round:1,gameId:round.gameId,severity:70});
  return {...patchRuntimePsyche(runtime,actor.id,psyche,ctx),ui:{...runtime.ui,psycheActors:runtimePsychPlayers(patchRuntimePsyche(runtime,actor.id,psyche,ctx),ctx).map(p=>({id:p.id,psyche:p.psyche})),mindReading:action.runtime}};
}
function active(seed=11):EndlessRun{let run=startEndlessRound(createEndlessRun(seed,'pro',false,'integrated-endless'));run={...run,current:{...run.current,runtime:wrapped(run.current)}};return run;}
function startStore(){
  useSeasonStore.getState().discardRun();useSaveStore.getState().clearAll();
  let seed=0;while(seed<500&&getSeasonMainGameId(createConfiguredSeason('search',createSeasonConfig('grand_5d','pro',seed)))!=='blindAuction')seed++;
  useSeasonStore.getState().startSeason(createSeasonConfig('grand_5d','pro',seed));useSeasonStore.getState().enterMain();
  const host=useSeasonStore.getState(),s=host.season,players=s.players.filter(p=>p.isAlive),state=getMainPlugin('blindAuction').createInitialState({players,contracts:s.contracts,relationships:s.relationships,socialSignals:s.socialSignals,day:s.day,matchId:s.mainMatchId,difficulty:'pro',rngSeed:s.rngSeed});
  const runtime:PluginRuntimeSnapshot={pluginId:'blindAuction',matchId:s.mainMatchId,state,rngStep:12,profileDelta:{}};
  return {host,s,players,runtime};
}

test('v3 integrated NPC recruitment places Bai Lu in a largest available squad across seeded campaigns',()=>{
  for(let seed=0;seed<36;seed++){
    const s=season(seed),groups=s.m2!.npcSquads,own=groups.find(g=>g.members.includes('su-wan'));
    assert.ok(own,`seed ${seed}`);assert.equal(own.members.length,Math.max(...groups.map(g=>g.members.length)),`seed ${seed}`);
    assert.equal(new Set(groups.flatMap(g=>g.members)).size,groups.reduce((n,g)=>n+g.members.length,0));assert.ok(groups.every(g=>g.members.length>=2&&g.members.length<=3));
  }
});
test('v3 real tactical proposals advance modular speech history without consuming a second negotiation draw',()=>{
  const s=room(auctionSeason(),'lin-mo'),before=s.players.find(p=>p.id==='lin-mo')!.psyche!.dialogue.cursor,next=proposeTactic(s,{type:'auction_yield',targetIds:['lin-mo'],roundsCovered:5}),record=next.m2!.negotiations.at(-1)!,target=next.players.find(p=>p.id==='lin-mo')!;
  assert.ok(target.psyche!.dialogue.cursor>before);assert.ok(record.outcome.dialogueLine.includes('盲注竞拍'));assert.equal(next.actionPoints,s.actionPoints-1);assert.equal(next.rngStep,s.rngStep);
  const again=proposeTactic(s,{type:'auction_yield',targetIds:['lin-mo'],roundsCovered:5});assert.deepEqual(again.m2!.negotiations,next.m2!.negotiations);assert.equal(again.m2!.rngStep,next.m2!.rngStep);
});
test('v3 counteroffer preserves its concrete deposit or duration after modular voice and acceptance',()=>{
  let pending:SeasonState|undefined;
  for(let seed=0;seed<100&&!pending;seed++){
    let s=room(auctionSeason(seed),'lin-mo');s={...s,players:s.players.map(p=>p.isHuman?{...p,pieces:Array.from({length:3},(_,i)=>({id:`human-${i}`,source:'TRADE' as const,glyphId:'NONE' as const,isFlipped:false,rotation:0 as const}))}:p)};
    const trial=proposeTactic(s,{type:'auction_yield',targetIds:['lin-mo'],roundsCovered:5});if(trial.m2!.pendingNegotiationId)pending=trial;
  }
  assert.ok(pending);const counter=pending.m2!.negotiations.at(-1)!,concrete=counter.outcome.dialogueLine.split('\n').at(-1)!;
  assert.ok(/保证金|前\d+轮|拉进来/.test(concrete));assert.ok(counter.outcome.counterProposal);const agreed=respondNegotiation(pending,'accept'),signed=agreed.m2!.negotiations.at(-1)!;
  assert.equal(signed.state,'signed');assert.ok(signed.outcome.dialogueLine.includes('条件已确认'));assert.ok(signed.outcome.dialogueLine.includes(`${signed.proposal.depositPieces}枚保证金`));assert.equal(agreed.actionPoints,pending.actionPoints);
});
test('v3 reporter rejects only after an attested EXPOSE receipt and never treats an unverified rumor as truth',()=>{
  const s=season(),base:MainSocialSignal={id:'unverified-rumor',day:1,kind:'RUMOR',observerId:'xia-zhi',subjectId:'human',stance:'DECEPTIVE',weight:.8,truthful:false};
  for(const signal of [base,{...base,truthful:true},{...base,id:'exposed-1-other-human-test',truthful:true},{...base,id:'exposed-1-xia-zhi-human-test',truthful:false}]){
    const next=applyVerifiedReporterMemories({...s,socialSignals:[signal]}),reporter=next.players.find(p=>p.id==='xia-zhi')!;assert.equal(reporter.psyche!.caughtPlayerLying,false);assert.equal(getBehaviorPolicy(reporter).rejectPlayerOffers,false);
  }
  const known=applyVerifiedReporterMemories({...s,socialSignals:[{...base,id:'exposed-1-xia-zhi-human-attested',truthful:true}]}),reporter=known.players.find(p=>p.id==='xia-zhi')!;
  assert.equal(reporter.psyche!.caughtPlayerLying,true);assert.equal(getBehaviorPolicy(reporter).rejectPlayerOffers,true);assert.deepEqual(applyVerifiedReporterMemories(known).players,known.players);
});
test('v3 endless settlement carries actual wrapped cognition and acquired insight reports independently of game snapshots',()=>{
  const run=active(),before=JSON.stringify(run),npc=run.current.players.find(p=>!p.isHuman)!,done=settleEndless(run,result(run.current),run.current.matchId);
  assert.equal(JSON.stringify(run),before);assert.equal(done.stage,'REWARD');assert.ok(done.psycheByActor![npc.id]!.memoryTags.some(m=>m.id==='carry-memory:humiliated_in_dm'));assert.equal(done.mindHistory!.length,1);assert.equal(done.mindHistory![0]!.state,null);assert.equal((done.mindHistory![0]!.ui!.mindReading as InsightRuntime).insightRemaining,1);assert.equal(done.current.runtime!.rngStep,9);assert.equal(done.pieces.length,4);
  assert.equal(settleEndless(done,result(run.current),run.current.matchId),done);assert.equal(done.mindHistory!.length,1);
});
test('v3 defeated endless runs preserve psychological receipts for final review without granting victory rewards',()=>{
  const run=active(13),done=settleEndless(run,result(run.current,false),run.current.matchId);assert.equal(done.stage,'FINISHED');assert.equal(done.streak,0);assert.equal(done.pieces.length,3);assert.equal(done.cards.length,0);assert.equal(done.mindHistory!.length,1);assert.ok(Object.keys(done.psycheByActor!).length>=2);
});
test('v3 returning endless opponents use saved cognition while a newly drawn table keeps its own private RNG seed',()=>{
  let found=false;
  for(let seed=0;seed<40&&!found;seed++){
    const run=active(seed),npc=run.current.players.find(p=>!p.isHuman)!,done=settleEndless(run,result(run.current),run.current.matchId),next=advanceEndless(done),returning=next.current.players.find(p=>p.id===npc.id);if(!returning)continue;
    assert.equal(next.current.runtime,null);assert.deepEqual(returning.psyche,done.psycheByActor![npc.id]);assert.ok(returning.psyche!.memoryTags.some(m=>m.kind==='humiliated_in_dm'));assert.equal(next.mindHistory![0]!.matchId,run.current.matchId);assert.notEqual(next.current.seed,run.current.seed);found=true;
  }
  assert.ok(found,'a seeded two-layer fixture includes a returning opponent');
});
test('v3 real endless mode serialization restores cognition, spent insight and completed-layer filters',()=>{
  const run=active(),done=settleEndless(run,result(run.current),run.current.matchId),parsed=parseModeSaves(serializeModeSaves({...emptyModeSaves(),endless:done}));assert.equal(parsed.notice,null);const restored=parsed.state.endless!;
  for(const [id,psyche] of Object.entries(done.psycheByActor!))assert.deepEqual(restored.psycheByActor![id],psyche);assert.equal(Object.keys(restored.psycheByActor!).length,8);assert.deepEqual(restored.mindHistory,done.mindHistory);assert.equal((restored.mindHistory![0]!.ui!.mindReading as InsightRuntime).insightRemaining,1);
  const polluted={...done,mindHistory:[...done.mindHistory!,{...done.mindHistory![0]!,matchId:'other-run-round-1'}, {...done.mindHistory![0]!,matchId:`${done.id}-round-999`}]};
  const clean=parseModeSaves(JSON.stringify({...emptyModeSaves(),endless:polluted}));assert.equal(clean.notice,null);assert.equal(clean.state.endless!.mindHistory!.length,1);
});
test('v3 actual campaign manual slot restores insight balance and clues while stale epoch callbacks are rejected',async()=>{
  const {host,s,players,runtime}=startStore();
  try{
    const ctx={players,matchId:s.mainMatchId,gameId:'blindAuction',day:1,seed:s.rngSeed!},wrapped=evolveMatchRuntime(runtime,ctx),actor=mindActors(wrapped,ctx)[0]!,insight=performMindAction(createInsightRuntime(s.mainMatchId,'pro'),{kind:'INSIGHT',actorId:actor.id,token:'slot-insight',round:1,day:1,gameId:'blindAuction',seed:s.rngSeed!,betweenRounds:true},actor)!,saved={...wrapped,ui:{...wrapped.ui,mindReading:insight.runtime}};
    host.checkpointRuntime(saved,host.loadEpoch);await flush();assert.equal(useSeasonStore.getState().saveRun('slot_3'),true);assert.equal(useSeasonStore.getState().loadRun('slot_3'),true);await flush();
    const loaded=useSeasonStore.getState(),checkpoint=loaded.runtimeSnapshots[s.mainMatchId]!,reading=checkpoint.ui!.mindReading as InsightRuntime;
    assert.equal(reading.insightRemaining,1);assert.equal(reading.clues.length,1);assert.equal(reading.clues[0]!.actorId,actor.id);assert.ok(loaded.loadEpoch>host.loadEpoch);
    loaded.checkpointRuntime({...saved,rngStep:999,ui:{...saved.ui,mindReading:createInsightRuntime(s.mainMatchId)}},host.loadEpoch);assert.equal(useSeasonStore.getState().runtimeSnapshots[s.mainMatchId],checkpoint);
  }finally{useSeasonStore.getState().discardRun();useSaveStore.getState().clearAll();}
});
test('v3 unwrapped legacy campaign checkpoints remain byte-for-byte preserved and do not mutate psychological state',async()=>{
  const {host,s,runtime}=startStore();
  try{const before=s.players.map(p=>p.psyche);host.checkpointRuntime(runtime,host.loadEpoch);await flush();const current=useSeasonStore.getState();assert.equal(current.runtimeSnapshots[s.mainMatchId],runtime);assert.deepEqual(current.runtimeSnapshots[s.mainMatchId],runtime);assert.deepEqual(current.season.players.map(p=>p.psyche),before);assert.equal(current.season.relationships,s.relationships);}
  finally{useSeasonStore.getState().discardRun();useSaveStore.getState().clearAll();}
});
