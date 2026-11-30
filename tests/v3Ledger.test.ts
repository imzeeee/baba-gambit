import assert from 'node:assert/strict';
import test from 'node:test';
import {aggregateLedger,type LedgerFrame} from '../src/v3/ledger';
import {buildRuntimeLedgerFrame} from '../src/v3/adapters';
import {collectSeasonLedger,seasonPublicFrame} from '../src/v3/seasonLedger';
import {createConfiguredSeason} from '../src/season/engine';
import {createSeasonConfig} from '../src/v2/types';
import {createMatch,lockCard,resolveRound} from '../src/minigames/blackAndWhite/engine';
import {enableM5Plugins} from '../src/m5/register';
import {listMainPlugins,listDeathPlugins} from '../src/minigames/registry';
import {emptySaveSlots,createSaveRecord,parseSaveSlots,serializeSaveSlots,type RunSnapshot} from '../src/v2/saves';
import type {PluginRuntimeSnapshot} from '../src/v2/pluginTypes';

enableM5Plugins();
const season=()=>createConfiguredSeason('ledger-season',createSeasonConfig('grand_5d','pro',1024));
const frame=(id='game-1'):LedgerFrame=>({gameId:'test',matchId:id,round:2,actors:[{id:'opponent',name:'对手'}],events:[
  {id:'one',actorId:'opponent',round:1,kind:'bid',value:3},
  {id:'two',actorId:'opponent',round:2,kind:'raise',value:5},
  {id:'three',actorId:'opponent',round:2,kind:'fold'},
]});

test('ledger aggregates observable events across rounds without double counting repeated snapshots',()=>{
  const a=frame(),b={...frame(),events:[...frame().events,{id:'four',actorId:'opponent',round:2,kind:'plunder' as const}]};
  const s=aggregateLedger([a,a,b])[0]!;
  assert.deepEqual(s.bids,[3]);assert.deepEqual(s.bets,[5]);assert.equal(s.counts.fold,1);assert.equal(s.counts.plunder,1);assert.equal(s.events.length,4);
});
test('ledger keeps same event ids in different matches and later public currency observations',()=>{
  const a=frame('a'),b=frame('b');
  a.events.push({id:'pieces',actorId:'opponent',round:1,kind:'pieces',value:2});
  b.events.push({id:'pieces',actorId:'opponent',round:2,kind:'pieces',value:6});
  const s=aggregateLedger([a,b])[0]!;assert.equal(s.counts.fold,2);assert.deepEqual(s.pieces,[2,6]);
});
test('ledger allowlist removes accidental hidden fields and rejects invalid or unidentified observations',()=>{
  const source={...frame(),actors:[{id:'opponent',name:'对手',hiddenCard:8}],events:[
    {...frame().events[0]!,hiddenDice:[6,6]},
    {id:'fake',actorId:'unknown',round:1,kind:'bid',value:8},
    {id:'nan',actorId:'opponent',round:1,kind:'bet',value:NaN},
    {id:'kind',actorId:'opponent',round:1,kind:'secret',value:1},
    {id:'round',actorId:'opponent',round:-1,kind:'bet',value:1},
    {id:'future',actorId:'opponent',round:3,kind:'bet',value:1},
  ]} as unknown as LedgerFrame;
  const value=aggregateLedger([source]);assert.equal(value[0]!.events.length,1);assert.ok(!JSON.stringify(value).includes('hidden'));
  source.actors[0]!.name='modified';assert.equal(value[0]!.actor.name,'对手');
});
test('all fourteen registered engines project nonempty public actors without retaining private player objects',()=>{
  const s=season(),base={players:s.players,day:1,matchId:s.mainMatchId,rngSeed:14,difficulty:'pro' as const,contracts:[],relationships:s.relationships,socialSignals:[]};
  for(const plugin of [...listMainPlugins(),...listDeathPlugins()]){
    const players=plugin.kind==='MAIN_MATCH'?s.players:s.players.slice(0,2);
    // The BW host persists its inner match; its registry initializer wraps host metadata.
    const state=plugin.id==='blackAndWhite'?createMatch():plugin.createInitialState({...base,players});
    const runtime={pluginId:plugin.id,matchId:base.matchId,state,rngStep:0,profileDelta:{},ui:{participantIds:players.map(p=>p.id)}};
    const before=JSON.stringify(runtime),f=buildRuntimeLedgerFrame(runtime,players);
    assert.equal(f.actors.length,players.length,plugin.id);assert.equal(f.matchId,base.matchId);
    assert.equal(f.events.filter(e=>e.kind==='pieces').length,players.length,`${plugin.id} public balances`);
    assert.ok(f.actors.every(a=>!('personality' in a)&&!('pieces' in a)&&!('isAlive' in a)),plugin.id);
    assert.equal(JSON.stringify(runtime),before,plugin.id);
  }
});
test('unknown and incomplete old runtime histories safely produce no invented observations',()=>{
  for(const pluginId of ['old-plugin','darkHorseRace','silentContact','blackAndWhite']){
    const f=buildRuntimeLedgerFrame({pluginId,matchId:'old',state:{},rngStep:0,profileDelta:{}},season().players);
    assert.deepEqual(f.actors,[]);assert.deepEqual(f.events,[]);
  }
});
test('legacy black and white histories need identified participants; optional ids map the actual opponent',()=>{
  const s=season(),pair=[s.players[0]!,s.players[5]!];
  const state=resolveRound(lockCard(lockCard(createMatch(),'human',7),'ai',2));
  const old:PluginRuntimeSnapshot={pluginId:'blackAndWhite',matchId:`${s.sessionId}-duel-1`,state,rngStep:0,profileDelta:{}};
  assert.deepEqual(buildRuntimeLedgerFrame(old,s.players).events,[]);
  assert.deepEqual(buildRuntimeLedgerFrame({...old,ui:{participantIds:['unknown','human']}},pair).events,[]);
  assert.deepEqual(buildRuntimeLedgerFrame({...old,ui:{participantIds:'malformed'}},pair).events,[]);
  const f=buildRuntimeLedgerFrame({...old,ui:{participantIds:pair.map(p=>p.id)}},s.players);
  assert.deepEqual(f.actors.map(a=>a.id),pair.map(p=>p.id));assert.ok(f.events.some(e=>e.actorId===pair[1]!.id));
  assert.ok(f.events.filter(e=>e.kind==='play').every(e=>e.value===undefined), 'hidden numeric BW card values never enter public history');
});
test('season history isolates runs and resolves the current legacy black and white opponent from public nomination',()=>{
  const s={...season(),duelId:1,eliminationPair:['human','lin-mo'] as [string,string]};
  const matchId=`${s.sessionId}-duel-1`,runtime:PluginRuntimeSnapshot={pluginId:'blackAndWhite',matchId,state:createMatch(),rngStep:2,profileDelta:{}};
  const frames=collectSeasonLedger(s,{a:runtime,other:{...runtime,matchId:'other-season-duel-1'}},buildRuntimeLedgerFrame);
  assert.equal(frames.length,2);assert.deepEqual(frames[0]!.actors.map(a=>a.id),['human','lin-mo']);assert.equal(frames[1]!.gameId,'season');
});
test('v2 save serialization reconstructs identical observable ledger with no new required fields or RNG consumption',()=>{
  const s=season();
  const runtime:PluginRuntimeSnapshot={pluginId:'blackAndWhite',matchId:`${s.sessionId}-duel-1`,state:createMatch(),rngStep:29,profileDelta:{},ui:{participantIds:['human','lin-mo']}};
  const snapshot:RunSnapshot={season:s,runtimeSnapshots:{[runtime.matchId]:runtime},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:1};
  const slots=emptySaveSlots();slots.slot_1=createSaveRecord('slot_1',snapshot);
  const parsed=parseSaveSlots(serializeSaveSlots(slots));assert.equal(parsed.notice,null);
  const restored=parsed.slots.slot_1!.snapshot;
  assert.deepEqual(collectSeasonLedger(restored.season,restored.runtimeSnapshots,buildRuntimeLedgerFrame),collectSeasonLedger(s,snapshot.runtimeSnapshots,buildRuntimeLedgerFrame));
  assert.equal(restored.runtimeSnapshots[runtime.matchId]!.rngStep,29);
});
test('old seasons lacking game checkpoints still expose only public balances without leaking social plans',()=>{
  const s=season(),f=seasonPublicFrame(s);
  assert.equal(f.actors.length,8);assert.equal(f.events.length,8);assert.ok(f.events.every(e=>e.kind==='pieces'&&e.value===0));
  assert.ok(!JSON.stringify(f).includes('plannedBetrayer'));assert.equal(collectSeasonLedger(s,{},buildRuntimeLedgerFrame).length,1);
});
