import {fateFixture,SAVE_STORAGE_KEY} from './v51-m4-fixtures';
import {beatFixture} from './v51-m3-fixtures';
import {createSaveRecord,parseSaveSlots,serializeSaveSlots} from '../../src/v2/saves';
import {ROUND_RECAP_SETTINGS_KEY} from '../../src/v341/recapPreferences';
import {PRESENTATION_SETTINGS_KEY} from '../../src/store/usePreferencesStore';
import {settleFate} from '../../src/narrative/finale';
import {syncColdroom} from '../../src/story/campaign';
import {readMystery} from '../../src/narrative/coldroomMystery';
import {answerBeat,closeBeat} from '../../src/narrative/coldroomBeats';
import {mysterySocial} from '../../src/narrative/mysterySocial';
import {completeSeasonDuel} from '../../src/season/engine';

export {SAVE_STORAGE_KEY};
export function polishFixture(id:'table'|'boast'|'ledger'|'eve'|'A'|'D'):Record<string,string>{
  if(id==='eve'||id==='D')return fateFixture(id);
  if(id==='ledger')return beatFixture(id);
  const data:Record<string,string>=id==='A'?fateFixture('scale'):beatFixture(id==='boast'?'E11':'ledger');
  const {slots}=parseSaveSlots(data[SAVE_STORAGE_KEY]);
  const {snapshot,meta}=slots.autosave!;
  let s=snapshot.season;
  const rival=id==='boast'?'lin-mo':s.judas!.judasId!;
  if(id==='boast')s=closeBeat(answerBeat(s,'E11',0),'E11');
  if(id==='A'){
    s={...s,phase:'DEATH_MATCH',finalStage:'FINAL',duelId:s.duelId+1,eliminationPair:['human',rival],
      lastNight:{sealed:true},judas:{...s.judas!,accusedId:undefined},mystery:readMystery({keys:['KEY_PRICE']}),beats:undefined};
    const win=completeSeasonDuel(s,{winnerIds:['human'],loserId:rival,summaryLog:[],pieceRewards:{},
      playerStatsDelta:{bluffsAttempted:0,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:0}},s.duelId);
    s=syncColdroom(settleFate(s,win));
    if(!s.fate?.blindSlip)throw Error('Missing first-run slip');
  }else{
    // Same public daytime transfer as the classic lobby. The browser must play
    // the hand itself; there is no pre-seeded dialogue or simulated receipt.
    s=mysterySocial({...s,actionPoints:2,m2:{...s.m2!,currentRoomId:s.m2!.locations[rival]},
      mystery:{...s.mystery!,keys:['KEY_PRICE','KEY_OIL'],revisited:['egg_rule_poster','egg_torn_menu'],revised:true}},rival,'gift');
    if(!s.mystery?.giftedToday?.ids.includes(rival))throw Error('Daytime transfer failed');
    s={...s,phase:'DEATH_MATCH',duelId:s.duelId+1,deathGameId:'indianPoker',eliminationPair:['human',rival],
      deathCandidates:undefined,activeModifier:undefined};
    data['black-box-protocol-quicklook-v31']=JSON.stringify({version:1,state:{version:1,suppressGlobal:true,seen:[],suppressedRuns:[]}});
    data[ROUND_RECAP_SETTINGS_KEY]=JSON.stringify({version:1,state:{popupsEnabled:false}});
    data[PRESENTATION_SETTINGS_KEY]=JSON.stringify({version:1,state:{bgmEnabled:false,sfxEnabled:false,bgmVolume:.38,sfxVolume:.8,reducedMotion:true,aiSpeed:'1x'}});
  }
  slots.autosave=createSaveRecord('autosave',{...snapshot,season:s},meta.savedAt);
  const raw=serializeSaveSlots(slots);
  if(!parseSaveSlots(raw).slots.autosave)throw Error('Cannot restore scene '+id);
  return {...data,[SAVE_STORAGE_KEY]:raw};
}
