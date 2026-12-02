import test from 'node:test';
import assert from 'node:assert/strict';
import {enableV34M2Plugins} from '../src/v34m2/register';
import {enableModifierHooks} from '../src/m6/registerModifiers';
enableV34M2Plugins();enableModifierHooks();
import {listMainPlugins,listDeathPlugins,getMainPlugin,initializeMainMatch} from '../src/minigames/registry';
import {getMainMetadata} from '../src/minigames/catalog';
import {createConfiguredSeason,completeMainMatch} from '../src/season/engine';
import {createSeasonConfig} from '../src/v2/types';
import {getQuickLookCard,quickLookCopyLength} from '../src/v31/quicklookData';
import {getRulebookDefinition} from '../src/v3/intrigue/rulebookData';
import {createArena,createEndlessRun,startEndlessRound,settleEndless,advanceEndless,ARCHETYPES} from '../src/m6/modes';
import {emptyModeSaves,serializeModeSaves,parseModeSaves} from '../src/m6/modeSaves';
import {getModifier,listCompatibleModifiers} from '../src/m6/modifiers';
import {createSaveRecord,emptySaveSlots,serializeSaveSlots,parseSaveSlots,type RunSnapshot} from '../src/v2/saves';
import {createMetaStore,META_STORAGE_KEY,EMPTY_PLAYER_PROFILE} from '../src/store/useMetaStore';

const ids=['uniqueMinimum','lifetimeAuction'];
const stats={bluffsAttempted:0,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:0};
const base=()=>createConfiguredSeason('m2-integration',createSeasonConfig({mode:'grand_5d',difficulty:'pro',rngSeed:342,modifierMode:'off'}));
test('M2 isolated bootstrap retains nine main and seven death matches',()=>{
  assert.equal(listMainPlugins().length,9);assert.equal(listDeathPlugins().length,7);
  for(const id of ids){assert.equal(getMainPlugin(id).minPlayers,4);assert.equal(getMainPlugin(id).maxPlayers,8);}
  for(const id of ['auditLedger','smuggling','sniperPoker','siegeBlockade','unknownLaw'])assert.ok(![...listMainPlugins(),...listDeathPlugins()].some(g=>g.id===id));
});
test('M2 rulebooks and 60–80 character quick looks come from registered metadata',()=>{
  for(const id of ids){const card=getQuickLookCard(id)!;assert.ok(card);assert.equal(card.steps.length,3);assert.ok(quickLookCopyLength(card)>=60&&quickLookCopyLength(card)<=80,`${id}:${quickLookCopyLength(card)}`);const rules=getRulebookDefinition(id)!;assert.ok(rules.clauses.length>=6);assert.ok(rules.clauses.some(c=>c.isLoopholeClause));}
});
test('both season lengths draw all nine games without repeats and respect their entrant limits',()=>{
  const seen=new Set<string>();for(const mode of ['compact_3d','grand_5d'] as const)for(let seed=0;seed<40;seed++){
    const s=createConfiguredSeason('schedule',createSeasonConfig(mode,'pro',seed));assert.equal(new Set(s.mainSchedule).size,s.config!.days);
    s.mainSchedule!.forEach((id,i)=>{seen.add(id);const m=getMainMetadata(id),count=s.config!.initialPlayerCount-i;assert.ok(count>=m.minPlayers&&count<=m.maxPlayers);});
  }for(const id of ids)assert.ok(seen.has(id));
});
test('arena and registry reject three-person M2 games while still supporting every legal size',()=>{
  for(const id of ids){assert.throws(()=>createArena({gameId:id,kind:'MAIN_MATCH',count:3,difficulty:'pro',seed:1,archetypes:['balanced','balanced'],modifierId:null}));
    for(let count=4;count<=8;count++){const a=createArena({gameId:id,kind:'MAIN_MATCH',count,difficulty:'pro',seed:31,archetypes:Array(count-1).fill('balanced'),modifierId:null});assert.equal(a.current.players.length,count);const s=base();assert.ok(initializeMainMatch(id,{players:a.current.players,relationships:s.relationships,contracts:[],socialSignals:[],day:1,matchId:a.id,rngSeed:31,difficulty:'pro'}));}
  }
});
test('M2 only opts into compatible rules and has actual per-round payment metadata',()=>{
  for(const id of ids){assert.deepEqual(listCompatibleModifiers(id,'main').map(x=>x.id).sort(),['bounty','high-stakes','last-double','no-burn']);const meta=getMainMetadata(id),privilege=Object.values(meta.privileges)[0]!;assert.equal(privilege.perRound,true);assert.equal(privilege.limit,10);}
});
test('new current checkpoints round-trip in all season slots and custom arena storage',()=>{
  for(const id of ids){let season=base();season={...season,phase:'MAIN_MATCH',mainMatchId:`${season.sessionId}-main-1`,mainSchedule:[id,...season.mainSchedule!.filter(g=>g!==id)].slice(0,5)};
    const ctx={players:season.players,relationships:season.relationships,contracts:[],socialSignals:[],day:1,matchId:season.mainMatchId,rngSeed:342,difficulty:'pro' as const};
    const runtime={pluginId:id,matchId:ctx.matchId,state:initializeMainMatch(id,ctx),rngStep:0,profileDelta:{}};
    const snapshot:RunSnapshot={season,runtimeSnapshots:{[ctx.matchId]:runtime},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:1};
    const slots=emptySaveSlots();for(const key of ['autosave','slot_1','slot_2','slot_3'] as const)slots[key]=createSaveRecord(key,snapshot);
    const restored=parseSaveSlots(serializeSaveSlots(slots));assert.equal(restored.notice,null);for(const key of ['autosave','slot_1','slot_2','slot_3'] as const)assert.deepEqual(restored.slots[key]!.snapshot.runtimeSnapshots,runtime?{[ctx.matchId]:runtime}:{});
    const arena=createArena({gameId:id,kind:'MAIN_MATCH',count:8,difficulty:'pro',seed:342,archetypes:Array(7).fill(Object.keys(ARCHETYPES)[0]),modifierId:null},ctx.matchId);arena.current.runtime=runtime;
    const m=parseModeSaves(serializeModeSaves({...emptyModeSaves(),arena}));assert.equal(m.notice,null);assert.deepEqual(m.state.arena!.current.runtime,runtime);
  }
});
test('endless draws both new games with legal sizes and restores checkpoints between synthetic legal rounds',()=>{
  let run=createEndlessRun(342,'rookie',false),seen=new Set<string>();
  for(let i=0;i<36;i++){
    const round=run.current,plugin=round.kind==='MAIN_MATCH'?getMainPlugin(round.gameId):listDeathPlugins().find(p=>p.id===round.gameId)!;
    assert.ok(round.players.length>=plugin.minPlayers&&round.players.length<=plugin.maxPlayers);seen.add(round.gameId);run=startEndlessRound(run);
    if(ids.includes(round.gameId)){
      const relationships=base().relationships;
      run={...run,current:{...round,runtime:{pluginId:round.gameId,matchId:round.matchId,state:initializeMainMatch(round.gameId,{players:round.players,relationships,contracts:[],socialSignals:[],day:1,matchId:round.matchId,rngSeed:round.seed,difficulty:round.difficulty}),rngStep:0,profileDelta:{}}}};
      const restored=parseModeSaves(serializeModeSaves({...emptyModeSaves(),endless:run}));assert.equal(restored.notice,null);assert.equal(restored.state.endless!.current.gameId,round.gameId);
    }
    run=settleEndless(run,{winnerIds:['human'],loserId:round.players.at(-1)!.id,pieceRewards:{},summaryLog:[],playerStatsDelta:stats},round.matchId);assert.equal(run.stage,'REWARD');if(i<35)run=advanceEndless(run);
  }
  for(const id of ids)assert.ok(seen.has(id));
});
test('new telemetry is idempotent and persists while legacy profile and archives survive',()=>{
  const data=new Map<string,string>(),storage={getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>{data.set(k,v);},removeItem:(k:string)=>{data.delete(k);}};
  data.set(META_STORAGE_KEY,JSON.stringify({version:2,state:{unlockedArchives:['01'],playerProfile:{...EMPTY_PLAYER_PROFILE,cardsPlayed:19},saveId:'old-m1'}}));
  const store=createMetaStore({storage});const delta={uniqueRounds:10,uniqueWins:3,uniqueCollisions:2,uniqueEscorts:1,uniquePeeks:1,timeRounds:10,timeWins:2,timeSecondsSpent:580,timeZeroBids:1,timePeeks:1,timeTraps:1};
  store.getState().recordProfile(delta,'new-games');store.getState().recordProfile(delta,'new-games');const restored=createMetaStore({storage}).getState();assert.equal(restored.playerProfile.cardsPlayed,19);assert.deepEqual(restored.unlockedArchives,['01']);for(const [key,value] of Object.entries(delta))assert.equal(restored.playerProfile[key as keyof typeof delta],value);
});
test('time-auction contract adjudication changes relations without revealing participation in season logs',()=>{
  let s=base();const npc=s.players[1]!,other=s.players[2]!;s={...s,phase:'MAIN_MATCH',mainMatchId:'private-time',mainSchedule:['lifetimeAuction',...s.mainSchedule!.slice(1)],contracts:[{id:'private-yield',members:[npc.id,other.id],scope:'NO_ATTACK',isBroken:false,plannedBetrayerIds:[],dayCreated:1,tactical:{proposalId:'private-yield',type:'time_yield',roundsCovered:2}}],activeModifier:getModifier('high-stakes')};
  const ranks=s.players.map(p=>p.id),next=completeMainMatch(s,{gameId:'lifetimeAuction',matchId:s.mainMatchId,rankingIds:ranks,winnerIds:['human'],loserId:ranks.at(-1)!,pieceRewards:{},breaches:[{contractId:'private-yield',betrayerId:npc.id,round:1}],keptPacts:[],summaryLog:['第1轮：陈砚获得胜点。'],playerStatsDelta:stats},s.mainMatchId);
  assert.ok(next.relationships[other.id]![npc.id]!.trust<s.relationships[other.id]![npc.id]!.trust);assert.ok(!next.log.some(line=>line.includes('违背了')||line.includes('次战术履约')));
});


test('later-day lifetime autosave accepts retained pacts with an already eliminated contestant',()=>{
  const first=base(),retired=first.players.at(-1)!.id,matchId=`${first.sessionId}-main-2`;
  const season={...first,day:2,phase:'MAIN_MATCH' as const,mainMatchId:matchId,players:first.players.map(p=>p.id===retired?{...p,isAlive:false,pieces:[],tempChips:0}:p),mainSchedule:[first.mainSchedule![0]!,'lifetimeAuction',...first.mainSchedule!.filter(g=>g!=='lifetimeAuction'&&g!==first.mainSchedule![0]).slice(0,3)],contracts:[{id:'retained-pact',members:['human',retired] as [string,string],dayCreated:1,scope:'NO_ATTACK' as const,isBroken:false,plannedBetrayerIds:[]}]};
  const state=initializeMainMatch('lifetimeAuction',{players:season.players.filter(p=>p.isAlive),day:2,matchId,relationships:season.relationships,contracts:season.contracts,socialSignals:[],rngSeed:342,difficulty:'pro'});
  const runtime={pluginId:'lifetimeAuction',matchId,state,rngStep:0,profileDelta:{}};
  const snapshot:RunSnapshot={season,runtimeSnapshots:{[matchId]:runtime},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:2};
  const slots=emptySaveSlots();slots.autosave=createSaveRecord('autosave',snapshot);const restored=parseSaveSlots(serializeSaveSlots(slots));
  assert.equal(restored.notice,null);assert.deepEqual(restored.slots.autosave!.snapshot.runtimeSnapshots[matchId],runtime);
});
