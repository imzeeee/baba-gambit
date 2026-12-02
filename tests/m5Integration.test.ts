import assert from 'node:assert/strict';
import test from 'node:test';
import {enableM5Plugins} from '../src/m5/register';
import {listMainPlugins,listDeathPlugins} from '../src/minigames/registry';
import {createConfiguredSeason,enterMainMatch,completeMainMatch,burnMainPiece,burnSeasonPiece,pickEliminationOpponent,chooseDeathGame,completeSeasonDuel,nextDay,getEligibleOpponents} from '../src/season/engine';
import {createSeasonConfig} from '../src/v2/types';
import {drawDeathCandidates} from '../src/v2/season';
import {createSeededRng} from '../src/utils/rng';
import {emptySaveSlots,createSaveRecord,serializeSaveSlots,parseSaveSlots,isRunSnapshot,type RunSnapshot} from '../src/v2/saves';
import {createMetaStore} from '../src/store/useMetaStore';
import {ensureM2,enterRoom,proposeTactic,respondNegotiation} from '../src/m2/engine';
import {validateTacticalTerms} from '../src/m2/persistence';
import {prepareFormulaDraft,lockFormulaPick,availableFormulaPool,formulaHand,createFormulaRush,prepareFormulaBids,lockFormulaBid,resolveFormulaAuction,lockFormulaExpression,searchFormula,resolveFormulaRound,advanceFormulaRound,getFormulaRushResult,type FormulaRushState} from '../src/minigames/formulaRush/engine';
import {createTwelveShogi,legalShogiActions,applyShogiAction} from '../src/minigames/twelveShogi/engine';
import {createNineGridFlip,placeFlipCard} from '../src/minigames/nineGridFlip/engine';
import type {MainMatchInitContext,PluginRuntimeSnapshot} from '../src/v2/pluginTypes';
import type {SeasonState} from '../src/types/season';
import type {MainMatchResult} from '../src/types/mainMatch';

enableM5Plugins();
const zeroStats={bluffsAttempted:0,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:0};
const host=(seed=18,mode:'grand_5d'|'compact_3d'='grand_5d')=>createConfiguredSeason('m5-run',createSeasonConfig(mode,'pro',seed));
function context(s:SeasonState,matchId=s.mainMatchId):MainMatchInitContext{return {players:s.players.filter(p=>p.isAlive),relationships:s.relationships,contracts:s.contracts,socialSignals:s.socialSignals,day:s.day,matchId,rngSeed:s.rngSeed,difficulty:'pro',m2Enabled:true};}
function funded(s:SeasonState):SeasonState{return {...s,players:s.players.map(p=>({...p,pieces:Array.from({length:10},(_,i)=>({id:`m5-${p.id}-${i}`,source:'TRADE' as const,glyphId:'NONE' as const,isFlipped:false,rotation:0 as const}))}))};}
function run(s:SeasonState,runtime:PluginRuntimeSnapshot):RunSnapshot{return {season:s,runtimeSnapshots:{[runtime.matchId]:runtime},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:1};}
function facts(s:SeasonState):MainMatchResult{const rankingIds=s.players.filter(p=>p.isAlive).map(p=>p.id);return {gameId:s.mainSchedule![s.day-1]!,matchId:s.mainMatchId,rankingIds,winnerIds:[rankingIds[0]!],loserId:rankingIds.at(-1)!,pieceRewards:{},summaryLog:[],breaches:[],playerStatsDelta:zeroStats};}

test('M5 activation is idempotent with exactly seven main and seven death games',()=>{
  enableM5Plugins();assert.equal(listMainPlugins().length,7);assert.equal(listDeathPlugins().length,7);
  assert.equal(new Set([...listMainPlugins(),...listDeathPlugins()].map(p=>p.id)).size,14);
  assert.ok(listMainPlugins().some(p=>p.id==='formulaRush'));
  for(const id of ['twelveShogi','nineGridFlip'])assert.ok(listDeathPlugins().some(p=>p.id===id));
});
test('both season modes draw repeatable distinct main schedules from the full seven-game pool',()=>{
  const seen=new Set<string>();for(const mode of ['grand_5d','compact_3d'] as const)for(let seed=0;seed<60;seed++){
    const a=host(seed,mode),b=host(seed,mode);assert.deepEqual(a.mainSchedule,b.mainSchedule);
    assert.equal(a.mainSchedule!.length,mode==='grand_5d'?5:3);assert.equal(new Set(a.mainSchedule!).size,a.mainSchedule!.length);
    a.mainSchedule!.forEach(id=>seen.add(id));
  }assert.equal(seen.size,7);
});
test('seven-draw-three is seeded, unique and reaches every elimination plugin',()=>{
  const pool=listDeathPlugins().map(p=>p.id),seen=new Set<string>();
  for(let seed=0;seed<70;seed++){const draw=drawDeathCandidates(pool,createSeededRng(seed));assert.equal(draw.length,3);assert.equal(new Set(draw).size,3);assert.deepEqual(draw,drawDeathCandidates(pool,createSeededRng(seed)));draw.forEach(id=>{assert.ok(pool.includes(id));seen.add(id);});}
  assert.equal(seen.size,7);
});
test('all three M5 engines restore progressed checkpoints through real slot serialization',()=>{
  for(const id of ['formulaRush','twelveShogi','nineGridFlip']){
    let s=host(),state:unknown,token:string;const rng=createSeededRng(31);
    if(id==='formulaRush'){s={...s,mainSchedule:[id,...s.mainSchedule!.slice(1)]};s=enterMainMatch(s,rng);token=s.mainMatchId;
      let f=prepareFormulaBids(createFormulaRush(context(s),rng),rng);f=lockFormulaBid(f,'human',{cardId:null,amount:0});state=resolveFormulaAuction(f);
    }else{s={...s,phase:'DEATH_MATCH',eliminationPair:['human','lin-mo'],duelId:1,deathGameId:id};token=`${s.sessionId}-duel-1`;const ctx={...context(s,token),players:s.players.filter(p=>s.eliminationPair!.includes(p.id)),contracts:[]};
      if(id==='twelveShogi'){const f=createTwelveShogi(ctx);state=applyShogiAction(f,'human',legalShogiActions(f)[0]!);}
      else{const f=createNineGridFlip(ctx,rng);state=placeFlipCard(f,f.turn,f.hands[f.turn]![0]!.id,4);}
    }
    const runtime={pluginId:id,matchId:token,state,rngStep:17,profileDelta:{}};assert.equal(isRunSnapshot(run(s,runtime)),true,id);
    const slots=emptySaveSlots();slots.slot_3=createSaveRecord('slot_3',run(s,runtime));const restored=parseSaveSlots(serializeSaveSlots(slots));
    assert.equal(restored.notice,null,id);assert.deepEqual(restored.slots.slot_3!.snapshot.runtimeSnapshots[token]!.state,JSON.parse(JSON.stringify(state)));
    assert.deepEqual(restored.slots.slot_3!.snapshot.season.mainSchedule,s.mainSchedule);
  }
});
test('formula per-round host ledger rejects repeats, malformed tokens and stale matches',()=>{
  let s=funded(host());s={...s,mainSchedule:['formulaRush',...s.mainSchedule!.slice(1)]};s=enterMainMatch(s,createSeededRng(1));
  s=burnMainPiece(s,'human','FORMULA_FLIP:1',s.mainMatchId);assert.equal(s.players.find(p=>p.isHuman)!.pieces.length,9);
  for(const token of ['FORMULA_FLIP:1','FORMULA_FLIP:01','FORMULA_FLIP:6','constructor:1'])assert.throws(()=>burnMainPiece(s,'human',token,s.mainMatchId));
  assert.throws(()=>burnMainPiece(s,'human','FORMULA_FLIP:2','stale'));
});
test('shogi undo is once per duel even after rewind and flip peeks stop at two uses',()=>{
  let s:SeasonState={...funded(host()),phase:'DEATH_MATCH',eliminationPair:['human','lin-mo'],duelId:1,deathGameId:'twelveShogi'};
  s=burnSeasonPiece(s,'human','SHOGI_UNDO:79');assert.equal(s.players.find(p=>p.isHuman)!.pieces.length,9);
  assert.throws(()=>burnSeasonPiece(s,'human','SHOGI_UNDO:3'));assert.throws(()=>burnSeasonPiece(s,'human','SHOGI_UNDO:82'));
  let f:SeasonState={...funded(host()),phase:'DEATH_MATCH',eliminationPair:['human','lin-mo'],duelId:1,deathGameId:'nineGridFlip'};
  f=burnSeasonPiece(f,'human','FLIP_PEEK:1');assert.throws(()=>burnSeasonPiece(f,'human','FLIP_PEEK:1'));
  f=burnSeasonPiece(f,'human','FLIP_PEEK:3');assert.equal(f.players.find(p=>p.isHuman)!.pieces.length,8);assert.throws(()=>burnSeasonPiece(f,'human','FLIP_PEEK:5'));
});
test('formula operator proposals negotiate, persist and reject non-multiplicative blockade terms',()=>{
  let s=host();s=ensureM2({...s,mainSchedule:['formulaRush',...s.mainSchedule!.slice(1)]});
  s={...s,players:s.players.map(p=>p.id==='lin-mo'?{...p,personality:{...p.personality,loyalty:1}}:p),relationships:{...s.relationships,'lin-mo':{...s.relationships['lin-mo'],human:{...s.relationships['lin-mo']!.human!,trust:90}}},m2:{...s.m2!,locations:{...s.m2!.locations,'lin-mo':'data_wall'}}};
  s=enterRoom(s,'data_wall');assert.throws(()=>proposeTactic(s,{type:'formula_block',targetIds:['lin-mo'],operator:'+',roundsCovered:2,targetId:'jiang-yan'}));
  s=proposeTactic(s,{type:'formula_share',targetIds:['lin-mo'],operator:'×',roundsCovered:2});if(s.m2!.pendingNegotiationId)s=respondNegotiation(s,'accept');
  assert.equal(s.m2!.negotiations.at(-1)!.state,'signed');assert.equal(s.m2!.playerSquad!.operator,'×');
  assert.ok(s.contracts.some(c=>c.members.includes('human')&&c.tactical?.operator==='×'));
  assert.equal(validateTacticalTerms({proposalId:'x',type:'formula_share',roundsCovered:2,operator:'pow'}),false);
});
test('M5 profile fields persist and reloaded event IDs do not inflate lifetime samples',()=>{
  const data=new Map<string,string>(),storage={getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>{data.set(k,v);},removeItem:(k:string)=>{data.delete(k);}};
  const delta={formulaRounds:5,formulaExactHits:2,formulaBids:4,formulaBidSpent:14,formulaPacts:1,formulaBetrayals:1,formulaBurns:1,shogiMoves:12,shogiCaptures:3,shogiDrops:2,shogiUndos:1,shogiTryWins:1,flipMoves:5,flipCaptured:4,flipCornerMoves:2,flipPeeks:1};
  createMetaStore({storage}).getState().recordProfile(delta,'m5-profile');const restored=createMetaStore({storage});restored.getState().recordProfile(delta,'m5-profile');
  for(const [key,value] of Object.entries(delta))assert.equal(restored.getState().playerProfile[key as keyof typeof delta],value);
});
function playFormula(s:FormulaRushState,rng:()=>number):FormulaRushState{while(s.status!=='FINISHED'){s=prepareFormulaDraft(s,rng);while(s.status==='CHOOSING')s=lockFormulaPick(s,'human',availableFormulaPool(s)[0]!.id,rng);s=lockFormulaExpression(s,'human',searchFormula(formulaHand(s,'human'),s.target,'pro'));s=resolveFormulaRound(s);if(s.status==='ROUND_RESULT')s=advanceFormulaRound(s,rng);}return s;}
test('real formula main integrates with all five days and seeded seven-pool finals without survivor regression',()=>{
  let s=host(70);s={...s,mainSchedule:['formulaRush',...s.mainSchedule!.filter(id=>id!=='formulaRush')].slice(0,5)};const rng=createSeededRng(70);
  for(let day=1;day<=5;day++){
    assert.equal(s.players.filter(p=>p.isAlive).length,9-day);s=enterMainMatch(s,rng);
    s=completeMainMatch(s,day===1?getFormulaRushResult(playFormula(createFormulaRush(context(s),rng),rng)):facts(s),s.mainMatchId);
    s=pickEliminationOpponent(s,s.mainResult!.loserId==='human'?getEligibleOpponents(s)[0]!.id:undefined,rng);assert.equal(s.deathCandidates!.length,3);s=chooseDeathGame(s,s.deathCandidates![0]!);
    const pair=s.eliminationPair!,winner=pair.includes('human')?'human':pair[0];s=completeSeasonDuel(s,{winnerIds:[winner],loserId:pair.find(id=>id!==winner)!,pieceRewards:{},summaryLog:[],playerStatsDelta:zeroStats},s.duelId);assert.equal(s.phase,'NIGHT_SHIFT');if(day<5)s=nextDay(s);
  }
  for(let final=0;final<2;final++){s=nextDay(s);s=chooseDeathGame(s,s.deathCandidates![0]!);const pair=s.eliminationPair!,winner=pair.includes('human')?'human':pair[0];s=completeSeasonDuel(s,{winnerIds:[winner],loserId:pair.find(id=>id!==winner)!,pieceRewards:{},summaryLog:[],playerStatsDelta:zeroStats},s.duelId);}
  assert.equal(s.phase,'SEASON_END');assert.equal(s.championId,'human');assert.equal(s.settledMainMatchIds.length,5);assert.equal(s.settledDuelIds.length,7);
});
