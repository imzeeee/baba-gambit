import {test,beforeEach,afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {useSeasonStore} from '../src/store/useSeasonStore';
import {useSaveStore} from '../src/store/useSaveStore';
import {useMetaStore} from '../src/store/useMetaStore';
import {useProgressStore} from '../src/store/useProgressStore';
import {useLoopholeRecordStore} from '../src/v3/intrigue/records';
import {createSeasonConfig} from '../src/v2/types';
import {enableM5Plugins} from '../src/m5/register';
import {listDeathMetadata} from '../src/minigames/catalog';
import {hasOverrideKey} from '../src/override/progression';
import {snapshotDebugMeta,GLOBAL_DEBUG_ACTIONS,isGlobalDebugAction} from '../src/release/debugActions';
import {createAuction,declareAuctionInterest,prepareAuctionBids,type AuctionState} from '../src/minigames/blindAuction/engine';
import {createSeededRng} from '../src/utils/rng';

enableM5Plugins();
const flush=async()=>{await Promise.resolve();await Promise.resolve();};
const slots=()=>JSON.stringify(useSaveStore.getState().slots);
const canonicalMeta=()=>{const persist=(useMetaStore as unknown as {persist:{getOptions:()=>{name:string;storage:{getItem:(name:string)=>unknown}}}}).persist;const options=persist.getOptions();return {name:options.name,read:()=>JSON.stringify(options.storage.getItem(options.name))};};

beforeEach(async()=>{
  useSeasonStore.getState().exitGlobalDebug();useSaveStore.getState().clearAll();useMetaStore.getState().resetAllProgress();useProgressStore.getState().resetAllProgress();useLoopholeRecordStore.getState().resetAllProgress();
  useSeasonStore.getState().startSeason(createSeasonConfig('grand_5d','pro',321));await flush();
  for(const slot of ['slot_1','slot_2','slot_3'] as const)assert.ok(useSeasonStore.getState().saveRun(slot));
});
afterEach(()=>{useSeasonStore.getState().exitGlobalDebug();});

test('global debug registry rejects unknown actions without starting an isolated run',()=>{
  assert.equal(GLOBAL_DEBUG_ACTIONS.length,10);assert.equal(isGlobalDebugAction('NORMAL_ENDING'),true);assert.equal(isGlobalDebugAction('DELETE_ALL_SAVES'),false);
  const before=useSeasonStore.getState().season;
  useSeasonStore.getState().runGlobalDebug('bad' as never);assert.equal(useSeasonStore.getState().debugSession,false);assert.equal(useSeasonStore.getState().season,before);
});

for(const kind of ['NORMAL','TRUE'] as const)test(`global ${kind} preview shows a fresh complete epilogue while all four save slots remain byte-for-byte unchanged`,async()=>{
  const before=useSeasonStore.getState(),saved=slots(),meta=canonicalMeta(),canonical=meta.read(),honors=JSON.stringify(useProgressStore.getState().honors);
  useSeasonStore.getState().runGlobalDebug(kind==='NORMAL'?'NORMAL_ENDING':'TRUE_ENDING');
  let state=useSeasonStore.getState();assert.equal(state.debugSession,true);assert.equal(state.hasRun,true);assert.equal(state.season.phase,'SEASON_END');assert.equal(state.season.ending,kind);assert.equal(state.season.config!.skipStory,false);assert.equal(state.season.config!.playMode,'story');
  assert.equal(state.season.players.find(p=>p.isHuman)!.name,'黄皮土豆');assert.equal(state.season.players.find(p=>p.isHuman)!.isAlive,true);assert.equal(state.season.presentation!.comic!.endings[kind],undefined);
  if(kind==='TRUE'){assert.equal(useMetaStore.getState().trueEndingUnlocked,true);assert.equal(useMetaStore.getState().trueEndingBadge!.runId,state.season.sessionId);}
  state.checkpointComic({...state.season.presentation!.comic!,endings:{[kind]:1}},state.loadEpoch);
  for(const slot of ['autosave','slot_1','slot_2','slot_3'] as const)assert.equal(useSeasonStore.getState().saveRun(slot),false);
  await flush();assert.equal(slots(),saved);assert.equal(meta.read(),canonical);assert.equal(JSON.stringify(useProgressStore.getState().honors),honors);
  state.exitGlobalDebug();await flush();state=useSeasonStore.getState();assert.equal(state.debugSession,false);assert.deepEqual(state.season,before.season);assert.equal(state.saveRevision,before.saveRevision);assert.equal(slots(),saved);assert.equal(canonicalMeta().name,meta.name);assert.equal(meta.read(),canonical);
});

test('switching directly between both endings restarts their page cursor and restores the first original run on exit',async()=>{
  const original=useSeasonStore.getState().season,saved=slots();useSeasonStore.getState().runGlobalDebug('NORMAL_ENDING');let state=useSeasonStore.getState();
  state.checkpointComic({...state.season.presentation!.comic!,endings:{NORMAL:3}},state.loadEpoch);
  state.runGlobalDebug('TRUE_ENDING');state=useSeasonStore.getState();assert.equal(state.season.ending,'TRUE');assert.deepEqual(state.season.presentation!.comic!.endings,{});
  state.runGlobalDebug('NORMAL_ENDING');assert.deepEqual(useSeasonStore.getState().season.presentation!.comic!.endings,{});useSeasonStore.getState().exitGlobalDebug();await flush();assert.deepEqual(useSeasonStore.getState().season,original);assert.equal(slots(),saved);
});

for(const mode of ['compact_3d','grand_5d'] as const)test(`direct mirror preview follows ${mode} final day and starts a legal six-piece battle`,async()=>{
  useSeasonStore.getState().startSeason(createSeasonConfig(mode,'pro',322));await flush();const saved=slots(),meta=snapshotDebugMeta(useMetaStore.getState());
  useSeasonStore.getState().runGlobalDebug('OVERRIDE');const state=useSeasonStore.getState();
  assert.equal(state.season.phase,'OVERRIDE');assert.equal(state.season.day,(mode==='compact_3d'?3:5)+1);assert.equal(state.season.overrideStage,'BATTLE');assert.equal(state.overrideBattle!.pieces.length,6);assert.equal(state.mirrorModel!.fallback,true);assert.equal(hasOverrideKey(useMetaStore.getState()),true);
  assert.equal(state.overrideBattle!.match.hands.human.length,9);assert.equal(state.overrideBattle!.match.hands.ai.length,9);
  await flush();assert.equal(slots(),saved);state.exitGlobalDebug();assert.deepEqual(snapshotDebugMeta(useMetaStore.getState()),meta);
});

test('seven-pool three-choice preview lets the human select a real death game without overwriting slots',async()=>{
  const saved=slots();useSeasonStore.getState().runGlobalDebug('DEATH_CHOICE');let state=useSeasonStore.getState();
  assert.equal(listDeathMetadata().length,7);assert.equal(state.season.phase,'DEATH_MATCH_SELECT');assert.equal(state.season.deathChooserId,'human');assert.equal(state.season.deathCandidates!.length,3);assert.equal(new Set(state.season.deathCandidates).size,3);
  for(const id of state.season.deathCandidates!)assert.ok(listDeathMetadata().some(game=>game.id===id));
  const selected=state.season.deathCandidates![0]!;state.chooseDeath(selected);state=useSeasonStore.getState();assert.equal(state.season.phase,'DEATH_MATCH');assert.equal(state.season.deathGameId,selected);await flush();assert.equal(slots(),saved);
});

test('current main skip operates on the current round while preserving the pre-debug match for exit',async()=>{
  useSeasonStore.getState().enterMain();await flush();const original=useSeasonStore.getState().season,saved=slots();assert.equal(original.phase,'MAIN_MATCH');
  useSeasonStore.getState().runGlobalDebug('SKIP_MAIN');const state=useSeasonStore.getState();assert.equal(state.season.sessionId,original.sessionId);assert.equal(state.season.phase,'ELIMINATION_PICK');assert.ok(state.season.mainResult);await flush();assert.equal(slots(),saved);state.exitGlobalDebug();assert.deepEqual(useSeasonStore.getState().season,original);
});

test('test night opens an unalarmed CRT attempt with a temporary closed key and no archive writes',async()=>{
  const saved=slots(),meta=canonicalMeta(),canonical=meta.read();useSeasonStore.getState().runGlobalDebug('TEST_NIGHT');const state=useSeasonStore.getState();
  assert.equal(state.season.phase,'NIGHT_SHIFT');assert.equal(state.season.players.find(p=>p.isHuman)!.isDetained,true);assert.equal(hasOverrideKey(useMetaStore.getState()),true);
  const attempt=state.beginTerminal();assert.ok(attempt);assert.equal(attempt.deadlineAt,null);await flush();assert.equal(slots(),saved);assert.equal(meta.read(),canonical);
});

test('five-piece grant retains sealed current bids, RNG and resources while making the added currency usable',async()=>{
  useSeasonStore.getState().enterMain();let state=useSeasonStore.getState();
  const season={...state.season,mainSchedule:['blindAuction',...state.season.mainSchedule!.slice(1)]};useSeasonStore.setState({season});
  const auction=prepareAuctionBids(declareAuctionInterest(createAuction({players:season.players,relationships:season.relationships,contracts:[],socialSignals:[],day:1,matchId:season.mainMatchId,allowExpandedPlayers:true}),'human',true),createSeededRng('grant'));
  state.checkpointRuntime({pluginId:'blindAuction',matchId:season.mainMatchId,state:auction,rngStep:23,profileDelta:{}},state.loadEpoch);await flush();const saved=slots();
  useSeasonStore.getState().runGlobalDebug('GRANT_PIECES');state=useSeasonStore.getState();const restored=state.runtimeSnapshots[season.mainMatchId]!,game=restored.state as AuctionState;
  assert.equal(state.season.players.find(p=>p.isHuman)!.pieces.length,5);assert.equal(game.players.find(p=>p.isHuman)!.pieces.length,5);assert.deepEqual(game.bids,auction.bids);assert.deepEqual(game.players.map(p=>p.tempChips),auction.players.map(p=>p.tempChips));assert.equal(restored.rngStep,23);assert.equal(hasOverrideKey(useMetaStore.getState()),true);await flush();assert.equal(slots(),saved);
});

test('granting from a fresh main menu creates exactly five pieces rather than adding the six-piece mirror allowance',()=>{
  useSeasonStore.getState().discardRun();assert.equal(useSeasonStore.getState().hasRun,false);assert.equal(useSeasonStore.getState().season.players.find(p=>p.isHuman)!.pieces.length,0);
  useSeasonStore.getState().runGlobalDebug('GRANT_PIECES');assert.equal(useSeasonStore.getState().season.players.find(p=>p.isHuman)!.pieces.length,5);assert.equal(hasOverrideKey(useMetaStore.getState()),true);
  useSeasonStore.getState().exitGlobalDebug();assert.equal(useSeasonStore.getState().hasRun,false);assert.equal(useSeasonStore.getState().season.players.find(p=>p.isHuman)!.pieces.length,0);
});

test('explicit progress toggles change only their selected permanent collections and retain manual saves',async()=>{
  const original=useSeasonStore.getState().season,saved=slots();
  for(const action of ['TOGGLE_PURE','TOGGLE_ARCHIVES','TOGGLE_LOOPHOLES'] as const)useSeasonStore.getState().runGlobalDebug(action);
  assert.equal(useProgressStore.getState().pureUnlocked,true);assert.equal(useMetaStore.getState().unlockedArchives.length,4);assert.equal(Object.keys(useLoopholeRecordStore.getState().entries).length,6);assert.equal(useSeasonStore.getState().debugSession,false);assert.equal(useSeasonStore.getState().season,original);
  for(const action of ['TOGGLE_PURE','TOGGLE_ARCHIVES','TOGGLE_LOOPHOLES'] as const)useSeasonStore.getState().runGlobalDebug(action);
  assert.equal(useProgressStore.getState().pureUnlocked,false);assert.equal(useMetaStore.getState().unlockedArchives.length,0);assert.equal(Object.keys(useLoopholeRecordStore.getState().entries).length,0);await flush();assert.equal(slots(),saved);
});

test('an explicitly unlocked permanent archive survives leaving a normal preview without leaking temporary pieces or badges',()=>{
  useSeasonStore.getState().runGlobalDebug('NORMAL_ENDING');useSeasonStore.getState().runGlobalDebug('TOGGLE_ARCHIVES');useSeasonStore.getState().exitGlobalDebug();assert.equal(useMetaStore.getState().unlockedArchives.length,4);assert.equal(useMetaStore.getState().imprints.length,0);assert.equal(useMetaStore.getState().trueEndingUnlocked,false);
});

test('exit restores normal manual saving and loading a real slot first leaves isolation',async()=>{
  useSeasonStore.getState().runGlobalDebug('TRUE_ENDING');assert.ok(useSeasonStore.getState().loadRun('slot_1'));assert.equal(useSeasonStore.getState().debugSession,false);assert.notEqual(useSeasonStore.getState().season.ending,'TRUE');assert.ok(useSeasonStore.getState().saveRun('slot_2'));await flush();assert.equal(useSaveStore.getState().slots.slot_2!.snapshot.season.sessionId,useSeasonStore.getState().season.sessionId);
});

test('an autosave queued before a same-tick preview cannot overwrite any slot after the preview exits',async()=>{
  const saved=slots();useSeasonStore.getState().setDeveloperSkipMain(true);const original=useSeasonStore.getState().season,revision=useSeasonStore.getState().saveRevision;
  useSeasonStore.getState().runGlobalDebug('NORMAL_ENDING');useSeasonStore.getState().exitGlobalDebug();await flush();
  assert.equal(slots(),saved);assert.deepEqual(useSeasonStore.getState().season,original);assert.equal(useSeasonStore.getState().saveRevision,revision);
  useSeasonStore.getState().setDeveloperSkipMain(false);await flush();assert.equal(useSaveStore.getState().slots.autosave!.snapshot.season.developerSkipMain,false);assert.equal(useSaveStore.getState().slots.autosave!.snapshot.saveRevision,useSeasonStore.getState().saveRevision);
});
