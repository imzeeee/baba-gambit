import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import '../../src/v40/bootstrap';
import {createConfiguredSeason} from '../../src/season/engine';
import {createSeasonConfig} from '../../src/v2/types';
import {startColdroom,syncColdroom} from '../../src/story/campaign';
import {activateBackground} from '../../src/v32/backgroundCampaign';
import {ensureM2} from '../../src/m2/engine';
import {ensureCampaignPsychology} from '../../src/v3/psychology/campaign';
import {INGREDIENT_BANTER} from '../../src/story/ingredientBanter';
import {COLDROOM_LIBRARY_KEY} from '../../src/story/library';
import {STICKER_STORAGE_KEY,emptyStickerBook} from '../../src/archive/stickerBook';
import {PREFERENCES_STORAGE_KEY,PRESENTATION_SETTINGS_KEY} from '../../src/store/usePreferencesStore';
import {createSaveRecord,emptySaveSlots,parseSaveSlots,SAVE_SLOT_IDS,SAVE_STORAGE_KEY,serializeSaveSlots,type RunSnapshot} from '../../src/v2/saves';
import type {SeasonState} from '../../src/types/season';
import {COLDROOM_ROOMS,COLDROOM_DOORWAYS,COLDROOM_OBSTACLES,COLDROOM_FLOOR,COLDROOM_PLAYER_RADIUS} from '../../src/coldroom/coldroomMap';
import {PIXEL_DOORS,PIXEL_TABLE,pixelNpcExclusionZones,getPixelRoom} from '../../src/coldroom/pixelRooms';
import {COLDROOM_SECRETS} from '../../src/coldroom/coldroomSecrets';
import {SECRET_STORAGE_KEY} from '../../src/coldroom/secretStore';

/** Constructed legal checkpoints, exclusively for a fresh headless browser profile. */
const root=new URL('../../artifacts/v4.7-pixel-qa/',import.meta.url);mkdirSync(root,{recursive:true});
const date='2026-12-14T00:00:00.000Z';
function season(seed:number,id:string,stage:0|1|2=0,ap=4):SeasonState{
 let s=startColdroom(createConfiguredSeason(`qa47-${id}-${seed}`,createSeasonConfig({mode:'grand_5d',difficulty:'rookie',rngSeed:seed,modifierMode:'off',skipStory:true,playMode:'story'})));
 s=activateBackground(s,'forensic_auditor');
 if(stage){
  let kept=0;const count=stage===1?4:2;
  s={...s,players:s.players.map(p=>({...p,isAlive:p.isHuman||++kept<count})),day:stage===1?4:5};
 }
 s=ensureM2(ensureCampaignPsychology(syncColdroom(s)));
 return {...s,actionPoints:ap,ingredientBanter:{seenIds:[],lastTriggeredRound:null},
  storyState:{...s.storyState!,queue:[],seenPrologue:true,seenFirstBlood:stage>0,seenMidPressure:stage>0,seenFinalEve:stage===2},
  ...(s.presentation?{presentation:{...s.presentation,queue:[]}}:{}),...(s.mainline?{mainline:{...s.mainline,queue:[]}}:{})};
}
function bank(id:string,stage:0|1|2=0,ap=4){
 const slots=emptySaveSlots();
 for(const[index,slot]of SAVE_SLOT_IDS.entries()){
  const snapshot:RunSnapshot={season:season(470047+index,`${id}-${slot}`,slot==='autosave'?stage:0,slot==='autosave'?ap:4),runtimeSnapshots:{},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:index+1};
  slots[slot]=createSaveRecord(slot,snapshot,date);
 }
 const result=serializeSaveSlots(slots),parsed=parseSaveSlots(result);
 if(parsed.notice||SAVE_SLOT_IDS.some(slot=>!parsed.slots[slot]))throw Error('Official four-slot round-trip failed '+parsed.notice);
 return result;
}
const library={nodes:['prologue'],roster:{},receipts:[],unlockedBanterIds:[],unlockedEndingIds:[]};
function fixture(id:string,stage:0|1|2=0,ap=4){
 const save=bank(id,stage,ap),s=JSON.parse(save).slots.autosave.snapshot.season as SeasonState;
 return {data:{[SAVE_STORAGE_KEY]:save,[COLDROOM_LIBRARY_KEY]:JSON.stringify(library),[STICKER_STORAGE_KEY]:JSON.stringify(emptyStickerBook()),
  [PREFERENCES_STORAGE_KEY]:JSON.stringify({version:1,state:{soundEnabled:false}}),
  [PRESENTATION_SETTINGS_KEY]:JSON.stringify({version:1,state:{bgmEnabled:false,sfxEnabled:false,bgmVolume:.38,sfxVolume:.8,reducedMotion:true,aiSpeed:'1x'}}),
  'black-box-protocol-quicklook-v31':JSON.stringify({version:1,state:{version:1,suppressGlobal:true,seen:[],suppressedRuns:[]}})},
  expected:{stage,ap,seed:s.rngSeed,aliveIds:s.players.filter(p=>p.isAlive).map(p=>p.id),eligibleBanter:INGREDIENT_BANTER.filter(item=>item.participants.every(id=>s.players.some(p=>p.id===id&&p.isAlive))).map(item=>item.id)}};
}
const fixtures={fresh:fixture('fresh'),zeroAp:fixture('zero-ap',0,0),stage1:fixture('stage1',1),stage2:fixture('stage2',2)};
const version=JSON.parse(readFileSync(new URL('../../package.json',import.meta.url),'utf8')).version;
writeFileSync(new URL('fixtures.json',root),JSON.stringify({version,milestone:'v4.7.0',
 scope:'Official serialized four-slot scene checkpoints; not a natural season or sixty-game completion. Browser tests use native CDP input and never call business stores.',
  keys:{save:SAVE_STORAGE_KEY,library:COLDROOM_LIBRARY_KEY,stickers:STICKER_STORAGE_KEY,secrets:SECRET_STORAGE_KEY},
  pixel:{doors:PIXEL_DOORS,table:PIXEL_TABLE,rooms:Object.fromEntries(COLDROOM_ROOMS.map(r=>[r.id,{bounds:getPixelRoom(r.id).walkbounds,zones:pixelNpcExclusionZones(r.id)}]))},
  world:{rooms:COLDROOM_ROOMS,doors:COLDROOM_DOORWAYS,obstacles:COLDROOM_OBSTACLES,floor:COLDROOM_FLOOR,radius:COLDROOM_PLAYER_RADIUS},
  secrets:COLDROOM_SECRETS.map(({id,roomId,title,minStage})=>({id,roomId,title,minStage})),fixtures},null,2));
console.log(JSON.stringify({version,fixtures:Object.keys(fixtures),officialSlots:SAVE_SLOT_IDS.length}));
