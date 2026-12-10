import {mkdirSync,writeFileSync} from 'node:fs';
import '../../src/v40/bootstrap';
import {createConfiguredSeason} from '../../src/season/engine';
import {createSeasonConfig} from '../../src/v2/types';
import {createSaveRecord,emptySaveSlots,parseSaveSlots,SAVE_SLOT_IDS,SAVE_STORAGE_KEY,serializeSaveSlots,type RunSnapshot} from '../../src/v2/saves';
import {PREFERENCES_STORAGE_KEY,PRESENTATION_SETTINGS_KEY} from '../../src/store/usePreferencesStore';
import {createProgressStore} from '../../src/store/useProgressStore';
import {startColdroom,syncColdroom,coldroomFarewells} from '../../src/story/campaign';
import {activePotatoScene,advancePotatoStory,POTATO_STORY_SCENES} from '../../src/story/potatoStory';
import {FOOD_NPC_PRESETS} from '../../src/story/foodRoster';
import {COLDROOM_LIBRARY_KEY,observeColdroom} from '../../src/story/library';
import type {SeasonState} from '../../src/types/season';

/** Same legal narrative checkpoints as v42-fixtures, serialized through the public save codec. */
const root=new URL('../../artifacts/v4.3-qa/',import.meta.url);mkdirSync(root,{recursive:true});
const seed=430091;
function base():SeasonState {
  return startColdroom(createConfiguredSeason('qa-v43-riso-story',createSeasonConfig({mode:'grand_5d',difficulty:'pro',rngSeed:seed,modifierMode:'off',skipStory:false,playMode:'story'})));
}
function complete(s:SeasonState):SeasonState {
  let state=s.storyState!;
  for(let n=0;n<80&&activePotatoScene(state);n++)state=advancePotatoStory(state,activePotatoScene(state)!.id);
  return {...s,storyState:state};
}
function survivors(previous:SeasonState,aliveCount:number):SeasonState {
  const npcIds=previous.players.filter(p=>!p.isHuman).slice(0,aliveCount-1).map(p=>p.id);
  return coldroomFarewells(previous,syncColdroom({...previous,players:previous.players.map(p=>({...p,isAlive:p.isHuman||npcIds.includes(p.id)}))}));
}
const initial=base(),first=survivors(complete(initial),7),middle=survivors(complete(first),4),final=survivors(complete(middle),2);
const win=syncColdroom({...survivors(complete(final),1),phase:'SEASON_END',day:5,championId:'human',endReason:'CHAMPION',ending:'NORMAL'});
const loss=syncColdroom({...complete(first),phase:'SEASON_END',endReason:'HUMAN_ELIMINATED',championId:null,players:first.players.map(p=>({...p,isAlive:p.isHuman?false:p.isAlive}))});
const cases=[['prologue',initial],['first_blood',first],['mid_pressure',middle],['final_eve',final],['victory',win],['eliminated',loss]] as const;
function dataFor(season:SeasonState):Record<string,string> {
  const snapshot:RunSnapshot={season,runtimeSnapshots:{},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:1};
  const slots=emptySaveSlots();for(const id of SAVE_SLOT_IDS)slots[id]=createSaveRecord(id,snapshot,'2026-12-10T00:00:00.000Z');
  const encoded=serializeSaveSlots(slots),restored=parseSaveSlots(encoded);
  if(restored.notice||SAVE_SLOT_IDS.some(id=>!restored.slots[id]))throw Error('Official checkpoint rejected: '+restored.notice);
  if(JSON.stringify(restored.slots.autosave!.snapshot.season.storyState)!==JSON.stringify(season.storyState))throw Error('Story queue changed on official save round-trip');
  const library=observeColdroom({nodes:[],roster:{},receipts:[]},season);
  const data:Record<string,string>={
    [SAVE_STORAGE_KEY]:encoded,
    [PREFERENCES_STORAGE_KEY]:JSON.stringify({version:1,state:{soundEnabled:false}}),
    [PRESENTATION_SETTINGS_KEY]:JSON.stringify({version:1,state:{bgmEnabled:false,sfxEnabled:false,bgmVolume:.38,sfxVolume:.8,reducedMotion:true}}),
    'black-box-protocol-quicklook-v31':JSON.stringify({version:1,state:{version:1,suppressGlobal:true,seen:[],suppressedRuns:[]}}),
    [COLDROOM_LIBRARY_KEY]:JSON.stringify(library),
  };
  const storage={getItem:(key:string)=>data[key]??null,setItem:(key:string,value:string)=>{data[key]=value;},removeItem:(key:string)=>{delete data[key];}};
  createProgressStore({storage}).getState().setPureUnlocked(true);
  return data;
}
const fixtures=cases.map(([id,season])=>{
  const finalOpponentId=season.players.find(p=>!p.isHuman&&p.isAlive)?.id;
  return {id,expectedScenes:season.storyState!.queue.map(cursor=>cursor.sceneId),stage:season.storyState!.potatoStage,aliveCount:season.players.filter(p=>p.isAlive).length,
    finalOpponentId,finalOpponentNumber:FOOD_NPC_PRESETS.find(p=>p.id===finalOpponentId)?.number,
    farewell:season.log.find(line=>line.includes('正在送往风味处理')),data:dataFor(season)};
});
const scripts=Object.fromEntries(POTATO_STORY_SCENES.map(scene=>[scene.id,{title:scene.title,lines:scene.lines.map(line=>line.text)}]));
if(new Set(fixtures.flatMap(f=>f.expectedScenes)).size!==10)throw Error('Narrative checkpoints do not cover all ten scenes');
writeFileSync(new URL('story-fixtures.json',root),JSON.stringify({version:'4.3.0',fixtures,scripts},null,2));
writeFileSync(new URL('story-fixture-evidence.json',root),JSON.stringify({version:'4.3.0',officialSaveRoundTrip:true,seed,cases:fixtures.map(({data,...rest})=>rest),scope:'Official season narrative checkpoints and real UI progression; not a natural full-season playthrough.'},null,2));
console.log('Prepared/read '+fixtures.length+' official narrative checkpoints covering ten authored scenes x four save slots.');
