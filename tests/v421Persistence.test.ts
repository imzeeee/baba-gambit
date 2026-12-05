import {ensureM2} from '../src/m2/engine';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createConfiguredSeason} from '../src/season/engine';
import {createSeasonConfig} from '../src/v2/types';
import {activateBackground} from '../src/v32/backgroundCampaign';
import {BACKGROUND_IDS,BACKGROUNDS,createBackground} from '../src/v32/backgrounds';
import {createSaveRecord,emptySaveSlots,serializeSaveSlots,parseSaveSlots,type RunSnapshot} from '../src/v2/saves';
import {getSeasonBackgroundPresentation} from '../src/v33/menuData';
import {useSeasonStore} from '../src/store/useSeasonStore';
import {useSaveStore} from '../src/store/useSaveStore';
import QualityIdentity from '../src/story/QualityIdentity';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
const input=(id:typeof BACKGROUND_IDS[number]):RunSnapshot=>({season:ensureM2(activateBackground(createConfiguredSeason('quality-old',createSeasonConfig('grand_5d','pro',421)),id)),runtimeSnapshots:{},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:2});
for(const version of ['4.1.0','4.2.0'])for(const id of BACKGROUND_IDS)test(`${version} ${id} saved identity maps display without touching original resources or usage receipts`,()=>{
  const state=useSeasonStore.getState(),save=useSaveStore.getState();
  try{
    const run=input(id),background={...createBackground(id),applied:true,brokerWaiverUsed:true,refundUsed:true,burnMatchIds:['already-paid'],clueDays:[1],eventIds:['paid']};
    run.season.background=background;run.season.players=run.season.players.map(p=>p.isHuman?{...p,background,roleTitle:'旧版职业标题',tempChips:37}:p);
    const slots=emptySaveSlots();slots.slot_1=createSaveRecord('slot_1',run,'2026-12-05T00:00:00Z');
    const encoded=serializeSaveSlots(slots),read=parseSaveSlots(encoded);assert.equal(read.notice,null);
    const title=BACKGROUNDS.find(q=>q.id===id)!.title;assert.equal(getSeasonBackgroundPresentation(read.slots.slot_1!.snapshot.season)!.title,title);
    assert.equal(serializeSaveSlots(read.slots),encoded);useSaveStore.getState().clearAll();assert.equal(useSaveStore.getState().save('slot_1',run),true,useSaveStore.getState().notice??'valid old save');
    assert.equal(useSeasonStore.getState().loadRun('slot_1',true),true);
    const loaded=useSeasonStore.getState().season;assert.equal(loaded.players.find(p=>p.isHuman)!.roleTitle,title);
    assert.deepEqual(loaded.background,background);assert.equal(loaded.rngSeed,run.season.rngSeed);assert.equal(loaded.rngStep,run.season.rngStep);assert.equal(loaded.actionPoints,run.season.actionPoints);
    assert.deepEqual(loaded.relationships,run.season.relationships);
    assert.deepEqual(loaded.players.map(p=>({id:p.id,code:p.codename,pieces:p.pieces,chips:p.tempChips,personality:p.personality,memory:p.memory})),run.season.players.map(p=>({id:p.id,code:p.codename,pieces:p.pieces,chips:p.tempChips,personality:p.personality,memory:p.memory})));
  }finally{useSeasonStore.getState().exitGlobalDebug();useSeasonStore.setState(state);useSaveStore.getState().clearAll();useSaveStore.setState(save);}
});
test('quality labels and tooltip keep the exact existing passive terms and no human profession',()=>{for(const q of BACKGROUNDS){const markup=renderToStaticMarkup(createElement(QualityIdentity,{value:q.id}));assert.ok(markup.includes(q.title));for(const text of [...q.positive,...q.negative])assert.ok(markup.includes(text));assert.doesNotMatch(markup,/审计员|审计师|律师|赌徒|职业身份|掮客|风控/);}assert.ok(renderToStaticMarkup(createElement(QualityIdentity,{})).includes('普通黄皮薯'));});
test('current origin and intake copy cannot regress to old human career names',()=>{const forbidden=/法务审计员|债务调解掮客|破产清算风控|前商业财务清算审计员|前外科医生|职业身份|风控经历|掮客免费造势/;for(const path of ['src/v32/backgrounds.ts','src/v32/DossierFolder.tsx','src/v2/collectionDossiers.ts','src/story/QualityIdentity.tsx','README.md'])assert.doesNotMatch(readFileSync(path,'utf8'),forbidden,path);});
