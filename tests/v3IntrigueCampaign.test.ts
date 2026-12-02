import assert from 'node:assert/strict';
import test from 'node:test';
import {createConfiguredSeason,createSeason,enterMainMatch,completeMainMatch} from '../src/season/engine';
import {createSeasonConfig} from '../src/v2/types';
import type {SeasonState} from '../src/types/season';
import type {PieceItem} from '../src/types/game';
import type {PluginRuntimeSnapshot} from '../src/v2/pluginTypes';
import {ensureCampaignPsychology,psycheMap} from '../src/v3/psychology/campaign';
import {resolveIntelDirective,getIntelTarget} from '../src/v3/intrigue/intel';
import {ensureCampaignIntrigue,readCampaignIntrigue,applyCampaignIntel,syncCampaignIntrigue,takeRuntimeBook,transferLoopholePiece,addCampaignClue,settleHedgePieces} from '../src/v3/intrigue/campaign';
import {isRunSnapshot,type RunSnapshot} from '../src/v2/saves';
import {createSaveStore} from '../src/store/useSaveStore';
import {markRuleClause} from '../src/v3/intrigue/rulebook';
import {ensureM2} from '../src/m2/engine';
import {useSeasonStore} from '../src/store/useSeasonStore';
import {useDossierStore} from '../src/store/useDossierStore';
import {enableM5Plugins} from '../src/m5/register';
import {getMainPlugin} from '../src/minigames/registry';
import {getModifier} from '../src/m6/modifiers';
import type {MainMatchResult} from '../src/types/mainMatch';
import {declareAuctionInterest,prepareAuctionBids} from '../src/minigames/blindAuction/engine';
import {createSeededRng} from '../src/utils/rng';
import {evolveMatchRuntime,mindActors} from '../src/v3/psychology/runtime';
import {createInsightRuntime,performMindAction,type InsightRuntime} from '../src/v3/psychology/mindReading';
import {executeLoophole} from '../src/v3/intrigue/loopholes';
import {declareMinorityRound,lockMinorityVote,resolveMinorityRound,advanceMinorityRound,getMinorityResult,type MinorityState} from '../src/minigames/minorityGame/engine';

enableM5Plugins();

const piece=(id:string):PieceItem=>({id,source:'TRADE',glyphId:'D',isFlipped:true,rotation:90});
const base=(mode:'grand_5d'|'compact_3d'='grand_5d')=>ensureCampaignPsychology(createConfiguredSeason(`intrigue-${mode}`,createSeasonConfig(mode,'pro',170)));
const funded=(mode:'grand_5d'|'compact_3d'='grand_5d')=>{const s=base(mode);return {...s,mainSchedule:['blindAuction',...s.mainSchedule!.slice(1)] as SeasonState['mainSchedule'],players:s.players.map(p=>({...p,pieces:[piece(`piece-${p.id}`)]}))};};
const current=(s:SeasonState,id='lin-mo')=>s.players.find(p=>p.id===id)!;
const chip=(s:SeasonState,id='lin-mo')=>s.intrigue!.intel.chips.find(c=>c.targetActorId===id)!;
const edges=(s:SeasonState)=>Object.values(s.relationships).reduce((n,row)=>n+Object.keys(row).length,0);
const amount=(s:{players:SeasonState['players']})=>s.players.reduce((n,p)=>n+p.pieces.length,0);
const run=(season:SeasonState):RunSnapshot=>({season,runtimeSnapshots:{},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:2});

test('v3 intrigue configured v2 saves receive safe defaults without money, schedule, AP or RNG changes',()=>{
  const old=funded(),before=JSON.stringify(old),upgraded=ensureCampaignIntrigue(old);
  assert.equal(JSON.stringify(old),before);assert.deepEqual(upgraded.intrigue,readCampaignIntrigue(undefined));assert.deepEqual(upgraded.players,old.players);assert.deepEqual(upgraded.relationships,old.relationships);assert.deepEqual(upgraded.mainSchedule,old.mainSchedule);assert.equal(upgraded.rngSeed,old.rngSeed);assert.equal(upgraded.rngStep,old.rngStep);assert.equal(upgraded.actionPoints,old.actionPoints);
});
test('v3 intrigue plain v1 fixture remains untouched until a configured campaign opts in',()=>{
  const old=createSeason('v1');assert.equal(ensureCampaignIntrigue(old),old);assert.equal(syncCampaignIntrigue(old,old,[]),old);
});
test('v3 intrigue malformed optional containers repair independently without losing valid core state',()=>{
  const old=funded(),upgraded=ensureCampaignIntrigue({...old,intrigue:{intel:'bad',book:{marks:'bad',clues:[null]}} as never});
  assert.deepEqual(upgraded.intrigue,readCampaignIntrigue(undefined));assert.equal(amount(upgraded),8);assert.deepEqual(upgraded.relationships,old.relationships);
});
test('v3 intrigue grants only present NPC secrets, preserving six/eight roster and30/56 edges',()=>{
  for(const mode of ['grand_5d','compact_3d'] as const){const s=funded(mode),ids=s.players.filter(p=>!p.isHuman).map(p=>p.id),up=ensureCampaignIntrigue(s,['human','foreign',...ids]);assert.equal(up.intrigue!.intel.chips.length,s.players.length-1);assert.equal(edges(up),mode==='grand_5d'?56:30);assert.equal(up.players.length,s.players.length);assert.ok(!up.intrigue!.intel.chips.some(c=>c.targetActorId==='human'));}
});
test('v3 intrigue first-day blackmail predicts exact future mainMatchId while no main has begun',()=>{
  const old=ensureCampaignIntrigue(funded(),['lin-mo']);assert.equal(old.mainMatchId,'');
  const next=applyCampaignIntel(old,{kind:'blackmail',chipId:chip(old).id,command:{kind:'YIELD_AUCTION'}}),started=enterMainMatch(next);
  assert.equal(resolveIntelDirective(current(next),'blindAuction',`${old.sessionId}-main-1`)?.command?.kind,'YIELD_AUCTION');assert.equal(started.mainMatchId,`${old.sessionId}-main-1`);assert.ok(resolveIntelDirective(current(started),'blindAuction',started.mainMatchId));assert.equal(next.mainMatchId,'');assert.equal(next.actionPoints,old.actionPoints);
});
test('v3 intrigue card acquisition transition does not reissue spent props or advance RNG',()=>{
  const old=ensureCampaignIntrigue(funded(),['lin-mo']),used=applyCampaignIntel(old,{kind:'protect',chipId:chip(old).id}),again=syncCampaignIntrigue(old,used,['lin-mo','lin-mo']);
  assert.equal(again.intrigue!.intel.chips.length,1);assert.equal(chip(again).status,'SEALED');assert.equal(again.rngStep,old.rngStep);assert.equal(amount(again),amount(old));
});
test('v3 intrigue safety windows reject live games, ended runs and pending counteroffers',()=>{
  const old=ensureCampaignIntrigue(ensureM2(funded()),['lin-mo']),action={kind:'protect' as const,chipId:chip(old).id};
  for(const phase of ['MAIN_MATCH','DEATH_MATCH','NIGHT_SHIFT','SEASON_END'] as const)assert.throws(()=>applyCampaignIntel({...old,phase},action),/赛前/);
  assert.throws(()=>applyCampaignIntel({...old,m2:{...old.m2!,pendingNegotiationId:'pending'}},action),/反条件/);
});
test('v3 intrigue framed targeting preserves30/56 edge counts and all unrelated directional relationships',()=>{
  for(const mode of ['grand_5d','compact_3d'] as const){const old=funded(mode),npcs=old.players.filter(p=>!p.isHuman),c=npcs[0]!.id,e=npcs[1]!.id,s=ensureCampaignIntrigue(old,[c]),next=applyCampaignIntel(s,{kind:'frame',chipId:chip(s,c).id,recipientId:e});
    assert.equal(edges(next),edges(old));assert.ok(next.relationships[e]![c]!.grudge>=82);assert.deepEqual(next.relationships[c]![e],old.relationships[c]![e]);assert.equal(getIntelTarget(current(next,e),'blindAuction',`${old.sessionId}-main-1`),c);
    for(const from of Object.keys(old.relationships))for(const to of Object.keys(old.relationships[from]!))if(!(from===e&&to===c)&&!(from===c&&to==='human'))assert.deepEqual(next.relationships[from]![to],old.relationships[from]![to]);
  }
});
test('v3 intrigue optional secret gift transfers a real glyph piece and retains exact season resource total',()=>{
  const old=ensureCampaignIntrigue(funded(),['lin-mo']),gift=old.players.find(p=>p.isHuman)!.pieces[0]!,next=applyCampaignIntel(old,{kind:'protect',chipId:chip(old).id,gift:true});
  assert.equal(amount(next),amount(old));assert.equal(next.players.find(p=>p.isHuman)!.pieces.length,0);assert.deepEqual(current(next).pieces.at(-1),gift);assert.ok(current(next).psyche!.memoryTags.some(m=>m.kind==='secret_protected_by_player'));
});
test('v3 intrigue book checkpoint merges known marks and clues while stripping unknown identifiers',()=>{
  const old=ensureCampaignIntrigue(funded()),marked=markRuleClause(old.intrigue!.book,'blindAuction','blindAuction:clause-3'),first=takeRuntimeBook(old,{pluginId:'blindAuction',matchId:'r1',state:{secretBid:99},rngStep:0,profileDelta:{},ui:{rulebook:marked.state}});
  const runtime:PluginRuntimeSnapshot={pluginId:'darkHorseRace',matchId:'r2',state:{hiddenEvents:[99]},rngStep:0,profileDelta:{},ui:{rulebook:{version:1,marks:['darkHorseRace:clause-2','invented'],clues:['formulaRush','hiddenEvents']}}},next=takeRuntimeBook(first,runtime);
  assert.deepEqual(new Set(next.intrigue!.book.marks),new Set(['blindAuction:clause-3','darkHorseRace:clause-2']));assert.deepEqual(new Set(next.intrigue!.book.clues),new Set(['blindAuction','formulaRush']));assert.ok(!JSON.stringify(next.intrigue).includes('99'));assert.equal(next.rngStep,old.rngStep);
});
test('v3 intrigue absent book metadata preserves the exact original season object',()=>{
  const old=funded(),snapshot:PluginRuntimeSnapshot={pluginId:'blindAuction',matchId:'r',state:null,rngStep:0,profileDelta:{}};assert.equal(takeRuntimeBook(old,snapshot),old);
});
test('v3 intrigue room and isolation notebook clues are deterministic and safe on repeated reading',()=>{
  const old=ensureCampaignIntrigue(funded()),a=addCampaignClue(old,'room','data_wall'),b=addCampaignClue(old,'room','data_wall');assert.deepEqual(a,b);assert.equal(a.intrigue!.book.clues.length,1);assert.equal(addCampaignClue(a,'room','data_wall'),a);
  const night=addCampaignClue(old,'night');assert.equal(night.intrigue!.book.clues.length,1);assert.ok(night.log.at(-1)!.startsWith('残缺笔记'));assert.equal(night.rngStep,old.rngStep);
});
test('v3 intrigue hired saboteur payment preserves real coin identity and rejects replay',()=>{
  const old=funded(),cost={fromId:'human',toId:'lin-mo',pieceId:old.players.find(p=>p.isHuman)!.pieces[0]!.id},players=transferLoopholePiece(old.players,cost)!;
  assert.equal(amount({players}),amount(old));assert.equal(players.find(p=>p.id==='human')!.pieces.length,0);assert.deepEqual(players.find(p=>p.id==='lin-mo')!.pieces.at(-1),old.players.find(p=>p.isHuman)!.pieces[0]);assert.equal(transferLoopholePiece(players,cost),null);
});
test('v3 intrigue invalid hire targets cannot take coins from arbitrary or eliminated actors',()=>{
  const old=funded(),pieceId=old.players.find(p=>p.isHuman)!.pieces[0]!.id;
  for(const cost of [{fromId:'lin-mo',toId:'lu-xiao',pieceId},{fromId:'human',toId:'human',pieceId},{fromId:'human',toId:'foreign',pieceId},{fromId:'human',toId:'lin-mo',pieceId:'not-held'}])assert.equal(transferLoopholePiece(old.players,cost),null);
  assert.equal(transferLoopholePiece(old.players.map(p=>p.id==='lin-mo'?{...p,isAlive:false}:p),{fromId:'human',toId:'lin-mo',pieceId}),null);
});
test('v3 intrigue actual save-slot serializer retains chip records, book marks and private psychology together',()=>{
  const old=ensureCampaignIntrigue(funded(),['lin-mo']),used=applyCampaignIntel(old,{kind:'blackmail',chipId:chip(old).id,command:{kind:'YIELD_AUCTION'}}),book=markRuleClause(used.intrigue!.book,'formulaRush','formulaRush:clause-2').state,season={...used,intrigue:{...used.intrigue!,book}};
  assert.equal(isRunSnapshot(run(season)),true);
  const values=new Map<string,string>([['black-box-protocol-meta-v1','archives-puzzle-profile'],['black-box-protocol-settings-v1','mute'],['black-box-protocol-dossiers-v2','dossiers'],['black-box-protocol-progress-v2','honors']]);
  const storage={getItem:(key:string)=>values.get(key)??null,setItem:(key:string,value:string)=>{values.set(key,value);},removeItem:(key:string)=>{values.delete(key);}};
  const saves=createSaveStore({storage});assert.equal(saves.getState().save('slot_2',run(season)),true);const restored=createSaveStore({storage}).getState().load('slot_2')!;
  assert.ok(restored);assert.deepEqual(restored.season.intrigue,season.intrigue);assert.deepEqual(psycheMap(restored.season.players),psycheMap(season.players));assert.ok(resolveIntelDirective(current(restored.season),'blindAuction',`${season.sessionId}-main-1`));assert.equal(isRunSnapshot(restored),true);
  assert.equal(values.get('black-box-protocol-meta-v1'),'archives-puzzle-profile');assert.equal(values.get('black-box-protocol-settings-v1'),'mute');assert.equal(values.get('black-box-protocol-dossiers-v2'),'dossiers');assert.equal(values.get('black-box-protocol-progress-v2'),'honors');
});
test('v3 intrigue v2 and M1/M2 slots without optional data still validate before migration',()=>{
  const old=funded();delete old.intrigue;assert.equal(isRunSnapshot(run(old)),true);old.players.forEach(p=>delete p.psyche);assert.equal(isRunSnapshot(run(old)),true);const upgraded=ensureCampaignIntrigue(old);assert.equal(isRunSnapshot(run(upgraded)),true);assert.deepEqual(upgraded.intrigue,readCampaignIntrigue(undefined));
});

function hedgeFixture(winnerId='human',modifierId?:string){
  const old=funded(),before:SeasonState={...enterMainMatch({...old,mainSchedule:['minorityGame',...old.mainSchedule!.slice(1)]}),activeModifier:modifierId?getModifier(modifierId):undefined};
  const allyId='lin-mo',rankingIds=[winnerId,...before.players.map(p=>p.id).filter(id=>id!==winnerId)],result:MainMatchResult={gameId:'minorityGame',matchId:before.mainMatchId,rankingIds,winnerIds:[winnerId],loserId:rankingIds.at(-1)!,pieceRewards:{},breaches:[],summaryLog:['少数方按原规则胜出'],playerStatsDelta:{bluffsAttempted:0,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:0}};
  const runtime:PluginRuntimeSnapshot={pluginId:'minorityGame',matchId:before.mainMatchId,state:{players:before.players,contracts:[],round:1,loopholes:{version:1,uses:[{gameId:'minorityGame',round:1,humanId:'human',targetId:allyId,side:'A',benefit:true}]}},rngStep:7,profileDelta:{}};
  return {before,result,runtime};
}
test('v3 intrigue actual minority settlement splits standard2 new coins without moving old glyphs',()=>{
  const {before,result,runtime}=hedgeFixture(),normal=completeMainMatch(before,result,before.mainMatchId),shared=settleHedgePieces(before,normal,runtime);
  for(const id of ['human','lin-mo']){const p=current(shared,id);assert.equal(p.pieces.length,2);assert.deepEqual(p.pieces[0],current(before,id).pieces[0]);}
  assert.equal(amount(shared),amount(before)+2);assert.deepEqual(shared.mainResult,normal.mainResult);assert.deepEqual(shared.players.map(p=>p.hasImmunity),normal.players.map(p=>p.hasImmunity));assert.equal(shared.phase,'ELIMINATION_PICK');assert.ok(shared.log.at(-1)!.includes('1／1枚'));
});
test('v3 intrigue highpressure4 prize splitting uses final modified awards rather than hardcoded2',()=>{
  const {before,result,runtime}=hedgeFixture('lin-mo','high-stakes'),normal=completeMainMatch(before,result,before.mainMatchId),shared=settleHedgePieces(before,normal,runtime);
  assert.equal(current(shared,'human').pieces.length,3);assert.equal(current(shared,'lin-mo').pieces.length,3);assert.equal(amount(shared),amount(before)+4);assert.ok(shared.log.at(-1)!.includes('2／2枚'));
});
test('v3 intrigue bounty3 keeps odd remainder with the actual original winner on either hedge side',()=>{
  for(const winnerId of ['human','lin-mo']){const {before,result,runtime}=hedgeFixture(winnerId,'bounty'),normal=completeMainMatch(before,result,before.mainMatchId),shared=settleHedgePieces(before,normal,runtime),other=winnerId==='human'?'lin-mo':'human';
    assert.equal(current(shared,winnerId).pieces.length,3);assert.equal(current(shared,other).pieces.length,2);assert.equal(amount(shared),amount(before)+3);assert.deepEqual(current(shared,winnerId).pieces[0],current(before,winnerId).pieces[0]);assert.deepEqual(current(shared,other).pieces[0],current(before,other).pieces[0]);
  }
});
test('v3 intrigue already-settled callbacks, foreign checkpoints and unrelated winners cannot split twice',()=>{
  const {before,result,runtime}=hedgeFixture(),normal=completeMainMatch(before,result,before.mainMatchId),shared=settleHedgePieces(before,normal,runtime);
  assert.equal(settleHedgePieces(shared,completeMainMatch(shared,result,before.mainMatchId),runtime),shared);assert.equal(settleHedgePieces(before,normal,{...runtime,matchId:'foreign'}),normal);assert.equal(settleHedgePieces(before,normal,{...runtime,pluginId:'blindAuction'}),normal);
  const unrelated=hedgeFixture('lu-xiao'),untouched=completeMainMatch(unrelated.before,unrelated.result,unrelated.before.mainMatchId);assert.equal(settleHedgePieces(unrelated.before,untouched,unrelated.runtime),untouched);
});
test('v3 intrigue hedge agreement with no earned prize cannot redistribute existing accumulated money',()=>{
  const {before,runtime}=hedgeFixture(),noAwards:SeasonState={...before,settledMainMatchIds:[before.mainMatchId],phase:'ELIMINATION_PICK'};assert.equal(settleHedgePieces(before,noAwards,runtime),noAwards);assert.deepEqual(noAwards.players.map(p=>p.pieces),before.players.map(p=>p.pieces));
});

const flush=async()=>{await Promise.resolve();await Promise.resolve();};
function findAuctionSeed(){for(let seed=0;seed<500;seed++)if(baseWithSeed(seed).mainSchedule?.[0]==='blindAuction')return seed;throw new Error('No auction fixture');}
function baseWithSeed(seed:number){return createConfiguredSeason('fixture-seed',createSeasonConfig({mode:'grand_5d',difficulty:'pro',rngSeed:seed,modifierMode:'off'}));}
/** Node-only stores use memory storage. Restore other singleton state; never reset permanent meta. */
function storeTestSetup(){
  const original=useSeasonStore.getState(),dossiers=useDossierStore.getState();
  useDossierStore.getState().unlock([{characterId:'lin-mo',stage:'weakness',reason:'TRUST',eventId:'m3-integration-known-weakness'}]);
  useSeasonStore.getState().startSeason(createSeasonConfig({mode:'grand_5d',difficulty:'pro',rngSeed:findAuctionSeed(),modifierMode:'off',skipStory:true}));
  return async()=>{useSeasonStore.getState().discardRun();await flush();useSeasonStore.setState(original);useDossierStore.setState(dossiers);};
}
test('v3 intrigue actual store blackmail commit preserves psychology and current-game enforcement through saved book/insight refresh',async()=>{
  const clean=storeTestSetup();
  try{
    const initial=useSeasonStore.getState(),old=initial.season;assert.equal(chip(old).status,'HELD');assert.equal(old.mainMatchId,'');initial.useIntel({kind:'blackmail',chipId:chip(old).id,command:{kind:'YIELD_AUCTION'}});await flush();
    let live=useSeasonStore.getState(),target=current(live.season);assert.equal(live.error,null);assert.equal(target.psyche!.grudge,45);assert.equal(target.psyche!.trust,25);assert.equal(live.season.relationships['lin-mo']!.human!.grudge,45);assert.equal(live.season.relationships['lin-mo']!.human!.trust,-50);assert.equal(chip(live.season).status,'USED');
    live.enterMain();await flush();live=useSeasonStore.getState();const s=live.season,context={players:s.players,matchId:s.mainMatchId,gameId:'blindAuction',day:1,seed:s.rngSeed!};
    const raw=getMainPlugin('blindAuction').createInitialState({players:s.players,contracts:s.contracts,relationships:s.relationships,socialSignals:s.socialSignals,day:s.day,matchId:s.mainMatchId,difficulty:'pro',rngSeed:s.rngSeed});
    const state=prepareAuctionBids(declareAuctionInterest(raw as Parameters<typeof declareAuctionInterest>[0],'human',true),createSeededRng(201));assert.equal(state.bids['lin-mo'],0);
    const runtime=evolveMatchRuntime({pluginId:'blindAuction',matchId:s.mainMatchId,state,rngStep:11,profileDelta:{}},context),actor=mindActors(runtime,context).find(p=>p.id==='lin-mo')!,insight=performMindAction(createInsightRuntime(s.mainMatchId),{kind:'INSIGHT',actorId:actor.id,token:'intel-store-insight',round:1,day:1,gameId:'blindAuction',seed:s.rngSeed!,betweenRounds:true},actor)!,book=markRuleClause(live.season.intrigue!.book,'blindAuction','blindAuction:clause-3').state;
    const saved={...runtime,ui:{...runtime.ui,rulebook:book,mindReading:insight.runtime}};live.checkpointRuntime(saved,live.loadEpoch);await flush();assert.equal(useSeasonStore.getState().saveRun('slot_1'),true);const epoch=useSeasonStore.getState().loadEpoch;assert.equal(useSeasonStore.getState().loadRun('slot_1'),true);await flush();
    const loaded=useSeasonStore.getState(),checkpoint=loaded.runtimeSnapshots[s.mainMatchId]!;assert.ok(loaded.loadEpoch>epoch);assert.equal(chip(loaded.season).status,'USED');assert.equal(current(loaded.season).psyche!.grudge,45);assert.equal(current(loaded.season).psyche!.trust,25);assert.ok(resolveIntelDirective(current(loaded.season),'blindAuction',s.mainMatchId));assert.ok(loaded.season.intrigue!.book.marks.includes('blindAuction:clause-3'));assert.equal((checkpoint.ui!.mindReading as InsightRuntime).insightRemaining,1);assert.equal((checkpoint.ui!.mindReading as InsightRuntime).clues.length,1);assert.equal(checkpoint.rngStep,11);assert.equal((checkpoint.state as typeof state).bids['lin-mo'],0);
    loaded.checkpointRuntime({...saved,rngStep:999},epoch);assert.equal(useSeasonStore.getState().runtimeSnapshots[s.mainMatchId],checkpoint);
  }finally{await clean();}
});
test('v3 intrigue actual store protect/frame commits keep distinct memory effects and never duplicate saved props',async()=>{
  const clean=storeTestSetup();
  try{
    const protectedState=useSeasonStore.getState();protectedState.useIntel({kind:'protect',chipId:chip(protectedState.season).id});await flush();let state=useSeasonStore.getState();assert.equal(state.error,null);assert.equal(current(state.season).psyche!.trust,85);assert.ok(current(state.season).psyche!.memoryTags.some(m=>m.kind==='secret_protected_by_player'));assert.equal(state.season.relationships['lin-mo']!.human!.trust,70);assert.equal(state.saveRun('slot_2'),true);assert.equal(state.loadRun('slot_2'),true);await flush();state=useSeasonStore.getState();assert.equal(chip(state.season).status,'SEALED');assert.equal(state.season.intrigue!.intel.chips.filter(c=>c.targetActorId==='lin-mo').length,1);
    state.useIntel({kind:'protect',chipId:chip(state.season).id});assert.ok(useSeasonStore.getState().error);assert.equal(current(useSeasonStore.getState().season).psyche!.trust,85);
    state.startSeason(createSeasonConfig({mode:'grand_5d',difficulty:'pro',rngSeed:findAuctionSeed(),modifierMode:'off',skipStory:true}));state=useSeasonStore.getState();state.useIntel({kind:'frame',chipId:chip(state.season).id,recipientId:'xia-zhi'});await flush();state=useSeasonStore.getState();assert.equal(state.error,null);assert.ok(state.season.relationships['xia-zhi']!['lin-mo']!.grudge>=82);assert.ok(current(state.season,'xia-zhi').psyche!.memoryTags.some(m=>m.kind==='framed_by_rumor'&&m.targetId==='lin-mo'));assert.equal(getIntelTarget(current(state.season,'xia-zhi'),'blindAuction',`${state.season.sessionId}-main-1`),'lin-mo');assert.equal(edges(state.season),56);assert.equal(amount(state.season),0);
  }finally{await clean();}
});
test('v3 intrigue actual store completes a legal hedge vote and shares bounty once while duplicate completion stays inert',async()=>{
  const clean=storeTestSetup();
  try{
    let store=useSeasonStore.getState(),s=store.season;
    const pact={id:'store-hedge-pact',members:['human','lin-mo'] as [string,string],dayCreated:1,scope:'COOP_VOTE' as const,isBroken:false,plannedBetrayerIds:[],tactical:{proposalId:'store-split',type:'vote_split' as const,roundsCovered:3,assignedSide:'A' as const}};
    useSeasonStore.setState({season:ensureCampaignPsychology({...s,mainSchedule:['minorityGame',...s.mainSchedule!.slice(1)],contracts:[pact],relationships:{...s.relationships,'lin-mo':{...s.relationships['lin-mo'],human:{...s.relationships['lin-mo']!.human!,trust:60}}}})});
    useSeasonStore.getState().enterMain();store=useSeasonStore.getState();s=store.season;useSeasonStore.setState({season:{...s,activeModifier:getModifier('bounty')}});store=useSeasonStore.getState();s=store.season;
    const raw=getMainPlugin('minorityGame').createInitialState({players:s.players,contracts:s.contracts,relationships:s.relationships,socialSignals:s.socialSignals,day:1,matchId:s.mainMatchId,difficulty:'pro',rngSeed:s.rngSeed,m2Enabled:true}) as MinorityState;
    const runtime:PluginRuntimeSnapshot={pluginId:'minorityGame',matchId:s.mainMatchId,state:raw,rngStep:3,profileDelta:{}};
    const hedged=executeLoophole(runtime,{humanId:'human',day:1,seed:s.rngSeed!,difficulty:'pro'},{gameId:'minorityGame',targetId:'lin-mo',side:'A'})!;assert.ok(hedged);
    let voting=declareMinorityRound(hedged.runtime.state as MinorityState,'A',createSeededRng(117));for(const id of voting.activeIds)voting=lockMinorityVote(voting,id,id==='human'?'A':'B');let finished=resolveMinorityRound(voting);while(finished.phase!=='FINISHED'){finished=declareMinorityRound(advanceMinorityRound(finished),'A',createSeededRng(finished.round));for(const id of finished.activeIds)finished=lockMinorityVote(finished,id,id==='human'?'A':'B');finished=resolveMinorityRound(finished);}const result=getMinorityResult(finished);assert.deepEqual(result.winnerIds,['human']);
    store.checkpointRuntime({...hedged.runtime,state:finished},store.loadEpoch);store.completeMain(result,s.sessionId,s.mainMatchId);await flush();store=useSeasonStore.getState();assert.equal(store.error,null);assert.equal(store.season.phase,'ELIMINATION_PICK');assert.equal(current(store.season,'human').pieces.length,2);assert.equal(current(store.season,'lin-mo').pieces.length,1);assert.equal(amount(store.season),3);assert.ok(store.season.log.some(line=>line.includes('交叉对冲按约分红')));
    const after=store.season;store.completeMain(result,s.sessionId,s.mainMatchId);await flush();assert.equal(useSeasonStore.getState().season,after);assert.equal(amount(useSeasonStore.getState().season),3);
  }finally{await clean();}
});
