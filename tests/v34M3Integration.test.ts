import test from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {enableV34M3Plugins} from '../src/v34m3/register';
import {enableModifierHooks} from '../src/m6/registerModifiers';
enableV34M3Plugins();enableModifierHooks();
import {listMainPlugins,listDeathPlugins,getMainPlugin,initializeMainMatch} from '../src/minigames/registry';
import {getMainMetadata} from '../src/minigames/catalog';
import {getRuntimeContract} from '../src/v34/runtimeRegistry';
import {createConfiguredSeason} from '../src/season/engine';
import {createSeasonConfig} from '../src/v2/types';
import {getQuickLookCard,quickLookCopyLength} from '../src/v31/quicklookData';
import {getRulebookDefinition,listLoopholeDefinitions} from '../src/v3/intrigue/rulebookData';
import {listCompatibleModifiers} from '../src/m6/modifiers';
import {createArena,createEndlessRun,startEndlessRound,settleEndless,advanceEndless} from '../src/m6/modes';
import {emptyModeSaves,serializeModeSaves,parseModeSaves} from '../src/m6/modeSaves';
import {createSaveRecord,emptySaveSlots,serializeSaveSlots,parseSaveSlots,type RunSnapshot} from '../src/v2/saves';
import {createMetaStore,META_STORAGE_KEY,EMPTY_PLAYER_PROFILE} from '../src/store/useMetaStore';
import type {MainMatchInitContext} from '../src/v2/pluginTypes';
const ids=['auditLedger','smuggling'];
const base=()=>createConfiguredSeason('m3-integration',createSeasonConfig({mode:'grand_5d',difficulty:'pro',rngSeed:343,modifierMode:'off'}));
const stats={bluffsAttempted:0,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:0};
function context(_id:string):MainMatchInitContext {const s=base();return {players:s.players,relationships:s.relationships,contracts:[],socialSignals:[],day:1,matchId:`${s.sessionId}-main-1`,rngSeed:343,difficulty:'pro',m2Enabled:true};}

test('M3 isolated bootstrap registers eleven main and seven death games with no M4 placeholders',()=>{
 assert.equal(listMainPlugins().length,11);assert.equal(listDeathPlugins().length,7);
 assert.equal(listLoopholeDefinitions().length,10);
 for(const id of ids){const p=getMainPlugin(id);assert.equal(p.minPlayers,4);assert.equal(p.maxPlayers,8);assert.equal(typeof p.Replay,'function');assert.equal(typeof p.getPublicLedger,'function');assert.ok(getRuntimeContract(id));}
 for(const id of ['sniperPoker','siegeBlockade','unknownLaw'])assert.ok(![...listMainPlugins(),...listDeathPlugins()].some(p=>p.id===id));
});
test('M3 cards remain sixty to eighty characters and have three steps with an actual blind clause',()=>{
 for(const id of ids){const c=getQuickLookCard(id)!;assert.ok(c);assert.equal(c.steps.length,3);assert.ok(quickLookCopyLength(c)>=60&&quickLookCopyLength(c)<=80,`${id}:${quickLookCopyLength(c)}`);const r=getRulebookDefinition(id)!;assert.ok(r.clauses.length>=6);assert.ok(r.clauses.some(c=>c.isLoopholeClause));}
});
test('new fixed four/eight-round budgets accept only burn and reward modifiers',()=>{
 for(const id of ids)assert.deepEqual(listCompatibleModifiers(id,'main').map(p=>p.id).sort(),['bounty','high-stakes','no-burn']);
 assert.equal(getMainMetadata('auditLedger').maxRounds,4);assert.equal(getMainMetadata('smuggling').maxRounds,8);
});
test('both season lengths draw eleven registered games and keep every daily roster within bounds',()=>{
 const seen=new Set<string>();for(const mode of ['compact_3d','grand_5d'] as const)for(let seed=0;seed<80;seed++){
 const s=createConfiguredSeason('seed',createSeasonConfig(mode,'pro',seed));assert.equal(new Set(s.mainSchedule).size,s.config!.days);
 s.mainSchedule!.forEach((id,i)=>{seen.add(id);const p=getMainMetadata(id),n=s.config!.initialPlayerCount-i;assert.ok(n>=p.minPlayers&&n<=p.maxPlayers);});
 }for(const id of ids)assert.ok(seen.has(id));
});
test('four to eight entrants create through the same arena and registry protocol',()=>{
 for(const id of ids){assert.throws(()=>createArena({gameId:id,kind:'MAIN_MATCH',count:3,difficulty:'pro',seed:343,archetypes:['balanced','balanced'],modifierId:null}));
 for(let n=4;n<=8;n++){const a=createArena({gameId:id,kind:'MAIN_MATCH',count:n,difficulty:'pro',seed:343,archetypes:Array(n-1).fill('balanced'),modifierId:null});assert.equal(a.current.players.length,n);const c={...context(id),players:a.current.players};const state=initializeMainMatch(id,c);assert.ok(getMainPlugin(id).validateRuntime(state,c));}}
});
test('initialization drops React callbacks and unknown getters instead of persisting or cloning them',()=>{
 for(const id of ids){const c={...context(id),onComplete:()=>undefined,onBurnPiece:()=>true};Object.defineProperty(c,'unknownPrivate',{enumerable:true,get(){throw Error('unknown context read');}});const state=initializeMainMatch(id,c);assert.doesNotThrow(()=>structuredClone(state));assert.ok(!Object.hasOwn(state as object,'onComplete'));assert.ok(!Object.hasOwn(state as object,'unknownPrivate'));}
});
test('M3 season four-slot and arena snapshots restore without touching legacy permanent state',()=>{
 for(const id of ids){const ctx=context(id),s=base(),season={...s,phase:'MAIN_MATCH' as const,mainMatchId:ctx.matchId,mainSchedule:[id,...s.mainSchedule!.filter(p=>p!==id)].slice(0,5)};
 const runtime={pluginId:id,matchId:ctx.matchId,state:initializeMainMatch(id,ctx),rngStep:0,profileDelta:{}};
 const snapshot:RunSnapshot={season,runtimeSnapshots:{[ctx.matchId]:runtime},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:1};
 const slots=emptySaveSlots();for(const key of ['autosave','slot_1','slot_2','slot_3'] as const)slots[key]=createSaveRecord(key,snapshot);const restored=parseSaveSlots(serializeSaveSlots(slots));assert.equal(restored.notice,null);for(const key of ['autosave','slot_1','slot_2','slot_3'] as const)assert.deepEqual(restored.slots[key]!.snapshot.runtimeSnapshots[ctx.matchId],runtime);
 const arena=createArena({gameId:id,kind:'MAIN_MATCH',count:8,difficulty:'pro',seed:343,archetypes:Array(7).fill('balanced'),modifierId:null},ctx.matchId);arena.current.runtime=runtime;
 const modes=parseModeSaves(serializeModeSaves({...emptyModeSaves(),arena}));assert.equal(modes.notice,null);assert.deepEqual(modes.state.arena!.current.runtime,runtime);
 const replay=getMainPlugin(id).Replay!;assert.ok(renderToStaticMarkup(createElement(replay,{runtime,viewerId:'human'})).length>100);
 }
});
test('endless can draw and restore both new games while retaining the normal failure/reward state machine',()=>{
 let run=createEndlessRun(343,'rookie',false);const seen=new Set<string>();
 for(let i=0;i<72;i++){const r=run.current;seen.add(r.gameId);run=startEndlessRound(run);
 if(ids.includes(r.gameId)){const c={...context(r.gameId),players:r.players,matchId:r.matchId,rngSeed:r.seed,difficulty:r.difficulty};run={...run,current:{...run.current,runtime:{pluginId:r.gameId,matchId:r.matchId,state:initializeMainMatch(r.gameId,c),rngStep:0,profileDelta:{}}}};const restored=parseModeSaves(serializeModeSaves({...emptyModeSaves(),endless:run}));assert.equal(restored.notice,null);assert.equal(restored.state.endless!.current.gameId,r.gameId);}
 run=settleEndless(run,{winnerIds:['human'],loserId:r.players.at(-1)!.id,pieceRewards:{},summaryLog:[],playerStatsDelta:stats},r.matchId);assert.equal(run.stage,'REWARD');if(i<71)run=advanceEndless(run);
 }for(const id of ids)assert.ok(seen.has(id));
});
test('M3 player telemetry persists idempotently alongside old archives, profile and puzzle data',()=>{
 const data=new Map<string,string>(),storage={getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>{data.set(k,v);},removeItem:(k:string)=>{data.delete(k);}};
 data.set(META_STORAGE_KEY,JSON.stringify({version:2,state:{unlockedArchives:['01'],playerProfile:{...EMPTY_PLAYER_PROFILE,cardsPlayed:43},saveId:'old-v33'}}));
 const s=createMetaStore({storage}),delta={auditRounds:4,auditCorrect:2,auditQuestions:7,auditExposures:1,auditChecks:1,smugglingRounds:8,smugglingLoads:2,smugglingDoubts:1,smugglingEmptyTraps:1,smugglingTips:1,smugglingScans:1};s.getState().recordProfile(delta,'m3-metrics');s.getState().recordProfile(delta,'m3-metrics');
 const next=createMetaStore({storage}).getState();assert.equal(next.playerProfile.cardsPlayed,43);assert.deepEqual(next.unlockedArchives,['01']);for(const [key,value]of Object.entries(delta))assert.equal(next.playerProfile[key as keyof typeof delta],value);
});
