import assert from 'node:assert/strict';
import test from 'node:test';
import {enableM5Plugins} from '../src/m5/register';
import {listMainPlugins,listDeathPlugins} from '../src/minigames/registry';
import {createV2SeasonPlayers} from '../src/data/npcs';
import {createRelationshipMatrix} from '../src/ai/relationships';
import {createSeededRng} from '../src/utils/rng';
import {createConfiguredSeason,enterMainMatch} from '../src/season/engine';
import {createSeasonConfig} from '../src/v2/types';
import {createSaveRecord,emptySaveSlots,isRunSnapshot,parseSaveSlots,serializeSaveSlots,type RunSnapshot} from '../src/v2/saves';
import {createMatch,lockCard,resolveRound} from '../src/minigames/blackAndWhite/engine';
import {createPsyche,evolvePsyche,getBehaviorPolicy,getVisibleHabitNotes} from '../src/v3/psychology/engine';
import {preparePsychPlayers,publicPsychFacts,evolveMatchRuntime,runtimePsychPlayers,matchPlayers,mindActors,patchRuntimePsyche,betweenPsychRounds,type PsychMatchContext} from '../src/v3/psychology/runtime';
import type {Player} from '../src/types/game';
import type {PluginRuntimeSnapshot} from '../src/v2/pluginTypes';

enableM5Plugins();
const roster=()=>createV2SeasonPlayers(8,createSeededRng(998));
const snapshot=(pluginId:string,state:unknown,ui?:Record<string,unknown>):PluginRuntimeSnapshot=>({pluginId,matchId:'psych-runtime',state,rngStep:17,profileDelta:{cardsPlayed:1},...(ui?{ui}:{})});
const context=(players:readonly Player[],gameId='blindAuction',day=1):PsychMatchContext=>({players,matchId:'psych-runtime',gameId,day,seed:882,relationships:createRelationshipMatrix(players)});
function forbidden(target:object,keys:readonly string[]){for(const key of keys)Object.defineProperty(target,key,{configurable:true,enumerable:false,get(){throw new Error(`unsettled secret read: ${key}`);}});}
function npc(players:readonly Player[]){return players.find(p=>!p.isHuman)!;}

test('v3 match preparation creates hidden psyche while leaving signed relationship neutrality and original roster untouched',()=>{
  const players=roster(),relationships=createRelationshipMatrix(players),before=JSON.stringify({players,relationships}),ready=preparePsychPlayers(players,relationships);
  assert.equal(ready.length,8);assert.ok(ready.every(p=>p.psyche?.version===1));assert.ok(ready.every(p=>p.psyche?.trust===50));assert.equal(relationships[npc(players).id]!.human!.trust,0);assert.equal(JSON.stringify({players,relationships}),before);
});
test('v3 fourteen public psychological history projections do not read current sealed game fields',()=>{
  const all=roster();
  for(const plugin of [...listMainPlugins(),...listDeathPlugins()]){
    const players=all.slice(0,plugin.kind==='MAIN_MATCH'?6:2),base={players,contracts:[],day:1,matchId:'psych-runtime',difficulty:'pro' as const,rngSeed:778};
    const state:Record<string,unknown>=plugin.id==='blackAndWhite'?createMatch() as unknown as Record<string,unknown>:plugin.createInitialState({...base,relationships:createRelationshipMatrix(players),socialSignals:[]}) as Record<string,unknown>;
    forbidden(state,['cards','hands','dice','secrets','sealed','votes','infected','knownInfected','bids','orders','choices','numbers','intel','events','claims','shareModes','peeks']);
    assert.deepEqual(publicPsychFacts(snapshot(plugin.id,state),players),[],plugin.id);
  }
});
test('v3 history facts expose only settled bids and winners instead of current secret bids',()=>{
  const players=roster().slice(0,3),other=npc(players).id,state={history:[{round:1,winnerId:other,bids:{human:2,[other]:9}}],round:2};
  forbidden(state,['bids','cards','votes']);const facts=publicPsychFacts(snapshot('blindAuction',state),players);
  assert.deepEqual(facts,[{round:1,wins:[other],losses:players.filter(p=>p.id!==other).map(p=>p.id),profit:{},heavy:[other],cooperative:[]}]);
});
test('v3 anonymous minority psychological outcomes use public survivor identities and never ballot ownership',()=>{
  const players=roster().slice(0,3),other=npc(players).id,state={history:[{round:1,outcome:'MINORITY',survivorIds:['human'],eliminatedIds:[other]}]};
  forbidden(state,['votes','ghosts','declarations']);const [fact]=publicPsychFacts(snapshot('minorityGame',state),players);assert.deepEqual(fact!.wins,['human']);assert.deepEqual(fact!.losses,[other]);assert.deepEqual(fact!.heavy,[]);
});
test('v3 horse psychology reconstructs wealth changes solely from public completed trades and prices',()=>{
  const players=roster().slice(0,3),other=npc(players).id,hold={trade:'HOLD',trackIndex:0,quantity:0,pushTrack:0,push:0};
  const state={round:3,players,history:[
    {round:1,orders:{human:{...hold,trade:'BUY',quantity:2},[other]:{...hold,push:2}},prices:[8,5,5,5],positions:[4,3,2,1],events:[]},
    {round:2,orders:{human:hold,[other]:hold},prices:[9,5,5,5],positions:[7,6,4,3],events:[]},
  ]};
  forbidden(state,['intel','events','orders','shares','cash','prices','positions','claims']);
  const facts=publicPsychFacts(snapshot('darkHorseRace',state),players);assert.equal(facts.length,2);assert.equal(facts[0]!.profit.human,-1);assert.equal(facts[1]!.profit.human,2);assert.ok(facts[0]!.heavy.includes('human'));assert.ok(facts[0]!.heavy.includes(other));
});
test('v3 fog-modified public psychological facts cannot indirectly leak midgame hidden gains through wins or panic',()=>{
  const players=roster().slice(0,3),other=npc(players).id;
  for(const gameId of ['commonsPlunder','goldenMean']){
    const history={round:1,choices:{human:'BUILD',[other]:'RAID'},byes:[]};forbidden(history,['gains']);
    const state={status:'ROUND_RESULT',modifier:{hideMidStats:true},history:[history]};const [fact]=publicPsychFacts(snapshot(gameId,state),players);
    assert.deepEqual(fact!.wins,[]);assert.deepEqual(fact!.losses,[]);assert.deepEqual(fact!.profit,{});
    if(gameId==='commonsPlunder'){assert.deepEqual(fact!.heavy,[other]);assert.deepEqual(fact!.cooperative,['human']);}
  }
});
test('v3 fog permits final publicly revealed score outcomes only after the match has finished',()=>{
  const players=roster().slice(0,3),other=npc(players).id,[fact]=publicPsychFacts(snapshot('commonsPlunder',{status:'FINISHED',modifier:{hideMidStats:true},history:[{round:1,gains:{human:0,[other]:7},choices:{human:'BUILD',[other]:'RAID'}}]}),players);
  assert.deepEqual(fact!.wins,[other]);assert.ok(fact!.losses.includes('human'));assert.equal(fact!.profit[other],7);
});
test('v3 settled cipher feedback contributes psychological outcomes without accessing either password',()=>{
  const players=roster().slice(0,2),other=npc(players).id,state={attempts:{human:[{round:1,bulls:0,cows:0}],[other]:[{round:1,bulls:4,cows:0}]}};
  forbidden(state,['secrets','revealed','hands']);const facts=publicPsychFacts(snapshot('dualCipher',state),players);assert.equal(facts.length,1);assert.deepEqual(facts[0]!.wins,[other]);assert.deepEqual(facts[0]!.losses,['human']);
  const evolved=evolveMatchRuntime(snapshot('dualCipher',{...state,players,round:1}),context(players,'dualCipher'));assert.equal(runtimePsychPlayers(evolved,context(players,'dualCipher')).find(p=>p.id===other)!.psyche!.winStreak,1);
});
test('v3 old runtime checkpoints gain serializable default psychology without changing seed counters or gameplay fields',()=>{
  const players=roster().slice(0,3),state={players,round:1,phase:'DECLARE',history:[],bids:{human:4}},raw=snapshot('blindAuction',state),before=JSON.stringify(raw),next=evolveMatchRuntime(raw,context(players));
  assert.equal(JSON.stringify(raw),before);assert.equal(next.rngStep,17);assert.deepEqual(next.profileDelta,raw.profileDelta);assert.deepEqual((next.state as typeof state).bids,{human:4});assert.equal(next.ui!.psychologyVersion,1);assert.ok(runtimePsychPlayers(next,context(players)).every(p=>p.psyche));assert.doesNotThrow(()=>JSON.stringify(next));
});
test('v3 replaying identical public checkpoint is idempotent for psychology, memories, dialogue and observations',()=>{
  const players=preparePsychPlayers(roster().slice(0,3)),other=npc(players).id,raw=snapshot('blindAuction',{players,round:2,phase:'ROUND_RESULT',history:[{round:1,winnerId:'human',bids:{[other]:9}}]});
  const ctx=context(players),first=evolveMatchRuntime(raw,ctx),second=evolveMatchRuntime(raw,ctx,first);
  assert.deepEqual(runtimePsychPlayers(second,ctx).map(p=>p.psyche),runtimePsychPlayers(first,ctx).map(p=>p.psyche));assert.deepEqual(second.ui!.psycheLog,first.ui!.psycheLog);
});
test('v3 public repeated losses plus current pressure can force a formerly rational policy into emotional collapse',()=>{
  const players=roster().slice(0,3),target=npc(players).id;
  const ready=players.map(p=>({...p,psyche:{...createPsyche(p),panic:50}}));
  const runtime=evolveMatchRuntime(snapshot('blindAuction',{players:ready,round:3,phase:'ROUND_RESULT',history:[{round:1,winnerId:'human',bids:{}},{round:2,winnerId:'human',bids:{}}]}),context(ready));
  const evolved=runtimePsychPlayers(runtime,context(ready)).find(p=>p.id===target)!,pressured=evolvePsyche(evolved.psyche!,evolved,{id:'round3-taunt',kind:'PRESSURE',day:1,round:3,severity:60});
  assert.ok(pressured.panic>80);assert.notEqual(getBehaviorPolicy({...evolved,psyche:pressured},{round:3}).collapse,'NONE');assert.equal(evolved.psyche!.lossStreak,2);
});
test('v3 memory survives a new game context and continues to name the previous game in negotiation dialogue',()=>{
  const players=roster().slice(0,3),other=npc(players),psyche=evolvePsyche(createPsyche(other),other,{id:'yesterday-betrayal',kind:'BETRAYED',day:1,round:2,gameId:'commonsPlunder',severity:90});
  const carried=players.map(p=>p.id===other.id?{...p,psyche}:p),ctx=context(carried,'minorityGame',2),runtime=evolveMatchRuntime(snapshot('minorityGame',{players,round:1,phase:'DECLARE',history:[]}),ctx),restored=runtimePsychPlayers(runtime,ctx).find(p=>p.id===other.id)!;
  assert.ok(restored.psyche!.memoryTags.some(m=>m.id==='yesterday-betrayal:betrayed_by_player'&&m.gameName==='公地掠夺'));assert.ok(getBehaviorPolicy(restored).loyaltyBias<0);
});
test('v3 bare black-and-white saves restore psycheActors when state has no player array',()=>{
  const players=roster().slice(0,2),other=npc(players),ctx=context(players,'blackAndWhite'),psyche=evolvePsyche({...createPsyche(other),panic:70},other,{id:'known-pressure',kind:'PROBE',day:1,round:1}),prior=snapshot('blackAndWhite',createMatch(),{psychologyVersion:1,psycheActors:[{id:other.id,psyche}]}),raw=snapshot('blackAndWhite',resolveRound(lockCard(lockCard(createMatch(),'human',8),'ai',0)));
  assert.equal(matchPlayers(prior,ctx).find(p=>p.id===other.id)!.psyche!.panic,psyche.panic);
  const next=evolveMatchRuntime(raw,ctx,prior),p=runtimePsychPlayers(next,ctx).find(p=>p.id===other.id)!;
  assert.ok(p.psyche!.eventIds.includes('known-pressure'));assert.ok(p.psyche!.panic>=psyche.panic);assert.equal(p.psyche!.lossStreak,1);assert.ok(!('players' in (next.state as object)));
});
test('v3 patching psyche preserves sealed cards, public history, RNG, profile deltas and all unrelated UI fields',()=>{
  const players=preparePsychPlayers(roster().slice(0,2)),other=npc(players),state={players,round:2,status:'PLAYING',cards:{human:8,[other.id]:9},sealed:{human:'ROCK',[other.id]:'PAPER'},history:[{round:1,winnerId:'human'}]},raw=snapshot('limitedRps',state,{tableSignals:{used:1},insightRemaining:1}),before=JSON.stringify(raw),psyche={...other.psyche!,panic:91};
  const next=patchRuntimePsyche(raw,other.id,psyche,context(players,'limitedRps')),after=next.state as typeof state;
  assert.equal(next.rngStep,raw.rngStep);assert.equal(next.profileDelta,raw.profileDelta);assert.equal(after.cards,state.cards);assert.equal(after.sealed,state.sealed);assert.equal(after.history,state.history);assert.deepEqual(next.ui!.tableSignals,{used:1});assert.equal(JSON.stringify(raw),before);assert.equal(runtimePsychPlayers(next,context(players)).find(p=>p.id===other.id)!.psyche!.panic,91);
});
test('v3 bare black-and-white psyche patch changes only optional UI metadata',()=>{
  const players=roster().slice(0,2),raw=snapshot('blackAndWhite',lockCard(createMatch(),'human',7)),ctx=context(players,'blackAndWhite'),p={...createPsyche(npc(players)),panic:92},next=patchRuntimePsyche(raw,npc(players).id,p,ctx);
  assert.equal(next.state,raw.state);assert.equal(next.rngStep,17);assert.equal(runtimePsychPlayers(next,ctx).find(a=>!a.isHuman)!.psyche!.panic,92);
});
test('v3 mind actor bridge returns only actor metadata, normalized psyche and coarse truth flags',()=>{
  const players=preparePsychPlayers(roster().slice(0,3)),other=npc(players),privatePersonality={...other.personality,secretCard:'PERSONALITY_SECRET'},altered=players.map(p=>p.id===other.id?{...p,personality:privatePersonality,hiddenDice:'PLAYER_SECRET',psyche:{...p.psyche!,lossStreak:2}}:p),state={players:altered,round:2,contracts:[{members:[other.id,'human'],plannedBetrayerIds:[other.id],isBroken:false}]};
  forbidden(state,['cards','hands','dice','secrets','votes','infected']);const output=mindActors(snapshot('indianPoker',state),context(players,'indianPoker'));
  assert.equal(output.length,2);for(const a of output){assert.deepEqual(Object.keys(a).sort(),['avatarSeed','id','name','personality','psyche','truth']);assert.deepEqual(Object.keys(a.personality).sort(),['logic','loyalty','risk','vengeance']);assert.ok(Object.values(a.truth!).every(v=>typeof v==='boolean'));}
  assert.equal(output.find(a=>a.id===other.id)!.truth!.concealing,true);assert.ok(!JSON.stringify(output).includes('SECRET'));
});
test('v3 mind truth flags are invariant under changing hidden numerical cards or infection identity',()=>{
  const players=preparePsychPlayers(roster().slice(0,3)),base={players,round:2,contracts:[],cards:{human:0},infected:{human:false}},mutated={...base,cards:{human:9},infected:{human:true}};
  assert.deepEqual(mindActors(snapshot('silentContact',base),context(players,'silentContact')),mindActors(snapshot('silentContact',mutated),context(players,'silentContact')));
});
test('v3 public loss-chase observations accumulate once per real round and remain unknown after a single occurrence',()=>{
  const players=preparePsychPlayers(roster().slice(0,3)).map(p=>p.id==='lu-xiao'?{...p,psyche:{...p.psyche!,lossStreak:2,panic:73}}:p),ctx=context(players),other='lu-xiao',raw=snapshot('blindAuction',{players,round:1,phase:'ROUND_RESULT',history:[{round:1,winnerId:'human',bids:{[other]:9}}]});
  const first=evolveMatchRuntime(raw,ctx),one=runtimePsychPlayers(first,ctx).find(p=>p.id===other)!;assert.deepEqual(getVisibleHabitNotes(one.psyche!,one),[]);
  const repeat=evolveMatchRuntime(raw,ctx,first);assert.equal(runtimePsychPlayers(repeat,ctx).find(p=>p.id===other)!.psyche!.observedTellNotes[0]!.samples,1);
  const state={...(raw.state as object),round:2,history:[{round:1,winnerId:'human',bids:{[other]:9}},{round:2,winnerId:'human',bids:{[other]:10}}]},second=evolveMatchRuntime(snapshot('blindAuction',state),ctx,first),two=runtimePsychPlayers(second,ctx).find(p=>p.id===other)!;
  assert.equal(getVisibleHabitNotes(two.psyche!,two).find(n=>n.id==='k-loss-bluff')!.samples,2);
});
test('v3 known public breach writes directional memory once and later snapshots cannot duplicate it',()=>{
  const players=preparePsychPlayers(roster().slice(0,3)),other=npc(players).id,raw=snapshot('commonsPlunder',{players,round:2,status:'ROUND_RESULT',history:[{round:1,choices:{human:'RAID',[other]:'BUILD'},gains:{human:8,[other]:0}}],contracts:[{id:'pact',members:['human',other]}],breaches:[{round:1,contractId:'pact',betrayerId:'human',severity:'severe'}]}),ctx=context(players,'commonsPlunder'),first=evolveMatchRuntime(raw,ctx),second=evolveMatchRuntime(raw,ctx,first),a=runtimePsychPlayers(second,ctx).find(p=>p.id===other)!;
  assert.ok(a.psyche!.memoryTags.some(m=>m.kind==='betrayed_by_player'&&m.targetId==='human'&&m.gameName==='公地掠夺'));assert.deepEqual(a.psyche,runtimePsychPlayers(first,ctx).find(p=>p.id===other)!.psyche);
});
test('v3 public round evolution and psyche patch never consume global randomness',()=>{
  const players=roster().slice(0,3),ctx=context(players),raw=snapshot('blindAuction',{players,round:1,history:[]}),original=Math.random;Math.random=()=>{throw new Error('unexpected global RNG consumption');};
  try{const next=evolveMatchRuntime(raw,ctx);assert.doesNotThrow(()=>patchRuntimePsyche(next,npc(players).id,createPsyche(npc(players)),ctx));}finally{Math.random=original;}
});
test('v3 language planning windows close after a sealed card or wager without reading its numerical value',()=>{
  const bw=createMatch();assert.equal(betweenPsychRounds(snapshot('blackAndWhite',bw),'blackAndWhite'),true);assert.equal(betweenPsychRounds(snapshot('blackAndWhite',lockCard(bw,'human',8)),'blackAndWhite'),false);
  assert.equal(betweenPsychRounds(snapshot('indianPoker',{status:'PLAYING',turn:'human',actions:[]}),'indianPoker'),true);assert.equal(betweenPsychRounds(snapshot('indianPoker',{status:'PLAYING',turn:'human',actions:[{kind:'RAISE',amount:2}]}),'indianPoker'),false);
});
test('v3 all fourteen real initialized game checkpoints retain valid v2 slot envelopes with psychological metadata',()=>{
  for(const plugin of [...listMainPlugins(),...listDeathPlugins()]){
    let season=createConfiguredSeason('psych-save',createSeasonConfig('grand_5d','pro',22));
    const players=preparePsychPlayers(plugin.kind==='MAIN_MATCH'?season.players:season.players.slice(0,2),season.relationships);
    if(plugin.kind==='MAIN_MATCH')season=enterMainMatch({...season,mainSchedule:[plugin.id,...season.mainSchedule!.filter(id=>id!==plugin.id)].slice(0,season.config!.days)},createSeededRng(22));
    else season={...season,phase:'DEATH_MATCH',eliminationPair:[players[0]!.id,players[1]!.id],duelId:1,deathGameId:plugin.id};
    const token=plugin.kind==='MAIN_MATCH'?season.mainMatchId:`${season.sessionId}-duel-1`,base={players,contracts:[],day:1,matchId:token,difficulty:'pro' as const,rngSeed:22};
    const state=plugin.id==='blackAndWhite'?createMatch():plugin.createInitialState({...base,relationships:season.relationships,socialSignals:[]});
    const raw={pluginId:plugin.id,matchId:token,state,rngStep:19,profileDelta:{},ui:{participantIds:players.map(p=>p.id),legacyMarker:'preserved'}},ctx={...context(players,plugin.id),matchId:token},runtime=evolveMatchRuntime(raw,ctx);
    const run:RunSnapshot={season,runtimeSnapshots:{[token]:runtime},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:1};
    assert.equal(isRunSnapshot(run),true,plugin.id);
    const slots=emptySaveSlots();slots.slot_2=createSaveRecord('slot_2',run);const parsed=parseSaveSlots(serializeSaveSlots(slots));assert.equal(parsed.notice,null,plugin.id);
    const restored=parsed.slots.slot_2!.snapshot.runtimeSnapshots[token]!;assert.equal(restored.rngStep,19);assert.equal(restored.ui!.legacyMarker,'preserved');assert.deepEqual(runtimePsychPlayers(restored,ctx).map(p=>p.psyche),runtimePsychPlayers(runtime,ctx).map(p=>p.psyche),plugin.id);
  }
});
