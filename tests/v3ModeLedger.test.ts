import assert from 'node:assert/strict';
import test from 'node:test';
import {enableM5Plugins} from '../src/m5/register';
import {getMainPlugin,getDeathPlugin} from '../src/minigames/registry';
import {createRelationshipMatrix} from '../src/ai/relationships';
import {createNineGridFlip,placeFlipCard} from '../src/minigames/nineGridFlip/engine';
import {createSeededRng} from '../src/utils/rng';
import {createEndlessRun,startEndlessRound,settleEndless,advanceEndless,endlessDraw,createArena,settleArena,type EndlessRun,type ModeRound} from '../src/m6/modes';
import {emptyModeSaves,parseModeSaves,serializeModeSaves,writeModeSaves,readModeSaves,MODE_STORAGE_KEY} from '../src/m6/modeSaves';
import {archiveRuntimeLedger,restoreLedgerHistory} from '../src/v3/ledgerPersistence';
import {aggregateLedger,type LedgerFrame} from '../src/v3/ledger';
import {buildRuntimeLedgerFrame} from '../src/v3/adapters';
import type {PluginRuntimeSnapshot} from '../src/v2/pluginTypes';
import type {MinigameResult} from '../src/types/minigame';

enableM5Plugins();
const stats={bluffsAttempted:0,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:0};
function result(round:ModeRound,win=true):MinigameResult{const human=round.players.find(p=>p.isHuman)!.id,npc=round.players.find(p=>!p.isHuman)!.id;return {winnerIds:[win?human:npc],loserId:win?npc:human,pieceRewards:{},summaryLog:['公开结算'],playerStatsDelta:stats};}
function runtime(round:ModeRound):PluginRuntimeSnapshot{
  const base={players:round.players,contracts:[],day:1,matchId:round.matchId,difficulty:round.difficulty,rngSeed:round.seed};
  let state:unknown;
  if(round.gameId==='nineGridFlip'){
    const initial=createNineGridFlip(base,createSeededRng(round.seed));
    state=placeFlipCard(initial,initial.turn,initial.hands[initial.turn]![0]!.id,0);
  }else state=round.kind==='MAIN_MATCH'?getMainPlugin(round.gameId).createInitialState({...base,relationships:createRelationshipMatrix(round.players),socialSignals:[]}):getDeathPlugin(round.gameId).createInitialState(base);
  return {pluginId:round.gameId,matchId:round.matchId,state,rngStep:0,profileDelta:{},...(round.gameId==='blackAndWhite'?{ui:{participantIds:round.players.map(p=>p.id)}}:{})};
}
function flipRun():EndlessRun{let seed=0;while(endlessDraw(seed,1).gameId!=='nineGridFlip')seed++;let run=startEndlessRound(createEndlessRun(seed,'rookie',false,'v3-endless'));run={...run,current:{...run.current,runtime:runtime(run.current)}};return run;}
function example(matchId='sample-round-1'):LedgerFrame{return {gameId:'blindAuction',matchId,round:2,actors:[{id:'human',name:'你'},{id:'npc',name:'对手'}],events:[{id:'1:npc:bid',actorId:'npc',round:1,kind:'bid',value:7,max:30,label:'公开报价'}]};}

test('optional ledger restore safely handles missing, invalid and legacy values',()=>{
  for(const value of [undefined,null,0,'old-save',{},[null],[[example()]]])assert.deepEqual(restoreLedgerHistory(value),[]);
  assert.deepEqual(restoreLedgerHistory([example()]),[example()]);
});
test('ledger persistence whitelists nested public fields and rejects unknown actors, future events and private kinds',()=>{
  const frame=example(),raw={...frame,state:{secret:'hidden-dice'},privatePlan:true,actors:frame.actors.map(a=>({...a,hiddenCard:10})),events:[{...frame.events[0]!,hiddenBid:999},
    {id:'bad-private',actorId:'npc',round:1,kind:'hiddenCard',value:10},
    {id:'bad-actor',actorId:'unknown',round:1,kind:'play',value:5},
    {id:'bad-future',actorId:'npc',round:3,kind:'bid',value:9},
    {id:'bad-number',actorId:'npc',round:1,kind:'bid',value:Infinity}]};
  assert.deepEqual(restoreLedgerHistory([raw]),[frame]);assert.ok(!JSON.stringify(restoreLedgerHistory([raw])).includes('hidden'));
});
test('ledger recovery deduplicates stable events and matches without aggregating a reloaded round twice',()=>{
  const frame=example(),duplicate={...frame,events:[...frame.events,...frame.events]};
  assert.deepEqual(restoreLedgerHistory([frame,duplicate]),[frame]);assert.equal(aggregateLedger(restoreLedgerHistory([frame,duplicate])).find(a=>a.actor.id==='npc')!.counts.bid,1);
});
test('new endless archive contains only public projections, never private hands or raw runtime fields',()=>{
  const run=flipRun(),snapshot=run.current.runtime!,expected=buildRuntimeLedgerFrame(snapshot,run.current.players),frames=archiveRuntimeLedger([],snapshot,run.current.players);
  assert.deepEqual(frames,[expected]);assert.ok(frames[0]!.events.length>0);assert.ok(!JSON.stringify(frames).includes('hands'));assert.ok(!JSON.stringify(frames).includes('edges'));
  const changed=structuredClone(snapshot);(changed.state as {hands:unknown}).hands={secret:'unseen-card'};
  assert.deepEqual(archiveRuntimeLedger([],changed,run.current.players),frames);assert.deepEqual(archiveRuntimeLedger(frames,null,run.current.players),frames);
});
test('settled endless public histories survive multiple layers and refresh without changing rewards or RNG',()=>{
  let run=flipRun();const firstSnapshot=structuredClone(run.current.runtime),firstMatch=run.current.matchId;
  run=settleEndless(run,result(run.current),run.current.matchId);assert.equal(run.publicLedgerHistory!.length,1);assert.equal(run.publicLedgerHistory![0]!.matchId,firstMatch);assert.equal(run.streak,1);assert.equal(run.pieces.length,4);assert.deepEqual(run.current.runtime,firstSnapshot);
  const beforeAdvance=structuredClone(run.publicLedgerHistory);run=advanceEndless(run);assert.deepEqual(run.publicLedgerHistory,beforeAdvance);assert.equal(run.current.runtime,null);
  run=startEndlessRound(run);run={...run,current:{...run.current,runtime:runtime(run.current)}};const secondSeed=run.current.seed;run=settleEndless(run,result(run.current),run.current.matchId);
  assert.equal(run.publicLedgerHistory!.length,2);assert.equal(run.streak,2);assert.equal(run.current.seed,secondSeed);assert.equal(new Set(run.publicLedgerHistory!.map(f=>f.matchId)).size,2);
  const parsed=parseModeSaves(serializeModeSaves({...emptyModeSaves(),endless:run}));assert.equal(parsed.notice,null);assert.deepEqual(parsed.state.endless,JSON.parse(JSON.stringify(run)));
  const restored=advanceEndless(parsed.state.endless!);assert.deepEqual(restored.publicLedgerHistory,run.publicLedgerHistory);assert.ok(aggregateLedger(restored.publicLedgerHistory!).some(s=>s.events.length>0));
});
test('duplicate or stale endless settlement cannot duplicate archived facts',()=>{
  const active=flipRun(),done=settleEndless(active,result(active.current),active.current.matchId);
  assert.equal(settleEndless(done,result(active.current),active.current.matchId),done);assert.equal(settleEndless(active,result(active.current),'stale-match'),active);assert.equal(done.publicLedgerHistory!.length,1);
});
test('a lost endless round preserves its public history for the final report and later reload',()=>{
  const active=flipRun(),done=settleEndless(active,result(active.current,false),active.current.matchId);assert.equal(done.stage,'FINISHED');assert.equal(done.streak,0);assert.equal(done.publicLedgerHistory!.length,1);
  assert.deepEqual(parseModeSaves(serializeModeSaves({...emptyModeSaves(),endless:done})).state.endless!.publicLedgerHistory,done.publicLedgerHistory);
});
test('old M6 saves without a ledger safely gain an empty optional history and retain inventory and settings',()=>{
  const original=createEndlessRun(503,'god',true,'v2-legacy'),legacy=JSON.parse(JSON.stringify(original));delete legacy.publicLedgerHistory;
  const parsed=parseModeSaves(JSON.stringify({...emptyModeSaves(),endless:legacy}));assert.equal(parsed.notice,null);assert.deepEqual(parsed.state.endless,{...legacy,publicLedgerHistory:[]});assert.equal(parsed.state.endless!.seed,503);assert.equal(parsed.state.endless!.initialDifficulty,'god');assert.deepEqual(parsed.state.endless!.pieces,original.pieces);
});
test('malformed optional ledger is discarded instead of quarantining an otherwise valid mode save',()=>{
  const run=flipRun(),done=settleEndless(run,result(run.current),run.current.matchId),arena=createArena({gameId:'nineGridFlip',kind:'DEATH_MATCH',count:2,difficulty:'pro',seed:88,archetypes:['balanced'],modifierId:null},'safe-arena');
  for(const optional of [{state:'private'},[null],['garbage'],[{...example(),gameId:'unregistered'}]]){
    const parsed=parseModeSaves(JSON.stringify({...emptyModeSaves(),endless:{...done,publicLedgerHistory:optional},arena}));assert.equal(parsed.notice,null);assert.ok(parsed.state.endless);assert.deepEqual(parsed.state.endless!.publicLedgerHistory,[]);assert.deepEqual(parsed.state.arena,JSON.parse(JSON.stringify(arena)));assert.equal(parsed.state.endless!.streak,1);
  }
});
test('mode-save recovery drops foreign or unsettled match histories but retains valid settled frames',()=>{
  const active=flipRun(),done=settleEndless(active,result(active.current),active.current.matchId),known=done.publicLedgerHistory![0]!;
  const raw={...emptyModeSaves(),endless:{...done,publicLedgerHistory:[known,{...known,matchId:'another-run-round-1'},{...known,matchId:`${done.id}-round-2`}]}};
  assert.deepEqual(parseModeSaves(JSON.stringify(raw)).state.endless!.publicLedgerHistory,[known]);
});
test('optional cyclic telemetry is sanitized independently without mutating the authoritative endless run',()=>{
  const run=createEndlessRun(19),bad:unknown[]=[];bad.push(bad);const state={...emptyModeSaves(),endless:{...run,publicLedgerHistory:bad as LedgerFrame[]}};
  const parsed=parseModeSaves(serializeModeSaves(state));assert.equal(parsed.notice,null);assert.deepEqual(parsed.state.endless!.publicLedgerHistory,[]);assert.equal(state.endless.publicLedgerHistory[0],bad);
});
test('mode refresh preserves ledger histories without touching historic archive, badge or mute namespaces',()=>{
  const active=flipRun(),done=settleEndless(active,result(active.current),active.current.matchId),data=new Map<string,string>([['black-box-protocol-meta-v1','archives-and-badge'],['black-box-protocol-settings-v1','muted']]),storage={getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>{data.set(k,v);},removeItem:(k:string)=>{data.delete(k);}};
  assert.equal(writeModeSaves({...emptyModeSaves(),endless:done},storage),true);assert.ok(data.has(MODE_STORAGE_KEY));assert.deepEqual(readModeSaves(storage).state.endless!.publicLedgerHistory,done.publicLedgerHistory);assert.equal(data.get('black-box-protocol-meta-v1'),'archives-and-badge');assert.equal(data.get('black-box-protocol-settings-v1'),'muted');
});
test('arena settlement and refresh retain the same final public projection for its result-page ledger',()=>{
  let run=createArena({gameId:'nineGridFlip',kind:'DEATH_MATCH',count:2,difficulty:'rookie',seed:33,archetypes:['balanced'],modifierId:null},'v3-arena');run={...run,current:{...run.current,runtime:runtime(run.current)}};
  const frame=buildRuntimeLedgerFrame(run.current.runtime!,run.current.players);run=settleArena(run,result(run.current),run.id);const parsed=parseModeSaves(serializeModeSaves({...emptyModeSaves(),arena:run}));assert.equal(parsed.notice,null);assert.equal(parsed.state.arena!.stage,'FINISHED');assert.deepEqual(buildRuntimeLedgerFrame(parsed.state.arena!.current.runtime!,parsed.state.arena!.current.players),frame);
});
