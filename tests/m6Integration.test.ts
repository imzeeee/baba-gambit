import assert from 'node:assert/strict';
import test from 'node:test';
import '../src/m6/bootstrap';
import {createSeasonConfig} from '../src/v2/types';
import {createConfiguredSeason,enterMainMatch,completeMainMatch,completeSeasonDuel,burnMainPiece,burnSeasonPiece,chooseDeathGame} from '../src/season/engine';
import {getMainPlugin,getDeathPlugin,initializeMainMatch,initializeDeathMatch} from '../src/minigames/registry';
import {mountCampaignModifier} from '../src/m6/seasonModifiers';
import {getModifier,isCompatibleModifier} from '../src/m6/modifiers';
import {skipCampaignStories} from '../src/m6/StoryPlayback';
import {ensureM2} from '../src/m2/engine';
import {emptySaveSlots,createSaveRecord,parseSaveSlots,serializeSaveSlots,isRunSnapshot,type RunSnapshot} from '../src/v2/saves';
import {useSeasonStore} from '../src/store/useSeasonStore';
import {useSaveStore} from '../src/store/useSaveStore';
import {useProgressStore} from '../src/store/useProgressStore';
import {createSeededRng} from '../src/utils/rng';
import type {SeasonState} from '../src/types/season';
import type {MainMatchResult} from '../src/types/mainMatch';

const stats={bluffsAttempted:0,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:0};
const campaign=(seed=100)=>createConfiguredSeason('m6-test',createSeasonConfig({mode:'grand_5d',difficulty:'pro',rngSeed:seed,modifierMode:'random',playMode:'pure'}));
const snapshot=(s:SeasonState):RunSnapshot=>({season:s,runtimeSnapshots:{},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:1});
function result(s:SeasonState):MainMatchResult{const rankingIds=['human',...s.players.filter(p=>p.isAlive&&p.id!=='human').map(p=>p.id)];return {matchId:s.mainMatchId,gameId:s.mainSchedule![s.day-1]!,rankingIds,winnerIds:['human'],loserId:rankingIds.at(-1)!,breaches:[],pieceRewards:{},summaryLog:[],playerStatsDelta:stats};}
const funded=(s:SeasonState):SeasonState=>({...s,players:s.players.map(p=>({...p,pieces:[{id:`fund-${p.id}`,source:'TRADE',glyphId:'NONE',rotation:0,isFlipped:false}]}))});

test('M6 config adds presentation and rules without changing exact legacy normalized configuration',()=>{
  assert.deepEqual(createSeasonConfig('compact_3d','god',10),{mode:'compact_3d',difficulty:'god',rngSeed:10,days:3,initialPlayerCount:6});
  const c=createSeasonConfig({playMode:'pure',skipStory:false,modifierMode:'random'});assert.equal(c.skipStory,true);assert.equal(c.days,5);
  for(const bad of [{skipStory:'yes'},{modifierMode:'reroll'},{playMode:'unknown'}])assert.throws(()=>createSeasonConfig(bad as never));
});
test('M6 rules are already visible in social preview and do not advance the deal random stream',()=>{
  for(let seed=0;seed<50;seed++){
    const s=campaign(seed),legacy=createConfiguredSeason('m6-test',createSeasonConfig('grand_5d','pro',seed));
    assert.equal(s.rngStep,legacy.rngStep);assert.deepEqual(s.mainSchedule,legacy.mainSchedule);
    assert.deepEqual(mountCampaignModifier({...s,rngStep:999}).activeModifier,s.activeModifier);
    assert.equal(isCompatibleModifier(s.mainSchedule![0]!,'main',s.activeModifier),true);
    assert.deepEqual(s.activeModifier,campaign(seed).activeModifier);
  }
});
test('disabling the new registry leaves each legacy M3 modifier byte-for-byte intact',()=>{
  const legacy=createConfiguredSeason('old',createSeasonConfig({ruleModifiers:true}));
  const s={...legacy,activeModifier:{id:'last-double',name:'末轮双倍',description:'旧描述',appliesTo:'main' as const,doubleFinalRound:true}};
  assert.equal(mountCampaignModifier(s),s);assert.equal(isRunSnapshot(snapshot(s)),true);
});
test('all seven main host reward policies honor high stakes and settle exactly once',()=>{
  for(const id of ['blindAuction','minorityGame','commonsPlunder','goldenMean','darkHorseRace','silentContact','formulaRush']){
    let s=campaign();s={...s,mainSchedule:[id,...s.mainSchedule!.slice(1)]};s=enterMainMatch(s,createSeededRng(1));s={...s,activeModifier:getModifier('high-stakes')};
    const r=result(s),next=completeMainMatch(s,r,s.mainMatchId);assert.equal(next.players.find(p=>p.isHuman)!.pieces.length,4,id);assert.equal(completeMainMatch(next,r,s.mainMatchId),next);
    if(id!=='minorityGame')assert.equal(next.players.find(p=>p.id===r.rankingIds[1])!.pieces.length,2,id);
  }
});
test('bounty adds a real piece to a main winner and keeps normal second place rewards',()=>{
  let s=campaign();s={...s,mainSchedule:['formulaRush',...s.mainSchedule!.slice(1)]};s=enterMainMatch(s,createSeededRng(1));s={...s,activeModifier:getModifier('bounty')};
  const r=result(s),next=completeMainMatch(s,r,s.mainMatchId);assert.equal(next.players.find(p=>p.isHuman)!.pieces.length,3);assert.equal(next.players.find(p=>p.id===r.rankingIds[1])!.pieces.length,1);
});
test('death bounty preserves full loot transfer and mints its one reward only once',()=>{
  const s:SeasonState={...funded(campaign()),phase:'DEATH_MATCH',eliminationPair:['human','lin-mo'],duelId:1,deathGameId:'nineGridFlip',activeModifier:getModifier('bounty')};
  const r={winnerIds:['human'],loserId:'lin-mo',pieceRewards:{},summaryLog:[],playerStatsDelta:stats};const next=completeSeasonDuel(s,r,1);
  assert.equal(next.players.find(p=>p.isHuman)!.pieces.length,3);assert.equal(next.players.find(p=>p.id==='lin-mo')!.pieces.length,0);assert.equal(new Set(next.players.flatMap(p=>p.pieces.map(piece=>piece.id))).size,9);
  assert.equal(completeSeasonDuel(next,r,1),next);
});
test('no-burn stops host payment in both main and board matches without losing any pieces',()=>{
  let s=funded(campaign());s={...s,mainSchedule:['formulaRush',...s.mainSchedule!.slice(1)]};s=enterMainMatch(s,createSeededRng(1));s={...s,activeModifier:getModifier('no-burn')};
  assert.throws(()=>burnMainPiece(s,'human','FORMULA_FLIP:1',s.mainMatchId));
  const death:SeasonState={...s,phase:'DEATH_MATCH',eliminationPair:['human','lin-mo'],duelId:1,deathGameId:'twelveShogi'};assert.throws(()=>burnSeasonPiece(death,'human','SHOGI_UNDO:3'));assert.equal(death.players.find(p=>p.isHuman)!.pieces.length,1);
});
test('actual seven-pool selection receives its deterministic compatible death rule',()=>{
  const s:SeasonState={...campaign(32),phase:'DEATH_MATCH_SELECT',eliminationPair:['human','lin-mo'],duelId:1,deathChooserId:'human',deathCandidates:['twelveShogi','nineGridFlip','dualCipher']};
  for(const id of s.deathCandidates!){const selected=chooseDeathGame(s,id);assert.equal(isCompatibleModifier(id,'death',selected.activeModifier),true);assert.deepEqual(selected.activeModifier,chooseDeathGame(s,id).activeModifier);}
});
test('M1 reserved hooks are mounted for actual contexts, rejecting resource rules on boards',()=>{
  const s=campaign(),ctx={players:s.players,contracts:[],relationships:s.relationships,socialSignals:[],day:1,matchId:'hook',rngSeed:12,difficulty:'pro' as const};
  for(const id of ['blindAuction','formulaRush','darkHorseRace']){assert.ok(getMainPlugin(id).onModifierMount);assert.ok(initializeMainMatch(id,{...ctx,modifier:getModifier('tight-resources')}));}
  for(const id of ['twelveShogi','nineGridFlip','dualCipher']){assert.ok(getDeathPlugin(id).onModifierMount);assert.throws(()=>initializeDeathMatch(id,{...ctx,players:s.players.slice(0,2),modifier:getModifier('tight-resources')}));}
});
test('skip-story consumes presentation queues while preserving contracts, resources and seen event IDs',()=>{
  const s=ensureM2(campaign());const before=JSON.stringify({players:s.players,relationships:s.relationships,contracts:s.contracts});
  const next=skipCampaignStories({...s,m2:{...s.m2!,storyQueue:[{id:'intro',kind:'INTRO',lines:[]} as never]}});
  assert.equal(next.m2!.storyQueue!.length,0);assert.ok(next.m2!.seenStoryIds!.includes('intro'));assert.equal(JSON.stringify({players:next.players,relationships:next.relationships,contracts:next.contracts}),before);assert.equal(skipCampaignStories(next),next);
});
test('new pure config, canonical rule and all legacy slots round-trip together',()=>{
  const slots=emptySaveSlots();slots.slot_1=createSaveRecord('slot_1',snapshot(createConfiguredSeason('old',createSeasonConfig())));slots.slot_2=createSaveRecord('slot_2',snapshot(campaign(19)));
  const raw=serializeSaveSlots(slots),restored=parseSaveSlots(raw);assert.equal(restored.notice,null);assert.deepEqual(restored.slots,slots);assert.equal(slots.slot_1!.snapshot.season.config!.modifierMode,undefined);
  const broken=structuredClone(slots);broken.slot_2!.snapshot.season.config!.skipStory='yes' as never;const damaged=parseSaveSlots(serializeSaveSlots(broken));assert.ok(damaged.notice);assert.ok(damaged.slots.slot_1);assert.equal(damaged.slots.slot_2,null);
});
test('M6 saves reject incompatible or altered payout modifiers and retain other slots',()=>{
  let s=campaign();s={...s,activeModifier:{...getModifier('high-stakes')!,rewardMultiplier:50}};assert.equal(isRunSnapshot(snapshot(s)),false);
  s={...campaign(),phase:'DEATH_MATCH',duelId:1,eliminationPair:['human','lin-mo'],deathGameId:'twelveShogi',activeModifier:getModifier('tight-resources')};assert.equal(isRunSnapshot(snapshot(s)),false);
});
test('pure campaign store suppresses intro and restores its configuration and rule without touching older manual slots',async()=>{
  useSaveStore.getState().clearAll();useProgressStore.getState().resetAllProgress();
  useSeasonStore.getState().startSeason(createSeasonConfig('compact_3d','pro',9));assert.equal(useSeasonStore.getState().saveRun('slot_1'),true);const legacy=JSON.stringify(useSaveStore.getState().slots.slot_1);
  useSeasonStore.getState().startSeason(createSeasonConfig({mode:'compact_3d',difficulty:'pro',rngSeed:17,playMode:'pure',modifierMode:'random'}));
  const s=useSeasonStore.getState().season;assert.equal(s.m2!.storyQueue!.length,0);assert.equal(s.config!.skipStory,true);assert.equal(useSeasonStore.getState().saveRun('slot_2'),true);
  useSeasonStore.getState().loadRun('slot_1');assert.equal(useSeasonStore.getState().loadRun('slot_2'),true);assert.deepEqual(useSeasonStore.getState().season.config,s.config);assert.deepEqual(useSeasonStore.getState().season.activeModifier,s.activeModifier);assert.equal(JSON.stringify(useSaveStore.getState().slots.slot_1),legacy);
  await Promise.resolve();await Promise.resolve();assert.equal(useSeasonStore.getState().error,null);
});
