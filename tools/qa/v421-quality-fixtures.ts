import {mkdirSync,writeFileSync} from 'node:fs';
import '../../src/v40/bootstrap';
import {createConfiguredSeason} from '../../src/season/engine';
import {createSeasonConfig} from '../../src/v2/types';
import {createSaveRecord,emptySaveSlots,parseSaveSlots,SAVE_SLOT_IDS,SAVE_STORAGE_KEY,serializeSaveSlots,type RunSnapshot} from '../../src/v2/saves';
import {PREFERENCES_STORAGE_KEY,PRESENTATION_SETTINGS_KEY} from '../../src/store/usePreferencesStore';
import {startColdroom} from '../../src/story/campaign';
import {activePotatoScene,advancePotatoStory} from '../../src/story/potatoStory';
import {activateBackground} from '../../src/v32/backgroundCampaign';
import {ensureM2} from '../../src/m2/engine';
import {ensureCampaignPsychology} from '../../src/v3/psychology/campaign';
import {BACKGROUND_IDS,BACKGROUNDS,LEGACY_BACKGROUND_MAP,type BackgroundId} from '../../src/v32/backgrounds';
import type {SeasonState} from '../../src/types/season';
import type {DebtMotivation} from '../../src/v3/presentation/comicState';

/** Only official constructors/serializers prepare checkpoints in an ignored directory. */
const root=new URL('../../artifacts/v4.2.1-qa/',import.meta.url);mkdirSync(root,{recursive:true});
const settings:Record<string,string>={
  [PREFERENCES_STORAGE_KEY]:JSON.stringify({version:1,state:{soundEnabled:false}}),
  [PRESENTATION_SETTINGS_KEY]:JSON.stringify({version:1,state:{bgmEnabled:false,sfxEnabled:false,bgmVolume:.38,sfxVolume:.8,reducedMotion:true}}),
  'black-box-protocol-quicklook-v31':JSON.stringify({version:1,state:{version:1,suppressGlobal:true,seen:[],suppressedRuns:[]}}),
};
const oldTitles={forensic_auditor:'法务审计员',debt_broker:'债务调解掮客',insolvency_risk:'破产清算风控'};
function fixtureSeason(family:string,id:BackgroundId):SeasonState {
  let season=createConfiguredSeason(`qa-v421-${family}-${id}`,createSeasonConfig({mode:'grand_5d',difficulty:'pro',rngSeed:421090,modifierMode:'off',skipStory:false,playMode:'story'}));
  if(family==='v42'){
    season=startColdroom(season);
    let story=season.storyState!;
    for(let n=0;n<30&&activePotatoScene(story);n++)story=advancePotatoStory(story,activePotatoScene(story)!.id,true);
    season={...season,storyState:story};
  }
  // Old campaigns already have social contracts and psychology; hydration must not need to create them.
  season=ensureM2(ensureCampaignPsychology(season));
  // Use the original applied mechanics and preserve spent passive flags on every reload.
  season=activateBackground(season,id);
  if(season.background){season.background={...season.background,brokerWaiverUsed:true,refundUsed:true,burnMatchIds:['qa-existing-paid-match']};season.players=season.players.map(player=>player.isHuman?{...player,background:season.background}:player);}
  if(family==='alias'){
    const motivation=(Object.entries(LEGACY_BACKGROUND_MAP).find(([,mapped])=>mapped===id)![0]) as DebtMotivation;
    delete season.background;
    season.players=season.players.map(player=>{if(!player.isHuman)return player;const result={...player};delete result.background;return result;});
    season.presentation={version:1,seenIds:[],queue:[],comic:{version:1,introStep:7,motivation,signed:true,endings:{}}};
  }
  // Historic human metadata is intentionally kept in the serialized file, then migrated by the app.
  season.players=season.players.map(player=>player.isHuman?{...player,name:'陈砚',roleTitle:oldTitles[id],debtLabel:'¥2,400,000 伪造连带担保'}:player);
  return season;
}
function snapshot(season:SeasonState):RunSnapshot{return {season,runtimeSnapshots:{},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:3};}
const families=['v41','v42','alias'].map(family=>{
  const slots=emptySaveSlots();
  for(const [index,id] of BACKGROUND_IDS.entries())slots[`slot_${index+1}` as 'slot_1'|'slot_2'|'slot_3']=createSaveRecord(`slot_${index+1}` as 'slot_1'|'slot_2'|'slot_3',snapshot(fixtureSeason(family,id)),'2026-12-05T00:00:00.000Z');
  slots.autosave=createSaveRecord('autosave',snapshot(fixtureSeason(family,BACKGROUND_IDS[0])),'2026-12-05T00:00:00.000Z');
  const encoded=serializeSaveSlots(slots),restored=parseSaveSlots(encoded);
  if(restored.notice||SAVE_SLOT_IDS.some(id=>!restored.slots[id]))throw Error('Official legacy checkpoint rejected: '+restored.notice);
  return {family,data:{...settings,[SAVE_STORAGE_KEY]:encoded},slots:BACKGROUND_IDS.map((id,index)=>({slotId:`slot_${index+1}`,id,title:BACKGROUNDS.find(item=>item.id===id)!.title,alias:Object.entries(LEGACY_BACKGROUND_MAP).find(([,mapped])=>mapped===id)![0]}))};
});
writeFileSync(new URL('quality-fixtures.json',root),JSON.stringify({settings,families},null,2));
writeFileSync(new URL('quality-fixture-evidence.json',root),JSON.stringify({version:'4.2.1',officialSaveRoundTrip:true,scope:'v4.1-style identity, v4.2 coldroom identity, and three legacy motivation aliases; legal checkpoint loads, not natural full-season play.',families:families.map(({data,...rest})=>rest)},null,2));
console.log('Prepared three legacy families with three manual slots and one autosave each.');
