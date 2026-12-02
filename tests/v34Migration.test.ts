import test from 'node:test';
import assert from 'node:assert/strict';
import {createConfiguredSeason} from '../src/season/engine';
import {createSeasonConfig} from '../src/v2/types';
import {createSeededRng} from '../src/utils/rng';
import {createAuction,declareAuctionInterest,prepareAuctionBids,type AuctionState} from '../src/minigames/blindAuction/engine';
import {createMinorityGame,declareMinorityRound,lockMinorityVote,resolveMinorityRound,type MinorityState} from '../src/minigames/minorityGame/engine';
import {createFormulaRush,type FormulaCard,type FormulaRushState} from '../src/minigames/formulaRush/engine';
import {createDualCipher,setCipherSecret,type DualCipherState} from '../src/minigames/dualCipher/engine';
import {upgradeTableRuntime,validateLegacyFormulaRuntime} from '../src/v31/runtimeUpgrade';
import {runtimeValid,createSaveRecord,emptySaveSlots,parseSaveSlots,serializeSaveSlots,SAVE_SLOT_IDS,type RunSnapshot} from '../src/v2/saves';
import {registerRuntimeContract} from '../src/v34/runtimeRegistry';
import {MAIN_GAME_METADATA,DEATH_GAME_METADATA,type MainGameMetadata,type DeathGameMetadata} from '../src/minigames/catalog';
import {createArena,createEndlessRun} from '../src/m6/modes';
import {emptyModeSaves,isArenaRun,isEndlessRun,parseModeSaves,serializeModeSaves} from '../src/m6/modeSaves';
import {markRuleClause,readBookState} from '../src/v3/intrigue/rulebook';
import {getRulebookDefinition} from '../src/v3/intrigue/rulebookData';
import type {PluginRuntimeSnapshot} from '../src/v2/pluginTypes';

function base():RunSnapshot {return {season:createConfiguredSeason('v34-migration',createSeasonConfig('grand_5d','pro',891)),runtimeSnapshots:{},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:4};}
function context(id:string){const {season}=base();return {players:season.players,relationships:season.relationships,contracts:[],socialSignals:[],day:1,matchId:id,difficulty:'pro' as const,rngSeed:891,allowExpandedPlayers:true};}
function wrap(pluginId:string,state:unknown,id=pluginId):PluginRuntimeSnapshot{return {pluginId,matchId:id,state,rngStep:27,profileDelta:{votesCast:2},ui:{legacySelection:'keep'}};}
function omit(value:object,keys:string[]):Record<string,unknown>{const next=structuredClone(value) as Record<string,unknown>;for(const key of keys)delete next[key];return next;}
function legacyAuction(){let state=createAuction(context('blindAuction'));state=prepareAuctionBids(declareAuctionInterest(state,'human',true),createSeededRng(91));return wrap('blindAuction',omit(state,['hiddenLots','valuationVersion']));}
function legacyMinority(){const state=declareMinorityRound(createMinorityGame(context('minorityGame')),'A',createSeededRng(92));return wrap('minorityGame',omit(lockMinorityVote(state,'human','B'),['rulesVersion','maxRounds','odds','confidence','sealedRounds']));}
function legacyFormula(){const state=createFormulaRush(context('formulaRush'),createSeededRng(93)),old=omit(state,['rulesVersion','mode','ultimates','draftOrder','draftCursor','pickHistory','rngSeed']);
  old.hands=Object.fromEntries(state.players.map(p=>[p.id,[...Array.from({length:4},(_,i):FormulaCard=>({id:`old-${p.id}-n${i}`,kind:'NUMBER',value:i+1})),{id:`old-${p.id}-plus`,kind:'OPERATOR',value:'+'},{id:`old-${p.id}-minus`,kind:'OPERATOR',value:'-'}]]));
  old.pool=Array.from({length:state.players.length+2},(_,i):FormulaCard=>({id:`old-pool-${i}`,kind:'NUMBER',value:i%10}));
  (old.cash as Record<string,number>).human=17;(old.burnRounds as Record<string,number[]>).human=[1];return wrap('formulaRush',old);
}
function legacyCipher(){const ctx=context('dualCipher'),state=setCipherSecret(createDualCipher({...ctx,players:ctx.players.slice(0,2)},createSeededRng(94)),'human',[0,1,2,3]);return wrap('dualCipher',omit(state,['tactics']));}

test('four old private rule snapshots upgrade without changing the envelope, player wealth or random cursor',()=>{
  for(const old of [legacyAuction(),legacyMinority(),legacyFormula(),legacyCipher()]){
    assert.equal(runtimeValid(old),true,`${old.pluginId} legacy shape`);
    const next=upgradeTableRuntime(old);
    assert.equal(runtimeValid(next),true,`${old.pluginId} upgraded shape`);
    assert.equal(next.matchId,old.matchId);assert.equal(next.rngStep,27);assert.deepEqual(next.profileDelta,old.profileDelta);assert.deepEqual(next.ui,old.ui);
    assert.deepEqual((next.state as {players:unknown}).players,(old.state as {players:unknown}).players);
    assert.deepEqual(upgradeTableRuntime(next),next);
  }
});

test('legacy all-pay auction retains sealed bids and cash while receiving truthful hidden-value clues',()=>{
  const old=legacyAuction(),next=upgradeTableRuntime(old),state=next.state as AuctionState;
  assert.deepEqual(state.bids,(old.state as AuctionState).bids);assert.equal(state.valuationVersion,1);assert.equal(state.hiddenLots.length,5);
  assert.ok(state.hiddenLots.every(lot=>lot.trueValue>=10&&lot.trueValue<=50));
});

test('legacy formula rebuilds only its current draft and keeps paid cash and burn receipts',()=>{
  const old=legacyFormula();assert.equal(validateLegacyFormulaRuntime(old.state),true);
  const state=upgradeTableRuntime(old).state as FormulaRushState;
  assert.equal(state.mode,'PUBLIC_DRAFT');assert.equal(state.status,'DECLARE');assert.equal(state.cash.human,17);assert.deepEqual(state.burnRounds.human,[1]);assert.equal(state.migratedFromAuction,true);
});

test('old cipher attempts and probes retain their identities while new tactical points default to two',()=>{
  const old=legacyCipher(),state=upgradeTableRuntime(old).state as DualCipherState;
  assert.deepEqual(state.secrets,(old.state as DualCipherState).secrets);assert.deepEqual(state.attempts,(old.state as DualCipherState).attempts);assert.deepEqual(Object.values(state.tactics!.remaining),[2,2]);
});

test('all four schema-version-two slots restore legacy rule states independently with unchanged season receipts',()=>{
  const slots=emptySaveSlots(),runtimes=[legacyAuction(),legacyMinority(),legacyFormula(),legacyCipher()];
  for(const [index,id] of SAVE_SLOT_IDS.entries()){
    const snapshot=base(),record=createSaveRecord(id,snapshot,'2026-12-02T00:00:00.000Z'),runtime=runtimes[index]!;
    record.snapshot.runtimeSnapshots[runtime.matchId]=runtime;slots[id]=record;
  }
  const parsed=parseSaveSlots(serializeSaveSlots(slots));assert.equal(parsed.notice,null);
  for(const [index,id] of SAVE_SLOT_IDS.entries()){
    const record=parsed.slots[id]!,runtime=record.snapshot.runtimeSnapshots[runtimes[index]!.matchId]!;
    assert.ok(record);assert.equal(record.meta.schemaVersion,2);assert.equal(runtimeValid(runtime),true);assert.equal(runtime.rngStep,27);assert.equal(record.snapshot.season.rngSeed,891);assert.equal(record.snapshot.saveRevision,4);
  }
});

test('new signed minority totals save and reload without being mistaken for a corrupt negative economy',()=>{
  let state=declareMinorityRound(createMinorityGame(context('signed-minority')),'A',createSeededRng(95));
  for(const id of state.activeIds)state=lockMinorityVote(state,id,'A',2);
  state=resolveMinorityRound(state);assert.ok(Object.values(state.scores).every(score=>score===-2));
  const snapshot=base();snapshot.runtimeSnapshots[state.matchId]=wrap('minorityGame',state,state.matchId);
  const record=createSaveRecord('slot_1',snapshot),parsed=parseSaveSlots(serializeSaveSlots({...emptySaveSlots(),slot_1:record}));
  assert.deepEqual((parsed.slots.slot_1!.snapshot.runtimeSnapshots[state.matchId]!.state as MinorityState).scores,state.scores);
});

test('corrupt new auction clues are rejected instead of being discarded and regenerated by migration',()=>{
  const state=createAuction(context('blindAuction')),lot=state.hiddenLots[0]!;lot.clues.human={kind:'PARITY',parity:lot.trueValue%2?'EVEN':'ODD'};
  const runtime=wrap('blindAuction',state);assert.equal(runtimeValid(runtime),false);assert.equal(upgradeTableRuntime(runtime),runtime);
  const missing=wrap('blindAuction',omit(createAuction(context('blindAuction')),['hiddenLots']));assert.equal(runtimeValid(missing),false);assert.equal(upgradeTableRuntime(missing),missing);
});

test('legacy formula bad card pools, duplicate ownership and negative cash remain invalid before any rebuild',()=>{
  const old=legacyFormula(),mutations=[(s:Record<string,unknown>)=>{(s.cash as Record<string,number>).human=-1;},(s:Record<string,unknown>)=>{(s.pool as FormulaCard[])[0]!.value=99;},(s:Record<string,unknown>)=>{const hands=s.hands as Record<string,FormulaCard[]>;hands.human![1]!.id=hands.human![0]!.id;}];
  for(const mutate of mutations){const corrupt=structuredClone(old);mutate(corrupt.state as Record<string,unknown>);assert.equal(runtimeValid(corrupt),false);assert.equal(upgradeTableRuntime(corrupt),corrupt);}
});

test('a corrupt migrated slot does not hide other valid legacy slots',()=>{
  const slots=emptySaveSlots();for(const id of SAVE_SLOT_IDS){const record=createSaveRecord(id,base(),'2026-12-02T00:00:00.000Z');record.snapshot.runtimeSnapshots.formulaRush=legacyFormula();slots[id]=record;}
  ((slots.slot_2!.snapshot.runtimeSnapshots.formulaRush!.state as FormulaRushState).pool[0]!).value=99;
  const parsed=parseSaveSlots(serializeSaveSlots(slots));assert.equal(parsed.slots.slot_2,null);assert.ok(parsed.slots.autosave&&parsed.slots.slot_1&&parsed.slots.slot_3);assert.match(parsed.notice!,/slot_2/);
});

test('registered runtime upgrades stay generic and a throwing validator is isolated as invalid data',()=>{
  const players=context('contract').players;
  registerRuntimeContract('v34-contract-test',{validate:(value)=>!!value&&typeof value==='object'&&[0,1].includes((value as {revision:number}).revision),upgrade:(value)=>({...value as object,revision:1})});
  const old=wrap('v34-contract-test',{players,revision:0}),next=upgradeTableRuntime(old);assert.equal((next.state as {revision:number}).revision,1);assert.equal(runtimeValid(next),true);
  registerRuntimeContract('v34-contract-throws',{validate:()=>{throw Error('bad plugin');},upgrade:()=>{throw Error('bad upgrade');}});
  const bad=wrap('v34-contract-throws',{players});assert.doesNotThrow(()=>runtimeValid(bad));assert.equal(runtimeValid(bad),false);assert.equal(upgradeTableRuntime(bad),bad);
});


test('future metadata plugin clauses keep their marks after JSON restoration without accepting unknown clauses',()=>{
  const entries=MAIN_GAME_METADATA as MainGameMetadata[],saved=[...entries],id='test-future-book';
  try{
    entries.push({id,name:id,title:id,kind:'MAIN_MATCH',minPlayers:3,maxPlayers:8,initialTempChips:0,maxWinners:1,reward:'WINNERS',breachScope:'NO_ATTACK',maxRounds:1,privileges:{},rules:['第一条测试规则。','第二条测试规则。']});
    const clause=getRulebookDefinition(id)!.clauses[0]!.id,marked=markRuleClause(undefined,id,clause);
    assert.equal(marked.changed,true);assert.equal(marked.hit,false);
    assert.deepEqual(readBookState(JSON.parse(JSON.stringify(marked.state))).marks,[clause]);
    assert.deepEqual(readBookState({...marked.state,marks:[clause,`${id}:clause-999`,'unregistered:clause-1']}).marks,[clause]);
    assert.equal(markRuleClause(marked.state,id,clause).changed,false);
  }finally{entries.splice(0,entries.length,...saved);}
});

test('future metadata-only kinds round-trip mode saves with an opaque custom runtime and its registered upgrade',()=>{
  const mains=MAIN_GAME_METADATA as MainGameMetadata[],deaths=DEATH_GAME_METADATA as DeathGameMetadata[],savedMain=[...mains],savedDeath=[...deaths];
  const mainId='test-future-main',deathId='test-future-death';
  try{
    mains.splice(0,mains.length,{id:mainId,name:mainId,title:mainId,kind:'MAIN_MATCH',minPlayers:3,maxPlayers:8,initialTempChips:0,maxWinners:1,reward:'WINNERS',breachScope:'NO_ATTACK',maxRounds:1,privileges:{}});
    deaths.splice(0,deaths.length,{id:deathId,name:deathId,title:deathId,kind:'DEATH_MATCH',minPlayers:2,maxPlayers:2});
    for(const id of [mainId,deathId])registerRuntimeContract(id,{validate:(value,matchId)=>{const s=value as {matchId?:string;revision?:number;board?:unknown};return !!s&&s.matchId===matchId&&[0,1].includes(s.revision??-1)&&Array.isArray(s.board)&&s.board.every(n=>Number.isInteger(n));},upgrade:(value)=>({...value as object,revision:1})});
    const arena=createArena({gameId:mainId,kind:'MAIN_MATCH',count:3,difficulty:'pro',seed:93,archetypes:['balanced','balanced'],modifierId:null},'future-arena');
    const endless=createEndlessRun(94,'pro',false,'future-endless');assert.equal(endless.current.gameId,deathId);
    for(const round of [arena.current,endless.current])round.runtime={pluginId:round.gameId,matchId:round.matchId,state:{matchId:round.matchId,revision:0,board:[1,2,3]},rngStep:7,profileDelta:{}};
    assert.equal(isArenaRun(arena),true);assert.equal(isEndlessRun(endless),true);
    const parsed=parseModeSaves(serializeModeSaves({...emptyModeSaves(),arena,endless}));assert.equal(parsed.notice,null);assert.ok(parsed.state.arena&&parsed.state.endless);
    for(const round of [parsed.state.arena!.current,parsed.state.endless!.current]){assert.equal((round.runtime!.state as {revision:number}).revision,1);assert.equal(round.runtime!.rngStep,7);assert.equal('players'in(round.runtime!.state as object),false);assert.equal(runtimeValid(round.runtime),true);}
  }finally{mains.splice(0,mains.length,...savedMain);deaths.splice(0,deaths.length,...savedDeath);}
});
