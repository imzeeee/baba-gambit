import assert from 'node:assert/strict';
import test from 'node:test';
import {enableM4Plugins} from '../src/m4/register';
import {listMainPlugins,listDeathPlugins,getMainPlugin,getDeathPlugin} from '../src/minigames/registry';
import {createConfiguredSeason,enterMainMatch,completeMainMatch,burnMainPiece,burnSeasonPiece,pickEliminationOpponent,chooseDeathGame,completeSeasonDuel,nextDay,getEligibleOpponents} from '../src/season/engine';
import {createSeasonConfig} from '../src/v2/types';
import {drawDeathCandidates} from '../src/v2/season';
import {createSeededRng} from '../src/utils/rng';
import {createTrackedRng} from '../src/v2/random';
import {emptySaveSlots,createSaveRecord,serializeSaveSlots,parseSaveSlots,isRunSnapshot,type RunSnapshot} from '../src/v2/saves';
import {createMetaStore} from '../src/store/useMetaStore';
import {ensureM2,enterRoom,proposeTactic,respondNegotiation} from '../src/m2/engine';
import {validateTacticalTerms} from '../src/m2/persistence';
import {createDarkHorse,prepareHorseOrders,lockHorseOrder,resolveHorseRound,advanceHorseRound,getDarkHorseResult,type DarkHorseState} from '../src/minigames/darkHorseRace/engine';
import {createSilentContact,prepareContactRound,lockContactChoice,respondToContactInvitations,resolveContactRound,advanceContactRound,getSilentContactResult,type SilentContactState} from '../src/minigames/silentContact/engine';
import type {MainMatchInitContext,PluginRuntimeSnapshot} from '../src/v2/pluginTypes';
import type {SeasonState} from '../src/types/season';
import type {MainMatchResult} from '../src/types/mainMatch';
import type {SecretContract} from '../src/types/social';

enableM4Plugins();
const zeroStats={bluffsAttempted:0,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:0};
function host(seed=18){return createConfiguredSeason('m4-run',createSeasonConfig('grand_5d','pro',seed));}
function context(s:SeasonState,matchId=s.mainMatchId):MainMatchInitContext{return {players:s.players.filter(p=>p.isAlive),relationships:s.relationships,contracts:s.contracts,socialSignals:s.socialSignals,day:s.day,matchId,rngSeed:s.rngSeed,difficulty:s.config?.difficulty??'pro',m2Enabled:true};}
function funded(s:SeasonState):SeasonState{return {...s,players:s.players.map(p=>({...p,pieces:Array.from({length:10},(_,i)=>({id:`m4-${p.id}-${i}`,source:'TRADE' as const,glyphId:'NONE' as const,isFlipped:false,rotation:0 as const}))}))};}
function run(s:SeasonState,runtime:PluginRuntimeSnapshot):RunSnapshot{return {season:s,runtimeSnapshots:{[runtime.matchId]:runtime},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:1};}
function facts(s:SeasonState):MainMatchResult{const rankingIds=s.players.filter(p=>p.isAlive).map(p=>p.id);return {gameId:s.mainSchedule![s.day-1]!,matchId:s.mainMatchId,rankingIds,winnerIds:[rankingIds[0]!],loserId:rankingIds.at(-1)!,pieceRewards:{},summaryLog:[],breaches:[],playerStatsDelta:zeroStats};}

test('M4 catalogue contains exactly six main and five death plugins and activation is idempotent',()=>{
  enableM4Plugins();assert.equal(listMainPlugins().length,6);assert.equal(listDeathPlugins().length,5);
  assert.equal(new Set([...listMainPlugins(),...listDeathPlugins()].map(p=>p.id)).size,11);
  for(let seed=0;seed<40;seed++){const s=host(seed);assert.equal(new Set(s.mainSchedule!.slice(0,4)).size,4);assert.equal(s.mainSchedule!.length,5);assert.deepEqual(s.mainSchedule,host(seed).mainSchedule);}
});
test('seeded five-draw-three produces exactly three unique legal choices and can reach all five games',()=>{
  const pool=listDeathPlugins().map(p=>p.id),seen=new Set<string>();
  for(let seed=0;seed<40;seed++){const a=drawDeathCandidates(pool,createSeededRng(seed));assert.equal(a.length,3);assert.equal(new Set(a).size,3);assert.deepEqual(a,drawDeathCandidates(pool,createSeededRng(seed)));a.forEach(id=>{assert.ok(pool.includes(id));seen.add(id);});}
  assert.equal(seen.size,5);
});
test('all four new games serialize their private runtime without replacing an existing schedule',()=>{
  for(const id of ['darkHorseRace','silentContact','limitedRps','liarsDice']){
    let s=host();let token:string;let state:unknown;
    if(id==='darkHorseRace'||id==='silentContact'){s={...s,mainSchedule:[id,...s.mainSchedule!.slice(1)]};s=enterMainMatch(s,createSeededRng(1));token=s.mainMatchId;state=getMainPlugin(id).createInitialState(context(s));}
    else{s={...s,phase:'DEATH_MATCH',eliminationPair:['human','lin-mo'],duelId:1,deathGameId:id};token=`${s.sessionId}-duel-1`;state=getDeathPlugin(id).createInitialState({...context(s,token),players:s.players.filter(p=>s.eliminationPair!.includes(p.id))});}
    const runtime={pluginId:id,matchId:token,state,rngStep:17,profileDelta:{}};assert.equal(isRunSnapshot(run(s,runtime)),true,id);
    const slots=emptySaveSlots();slots.slot_2=createSaveRecord('slot_2',run(s,runtime));const restored=parseSaveSlots(serializeSaveSlots(slots));assert.equal(restored.notice,null,id);assert.deepEqual(restored.slots.slot_2!.snapshot.runtimeSnapshots[token]!.state,JSON.parse(JSON.stringify(state)));assert.deepEqual(restored.slots.slot_2!.snapshot.season.mainSchedule,s.mainSchedule);
  }
});
test('new per-round main privileges validate canonical tokens, preserve total currency and block repeat or stale use',()=>{
  for(const [id,kind] of [['darkHorseRace','HORSE_INTEL'],['silentContact','CONTACT_TEST']]){
    let s=funded(host());s={...s,mainSchedule:[id!,...s.mainSchedule!.slice(1)]};s=enterMainMatch(s,createSeededRng(1));s=burnMainPiece(s,'human',`${kind}:1`,s.mainMatchId);assert.equal(s.players.find(p=>p.isHuman)!.pieces.length,9);
    assert.throws(()=>burnMainPiece(s,'human',`${kind}:1`,s.mainMatchId));assert.throws(()=>burnMainPiece(s,'human',`${kind}:01`,s.mainMatchId));assert.throws(()=>burnMainPiece(s,'human',`${kind}:6`,s.mainMatchId));assert.throws(()=>burnMainPiece(s,'human',`${kind}:2`,'stale'));assert.throws(()=>burnMainPiece(s,'human','constructor:1',s.mainMatchId));
  }
});
test('RPS and dice allow the ninth-round privilege while old game bounds remain unchanged',()=>{
  for(const [id,kind] of [['limitedRps','RPS_LOCK'],['liarsDice','DICE_PEEK']]){let s=funded(host());s={...s,phase:'DEATH_MATCH',eliminationPair:['human','lin-mo'],duelId:1,deathGameId:id};s=burnSeasonPiece(s,'human',`${kind}:9`);assert.equal(s.players.find(p=>p.isHuman)!.pieces.length,9);assert.throws(()=>burnSeasonPiece(s,'human',`${kind}:9`));assert.throws(()=>burnSeasonPiece(s,'human',`${kind}:10`));assert.throws(()=>burnSeasonPiece(s,'human','constructor:1'));assert.throws(()=>burnSeasonPiece(s,'human','__proto__:2'));}
});
test('known-infected deliberate contact has stronger directed penalties and is settled once',()=>{
  let s=host();const pact:SecretContract={id:'infected-pact',members:['human','lin-mo'],dayCreated:1,scope:'NO_ATTACK',isBroken:false,plannedBetrayerIds:[],tactical:{proposalId:'guard',type:'contact_guard',roundsCovered:5}};
  s={...s,mainSchedule:['silentContact',...s.mainSchedule!.slice(1)],contracts:[pact]};s=enterMainMatch(s,createSeededRng(1));const result={...facts(s),breaches:[{contractId:pact.id,betrayerId:'human',round:1,severity:'severe' as const}]};
  const next=completeMainMatch(s,result,s.mainMatchId);assert.ok(next.relationships['lin-mo']!.human!.grudge>=70);assert.ok(next.relationships['lin-mo']!.human!.trust<=-75);assert.equal(next.contracts.find(c=>c.id===pact.id)!.isBroken,true);assert.strictEqual(completeMainMatch(next,result,s.mainMatchId),next);
});
test('horse track terms survive counteroffers, signing, contract projection and slot restore',()=>{
  let s=ensureM2({...funded(host(5)),mainSchedule:['darkHorseRace',...host(5).mainSchedule!.slice(1)]});
  s={...s,players:s.players.map(p=>p.id==='lin-mo'?{...p,personality:{...p.personality,loyalty:1}}:p),relationships:{...s.relationships,'lin-mo':{...s.relationships['lin-mo'],human:{...s.relationships['lin-mo']!.human!,trust:90}}},m2:{...s.m2!,locations:{...s.m2!.locations,'lin-mo':'data_wall'}}};s=enterRoom(s,'data_wall');
  assert.throws(()=>proposeTactic(s,{type:'horse_pool',targetIds:['lin-mo'],trackIndex:4,roundsCovered:2}));
  s=proposeTactic(s,{type:'horse_pool',targetIds:['lin-mo'],trackIndex:2,roundsCovered:2});if(s.m2!.pendingNegotiationId)s=respondNegotiation(s,'accept');
  assert.equal(s.m2!.negotiations.at(-1)!.state,'signed');assert.equal(s.m2!.playerSquad!.trackIndex,2);assert.ok(s.contracts.some(c=>c.members.includes('human')&&c.tactical?.trackIndex===2));assert.equal(validateTacticalTerms({proposalId:'x',type:'horse_pool',roundsCovered:2,trackIndex:9}),false);
});
test('M4 profile fields persist alongside v1 metrics without replay inflation',()=>{
  const data=new Map<string,string>(),storage={getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>{data.set(k,v);},removeItem:(k:string)=>{data.delete(k);}};
  const m=createMetaStore({storage});const delta={cardsPlayed:4,horseTrades:3,horseBetrayals:1,contactRounds:5,contactInfectedBetrayals:1,rpsRock:2,diceChallenges:3,diceBluffs:2};m.getState().recordProfile(delta,'m4-profile');const restored=createMetaStore({storage});restored.getState().recordProfile(delta,'m4-profile');for(const [key,value] of Object.entries(delta))assert.equal(restored.getState().playerProfile[key as keyof typeof delta],value);
});

function playHorse(s:DarkHorseState,rng:()=>number):DarkHorseState{while(s.status!=='FINISHED'){s=prepareHorseOrders(s,rng);s=lockHorseOrder(s,'human',{trade:'HOLD',trackIndex:0,quantity:0,pushTrack:0,push:0});s=resolveHorseRound(s);if(s.status==='ROUND_RESULT')s=advanceHorseRound(s);}return s;}
function playContact(s:SilentContactState,rng:()=>number):SilentContactState{while(s.status!=='FINISHED'){s=prepareContactRound(s,rng);s=lockContactChoice(s,'human',null,rng);if(s.status==='RESPONDING')s=respondToContactInvitations(s,'human',null);s=resolveContactRound(s);if(s.status==='ROUND_RESULT')s=advanceContactRound(s);}return s;}
test('both real new main engines feed the full five-day season and five-pool finals without changing survivor counts',()=>{
  let s=host(70);s={...s,mainSchedule:['darkHorseRace','silentContact',...s.mainSchedule!.slice(2)]};const rng=createTrackedRng(70);
  for(let day=1;day<=5;day++){
    assert.equal(s.players.filter(p=>p.isAlive).length,9-day);s=enterMainMatch(s,rng.next);const id=s.mainSchedule![day-1];const ctx=context(s);
    const result=id==='darkHorseRace'?getDarkHorseResult(playHorse(createDarkHorse(ctx,rng.next),rng.next)):id==='silentContact'?getSilentContactResult(playContact(createSilentContact(ctx,rng.next),rng.next)):facts(s);
    s=completeMainMatch(s,result,s.mainMatchId);s=pickEliminationOpponent(s,s.mainResult!.loserId==='human'?getEligibleOpponents(s)[0]!.id:undefined,rng.next);assert.equal(s.deathCandidates!.length,3);s=chooseDeathGame(s,s.deathCandidates![0]!);
    const pair=s.eliminationPair!,winner=pair.includes('human')?'human':pair[0];s=completeSeasonDuel(s,{winnerIds:[winner],loserId:pair.find(id=>id!==winner)!,pieceRewards:{},summaryLog:[],playerStatsDelta:zeroStats},s.duelId);assert.equal(s.phase,'NIGHT_SHIFT');if(day<5)s=nextDay(s);
  }
  for(let final=0;final<2;final++){s=nextDay(s);s=chooseDeathGame(s,s.deathCandidates![0]!);const pair=s.eliminationPair!,winner=pair.includes('human')?'human':pair[0];s=completeSeasonDuel(s,{winnerIds:[winner],loserId:pair.find(id=>id!==winner)!,pieceRewards:{},summaryLog:[],playerStatsDelta:zeroStats},s.duelId);}
  assert.equal(s.phase,'SEASON_END');assert.equal(s.championId,'human');assert.equal(s.settledMainMatchIds.length,5);assert.equal(s.settledDuelIds.length,7);
});
