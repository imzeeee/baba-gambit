import test from 'node:test';
import assert from 'node:assert/strict';
import {createSeason,createConfiguredSeason,social} from '../src/season/engine';
import {createSeasonConfig} from '../src/v2/types';
import {createSeasonTelemetry,readSeasonTelemetry,normalizeSeasonTelemetry,resolveSeasonEnding,syncSeasonTelemetry,observeSeasonRuntime,observeSeasonMainResult} from '../src/story/seasonEndings';
import {startColdroom,syncColdroom} from '../src/story/campaign';
import {useSeasonStore} from '../src/store/useSeasonStore';
import {cloneRunSnapshot,createSaveRecord,parseSaveSlots,serializeSaveSlots,emptySaveSlots,type RunSnapshot} from '../src/v2/saves';
import type {SeasonState} from '../src/types/season';
import type {MainMatchResult} from '../src/types/mainMatch';
import type {PluginRuntimeSnapshot} from '../src/v2/pluginTypes';
import {ensureCampaignIntrigue,applyCampaignIntel} from '../src/v3/intrigue/campaign';
import {grantIntelChips} from '../src/v3/intrigue/intel';

const base=()=>createConfiguredSeason('v45-observed',createSeasonConfig('grand_5d','pro',450));
function terminal(win=true,day=5):SeasonState {
  const s=base();return {...s,day,phase:'SEASON_END',endReason:win?'CHAMPION':'HUMAN_ELIMINATED',championId:win?'human':null,
    players:s.players.map(p=>({...p,isAlive:win?p.isHuman:!p.isHuman})),seasonTelemetry:{...createSeasonTelemetry(),roundsSurvived:day}};
}
const run=(season:SeasonState):RunSnapshot=>({season,runtimeSnapshots:{},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:1});
const runtime=(s:SeasonState,events:unknown[],matchId=s.mainMatchId||`${s.sessionId}-main-1`):PluginRuntimeSnapshot=>({pluginId:'blindAuction',matchId,rngStep:0,
  state:{get privateCard(){throw new Error('telemetry must never inspect the private engine checkpoint');}},profileDelta:{},ui:{aiKernel:{profile:{version:1,events}}}});
const event=(id:string,values:Record<string,number>,visibility='public')=>({id,gameId:'blindAuction',round:1,visibility,values});

test('v4.5 resolver covers all five branches and gives first-round loss precedence',()=>{
  assert.equal(resolveSeasonEnding(terminal(false,1)),'hidden_speedrun_fries');
  assert.equal(resolveSeasonEnding(terminal(false,2)),'ending_eliminated');
  const win=terminal();
  assert.equal(resolveSeasonEnding({...win,seasonTelemetry:{...win.seasonTelemetry!,cooperationCount:2}}),'hidden_uprising');
  assert.equal(resolveSeasonEnding(win),'hidden_forgotten_root');
  assert.equal(resolveSeasonEnding({...win,seasonTelemetry:{...win.seasonTelemetry!,playerDeathMatchCount:1}}),'ending_solanine');
  assert.equal(resolveSeasonEnding({...terminal(false,1),seasonTelemetry:{...createSeasonTelemetry(),cooperationCount:99}}),'hidden_speedrun_fries');
});
test('cooperative ending wins ties, a single betrayal blocks it, aggression threshold uses season day',()=>{
  const s=terminal();
  assert.equal(resolveSeasonEnding({...s,seasonTelemetry:{...s.seasonTelemetry!,cooperationCount:2,playerDeathMatchCount:0}}),'hidden_uprising');
  assert.equal(resolveSeasonEnding({...s,seasonTelemetry:{...s.seasonTelemetry!,cooperationCount:2,betrayalCount:1,playerDeathMatchCount:1}}),'ending_solanine');
  for(const day of [3,5]){
    const t=terminal(true,day);
    assert.equal(resolveSeasonEnding({...t,seasonTelemetry:{...t.seasonTelemetry!,aggressiveActionCount:day}}),'hidden_forgotten_root');
    assert.equal(resolveSeasonEnding({...t,seasonTelemetry:{...t.seasonTelemetry!,aggressiveActionCount:day+1}}),'ending_solanine');
  }
});
test('pure, active, nonchampion and mirror branches never gain a new narrative ending',()=>{
  const s=terminal();
  for(const change of [{phase:'OVERRIDE' as const},{phase:'MAIN_MATCH' as const},{ending:'TRUE' as const},{ending:'MIRROR_DEFEAT' as const},{championId:'lin-mo'},
    {config:createSeasonConfig({...s.config,playMode:'pure'})}])assert.equal(resolveSeasonEnding({...s,...change}),null);
});
test('historical missing telemetry defaults to zero without inventing a hidden ending',()=>{
  for(const win of [true,false]){
    const old=terminal(win,1);delete old.seasonTelemetry;delete old.seasonTelemetryEventIds;delete old.seasonTelemetryComplete;delete old.finalDeathMatchCount;delete old.ingredientBanter;
    const before=structuredClone(old),normalized=cloneRunSnapshot(run(old)).season;
    assert.deepEqual(normalized.seasonTelemetry,createSeasonTelemetry());assert.equal(normalized.seasonTelemetryComplete,false);
    assert.equal(normalized.finalDeathMatchCount,0);assert.deepEqual(normalized.ingredientBanter,{seenIds:[],lastTriggeredRound:null});
    assert.deepEqual(normalized.players,before.players);assert.deepEqual(normalized.relationships,before.relationships);assert.equal(normalized.rngStep,before.rngStep);
    assert.equal(resolveSeasonEnding(normalized),win?'ending_solanine':'ending_eliminated');
    assert.equal(normalizeSeasonTelemetry(normalized).seasonTelemetryComplete,false);
  }
  assert.deepEqual(readSeasonTelemetry({betrayalCount:-1,cooperationCount:NaN,roundsSurvived:1.5}),createSeasonTelemetry());
});
test('a resumed legacy first-round run can earn speedrun only from a new actual loss settlement',()=>{
  const old=base();delete old.seasonTelemetry;delete old.seasonTelemetryComplete;
  const previous=normalizeSeasonTelemetry({...old,phase:'DEATH_MATCH',duelId:1,eliminationPair:['human',old.players[1]!.id]});
  const lost=syncSeasonTelemetry(previous,{...previous,phase:'SEASON_END',endReason:'HUMAN_ELIMINATED',settledDuelIds:[1],players:previous.players.map(p=>p.isHuman?{...p,isAlive:false}:p)});
  assert.equal(lost.seasonTelemetryComplete,false);assert.equal(resolveSeasonEnding(lost),'hidden_speedrun_fries');
});
test('season telemetry and banter progress survive all save slots with exact idempotency receipts',()=>{
  const s=base();s.seasonTelemetry={betrayalCount:1,cooperationCount:3,playerDeathMatchCount:2,aggressiveActionCount:7,roundsSurvived:4};
  s.seasonTelemetryEventIds=['death-entry:1','aggression:some-public-event'];s.finalDeathMatchCount=2;
  s.ingredientBanter={seenIds:['wagyu_radish'],lastTriggeredRound:1};
  const slots=emptySaveSlots();for(const id of ['autosave','slot_1','slot_2','slot_3'] as const)slots[id]=createSaveRecord(id,run(s));
  const parsed=parseSaveSlots(serializeSaveSlots(slots));assert.equal(parsed.notice,null);
  for(const saved of Object.values(parsed.slots)){assert.deepEqual(saved!.snapshot.season.seasonTelemetry,s.seasonTelemetry);assert.deepEqual(saved!.snapshot.season.seasonTelemetryEventIds,s.seasonTelemetryEventIds);assert.equal(saved!.snapshot.season.finalDeathMatchCount,2);assert.deepEqual(saved!.snapshot.season.ingredientBanter,s.ingredientBanter);}
});
test('real accepted public agreements count once, refusal and NPC-only agreements do not count',()=>{
  let s=createSeason('agreement');
  const action={kind:'ALLIANCE' as const,targetId:s.players[1]!.id,scope:'NO_ATTACK' as const};
  const accepted=social(s,action,()=>0),counted=syncSeasonTelemetry(s,accepted);
  assert.equal(counted.seasonTelemetry?.cooperationCount,1);assert.equal(syncSeasonTelemetry(s,counted).seasonTelemetry?.cooperationCount,1);
  const refused=Array.from({length:100},(_,i)=>social(s,action,()=>(i+.5)/100)).find(next=>next.contracts.length===0)!;
  assert.ok(refused);assert.equal(syncSeasonTelemetry(s,refused).seasonTelemetry?.cooperationCount,0);
  s={...s,contracts:[{id:'npc-only',dayCreated:1,members:[s.players[1]!.id,s.players[2]!.id],isBroken:false,scope:'NO_ATTACK',plannedBetrayerIds:[]}]};
  assert.equal(syncSeasonTelemetry(createSeason('agreement'),s).seasonTelemetry?.cooperationCount,0);
});
test('main contract proofs and the public profiler bridge deduplicate the same kept/broken facts',()=>{
  let s=base();s.mainMatchId=`${s.sessionId}-main-1`;s.settledMainMatchIds=[s.mainMatchId];
  const npc=s.players[1]!.id,contractId='test-public-pact';
  s.contracts=[{id:contractId,dayCreated:1,members:['human',npc],scope:'COOP_VOTE',isBroken:false,plannedBetrayerIds:[]}];
  const result={matchId:s.mainMatchId,breaches:[{contractId,betrayerId:'human',round:2}],keptPacts:[{contractId,round:1}]} as MainMatchResult;
  const r=runtime(s,[event(`${s.mainMatchId}:1:human:pact_kept:${contractId}`,{betrayalRate:0}),event(`${s.mainMatchId}:2:human:pact_broken:${contractId}`,{betrayalRate:1})]);
  let counted=observeSeasonMainResult(s,result);counted=observeSeasonRuntime(counted,r);counted=observeSeasonMainResult(counted,result);counted=observeSeasonRuntime(counted,r);
  assert.equal(counted.seasonTelemetry?.cooperationCount,1);assert.equal(counted.seasonTelemetry?.betrayalCount,1);
  assert.equal(counted.seasonTelemetry?.aggressiveActionCount,1);
  const npcBreach={...result,breaches:[{contractId:'npc-pact',betrayerId:npc,round:1}],keptPacts:[]};
  assert.equal(observeSeasonMainResult(s,npcBreach).seasonTelemetry?.betrayalCount,0);
});

test('spreading a rumor against a known current ally counts a real betrayal once',()=>{
 const s=base(),ally=s.players[1]!.id,target=s.players[2]!.id;
 s.contracts=[{id:'known-ally',dayCreated:1,members:['human',ally],scope:'NO_ATTACK',isBroken:false,plannedBetrayerIds:[]}];
 const action={kind:'RUMOR' as const,targetId:target,rumorTargetId:ally};
 const raw=social(s,action,()=>0),next=syncSeasonTelemetry(s,raw,false,action);
 assert.equal(next.seasonTelemetry?.betrayalCount,1);assert.equal(syncSeasonTelemetry(s,next,false,action).seasonTelemetry?.betrayalCount,1);
 assert.equal(syncSeasonTelemetry(s,{...s},false,action).seasonTelemetry?.betrayalCount,0);
 assert.equal(syncSeasonTelemetry(s,raw,true,action).seasonTelemetry?.betrayalCount,0);
});
test('a rumor about an unaffiliated rival or an expired promise does not fabricate alliance betrayal',()=>{
 const s=base(),ally=s.players[1]!.id,target=s.players[2]!.id,action={kind:'RUMOR' as const,targetId:target,rumorTargetId:ally};
 const raw=social(s,action,()=>0);assert.equal(syncSeasonTelemetry(s,raw,false,action).seasonTelemetry?.betrayalCount,0);
 const old={...s,contracts:[{id:'old-ally',dayCreated:0,members:['human',ally] as [string,string],scope:'NO_ATTACK' as const,isBroken:false,plannedBetrayerIds:[]}]};
 assert.equal(syncSeasonTelemetry(old,social(old,action,()=>0),false,action).seasonTelemetry?.betrayalCount,0);
});

test('completed protective intel promises count cooperation and coercing an actual ally blocks zero-betrayal honors',()=>{
 let s=ensureCampaignIntrigue(base());const ally=s.players[1]!.id;
 s={...s,intrigue:{...s.intrigue!,intel:grantIntelChips(s.intrigue!.intel,[ally],1)}};
 const chipId=s.intrigue!.intel.chips[0]!.id;
 const protectedState=applyCampaignIntel(s,{kind:'protect',chipId}),counted=syncSeasonTelemetry(s,protectedState);
 assert.equal(counted.seasonTelemetry?.cooperationCount,1);assert.equal(syncSeasonTelemetry(s,counted).seasonTelemetry?.cooperationCount,1);
 const allied={...s,contracts:[{id:'trusted-chip-target',dayCreated:1,members:['human',ally] as [string,string],scope:'NO_ATTACK' as const,isBroken:false,plannedBetrayerIds:[]}]};
 const gameId=allied.mainSchedule![0];
 // Pick a known supported game so the original coercion action is validated by its own engine.
 const legal={...allied,mainSchedule:['blindAuction',...allied.mainSchedule!.slice(1)]};assert.ok(gameId);
 const coerced=applyCampaignIntel(legal,{kind:'blackmail',chipId,command:{kind:'YIELD_AUCTION'}});
 assert.equal(syncSeasonTelemetry(legal,coerced).seasonTelemetry?.betrayalCount,1);
});
test('only observed high-risk actions and revealed bluffs count, including an enriched later reveal',()=>{
  const s=base(),id=`${s.sessionId}-main-1`;
  const r=runtime(s,[event(`${id}:1:human:bet`,{aggressionRate:.8}),event(`${id}:1:human:fold`,{aggressionRate:0}),
    event(`${id}:1:human:sealed`,{bluffRate:1}),event(`${id}:1:human:low`,{aggressionRate:.5}),event('foreign:1',{aggressionRate:1})]);
  let counted=observeSeasonRuntime(s,r);assert.equal(counted.seasonTelemetry?.aggressiveActionCount,1);
  counted=observeSeasonRuntime(counted,r);assert.equal(counted.seasonTelemetry?.aggressiveActionCount,1);
  const reveal=runtime(s,[event(`${id}:1:human:low`,{aggressionRate:.5,bluffRate:1},'revealed')]);
  counted=observeSeasonRuntime(counted,reveal);assert.equal(counted.seasonTelemetry?.aggressiveActionCount,2);
  assert.equal(observeSeasonRuntime(counted,reveal).seasonTelemetry?.aggressiveActionCount,2);
});
test('player nominations count actual broken promises, not an NPC betraying the player',()=>{
  const s=base(),npc=s.players[1]!.id;
  const pact={id:'nomination-pact',members:['human',npc] as [string,string],scope:'NO_ATTACK' as const,dayCreated:1,isBroken:false,plannedBetrayerIds:[]};
  const previous:SeasonState={...s,phase:'ELIMINATION_PICK',contracts:[pact],mainResult:{winnerId:s.players[2]!.id,loserId:'human',detainedPlayerId:npc,rankingIds:s.players.map(p=>p.id)}};
  const raw:SeasonState={...previous,phase:'DEATH_MATCH_SELECT',duelId:1,eliminationPair:['human',npc],contracts:[{...pact,isBroken:true}]};
  const next=syncSeasonTelemetry(previous,raw);assert.equal(next.seasonTelemetry?.betrayalCount,1);assert.equal(next.seasonTelemetry?.playerDeathMatchCount,1);
  assert.equal(syncSeasonTelemetry(previous,next).seasonTelemetry?.betrayalCount,1);
  assert.equal(syncSeasonTelemetry({...previous,mainResult:{...previous.mainResult!,loserId:npc}},raw).seasonTelemetry?.betrayalCount,0);
});
test('regular and forced final entries are separate and selection rerenders cannot double-count',()=>{
  const s=base(),npc=s.players[1]!.id;
  const raw:SeasonState={...s,phase:'DEATH_MATCH_SELECT',duelId:1,eliminationPair:['human',npc]};
  const regular=syncSeasonTelemetry(s,raw);assert.equal(regular.seasonTelemetry?.playerDeathMatchCount,1);
  assert.equal(syncSeasonTelemetry(regular,{...regular,phase:'DEATH_MATCH'}).seasonTelemetry?.playerDeathMatchCount,1);
  const final=syncSeasonTelemetry(s,{...raw,finalStage:'FINAL',day:5});
  assert.equal(final.seasonTelemetry?.playerDeathMatchCount,0);assert.equal(final.finalDeathMatchCount,1);
  assert.equal(syncSeasonTelemetry(s,final).finalDeathMatchCount,1);
  const settled=syncSeasonTelemetry(final,{...final,phase:'SEASON_END',settledDuelIds:[1]});assert.equal(settled.seasonTelemetry?.roundsSurvived,5);
  const semifinal=syncSeasonTelemetry(s,{...raw,finalStage:'SEMIFINAL',day:5});
  const second=syncSeasonTelemetry(semifinal,{...semifinal,duelId:2,finalStage:'FINAL'});assert.equal(second.finalDeathMatchCount,2);assert.equal(second.seasonTelemetry?.playerDeathMatchCount,0);
});
test('debug, pure and developer fixtures cannot feed behavior telemetry',()=>{
  const s=base(),r=runtime(s,[event(`${s.sessionId}-main-1:1:human:raise`,{aggressionRate:1})]);
  assert.strictEqual(observeSeasonRuntime(s,r,true),s);
  const pure={...s,config:createSeasonConfig({...s.config,playMode:'pure'})};assert.strictEqual(observeSeasonRuntime(pure,r),pure);
  const dev={...s,developerSkipMain:true};assert.strictEqual(observeSeasonRuntime(dev,r),dev);
  assert.strictEqual(syncSeasonTelemetry(s,{...s,contracts:[]},true).seasonTelemetry,s.seasonTelemetry);
});
test('campaign context queues hidden scenes while standard and mirror four-act routes stay intact',()=>{
  const themed=startColdroom(base());
  const hidden=syncColdroom({...terminal(),coldroom:true,storyState:themed.storyState});
  assert.deepEqual(hidden.storyState?.queue.filter(q=>q.sceneId.startsWith('ending_')).map(q=>q.sceneId),['ending_root_rejected','ending_root_sprout']);
  const standard=syncColdroom({...terminal(),coldroom:true,storyState:themed.storyState,seasonTelemetryComplete:false});
  assert.equal(standard.storyState?.queue.filter(q=>q.sceneId.startsWith('ending_')).length,4);
  const mirror=syncColdroom({...terminal(),coldroom:true,storyState:themed.storyState,ending:'TRUE'});
  assert.equal(mirror.storyState?.queue.filter(q=>q.sceneId.startsWith('ending_')).length,4);
});
test('live banter trigger preserves RNG, persists one opportunity per season day and restores exactly',()=>{
  const original=useSeasonStore.getState();
  try{
    const s=startColdroom(base());useSeasonStore.setState({season:s,hasRun:false,debugSession:false});
    const rngStep=s.rngStep,banter=useSeasonStore.getState().playIngredientBanter();assert.ok(banter);
    const played=useSeasonStore.getState().season;assert.equal(played.rngStep,rngStep);assert.deepEqual(played.ingredientBanter?.seenIds,[banter.id]);
    assert.equal(useSeasonStore.getState().playIngredientBanter(),null);
    useSeasonStore.setState({season:cloneRunSnapshot(run(played)).season});assert.equal(useSeasonStore.getState().playIngredientBanter(),null);
    useSeasonStore.setState({season:{...s,phase:'DEATH_MATCH_SELECT',eliminationPair:[...banter.participants] as [string,string]}});
    assert.equal(useSeasonStore.getState().playIngredientBanter()?.id,banter.id);
  }finally{useSeasonStore.setState(original);}
});
test('pure, inactive and isolated debug banter trigger never changes the season receipt',()=>{
  const original=useSeasonStore.getState();
  try{
    const s=startColdroom(base());
    for(const patch of [{debugSession:true},{season:{...s,config:createSeasonConfig({...s.config,playMode:'pure'})}},{season:{...s,phase:'SEASON_END' as const}}]){
      useSeasonStore.setState({season:s,hasRun:false,debugSession:false,...patch});
      const before=useSeasonStore.getState().season;assert.equal(useSeasonStore.getState().playIngredientBanter(),null);assert.strictEqual(useSeasonStore.getState().season,before);
    }
  }finally{useSeasonStore.setState(original);}
});

for(const mode of ['compact_3d','grand_5d'] as const)test(`${mode} normal formal season route can avoid regular duels, play the required final and earn quiet ending`,()=>{
  const original=useSeasonStore.getState();
  try{
    useSeasonStore.getState().startSeason(createSeasonConfig(mode,'pro',450));
    let guard=0;
    while(useSeasonStore.getState().season.phase!=='SEASON_END'&&guard++<100){
      let s=useSeasonStore.getState().season;
      if(s.phase==='PRE_MATCH_SOCIAL')useSeasonStore.getState().enterMain();
      else if(s.phase==='MAIN_MATCH'){
        const rankingIds=['human',...s.players.filter(p=>p.isAlive&&!p.isHuman).map(p=>p.id)];
        const result:MainMatchResult={gameId:s.mainSchedule![s.day-1]!,matchId:s.mainMatchId,rankingIds,winnerIds:['human'],loserId:rankingIds.at(-1)!,breaches:[],pieceRewards:{},summaryLog:[],playerStatsDelta:{bluffsAttempted:0,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:0}};
        useSeasonStore.getState().completeMain(result,s.sessionId,s.mainMatchId);
      }else if(s.phase==='ELIMINATION_PICK')useSeasonStore.getState().nominate();
      else if(s.phase==='DEATH_MATCH_SELECT')useSeasonStore.getState().chooseDeath(s.eliminationPair!.includes('human')?s.deathCandidates![0]:undefined);
      else if(s.phase==='DEATH_MATCH'){
        const pair=s.eliminationPair!,winner=pair.includes('human')?'human':pair[0],loser=pair.find(id=>id!==winner)!;
        const result={winnerIds:[winner],loserId:loser,pieceRewards:{},summaryLog:[],playerStatsDelta:{bluffsAttempted:0,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:0}};
        useSeasonStore.getState().complete(result,s.sessionId,s.duelId);
        useSeasonStore.getState().complete(result,s.sessionId,s.duelId);
      }else if(s.phase==='NIGHT_SHIFT')useSeasonStore.getState().advance();
      else assert.fail(`unexpected phase ${s.phase}`);
      assert.equal(useSeasonStore.getState().error,null);
    }
    const ended=useSeasonStore.getState().season;
    assert.equal(ended.phase,'SEASON_END');assert.equal(ended.championId,'human');assert.equal(ended.seasonTelemetry?.playerDeathMatchCount,0);
    assert.equal(ended.finalDeathMatchCount,1);assert.equal(ended.seasonTelemetry?.roundsSurvived,mode==='grand_5d'?5:3);
    assert.equal(resolveSeasonEnding(ended),'hidden_forgotten_root');
  }finally{useSeasonStore.getState().exitGlobalDebug();useSeasonStore.setState(original);}
});
