import test from 'node:test';
import assert from 'node:assert/strict';
import {createConfiguredSeason} from '../src/season/engine';
import {createSeasonConfig} from '../src/v2/types';
import {ensureM2} from '../src/m2/engine';
import {enableM5Plugins} from '../src/m5/register';
import {getMainPlugin} from '../src/minigames/registry';
import {getModifier} from '../src/m6/modifiers';
import {leaderPressure} from '../src/v2/difficulty';
import {activateBackground,migrateBackground,revealAuditorClue,recordBackgroundBurn,refundBackgroundWin} from '../src/v32/backgroundCampaign';
import {BACKGROUND_IDS,BACKGROUNDS,LEGACY_BACKGROUND_MAP,backgroundId,backgroundInitialResource,readBackground,protagonistRoster} from '../src/v32/backgrounds';
import {V2_CONTESTANT_PRESETS} from '../src/data/npcs';
import {createSaveRecord,emptySaveSlots,parseSaveSlots,serializeSaveSlots,type RunSnapshot} from '../src/v2/saves';
import {useSeasonStore} from '../src/store/useSeasonStore';
import {useSaveStore} from '../src/store/useSaveStore';
import {createSeededRng} from '../src/utils/rng';
import {createAuction,declareAuctionInterest,prepareAuctionBids,type AuctionState} from '../src/minigames/blindAuction/engine';
import type {PieceItem} from '../src/types/game';
enableM5Plugins();
const base=()=>ensureM2(createConfiguredSeason('case-test',createSeasonConfig('grand_5d','pro',320)));
const coin=(id:string):PieceItem=>({id,source:'TRADE',glyphId:'NONE',isFlipped:false,rotation:0});

test('the collection projects the fixed auditor identity without mutating legacy presets or activating a build',()=>{
  const before=JSON.stringify(V2_CONTESTANT_PRESETS),display=protagonistRoster(V2_CONTESTANT_PRESETS),human=display.find(p=>p.isHuman)!;
  assert.equal(human.name,'黄皮土豆');assert.equal(human.codename,'07');assert.equal(human.roleTitle,'品相待核验');assert.match(human.profileStages!.surface,/黄皮土豆/);assert.match(human.profileStages!.weakness,/传送带/);
  assert.equal(new Set(display.map(p=>p.codename)).size,8);assert.equal(JSON.stringify(V2_CONTESTANT_PRESETS),before);
  assert.deepEqual(display.map(p=>p.personality),V2_CONTESTANT_PRESETS.map(p=>p.personality));assert.equal('background' in human,false);
});
test('experience activation establishes one fixed protagonist and never offers a roster switch',()=>{
  for(const id of BACKGROUND_IDS){const before=base(),next=activateBackground(before,id),human=next.players.find(p=>p.isHuman)!;
    assert.equal(human.id,'human');assert.equal(human.name,'黄皮土豆');assert.equal(human.codename,'07');assert.equal(human.roleTitle,BACKGROUNDS.find(item=>item.id===id)!.title);assert.match(human.debtLabel!,/入库|品相|薯/);
    assert.equal(new Set(next.players.map(p=>p.codename)).size,8);assert.deepEqual(next.background,human.background);assert.equal(next.rngStep,before.rngStep);assert.equal(next.actionPoints,before.actionPoints);
  }
});
test('auditor initial distrust is a real directed -8 delta once, with psyche and old memory aligned',()=>{
  const before=base(),next=activateBackground(before,'forensic_auditor');
  for(const p of next.players.filter(p=>!p.isHuman)){assert.equal(next.relationships[p.id]!.human!.trust,before.relationships[p.id]!.human!.trust-8);assert.equal(p.memory.trustTowardPlayer,next.relationships[p.id]!.human!.trust);assert.equal(p.psyche!.trust,(next.relationships[p.id]!.human!.trust+100)/2);}
  assert.equal(activateBackground(next,'forensic_auditor'),next);assert.equal(activateBackground(next,'debt_broker'),next);
});
test('abnormal-flow specialty reveals one existing coalition per day for no AP or game RNG',()=>{
  const before=base(),next=activateBackground(before,'forensic_auditor');assert.ok(next.background!.clues?.length===1);
  const clue=next.background!.clues![0]!;assert.equal(clue.day,1);assert.ok(clue.actorIds.every(id=>before.players.some(p=>p.id===id&&!p.isHuman)));assert.ok(next.m2!.discoveredSquadIds.length>=1);
  assert.equal(next.actionPoints,before.actionPoints);assert.equal(next.rngStep,before.rngStep);assert.equal(revealAuditorClue(next),next);
  const tomorrow=ensureM2({...next,day:2}),second=revealAuditorClue(tomorrow);assert.deepEqual(second.background!.clueDays,[1,2]);assert.equal(second.background!.clues!.length,2);assert.equal(revealAuditorClue(second),second);
});
test('broker only reduces the human first-day resource, never normal practice or subsequent days',()=>{
  const before=base(),broker=activateBackground(before,'debt_broker'),human=broker.players.find(p=>p.isHuman)!,npc=broker.players.find(p=>!p.isHuman)!;
  assert.equal(backgroundInitialResource(human,35,1),31);assert.equal(backgroundInitialResource(human,30,2),30);assert.equal(backgroundInitialResource(npc,30,1),30);assert.equal(backgroundInitialResource(before.players[0]!,30,1),30);
});
for(const id of ['blindAuction','darkHorseRace','formulaRush'])test(`broker first-day -10% actually reaches ${id} engine and respects resource modifiers`,()=>{
  const season=activateBackground(base(),'debt_broker'),plugin=getMainPlugin(id);
  for(const multiplier of [1,.5]){const modifier=multiplier===.5?getModifier('tight-resources'):undefined;
    const ctx={players:season.players,relationships:season.relationships,contracts:[],socialSignals:[],day:1,matchId:`resource-${id}`,difficulty:'pro' as const,rngSeed:32,modifier};
    const state=plugin.createInitialState(ctx) as {players:typeof season.players;cash?:Record<string,number>},initial=modifier?15:30;
    assert.equal(state.cash?.human??state.players.find(p=>p.isHuman)!.tempChips,Math.floor(initial*.9));
    for(const p of state.players.filter(p=>!p.isHuman))assert.equal(state.cash?.[p.id]??p.tempChips,initial);
  }
});
test('risk background raises public leader pressure without peeking at any hidden engine state',()=>{
  const season=activateBackground(base(),'insolvency_risk'),players=season.players.map(p=>p.isHuman?{...p,pieces:[coin('1'),coin('2'),coin('3'),coin('4')]}:p),plain=players.map(p=>({...p,background:undefined}));
  assert.ok(leaderPressure(players,'human','pro')>leaderPressure(plain,'human','pro'));assert.ok(leaderPressure(players,'human','rookie')>0);
  assert.equal(leaderPressure(season.players,'human','pro'),leaderPressure(season.players.map(p=>({...p,background:undefined})),'human','pro'));
});
test('stop-loss refunds a winning paid-burn match once per season; losing, unpaid and other-actor burns do not qualify',()=>{
  const before=activateBackground(base(),'insolvency_risk');assert.equal(recordBackgroundBurn(before,'m1',before.players[1]!.id),before);
  const burnt=recordBackgroundBurn(before,'m1','human'),won={...burnt,settledMainMatchIds:['m1']};
  assert.equal(refundBackgroundWin(burnt,won,'m2',['human'],'MAIN_MATCH'),won);assert.equal(refundBackgroundWin(burnt,won,'m1',[before.players[1]!.id],'MAIN_MATCH'),won);
  const paid=refundBackgroundWin(burnt,won,'m1',['human'],'MAIN_MATCH');assert.equal(paid.players.find(p=>p.isHuman)!.pieces.length,1);assert.equal(paid.background!.refundUsed,true);assert.equal(paid.players.find(p=>p.isHuman)!.background!.refundUsed,true);
  assert.equal(refundBackgroundWin(won,paid,'m1',['human'],'MAIN_MATCH'),paid);assert.equal(recordBackgroundBurn(paid,'m3','human'),paid);
});
test('legacy v3.1 motivation keys map one-to-one without rerolling or retroactive losses',()=>{
  for(const [legacy,id] of Object.entries(LEGACY_BACKGROUND_MAP)){const season=base();season.presentation={version:1,seenIds:['intro'],queue:[],comic:{version:1,introStep:7,motivation:legacy as keyof typeof LEGACY_BACKGROUND_MAP,signed:true,endings:{NORMAL:2}}};
    const next=migrateBackground(season);assert.equal(next.background!.id,id);assert.equal(next.background!.applied,true);assert.deepEqual(next.relationships,season.relationships);assert.equal(next.actionPoints,season.actionPoints);assert.equal(next.rngStep,season.rngStep);assert.deepEqual(next.players.map(p=>p.pieces),season.players.map(p=>p.pieces));assert.deepEqual(next.presentation,season.presentation);
  }
});
test('missing or invalid experience metadata cannot silently opt baseline play into a build',()=>{
  assert.equal(readBackground(undefined),undefined);assert.equal(readBackground({id:'other'}),undefined);assert.equal(backgroundId(base().players),undefined);
  const season=base();assert.equal(migrateBackground(season).background,undefined);
});
test('experience, specialty receipts and three-page progress round trip through every slot',()=>{
  let season=activateBackground(base(),'insolvency_risk');season=recordBackgroundBurn(season,'m1','human');season={...season,prologue:{version:1,stage:'comic',panel:5},background:{...season.background!,brokerWaiverUsed:true,refundUsed:true}};season.players=season.players.map(p=>p.isHuman?{...p,background:season.background}:p);
  const snapshot:RunSnapshot={season,runtimeSnapshots:{},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:1},slots=emptySaveSlots();
  for(const id of ['autosave','slot_1','slot_2','slot_3'] as const)slots[id]=createSaveRecord(id,snapshot);const restored=parseSaveSlots(serializeSaveSlots(slots));assert.equal(restored.notice,null);
  for(const record of Object.values(restored.slots)){assert.deepEqual(record!.snapshot.season.background,season.background);assert.deepEqual(record!.snapshot.season.prologue,season.prologue);}
});
test('startSeason default remains a baseline, explicit dossier activation is guarded and signed once',()=>{
  const store=useSeasonStore;store.getState().startSeason(createSeasonConfig('grand_5d','pro',32));assert.equal(store.getState().season.background,undefined);store.getState().beginBackground('debt_broker',store.getState().loadEpoch);assert.equal(store.getState().season.background,undefined);
  store.getState().startSeason(createSeasonConfig('grand_5d','pro',32),true);const epoch=store.getState().loadEpoch;store.getState().beginBackground('forensic_auditor',epoch-1);assert.equal(store.getState().season.background,undefined);store.getState().beginBackground('forensic_auditor',epoch);const chosen=store.getState().season;store.getState().beginBackground('debt_broker',epoch);assert.equal(store.getState().season,chosen);assert.equal(chosen.backgroundPending,false);
});

test('the UI old-save upgrade preserves sealed bids, resources, RNG and the current match tie order',()=>{
  const original=useSeasonStore.getState();
  try{
    const season=base();season.phase='MAIN_MATCH';season.mainMatchId=`${season.sessionId}-main-1`;season.activeModifier=undefined;season.mainSchedule=['blindAuction',...season.mainSchedule!.slice(1)];
    season.presentation={version:1,seenIds:['opening'],queue:[],comic:{version:1,introStep:7,motivation:'inheritance',signed:true,endings:{}}};
    const auction=prepareAuctionBids(declareAuctionInterest(createAuction({players:season.players,relationships:season.relationships,contracts:[],socialSignals:[],day:1,matchId:season.mainMatchId,allowExpandedPlayers:true}),'human',true),createSeededRng('old-sealed-bids'));
    const runtime={pluginId:'blindAuction',matchId:season.mainMatchId,state:auction,rngStep:23,profileDelta:{bidsPlaced:1}};
    const snapshot:RunSnapshot={season,runtimeSnapshots:{[season.mainMatchId]:runtime},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:1};
    assert.ok(useSaveStore.getState().save('slot_1',snapshot),useSaveStore.getState().notice??'expected a valid snapshot');
    assert.ok(useSeasonStore.getState().loadRun('slot_1',true));
    const loaded=useSeasonStore.getState(),restored=loaded.runtimeSnapshots[season.mainMatchId]!,state=restored.state as AuctionState;
    assert.equal(loaded.season.background!.id,'debt_broker');assert.equal(loaded.season.players.find(p=>p.isHuman)!.codename,'07');
    assert.deepEqual(state.bids,auction.bids);assert.deepEqual(state.declarations,auction.declarations);assert.deepEqual(state.scores,auction.scores);
    assert.deepEqual(state.players.map(p=>({id:p.id,codename:p.codename,tempChips:p.tempChips,pieces:p.pieces})),auction.players.map(p=>({id:p.id,codename:p.codename,tempChips:p.tempChips,pieces:p.pieces})));
    assert.equal(restored.rngStep,23);assert.equal(loaded.season.rngStep,season.rngStep);assert.equal(state.players.find(p=>p.isHuman)!.name,'黄皮土豆');assert.equal(state.players.find(p=>p.isHuman)!.background!.id,'debt_broker');
  }finally{useSaveStore.getState().clearAll();useSeasonStore.setState(original);}
});
