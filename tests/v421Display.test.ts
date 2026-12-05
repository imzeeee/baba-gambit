import test from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {BACKGROUNDS,BACKGROUND_IDS,createBackground,getBackgroundPresentation} from '../src/v32/backgrounds';
import {getSeasonBackgroundPresentation,titleContinueSummary} from '../src/v33/menuData';
import {getCollectionRoster,getCollectionDossierStages} from '../src/v2/collectionDossiers';
import {emptyDossierProgress,getVisibleDossierStages} from '../src/m2/dossiers';
import {V2_CONTESTANT_PRESETS} from '../src/data/npcs';
import {createConfiguredSeason} from '../src/season/engine';
import {createSeasonConfig} from '../src/v2/types';
import {emptyComicStory} from '../src/v3/presentation/comicState';
import {createSaveRecord,emptySaveSlots,type RunSnapshot} from '../src/v2/saves';
import {SaveSlotCard} from '../src/v33/SaveManager';
import TitleMenu from '../src/v33/TitleMenu';
import {AUDIT_RULES,SMUGGLING_RULES} from '../src/v34m3/ruleData';

const titles=['高山带泥薯','菜场特价薯','货架磕碰薯'];
const retired=/法务审计员|债务调解掮客|破产清算风控|前商业财务清算审计员|前外科医生|停职医生|陈砚|陈默/;
const season=()=>createConfiguredSeason('v421-display',createSeasonConfig('grand_5d','pro',421));
const run=(value=season()):RunSnapshot=>({season:value,runtimeSnapshots:{},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:1});

test('the three original background ids resolve only current ingredient presentation',()=>{
  assert.deepEqual(BACKGROUND_IDS,['forensic_auditor','debt_broker','insolvency_risk']);
  assert.deepEqual(BACKGROUNDS.map(item=>item.title),titles);
  for(const [index,id] of BACKGROUND_IDS.entries()){
    const oldState={...createBackground(id),active:false,applied:true,brokerWaiverUsed:true,refundUsed:true};
    const before=JSON.stringify(oldState),metadata=getBackgroundPresentation(oldState)!;
    assert.equal(metadata.title,titles[index]);
    assert.doesNotMatch(JSON.stringify(metadata),retired);
    assert.equal(JSON.stringify(oldState),before);
  }
  assert.equal(getBackgroundPresentation('unknown'),undefined);
});

test('save presentation reads season state, human state and legacy motivation without activating a build',()=>{
  const value=season();
  value.background={...createBackground('forensic_auditor'),active:false};
  value.players.find(player=>player.isHuman)!.background=createBackground('debt_broker');
  value.presentation={version:1,seenIds:[],queue:[],comic:{...emptyComicStory(),motivation:'surgery'}};
  let before=JSON.stringify(value);
  assert.equal(getSeasonBackgroundPresentation(value)?.id,'forensic_auditor');
  assert.equal(JSON.stringify(value),before);
  delete value.background;
  before=JSON.stringify(value);
  assert.equal(getSeasonBackgroundPresentation(value)?.id,'debt_broker');
  assert.equal(JSON.stringify(value),before);
  delete value.players.find(player=>player.isHuman)!.background;
  for(const [motivation,id] of [['surgery','insolvency_risk'],['vindication','forensic_auditor'],['inheritance','debt_broker']] as const){
    value.presentation.comic!.motivation=motivation;
    before=JSON.stringify(value);
    assert.equal(getSeasonBackgroundPresentation(value)?.id,id);
    assert.equal(JSON.stringify(value),before);
  }
  assert.equal(getSeasonBackgroundPresentation(undefined),undefined);
});

test('continue summary resolves historic ids and refuses raw retired profession labels',()=>{
  for(const [index,id] of BACKGROUND_IDS.entries()){
    assert.equal(titleContinueSummary({day:3,pieces:7,background:id}),`第 3 天 · ${titles[index]} · 7 匹斯`);
    assert.equal(titleContinueSummary({day:3,pieces:7,background:{id,active:false}}),`第 3 天 · ${titles[index]} · 7 匹斯`);
    assert.equal(titleContinueSummary({day:3,pieces:7,background:titles[index]}),`第 3 天 · ${titles[index]} · 7 匹斯`);
  }
  assert.equal(titleContinueSummary({day:-5,pieces:-3,background:'法务审计员'}),'第 1 天 · 品相待核 · 0 匹斯');
  assert.equal(titleContinueSummary(undefined),'暂无待续筛选记录');
  const html=renderToStaticMarkup(createElement(TitleMenu,{canContinue:true,continueMeta:{day:2,pieces:4,background:'debt_broker'},onContinue:()=>{},onNew:()=>{},onSaves:()=>{},onModes:()=>{},onArchives:()=>{},onSettings:()=>{}}));
  assert.ok(html.includes('第 2 天 · 菜场特价薯 · 4 匹斯'));
  assert.doesNotMatch(html,retired);
});

test('manual save cards map the original fields while every stored byte remains unchanged',()=>{
  const slots=emptySaveSlots();
  for(const [index,id] of BACKGROUND_IDS.entries()){
    const value=season(),human=value.players.find(player=>player.isHuman)!;
    human.name='陈砚';human.roleTitle='前商业财务清算审计员';
    if(index===0)value.background={...createBackground(id),active:false};
    if(index===1)human.background=createBackground(id);
    if(index===2)value.presentation={version:1,seenIds:[],queue:[],comic:{...emptyComicStory(),motivation:'surgery'}};
    const slotId=(['slot_1','slot_2','slot_3'] as const)[index]!;
    slots[slotId]=createSaveRecord(slotId,run(value),'2026-12-05T00:00:00.000Z');
  }
  const before=JSON.stringify(slots);
  const html=(['slot_1','slot_2','slot_3'] as const).map((id,index)=>renderToStaticMarkup(createElement(SaveSlotCard,{id,index,slot:slots[id],onLoad:()=>{},onSave:()=>{},onDelete:()=>{},canSave:true}))).join('');
  for(const title of titles)assert.ok(html.includes(`品相 · ${title}`),title);
  for(const id of BACKGROUND_IDS)assert.ok(html.includes(`data-background-id="${id}"`),id);
  assert.doesNotMatch(html,retired);
  assert.equal(JSON.stringify(slots),before);
});

test('human collection stages use ingredient copy under the original independent unlock permissions',()=>{
  const presetsBefore=JSON.stringify(V2_CONTESTANT_PRESETS);
  for(const background of [undefined,...BACKGROUND_IDS]){
    const roster=getCollectionRoster(background),human=roster.find(player=>player.isHuman)!;
    assert.equal(human.id,'human');assert.equal(human.name,'黄皮土豆');
    assert.equal(human.codename,'07');
    assert.deepEqual(human.personality,V2_CONTESTANT_PRESETS.find(player=>player.isHuman)!.personality);
    if(background)assert.equal(human.roleTitle,getBackgroundPresentation(background)!.title);
    for(const weakness of [false,true])for(const relic of [false,true]){
      const progress=emptyDossierProgress();progress.entries.human={weakness,relic};
      const before=JSON.stringify(progress),stages=getCollectionDossierStages('human',progress,background);
      assert.deepEqual(stages.map(stage=>[stage.stage,stage.unlocked]),[['surface',true],['weakness',weakness],['relic',relic]]);
      assert.equal(stages[0]!.title,'入库履历');
      assert.ok(stages[0]!.text?.includes('黄皮土豆'));
      for(const stage of stages){
        if(stage.unlocked)assert.equal(stage.text,human.profileStages![stage.stage]);
        else assert.equal(Object.hasOwn(stage,'text'),false);
      }
      assert.doesNotMatch(JSON.stringify(stages),retired);
      assert.equal(JSON.stringify(progress),before);
    }
  }
  assert.equal(JSON.stringify(V2_CONTESTANT_PRESETS),presetsBefore);
});

test('NPC occupations and dossier paragraphs remain available under their original unlock keys',()=>{
  const progress=emptyDossierProgress();
  for(const preset of V2_CONTESTANT_PRESETS.filter(player=>!player.isHuman)){
    progress.entries[preset.id]={weakness:true,relic:true};
    for(const background of BACKGROUND_IDS){
      const display=getCollectionRoster(background).find(player=>player.id===preset.id)!;
      assert.equal(display.name,preset.name);assert.equal(display.roleTitle,preset.roleTitle);
      assert.deepEqual(display.profileStages,preset.profileStages);
      assert.deepEqual(getCollectionDossierStages(preset.id,progress,background),getVisibleDossierStages(preset.id,progress));
    }
  }
  assert.ok(AUDIT_RULES[0]!.includes('你固定为核查方'));
  assert.ok(SMUGGLING_RULES[0]!.includes('你至少走私2次、稽查2次'));
  assert.ok(SMUGGLING_RULES.some(rule=>rule.includes('当值稽查官')));
});
