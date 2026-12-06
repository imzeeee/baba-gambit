import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {GAME_CATALOGUE} from '../src/v40/catalog';
import {aiEngineTier,ISMCTS_GAME_IDS,CFR_GAME_IDS} from '../src/ai/ismcts/catalog';
import {safeSearchTrace,clearAiDecisionTraces,getAiDecisionTraces} from '../src/ai/kernel/trace';
import {resolveIsmctsAction} from '../src/ai/ismcts/resolve';
import type {IsmctsAdapter} from '../src/ai/ismcts/types';
import {createSeededRng} from '../src/utils/rng';
import {neutralProfiler} from '../src/ai/kernel/profiler';
import {observePublicFrame} from '../src/ai/kernel/bridge';

test('v4.1 engine ownership partitions all sixty games 42/10/8 without importing adapters',()=>{
 assert.equal(GAME_CATALOGUE.length,60);assert.equal(new Set([...ISMCTS_GAME_IDS,...CFR_GAME_IDS]).size,18);
 for(const group of ['utility','cfr','ismcts'] as const)assert.equal(GAME_CATALOGUE.filter(g=>aiEngineTier(g.id)===group).length,{utility:42,cfr:10,ismcts:8}[group]);
 assert.ok(!readFileSync('src/ai/ismcts/catalog.ts','utf8').includes("from './games/"));
});
test('search trace whitelists counters and semantics; raw hidden world/action payloads are stripped',()=>{
 const clean=safeSearchTrace({iterations:320,worlds:320,maxDepth:6,elapsedMs:4.5,top:[{label:'候选1 · 质疑',visits:32,availability:320,winRate:.7,secret:[10,8]} as never,{label:'暗牌 10',visits:4,availability:320,winRate:.8}],hidden:'red chamber'} as never)!;
 assert.equal(clean.top.length,1);assert.equal(clean.top[0]!.winRate,.7);assert.ok(!JSON.stringify(clean).includes('secret'));assert.ok(!JSON.stringify(clean).includes('chamber'));assert.equal(safeSearchTrace(undefined),undefined);
});
type World={actor:string;terminal:boolean;value:number;secret:number};
const demo:IsmctsAdapter<{actor:string},World,{pick:0|1}>={determinize:(o,r)=>({actor:o.actor,terminal:false,value:.5,secret:Math.floor(r()*10)}),currentActor:s=>s.actor,getLegalActions:s=>s.terminal?[]:[{pick:0},{pick:1}],step:(s,a)=>({...s,terminal:true,value:a.pick===1?.9:.1}),evaluate:s=>s.value,isTerminal:s=>s.terminal,actionKey:a=>String(a.pick),actionTags:a=>[a.pick?'offense':'defense']};
for(const[difficulty,budget]of [['rookie',24],['pro',120],['god',320]]as const)test(`production resolver records fixed ${budget} search budget for ${difficulty}`,()=>{
 const context={gameId:'sniperPoker',actor:{id:'npc',name:'陈某',personality:{logic:.7,risk:.4,loyalty:.5,vengeance:.5},aiBrain:{enabled:true as const,profile:neutralProfiler()}},difficulty,round:2};
 clearAiDecisionTraces();const a=resolveIsmctsAction(context,{actor:'npc'},demo,createSeededRng(41)),b=resolveIsmctsAction(context,{actor:'npc'},demo,createSeededRng(41));assert.deepEqual(a,b);
 const trace=getAiDecisionTraces().at(-1)!;assert.equal(trace.search!.iterations,budget);assert.equal(trace.search!.worlds,budget);assert.ok(trace.search!.elapsedMs>=0);assert.ok(trace.search!.top.every(r=>r.winRate>=0&&r.winRate<=1));assert.ok(!JSON.stringify(trace).includes('secret'));assert.ok(!('worldDigest' in trace.search!));
});
test('4.2.2 release version stays consistent across package, lock and all clickable badges',()=>{
 assert.equal(JSON.parse(readFileSync('package.json','utf8')).version,'4.2.2');const lock=JSON.parse(readFileSync('package-lock.json','utf8'));assert.equal(lock.version,'4.2.2');assert.equal(lock.packages[''].version,'4.2.2');
 for(const file of ['src/App.tsx','src/m2/SocialPhase.tsx','src/v33/TitleMenu.tsx','src/v33/PhaseFrame.tsx','src/release/GlobalDebugOverlay.tsx'])assert.ok(readFileSync(file,'utf8').includes('4.2.2'),file);
});
test('actual buckshot table creates an advancing, actor/turn/round seeded stream for each search',()=>{
 const source=readFileSync('src/minigames/buckshotRoulette/View.tsx','utf8');assert.ok(source.includes('createSeededRng(`${s.rngSeed}:buckshot-ai:${s.round}:${s.load}:${s.cursor}:${s.history.length}:${npc.id}`)'));assert.doesNotMatch(source,/\(\)=>\(\(s.randomStep/);
});
test('public activity bridge learns actions, never a settlement-only balance fluctuation',()=>{
 const recap={round:1} as never,frame={gameId:'airPoker',matchId:'public',round:1,actors:[{id:'human',name:'陈砚'}],events:[{id:'wallet',round:1,actorId:'human',kind:'chips' as const,value:20}]};
 assert.equal(observePublicFrame(neutralProfiler(),frame,recap).events.length,0);
 const actual=observePublicFrame(neutralProfiler(),{...frame,events:[...frame.events,{id:'fold',round:1,actorId:'human',kind:'fold' as const}]},recap);assert.equal(actual.events.length,1);assert.equal(actual.events[0]!.values.conservatismRate,1);assert.equal(actual.events[0]!.values.bluffRate,undefined);
});
test('liar lawful observation remembers own sealed cards without exposing the other seats',async()=>{
 const {createV2SeasonPlayers}=await import('../src/data/npcs'),{createRelationshipMatrix}=await import('../src/ai/relationships'),e=await import('../src/minigames/liarsDeck/engine');
 const players=createV2SeasonPlayers(8,createSeededRng(7)).slice(0,4);let state=e.createLiarsDeck({players,relationships:createRelationshipMatrix(players),contracts:[],socialSignals:[],day:1,matchId:'own-receipts',rngSeed:413200,difficulty:'pro'});
 const actor=state.turn,card=state.hands[actor]!.find(c=>!c.devil)??state.hands[actor]![0]!;state=e.playLiarCards(state,actor,[card.id]);
 const observation=e.buildLiarObservation(state,actor);assert.deepEqual(observation.ownPlayed,[card]);assert.ok(!('opponentHands' in observation));assert.ok(!('deck' in observation));
 const other=state.players.find(p=>p.id!==actor)!.id;for(const c of state.hands[other]!)c.rank=c.rank==='A'?'K':'A';assert.deepEqual(e.buildLiarObservation(state,actor).ownPlayed,observation.ownPlayed);
});
