import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/v40/bootstrap';
import {ensureGameRuntime} from '../src/v40/registry';
import {createV2SeasonPlayers} from '../src/data/npcs';
import {createSeededRng} from '../src/utils/rng';
import {createRelationshipMatrix} from '../src/ai/relationships';
import {createInsightRuntime,performMindAction,type InsightRuntime} from '../src/v3/psychology/mindReading';
import {archiveMindReceipt,readMindReceipts,readPsycheRoster} from '../src/v3/psychology/persistence';
import {createPsyche,recordTellObservation} from '../src/v3/psychology/engine';
import {evolveMatchRuntime,runtimePsychPlayers} from '../src/v3/psychology/runtime';
import {restoreLedgerHistory} from '../src/v3/ledgerPersistence';
import {createEndlessRun,settleEndless} from '../src/m6/modes';
import {emptyModeSaves,parseModeSaves,serializeModeSaves} from '../src/m6/modeSaves';
import {createMetaStore} from '../src/store/useMetaStore';
import {useSeasonStore} from '../src/store/useSeasonStore';
import {useSaveStore} from '../src/store/useSaveStore';
import {createConfiguredSeason} from '../src/season/engine';
import {createSeasonConfig} from '../src/v2/types';
import {reconcileTableDialogue} from '../src/v3/psychology/tableDialogue';
import {reconcileRuntimeWallets} from '../src/v40/runtimeWallets';
import {burnModePiece,createArena} from '../src/m6/modes';
import {registerMainMetadata,MAIN_GAME_METADATA,type MainGameMetadata} from '../src/minigames/catalog';
import {createBuckshot,fireBuckshot,advanceBuckshot,peekBuckshot,getBuckshotResult} from '../src/minigames/buckshotRoulette/engine';
import {createChoiceHoldem,applyChoiceBet,advanceChoiceRound,burnChoicePeek,getChoiceResult} from '../src/minigames/choiceHoldem/engine';
import {createHeavyThirteen,submitHeavyChoice,actHeavyPlacement,advanceHeavyRound,burnHeavyPeek,getHeavyResult,type HeavyColor,type HeavyToken} from '../src/minigames/heavyThirteen/engine';
import type {PluginRuntimeSnapshot} from '../src/v2/pluginTypes';
import type {Player} from '../src/types/game';
import type {MinigameResult} from '../src/types/minigame';

const ids=['buckshotRoulette','heavyThirteen','choiceHoldem'] as const;
for(const id of ids)await ensureGameRuntime(id);
const roster=createV2SeasonPlayers(8,createSeededRng(4091)).map(p=>({...p,pieces:Array.from({length:3},(_,i)=>({id:`persistence:${p.id}:${i}`,source:'TRADE' as const,glyphId:'NONE' as const,isFlipped:false,rotation:0 as const}))}));
function context(id:string,count=2){const players=roster.slice(0,count);return {players,contracts:[],socialSignals:[],relationships:createRelationshipMatrix(players),day:1,matchId:`persist-${id}`,rngSeed:4091,difficulty:'pro' as const,m2Enabled:true};}
function wrap(id:string,state:unknown):PluginRuntimeSnapshot{return {pluginId:id,matchId:`persist-${id}`,state,rngStep:0,profileDelta:{}};}
function withReading(runtime:PluginRuntimeSnapshot,players:Player[]):PluginRuntimeSnapshot {
 const actor=players.find(p=>!p.isHuman)!,reading=performMindAction(createInsightRuntime(runtime.matchId),{kind:'INSIGHT',actorId:actor.id,token:'one-paid-observation',round:1,day:1,gameId:runtime.pluginId,seed:4091,betweenRounds:true},{...actor,psyche:createPsyche(actor)})!.runtime;
 return {...runtime,ui:{psychologyVersion:1,mindReading:reading}};
}
function playBuckshot(){let s=peekBuckshot(createBuckshot(context('buckshotRoulette')),'human');for(let n=0;s.status!=='FINISHED'&&n<500;n++)s=s.status==='PLAYING'?fireBuckshot(s,s.turn,'OPPONENT'):advanceBuckshot(s);assert.equal(s.status,'FINISHED');return s;}
function playChoice(){let s=burnChoicePeek(createChoiceHoldem(context('choiceHoldem')),'human');while(s.status!=='FINISHED'){if(s.status==='ROUND_RESULT')s=advanceChoiceRound(s);else if(s.turn==='human'&&s.round===1)s=applyChoiceBet(s,s.turn,{kind:'RAISE',amount:2});else s=applyChoiceBet(s,s.turn,{kind:'FOLD'});}return s;}
function playHeavy(matchId='persist-heavyThirteen'){let s=createHeavyThirteen({...context('heavyThirteen',4),matchId});s=burnHeavyPeek(s,'human',s.players[1]!.id);while(s.status!=='FINISHED'){
 if(s.status==='ROUND_RESULT'){s=advanceHeavyRound(s);continue;}
 if(s.status==='SUBMIT'){const token=(['red','green','blue','wild'] as HeavyToken[]).find(t=>s.tokens.human![t]>0)!,color=(token==='wild'?'red':token) as HeavyColor;s=submitHeavyChoice(s,'human',{rock:s.hands.human![0]!,token,color});}
 while(s.status==='PLACING'){const actor=s.queue[0]!;s=actHeavyPlacement(s,actor,actor==='human'&&!s.deferredPhase&&!s.passOrder.includes(actor)?'PASS':'PLACE');}
 }return s;}
const results={buckshotRoulette:()=>{const state=playBuckshot();return {state,result:getBuckshotResult(state)};},heavyThirteen:()=>{const state=playHeavy();return {state,result:getHeavyResult(state)};},choiceHoldem:()=>{const state=playChoice();return {state,result:getChoiceResult(state)};}};

for(const id of ids)test(`${id} acquired physiology receipts survive archival and JSON restore without copying private state`,()=>{
 const players=context(id,id==='heavyThirteen'?4:2).players,runtime=withReading(wrap(id,{}),players);
 Object.defineProperty(runtime,'state',{get(){throw Error('private state must stay sealed');}});
 const history=archiveMindReceipt([],runtime,players,'pro'),restored=readMindReceipts(JSON.parse(JSON.stringify(history)),new Set([runtime.matchId]));
 assert.equal(restored.length,1);assert.equal(restored[0]!.state,null);const reading=restored[0]!.ui!.mindReading as InsightRuntime;
 assert.equal(reading.insightRemaining,1);assert.equal(reading.clues.length,1);assert.equal(reading.clues[0]!.gameId,id);assert.equal(reading.clues[0]!.actorId,players[1]!.id);
});

for(const id of ids)test(`${id} endless settlement retains public ledger, spent mind points and notes across refresh`,()=>{
 const base=createEndlessRun(4091,'pro',false,`persist-${id}`),matchId=`${base.id}-round-1`,played=id==='heavyThirteen'?playHeavy(matchId):undefined,{state,result}=played?{state:played,result:getHeavyResult(played)}:results[id](),players=state.players;
 const runtime=withReading({pluginId:id,matchId,state:{...state,matchId},rngStep:0,profileDelta:{}},players);
 const actor=players[1]!,psyche=recordTellObservation(createPsyche(actor),actor,{id:actor.id==='lin-mo'?'lin-control':'k-loss-bluff',day:1,gameId:id,eventId:'observed'});
 runtime.ui!.psycheActors=players.map(p=>({id:p.id,psyche:p.id===actor.id?psyche:createPsyche(p)}));
 const current={...base.current,gameId:id,kind:id==='heavyThirteen'?'MAIN_MATCH' as const:'DEATH_MATCH' as const,players,runtime,modifierId:null};
 const settled=settleEndless({...base,stage:'PLAYING',current},result as MinigameResult,matchId),loaded=parseModeSaves(serializeModeSaves({...emptyModeSaves(),endless:settled}));
 assert.equal(loaded.notice,null);const restored=loaded.state.endless!;assert.equal(restored.mindHistory!.length,1);assert.equal((restored.mindHistory![0]!.ui!.mindReading as InsightRuntime).insightRemaining,1);
 assert.equal(restored.publicLedgerHistory!.length,1);assert.ok(restored.publicLedgerHistory![0]!.events.length>0);assert.equal(restored.publicLedgerHistory![0]!.gameId,id);
 assert.equal(restored.psycheByActor![actor.id]!.observedTellNotes[0]!.gameId,id);
 assert.deepEqual(restoreLedgerHistory(restored.publicLedgerHistory),restored.publicLedgerHistory);
});

test('future metadata joins receipt and ledger persistence without a new hardcoded game list',()=>{
 const entries=MAIN_GAME_METADATA as MainGameMetadata[],before=[...entries],id='future-observed-table';
 try{registerMainMetadata({id,name:id,title:id,kind:'MAIN_MATCH',minPlayers:3,maxPlayers:8,initialTempChips:0,maxWinners:1,reward:'WINNERS',breachScope:'NO_ATTACK',maxRounds:1,privileges:{}});
  const runtime=withReading(wrap(id,{}),roster.slice(0,3));assert.equal(readMindReceipts([runtime]).length,1);
  const frame={gameId:id,matchId:runtime.matchId,round:1,actors:[{id:'human',name:'陈砚'}],events:[{id:'one',actorId:'human',round:1,kind:'play',value:1}]};assert.equal(restoreLedgerHistory([frame]).length,1);
  assert.deepEqual(readMindReceipts([{...runtime,pluginId:'unregistered-secret'}]),[]);assert.deepEqual(restoreLedgerHistory([{...frame,gameId:'unregistered-secret'}]),[]);
 }finally{entries.splice(0,entries.length,...before);}
});

test('new game profiles persist exact independent counters once without contaminating historical games',()=>{
 const data=new Map<string,string>(),storage={getItem:(key:string)=>data.get(key)??null,setItem:(key:string,value:string)=>{data.set(key,value);},removeItem:(key:string)=>{data.delete(key);}},store=createMetaStore({storage,saveId:'v40-profile'});
 for(const id of ids){const {state,result}=results[id](),delta=result.profileDelta!;assert.ok(Object.keys(delta).length>0);assert.equal(delta.cardsPlayed,undefined);assert.equal(delta.pokerHands,undefined);store.getState().recordProfile(delta,id);store.getState().recordProfile(delta,id);
  for(const [field,value]of Object.entries(delta))assert.equal(store.getState().playerProfile[field as keyof typeof delta],value);
  if(id==='buckshotRoulette')assert.equal(delta.buckshotPeeks,1);if(id==='heavyThirteen'){assert.equal(delta.heavyRounds,14);assert.equal(delta.heavyPasses,14);assert.equal(delta.heavyPenalties,(state as ReturnType<typeof playHeavy>).penalties.human);}if(id==='choiceHoldem'){assert.equal(delta.choiceHands,8);assert.equal(delta.choiceRaises,1);assert.equal(delta.choicePeeks,1);}
 }
 const restored=createMetaStore({storage,saveId:'unused'});assert.deepEqual(restored.getState().playerProfile,store.getState().playerProfile);assert.equal(restored.getState().playerProfile.cardsPlayed,0);assert.equal(restored.getState().playerProfile.pokerHands,undefined);
});

for(const id of ['buckshotRoulette','choiceHoldem'] as const)test(`${id} public losses leave one persistent duel-pressure memory rather than silent non-DM treatment`,()=>{
 let state=id==='buckshotRoulette'?playBuckshot():playChoice();const contextValue={...context(id),players:state.players,gameId:id,seed:4091};
 const runtime=wrap(id,state),evolved=evolveMatchRuntime(runtime,contextValue),players=runtimePsychPlayers(evolved,contextValue),npc=players.find(p=>!p.isHuman)!;
 assert.ok(npc.psyche!.memoryTags.some(tag=>tag.kind==='humiliated_in_dm'&&tag.gameId===id));
 const again=evolveMatchRuntime(evolved,contextValue,evolved),restored=readPsycheRoster(Object.fromEntries(runtimePsychPlayers(again,contextValue).map(p=>[p.id,p.psyche])),players);
 assert.equal(restored[npc.id]!.memoryTags.filter(tag=>tag.kind==='humiliated_in_dm'&&tag.gameId===id).length,1);
});

test('dialogue reconciliation preserves an already paid engine wallet when display actors still show five pieces',()=>{
 const before=createChoiceHoldem(context('choiceHoldem')),paid=burnChoicePeek(before,'human'),runtime=wrap('choiceHoldem',paid);
 const display=before.players.map(p=>({...p,psyche:createPsyche(p)})),settled=reconcileTableDialogue(runtime,display,4091);
 assert.equal((settled.state as typeof paid).players[0]!.pieces.length,2);assert.equal(display[0]!.pieces.length,3);
 assert.deepEqual((settled.state as typeof paid).deal,paid.deal);assert.deepEqual((settled.state as typeof paid).peekInfo,paid.peekInfo);
});

for(const id of ids)test(`${id} synchronous season burn then stale-render checkpoint saves four pieces and refresh does not change private state`,async()=>{
 const original=useSeasonStore.getState(),base=createConfiguredSeason(`wallet-${id}`,createSeasonConfig({mode:'grand_5d',difficulty:'pro',rngSeed:4091,modifierMode:'off',skipStory:true,playMode:'pure'}));
 const players=base.players.map(p=>({...p,pieces:Array.from({length:5},(_,n)=>({id:`wallet:${id}:${p.id}:${n}`,source:'TRADE' as const,glyphId:'NONE' as const,isFlipped:false,rotation:0 as const}))})),main=id==='heavyThirteen';
 const season={...base,players,phase:main?'MAIN_MATCH' as const:'DEATH_MATCH' as const,mainMatchId:`wallet-${id}-main`,mainSchedule:main?[id,...base.mainSchedule!.filter(g=>g!==id)].slice(0,5):base.mainSchedule,duelId:1,...(!main?{deathGameId:id,eliminationPair:['human',players[1]!.id] as [string,string]}:{})};
 const matchId=main?season.mainMatchId:`${season.sessionId}-duel-1`,group=main?players:players.slice(0,2),plugin=(await ensureGameRuntime(id)).plugin,engine=plugin.createInitialState({...context(id,group.length),players:group,matchId} as never),runtime:PluginRuntimeSnapshot={pluginId:id,matchId,state:engine,rngStep:0,profileDelta:{}};
 try{
  useSeasonStore.setState({season,hasRun:true,debugSession:false,runtimeSnapshots:{},loadEpoch:original.loadEpoch+1,saveRevision:0});const host=useSeasonStore.getState();host.checkpointRuntime(runtime,host.loadEpoch);
  const reason=id==='buckshotRoulette'?`BR_PEEK:1:${(engine as ReturnType<typeof createBuckshot>).load}:0`:id==='choiceHoldem'?'CHOICE_PEEK:1':'HEAVY_PEEK:1';
  assert.equal(main?host.burnMain('human',reason,season.sessionId,matchId):host.burn('human',reason,season.sessionId,1),true,useSeasonStore.getState().error??'payment rejected');
  assert.equal(useSeasonStore.getState().season.players[0]!.pieces.length,4);
  const paid=id==='buckshotRoulette'?peekBuckshot(engine as ReturnType<typeof createBuckshot>,'human'):id==='choiceHoldem'?burnChoicePeek(engine as ReturnType<typeof createChoiceHoldem>,'human'):burnHeavyPeek(engine as ReturnType<typeof createHeavyThirteen>,'human',group[1]!.id);
  const stale=reconcileTableDialogue({...runtime,state:paid},group.map(p=>({...p,psyche:createPsyche(p)})),4091);
  host.checkpointRuntime(stale,host.loadEpoch);await Promise.resolve();await Promise.resolve();
  const saved=useSeasonStore.getState().runtimeSnapshots[matchId]!;assert.equal((saved.state as {players:Player[]}).players[0]!.pieces.length,4);const fingerprint=JSON.stringify({state:saved.state,rngStep:saved.rngStep});
  assert.equal(useSeasonStore.getState().saveRun('slot_2'),true);assert.equal(useSeasonStore.getState().loadRun('slot_2'),true);
  const loaded=useSeasonStore.getState(),restored=loaded.runtimeSnapshots[matchId]!;loaded.checkpointRuntime(restored,loaded.loadEpoch);
  assert.equal(JSON.stringify({state:useSeasonStore.getState().runtimeSnapshots[matchId]!.state,rngStep:restored.rngStep}),fingerprint);assert.equal(useSeasonStore.getState().season.players[0]!.pieces.length,4);
 }finally{useSeasonStore.getState().discardRun();useSaveStore.getState().clearAll();}
});

for(const id of ids)test(`${id} arena and endless checkpoint boundary keeps the latest paid wallet without rewinding its engine`,()=>{
 const main=id==='heavyThirteen',base=createArena({gameId:id,kind:main?'MAIN_MATCH':'DEATH_MATCH',count:main?4:2,difficulty:'pro',seed:4091,archetypes:Array(main?3:1).fill('balanced'),modifierId:null},`wallet-mode-${id}`),players=base.current.players;
 const runtime:PluginRuntimeSnapshot={pluginId:id,matchId:base.id,state:(id==='buckshotRoulette'?createBuckshot({...context(id),players,matchId:base.id}):id==='choiceHoldem'?createChoiceHoldem({...context(id),players,matchId:base.id}):createHeavyThirteen({...context(id,4),players,matchId:base.id})),rngStep:17,profileDelta:{}};
 const state=runtime.state as ReturnType<typeof createBuckshot>,reason=id==='buckshotRoulette'?`BR_PEEK:1:${state.load}:0`:id==='choiceHoldem'?'CHOICE_PEEK:1':'HEAVY_PEEK:1',paid=burnModePiece({...base.current,runtime},'human',reason),corrected=reconcileRuntimeWallets(runtime,paid.players);
 assert.equal((corrected.state as {players:Player[]}).players[0]!.pieces.length,2);assert.equal((runtime.state as {players:Player[]}).players[0]!.pieces.length,3);assert.equal(corrected.rngStep,17);
 const restored=parseModeSaves(serializeModeSaves({...emptyModeSaves(),arena:{...base,current:{...paid,runtime:corrected}}}));assert.equal(restored.notice,null);assert.deepEqual(restored.state.arena!.current.runtime,corrected);
});
