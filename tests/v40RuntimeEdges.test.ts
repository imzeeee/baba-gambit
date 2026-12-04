import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createElement,type ComponentType} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import '../src/v40/bootstrap';
import {GAME_CATALOGUE,type RuntimeModule} from '../src/v40/catalog';
import {LazyRuntimeRegistry,ensureGameRuntime,getMainPlugin,getDeathPlugin,lazyRuntimes} from '../src/v40/registry';
import {createV2SeasonPlayers} from '../src/data/npcs';
import {createSeededRng} from '../src/utils/rng';
import {createRelationshipMatrix} from '../src/ai/relationships';
import {createArena,burnModePiece} from '../src/m6/modes';
import {createConfiguredSeason,burnSeasonPiece} from '../src/season/engine';
import {createSeasonConfig} from '../src/v2/types';
import type {PluginRuntimeSnapshot} from '../src/v2/pluginTypes';

const beforeAffinity=new Map(GAME_CATALOGUE.map(d=>[d.id,(d.kind==='main'?getMainPlugin(d.id):getDeathPlugin(d.id)).archetype]));
const players=createV2SeasonPlayers(8,createSeededRng(4069)).map(p=>({...p,pieces:Array.from({length:3},(_,i)=>({id:`edge:${p.id}:${i}`,source:'TRADE' as const,glyphId:'NONE' as const,rotation:0 as const,isFlipped:false}))}));
function context(id:string,count=2){const roster=players.slice(0,count);return {players:roster,contracts:[],secretContracts:[],socialSignals:[],relationships:createRelationshipMatrix(roster),day:1,matchId:`edge-${id}`,rngSeed:4069,difficulty:'pro' as const,m2Enabled:true};}

test('cold save validation and migration import no game engines before a saved or chosen game is requested',()=>{
 const script=`await import('./src/v2/saves.ts'); await import('./src/v31/runtimeUpgrade.ts');
  const {GAME_CATALOGUE}=await import('./src/v40/catalog.ts');
  const {getEngineRuntime}=await import('./src/v2/engineRuntimeRegistry.ts');
  console.log(JSON.stringify(GAME_CATALOGUE.filter(g=>getEngineRuntime(g.id)).map(g=>g.id)));`;
 const result=execFileSync(process.execPath,['--import','tsx','--input-type=module','-e',script],{cwd:new URL('..',import.meta.url),encoding:'utf8',timeout:15000});
 assert.deepEqual(JSON.parse(result.trim()),[],'validators must be installed by selected engines, never by title-screen save imports');
});

test('incomplete render, AI or settlement contracts fail before installation and stay retryable',async()=>{
 for(const key of ['View','getAiDecision','getResult'] as const){
  const id=`incomplete-${key}`,base=GAME_CATALOGUE.find(g=>g.id==='buckshotRoulette')!;
  let broken=true,installs=0;
  const complete={...getDeathPlugin('buckshotRoulette'),id};
  const registry=new LazyRuntimeRegistry([{...base,id,loader:async()=>({plugin:broken?{...complete,[key]:undefined}:complete} as unknown as RuntimeModule)}],()=>{installs++;});
  await assert.rejects(registry.resolve(id),/未通过核验/,`${key}: reject before the host can mount an unusable table`);
  assert.equal(registry.peek(id),undefined);assert.equal(installs,0);
  broken=false;assert.equal((await registry.resolve(id)).plugin.id,id);assert.equal(installs,1);
 }
});

test('a View captured before its module loads renders the actual table after resolution without a parent rerender',async()=>{
 for(const [id,testId]of [['buckshotRoulette','buckshot-game'],['heavyThirteen','heavy-game'],['choiceHoldem','choice-game']] as const){
  assert.equal(lazyRuntimes.peek(id),undefined,`${id}: genuine cold capture`);
  const descriptor=GAME_CATALOGUE.find(d=>d.id===id)!,Captured=(descriptor.kind==='main'?getMainPlugin(id):getDeathPlugin(id)).View;
  const props={...context(id,descriptor.minPlayers),onBurnPiece:()=>false,onComplete:()=>{}};
  assert.match(renderToStaticMarkup(createElement(Captured as ComponentType<any>,props)),/game-loading/);
  await ensureGameRuntime(id);
  assert.equal((descriptor.kind==='main'?getMainPlugin(id):getDeathPlugin(id)).View,Captured,'the parent-held component identity stays live');
  const markup=renderToStaticMarkup(createElement(Captured as ComponentType<any>,props));
  assert.ok(markup.includes(`data-testid="${testId}"`),`${id}: actual table must mount from the captured reference`);
  assert.ok(!markup.includes('正在调取本局卷宗'),`${id}: no stale loading-only closure`);
 }
});

test('cold and warm runtime caches expose identical AI affinity so seeded NPC nomination cannot depend on prior browsing',async()=>{
 for(const d of GAME_CATALOGUE){const runtime=await ensureGameRuntime(d.id);assert.equal(beforeAffinity.get(d.id),runtime.plugin.archetype,`${d.id}: light metadata must preserve decision affinity`);}
});

test('a missing chamber suffix cannot authorize a buckshot debit in a mode ledger',()=>{
 const arena=createArena({gameId:'buckshotRoulette',kind:'DEATH_MATCH',count:2,difficulty:'pro',seed:4069,archetypes:['balanced'],modifierId:null},'edge-mode-payment');
 const init={...context('buckshotRoulette'),players:arena.current.players,matchId:arena.current.matchId};
 const state=getDeathPlugin('buckshotRoulette').createInitialState(init),runtime:PluginRuntimeSnapshot={pluginId:'buckshotRoulette',matchId:init.matchId,state,rngStep:0,profileDelta:{}};
 const round={...arena.current,runtime};assert.throws(()=>burnModePiece(round,'human','BR_PEEK:1'),'a round alone is not a specific authorized chamber');
 assert.deepEqual(round.players,arena.current.players,'a rejected purpose must not consume any piece');
});

test('a missing chamber suffix cannot authorize a buckshot debit in a season ledger',()=>{
 const base=createConfiguredSeason('edge-season-payment',createSeasonConfig({mode:'grand_5d',difficulty:'pro',rngSeed:4069,modifierMode:'off',skipStory:true,playMode:'pure'}));
 const season={...base,players,phase:'DEATH_MATCH' as const,duelId:1,deathGameId:'buckshotRoulette',eliminationPair:['human',players[1]!.id] as [string,string]};
 const init={...context('buckshotRoulette'),players:players.slice(0,2),matchId:`${season.sessionId}-duel-1`};
 const runtime:PluginRuntimeSnapshot={pluginId:'buckshotRoulette',matchId:init.matchId,state:getDeathPlugin('buckshotRoulette').createInitialState(init),rngStep:0,profileDelta:{}};
 assert.throws(()=>burnSeasonPiece(season,'human','BR_PEEK:1',runtime),'the host must require the authorizer for scoped privileges');
 assert.equal(season.players[0]!.pieces.length,3);
});
