import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/v40/bootstrap';
import {GAME_CATALOGUE} from '../src/v40/catalog';
import {ensureGameRuntime} from '../src/v40/registry';
import {createConfiguredSeason,prepareDeathChoice} from '../src/season/engine';
import {createSeasonConfig} from '../src/v2/types';
import {createSaveStore} from '../src/store/useSaveStore';
import {SAVE_SLOT_IDS,type RunSnapshot} from '../src/v2/saves';
import {createSeededRng} from '../src/utils/rng';
import {createArena,createEndlessRun,endlessDraw} from '../src/m6/modes';
import {emptyModeSaves,parseModeSaves,serializeModeSaves} from '../src/m6/modeSaves';
import {getGameExtension} from '../src/v40/extensions';
import {listCompatibleModifiers} from '../src/m6/modifiers';
import {V40_PROFILE_FIELDS} from '../src/v40/profileFields';
import {publicSeats} from '../src/v31/seats';
import {publicPsychFacts,mindActors,evolveMatchRuntime} from '../src/v3/psychology/runtime';
import type {Player} from '../src/types/game';
import type {PluginRuntimeSnapshot} from '../src/v2/pluginTypes';
const ids=['pointRoulette','roulette24','hitStay','choicePoker'];
const modules=new Map(await Promise.all(GAME_CATALOGUE.map(async d=>[d.id,await ensureGameRuntime(d.id)] as const)));
function setup(id:string){let s=createConfiguredSeason('m5-'+id,createSeasonConfig({mode:'compact_3d',difficulty:'pro',rngSeed:5001,modifierMode:'off',skipStory:true,playMode:'pure'}));s={...s,players:s.players.map(p=>({...p,pieces:Array.from({length:3},(_,i)=>({id:`${p.id}-${i}`,source:'TRADE' as const,glyphId:'NONE' as const,isFlipped:false,rotation:0 as const}))}))};const plugin=modules.get(id)!.plugin,main=plugin.kind==='MAIN_MATCH',matchId=main?`${s.sessionId}-main-1`:`${s.sessionId}-duel-1`,players=main?s.players:s.players.slice(0,2);s={...s,phase:main?'MAIN_MATCH':'DEATH_MATCH',mainMatchId:`${s.sessionId}-main-1`,...(main?{mainSchedule:[id,...s.mainSchedule!.filter(g=>g!==id)].slice(0,3)}:{deathGameId:id,duelId:1,eliminationPair:players.map(p=>p.id)as[string,string]})};const state=plugin.createInitialState({players,relationships:s.relationships,contracts:[],socialSignals:[],day:1,matchId,rngSeed:5001,difficulty:'pro'}as never),runtime:PluginRuntimeSnapshot={pluginId:id,matchId,state,rngStep:0,profileDelta:{}};return {s,players,plugin,runtime};}
for(const id of ids){
 test(`${id} official four-slot save/read preserves raw serialized state and unrelated legacy storage`,()=>{const {s,runtime}=setup(id),data:Record<string,string>={'legacy-meta':'keep','black-box-protocol-audio-v1':'silent'},storage={getItem:(k:string)=>data[k]??null,setItem:(k:string,v:string)=>{data[k]=v;},removeItem:(k:string)=>{delete data[k];}},store=createSaveStore({storage}),snapshot:RunSnapshot={season:s,runtimeSnapshots:{[runtime.matchId]:runtime},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:1};for(const slot of SAVE_SLOT_IDS){assert.ok(store.getState().save(slot,snapshot),store.getState().notice??undefined);const load=store.getState().load(slot)!;assert.ok(load);assert.deepEqual(load.runtimeSnapshots[runtime.matchId]!.state,runtime.state);}assert.equal(data['legacy-meta'],'keep');assert.equal(data['black-box-protocol-audio-v1'],'silent');});
 test(`${id} practice/arena and endless read the same actual registered game contract`,()=>{const d=GAME_CATALOGUE.find(g=>g.id===id)!,arena=createArena({gameId:id,kind:d.kind==='main'?'MAIN_MATCH':'DEATH_MATCH',count:d.minPlayers,seed:5001,difficulty:'pro',archetypes:Array(d.minPlayers-1).fill('balanced'),modifierId:null},'qa-arena-'+id),state=modules.get(id)!.plugin.createInitialState({...arena.current,players:arena.current.players,contracts:[],relationships:setup(id).s.relationships,socialSignals:[],day:1,matchId:arena.current.matchId,rngSeed:arena.current.seed} as never);arena.current.runtime={pluginId:id,matchId:arena.current.matchId,state,rngStep:0,profileDelta:{}};const modes={...emptyModeSaves(),arena};const restored=parseModeSaves(serializeModeSaves(modes));assert.ok(restored.state.arena?.current.runtime);const draw=endlessDraw(5001,1);assert.ok(GAME_CATALOGUE.some(g=>g.id===draw.gameId));const run=createEndlessRun(5001);assert.ok(run.current);});
 test(`${id} shared seats/physiological clues use fair game extension and compatible modifiers`,()=>{const {runtime,players,s}=setup(id);assert.doesNotThrow(()=>publicSeats(runtime,players));assert.doesNotThrow(()=>publicPsychFacts(runtime,players));const actors=mindActors(runtime,{players,day:1,gameId:id,matchId:runtime.matchId,seed:5001,relationships:s.relationships});assert.ok(actors.length);const e=getGameExtension(id)!;assert.ok(e.rulebook&&e.loophole&&e.getRecap&&e.validateBurn);assert.equal(e.validateBurn(runtime.state,'human','FORGED:999'),false);const kind=modules.get(id)!.plugin.kind==='MAIN_MATCH'?'main':'death';const mods=listCompatibleModifiers(id,kind);assert.ok(mods.some(m=>m.id==='no-burn'));assert.ok(mods.some(m=>m.id==='bounty'));});
}
test('nineteen-pick3 actually draws all registered knockouts reproducibly',()=>{const pool=GAME_CATALOGUE.filter(g=>g.kind==='knockout').map(g=>g.id),s=setup('roulette24').s,seen=new Set<string>();assert.equal(pool.length,30);for(let seed=0;seed<180;seed++){const a=prepareDeathChoice(s,'human',pool,createSeededRng(seed)),b=prepareDeathChoice(s,'human',pool,createSeededRng(seed));assert.deepEqual(a.deathCandidates,b.deathCandidates);assert.equal(new Set(a.deathCandidates).size,3);for(const x of a.deathCandidates!)seen.add(x);}assert.equal(seen.size,30);});
test('M5 aggregate profile keys remain whitelisted with no secret arrays or deals',()=>{for(const field of ['pointTurns','pointTampers','r24Skips','hitStayMinus','choicePokerLows','choicePokerSwaps'])assert.ok((V40_PROFILE_FIELDS as readonly string[]).includes(field));assert.ok(!V40_PROFILE_FIELDS.some(k=>/barrels|offset|loadout|hands/.test(k)));});




for(const [balance,critical]of [['29/1',false],['7/2',true]]as const)test(`hit rational wallet ${balance} drives real public resource pressure`,()=>{
 const {s,runtime,players}=setup('hitStay'),state=structuredClone(runtime.state)as{chips:Record<string,string>};
 for(const p of players)state.chips[p.id]=balance;
 const evolved=evolveMatchRuntime({...runtime,state},{players,day:1,gameId:'hitStay',matchId:runtime.matchId,seed:5001,relationships:s.relationships});
 const actors=(evolved.state as{players:Player[]}).players.filter(p=>!p.isHuman);
 assert.ok(actors.length);for(const p of actors)assert.equal(p.psyche!.eventIds.some(id=>id.includes(':chip-critical:')),critical);
});
