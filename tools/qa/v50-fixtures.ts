import '../../src/v40/bootstrap';
import {createConfiguredSeason} from '../../src/season/engine';
import {createSeasonConfig} from '../../src/v2/types';
import {ensureM2} from '../../src/m2/engine';
import {ensureCampaignPsychology} from '../../src/v3/psychology/campaign';
import {activateBackground} from '../../src/v32/backgroundCampaign';
import {startColdroom,syncColdroom} from '../../src/story/campaign';
import {COLDROOM_LIBRARY_KEY,readColdroomLibrary} from '../../src/story/library';
import {PREFERENCES_STORAGE_KEY,PRESENTATION_SETTINGS_KEY} from '../../src/store/usePreferencesStore';
import {EXPLORE_PREFERENCE_KEY} from '../../src/coldroom/preferences';
import {createSaveRecord,emptySaveSlots,parseSaveSlots,SAVE_SLOT_IDS,SAVE_STORAGE_KEY,serializeSaveSlots,type RunSnapshot} from '../../src/v2/saves';

export {SAVE_STORAGE_KEY};

// Fixtures only enter the disposable Chromium profile. Check each checkpoint
// through the game's save decoder before trying the real Continue route.
function saveBank(firstBlood:boolean) {
  const slots=emptySaveSlots();
  for (const [index,slot] of SAVE_SLOT_IDS.entries()) {
    const config=createSeasonConfig({mode:'grand_5d',difficulty:'rookie',rngSeed:50050+index,modifierMode:'off',skipStory:false,playMode:'story'});
    let season=activateBackground(startColdroom(createConfiguredSeason(`qa-b1-${slot}`,config)),'forensic_auditor');
    season={...season,storyState:{...season.storyState!,queue:[]}};
    if(firstBlood&&slot==='autosave') {
      const firstOut=season.players.find(p=>!p.isHuman)!;
      season={...season,day:2,players:season.players.map(p=>p.id===firstOut.id?{...p,isAlive:false}:p)};
    }
    season=ensureM2(ensureCampaignPsychology(syncColdroom(season)));
    const snapshot:RunSnapshot={season,runtimeSnapshots:{},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:index+1};
    slots[slot]=createSaveRecord(slot,snapshot,'2026-12-18T00:00:00.000Z');
  }
  const raw=serializeSaveSlots(slots),decoded=parseSaveSlots(raw);
  if(decoded.notice||SAVE_SLOT_IDS.some(slot=>!decoded.slots[slot]))throw Error('Invalid B1 fixture '+decoded.notice);
  return raw;
}
const regular=saveBank(false),intermission=saveBank(true);
export function b1Fixture(id:'empty'|'season'|'classic'|'intermission'|'cleared'|'motion') {
  const nodes=id==='cleared'?['prologue','first_blood','mid_pressure','final_eve','victory','eliminated']:['prologue'];
  const data:Record<string,string>={
    [PREFERENCES_STORAGE_KEY]:JSON.stringify({version:1,state:{soundEnabled:false}}),
    [PRESENTATION_SETTINGS_KEY]:JSON.stringify({version:1,state:{bgmEnabled:false,sfxEnabled:false,bgmVolume:.38,sfxVolume:.8,reducedMotion:id!=='motion',aiSpeed:'fast'}}),
    [EXPLORE_PREFERENCE_KEY]:id==='classic'?'classic':'roam',
  };
  if(id!=='empty') {
    data[SAVE_STORAGE_KEY]=id==='intermission'?intermission:regular;
    data[COLDROOM_LIBRARY_KEY]=JSON.stringify(readColdroomLibrary({nodes}));
  }
  return data;
}
