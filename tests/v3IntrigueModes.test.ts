import assert from 'node:assert/strict';
import test from 'node:test';
import {enableM5Plugins} from '../src/m5/register';
import {createRelationshipMatrix} from '../src/ai/relationships';
import {createNewMain,type NewMainState} from '../src/m3/mainEngine';
import {createArena,createEndlessRun,startEndlessRound,settleEndless,advanceEndless,endlessDraw,payModeLoophole,type ModeRound} from '../src/m6/modes';
import {emptyModeSaves,isArenaRun,isEndlessRun,parseModeSaves,serializeModeSaves} from '../src/m6/modeSaves';
import {executeLoophole} from '../src/v3/intrigue/loopholes';
import {markRuleClause} from '../src/v3/intrigue/rulebook';
import type {MinigameResult} from '../src/types/minigame';

enableM5Plugins();
const sum=(round:ModeRound)=>round.players.reduce((n,p)=>n+p.pieces.length,0);
function hireFixture(round:ModeRound){
  const state=createNewMain('commonsPlunder',{players:round.players,relationships:createRelationshipMatrix(round.players),contracts:[],socialSignals:[],day:1,matchId:round.matchId,difficulty:round.difficulty});
  const target=round.players[1]!.id;
  state.scores=Object.fromEntries(round.players.map(p=>[p.id,p.id===target?0:10]));
  const runtime={pluginId:'commonsPlunder',matchId:round.matchId,state,rngStep:7,profileDelta:{},ui:{rulebook:markRuleClause(undefined,'commonsPlunder','commonsPlunder:clause-4').state}};
  const out=executeLoophole(runtime,{humanId:'human',day:1,seed:round.seed,difficulty:round.difficulty},{gameId:'commonsPlunder',targetId:target})!;
  assert.ok(out?.cost);
  return {before:{...round,runtime},after:out.runtime,cost:out.cost,target};
}
test('v3 mode arena hiring transfers one exact coin and restores paid operation and rulebook on refresh',()=>{
  const arena=createArena({gameId:'commonsPlunder',kind:'MAIN_MATCH',count:4,difficulty:'pro',seed:31,archetypes:['balanced','loyal','avenger'],modifierId:null});
  const {before,after,cost,target}=hireFixture(arena.current),old=sum(before),paid=payModeLoophole(before,cost),human=paid.players.find(p=>p.isHuman)!,recipient=paid.players.find(p=>p.id===target)!;
  assert.equal(sum(paid),old);assert.equal(human.pieces.length,2);assert.equal(recipient.pieces.length,4);assert.equal(recipient.pieces.at(-1)!.id,cost.pieceId);assert.equal(paid.runtime,before.runtime);
  assert.throws(()=>payModeLoophole(paid,cost),/不足/);
  const committed={...arena,current:{...paid,runtime:after}};
  assert.equal(isArenaRun(committed),true);
  const restored=parseModeSaves(serializeModeSaves({...emptyModeSaves(),arena:committed}));
  assert.equal(restored.notice,null);assert.equal(restored.state.arena!.current.players.find(p=>p.isHuman)!.pieces.length,2);
  assert.deepEqual(restored.state.arena!.current.runtime!.ui!.rulebook,after.ui!.rulebook);
  assert.equal((restored.state.arena!.current.runtime!.state as NewMainState).players.find(p=>p.id===target)!.pieces.at(-1)!.id,cost.pieceId);
  assert.throws(()=>payModeLoophole(restored.state.arena!.current,cost),/过期/);
});
test('v3 mode hiring rejects stale receipts, wrong owners, foreign games and absent runtime without mutation',()=>{
  const arena=createArena({gameId:'commonsPlunder',kind:'MAIN_MATCH',count:3,difficulty:'rookie',seed:8,archetypes:['balanced','loyal'],modifierId:null});
  const {before,cost}=hireFixture(arena.current),copy=JSON.stringify(before);
  for(const forged of [{...cost,pieceId:'invented'},{...cost,fromId:cost.toId},{...cost,toId:'foreign'}])assert.throws(()=>payModeLoophole(before,forged));
  assert.throws(()=>payModeLoophole({...before,runtime:null},cost));assert.throws(()=>payModeLoophole({...before,gameId:'goldenMean'},cost));
  assert.equal(JSON.stringify(before),copy);assert.equal(sum(before),9);
});
test('v3 mode hiring is a transfer instead of a burn even under the no-burn modifier',()=>{
  const arena=createArena({gameId:'commonsPlunder',kind:'MAIN_MATCH',count:3,difficulty:'pro',seed:11,archetypes:['balanced','loyal'],modifierId:'no-burn'});
  const {before,cost}=hireFixture(arena.current),paid=payModeLoophole(before,cost);
  assert.equal(sum(paid),sum(before));assert.deepEqual(paid.burnLedger,before.burnLedger);assert.equal(paid.modifierId,'no-burn');
});
test('v3 mode endless hiring persists the deducted reserve and cannot be refunded by refresh',()=>{
  let seed=0;while(seed<100&&endlessDraw(seed,2).gameId!=='commonsPlunder')seed++;assert.ok(seed<100);
  let run=startEndlessRound(createEndlessRun(seed,'pro',false,'m3-endless-hire'));
  const first:MinigameResult={winnerIds:['human'],loserId:run.current.players.find(p=>!p.isHuman)!.id,pieceRewards:{},summaryLog:['第一层已胜出'],playerStatsDelta:{bluffsAttempted:0,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:0}};
  run=startEndlessRound(advanceEndless(settleEndless(run,first,run.current.matchId)));
  const {before,after,cost}=hireFixture(run.current),old=run.pieces.length,paid=payModeLoophole(before,cost);
  run={...run,current:{...paid,runtime:after},pieces:paid.players.find(p=>p.isHuman)!.pieces};
  assert.equal(isEndlessRun(run),true);assert.equal(run.pieces.length,old-1);
  const parsed=parseModeSaves(serializeModeSaves({...emptyModeSaves(),endless:run}));assert.equal(parsed.notice,null);
  const restored=parsed.state.endless!;assert.equal(restored.pieces.length,old-1);assert.deepEqual(restored.pieces,restored.current.players.find(p=>p.isHuman)!.pieces);assert.equal(restored.current.runtime!.rngStep,7);assert.equal(restored.streak,1);assert.equal(restored.round,2);
  assert.throws(()=>payModeLoophole(restored.current,cost),/过期/);assert.equal(restored.pieces.length,old-1);
});
