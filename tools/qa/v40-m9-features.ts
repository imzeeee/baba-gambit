import {mkdirSync,writeFileSync} from 'node:fs';
import '../../src/v40/bootstrap';
import {ensureGameRuntime} from '../../src/v40/registry';
import {createConfiguredSeason} from '../../src/season/engine';
import {createSeasonConfig} from '../../src/v2/types';
import {createSaveStore} from '../../src/store/useSaveStore';
import {createProgressStore} from '../../src/store/useProgressStore';
import {createMetaStore,META_STORAGE_KEY} from '../../src/store/useMetaStore';
import {SAVE_SLOT_IDS,type RunSnapshot} from '../../src/v2/saves';
import {PREFERENCES_STORAGE_KEY,PRESENTATION_SETTINGS_KEY} from '../../src/store/usePreferencesStore';
import {ROUND_RECAP_SETTINGS_KEY} from '../../src/v341/recapPreferences';
import {ensureM2} from '../../src/m2/engine';
import {ensureCampaignPsychology} from '../../src/v3/psychology/campaign';
import {readComicStory} from '../../src/v3/presentation/comicState';
import type {SeasonState} from '../../src/types/season';
import type {PluginRuntimeSnapshot} from '../../src/v2/pluginTypes';
import {createSecretNumber,planNumberEquations,burnNumberTrait,pairSecretNumbers,advanceNumberRound,buildNumberObservation,numberCandidateDomains,submitNumberAnswer,validateNumberRuntime,type SecretNumberState} from '../../src/minigames/secretNumber/engine';

/** Number feature only. Other agents own their own fixture output files. */
const root=new URL('../../artifacts/v4.0-m9-qa/',import.meta.url);mkdirSync(root,{recursive:true});
await ensureGameRuntime('secretNumber');
function base(seed:number):SeasonState {
 let s=createConfiguredSeason(`qa40m9-feature-secretNumber-${seed}`,createSeasonConfig({mode:'compact_3d',difficulty:'pro',rngSeed:seed,modifierMode:'off',skipStory:true,playMode:'pure'}));
 s={...s,players:s.players.map(p=>({...p,pieces:Array.from({length:5},(_,i)=>({id:`number:${seed}:${p.id}:${i}`,source:'TRADE' as const,glyphId:'NONE' as const,isFlipped:false,rotation:0 as const}))})),prologue:{version:1,stage:'complete',panel:7},presentation:{version:1,seenIds:[`${s.sessionId}:opening-comic`],queue:[],comic:readComicStory({version:1,introStep:7,signed:true})}};
 s=ensureCampaignPsychology(ensureM2(s));return {...s,phase:'MAIN_MATCH',mainMatchId:`${s.sessionId}-main-1`,mainSchedule:['secretNumber',...s.mainSchedule!.filter(g=>g!=='secretNumber')].slice(0,3),m2:{...s.m2!,storyQueue:[]}};
}
function save(season:SeasonState,state:SecretNumberState){
 const data:Record<string,string>={
  [PREFERENCES_STORAGE_KEY]:JSON.stringify({version:1,state:{soundEnabled:false}}),
  [PRESENTATION_SETTINGS_KEY]:JSON.stringify({version:1,state:{bgmEnabled:false,sfxEnabled:false,bgmVolume:.38,sfxVolume:.8,reducedMotion:true}}),
  'black-box-protocol-quicklook-v31':JSON.stringify({version:1,state:{version:1,suppressGlobal:true,seen:[],suppressedRuns:[]}}),
  [ROUND_RECAP_SETTINGS_KEY]:JSON.stringify({version:1,state:{popupsEnabled:true}}),
  'qa-legacy-m8-preserved':'old-progress-sentinel',
 };
 const storage={getItem:(k:string)=>data[k]??null,setItem:(k:string,v:string)=>{data[k]=v;},removeItem:(k:string)=>{delete data[k];}};
 createProgressStore({storage}).getState().setPureUnlocked(true);createMetaStore({storage,saveId:'m9-number-feature'}).getState().unlockNextArchive('m8-archive-retained');
 const preserved=Object.fromEntries([META_STORAGE_KEY,PREFERENCES_STORAGE_KEY,PRESENTATION_SETTINGS_KEY,'qa-legacy-m8-preserved'].map(key=>[key,data[key]]));
 const runtime:PluginRuntimeSnapshot={pluginId:state.gameId,matchId:state.matchId,state,rngStep:0,profileDelta:{},ui:{participantIds:state.players.map(p=>p.id),roundRecap:{version:1,last:null,dismissedIds:[]}}};
 const store=createSaveStore({storage,now:()=>Date.UTC(2026,11,4,0,0,0)}),snapshot:RunSnapshot={season:{...season,players:season.players.map(p=>({...p,pieces:state.players.find(a=>a.id===p.id)!.pieces}))},runtimeSnapshots:{[runtime.matchId]:runtime},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:1};
 for(const id of SAVE_SLOT_IDS)if(!store.getState().save(id,snapshot))throw Error(`number/${id}: ${store.getState().notice}`);
 for(const id of SAVE_SLOT_IDS){const restored=store.getState().load(id);if(JSON.stringify(restored?.runtimeSnapshots[runtime.matchId]?.state)!==JSON.stringify(state))throw Error(`number/${id}: official restore changed checkpoint`);}
 for(const[key,value]of Object.entries(preserved))if(data[key]!==value)throw Error(`Historical configuration changed: ${key}`);
 return data;
}

let fixture:Record<string,unknown>|undefined;
for(let seed=0;seed<100&&!fixture;seed++){
 const season=base(seed);let s=planNumberEquations(createSecretNumber({players:season.players,relationships:season.relationships,contracts:[],socialSignals:[],day:1,matchId:season.mainMatchId!,rngSeed:seed,difficulty:'pro'}),'human');const targetId=s.players.find(p=>!p.isHuman)!.id;
 // Publicly legal fixed pairing plan; no true number is consulted while choosing
 // operators, target, burn use, or final submitted values.
 for(const[i,op]of (['ADD','DIVIDE','ADD','DIVIDE','MULTIPLY','ZERO'] as const).entries()){
  if(i<2)s=burnNumberTrait(s,'human');
  s=pairSecretNumbers(s,'human',targetId,op);s=advanceNumberRound(s);
 }
 const observation=buildNumberObservation(s,'human'),domains=numberCandidateDomains(observation,false);
 if(domains.human!.length!==1||domains[targetId]!.length!==1)continue;
 const answer={self:domains.human![0]!,others:{[targetId]:domains[targetId]![0]!}},terminal=submitNumberAnswer(s,'human',answer);
 if(!validateNumberRuntime(s)||!validateNumberRuntime(terminal))throw Error('Secret number feature did not replay legally.');
 if(!terminal.loopholes?.uses.some(u=>u.benefit))continue;
 fixture={id:'secretNumber',key:`secretNumber-${seed}-equation-double`,name:'秘密数字',kind:'MAIN_MATCH',seed,focus:'equation-double',
  action:{answer,targetId,controls:[{testId:'sn-answer-self',value:answer.self,kind:'input'},{testId:'sn-answer-target-0',value:targetId,kind:'select'},{testId:'sn-answer-other-0',value:answer.others[targetId],kind:'input'}],submit:'sn-answer-submit',skipPeekBeforeAction:true,expected:{ownCandidateCount:1,targetCandidateCount:1,ownHit:true,targetHit:true,loopholeBenefit:true,arithmetic:['ADD','DIVIDE']}},
  legalSetup:{seed,commands:s.commands,round:s.round},data:save(season,s)};
}
if(!fixture)throw Error('No legal equation double-hit feature found.');
writeFileSync(new URL('feature-fixtures-number.json',root),JSON.stringify([fixture]));
writeFileSync(new URL('feature-number-summary.json',root),JSON.stringify({...fixture,data:undefined},null,2));
console.log(JSON.stringify({...fixture,data:undefined},null,2));
