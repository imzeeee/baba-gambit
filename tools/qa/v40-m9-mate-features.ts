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
import {createSeededRng} from '../../src/utils/rng';
import {createRunningMate,buildMateObservation,chooseMateAction,applyMateAction,advanceMateRound,validateMateRuntime,type RunningMateState,type MateAction} from '../../src/minigames/runningMate/engine';

/** Number feature only. Other agents own their own fixture output files. */
const root=new URL('../../artifacts/v4.0-m9-qa/',import.meta.url);mkdirSync(root,{recursive:true});
await ensureGameRuntime('runningMate');
function base(seed:number):SeasonState {
 let s=createConfiguredSeason(`qa40m9-feature-runningMate-${seed}`,createSeasonConfig({mode:'compact_3d',difficulty:'pro',rngSeed:seed,modifierMode:'off',skipStory:true,playMode:'pure'}));
 s={...s,players:s.players.map(p=>({...p,pieces:Array.from({length:5},(_,i)=>({id:`number:${seed}:${p.id}:${i}`,source:'TRADE' as const,glyphId:'NONE' as const,isFlipped:false,rotation:0 as const}))})),prologue:{version:1,stage:'complete',panel:7},presentation:{version:1,seenIds:[`${s.sessionId}:opening-comic`],queue:[],comic:readComicStory({version:1,introStep:7,signed:true})}};
 s=ensureCampaignPsychology(ensureM2(s));return {...s,phase:'MAIN_MATCH',mainMatchId:`${s.sessionId}-main-1`,mainSchedule:['runningMate',...s.mainSchedule!.filter(g=>g!=='runningMate')].slice(0,3),m2:{...s.m2!,storyQueue:[]}};
}
function save(season:SeasonState,state:RunningMateState){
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
 const store=createSaveStore({storage,now:()=>Date.UTC(2026,11,4,0,0,0)}),snapshot:RunSnapshot={season,runtimeSnapshots:{[runtime.matchId]:runtime},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:1};
 for(const id of SAVE_SLOT_IDS)if(!store.getState().save(id,snapshot))throw Error(`number/${id}: ${store.getState().notice}`);
 for(const id of SAVE_SLOT_IDS){const restored=store.getState().load(id);if(JSON.stringify(restored?.runtimeSnapshots[runtime.matchId]?.state)!==JSON.stringify(state))throw Error(`number/${id}: official restore changed checkpoint`);}
 for(const[key,value]of Object.entries(preserved))if(data[key]!==value)throw Error(`Historical configuration changed: ${key}`);
 return data;
}


const fixtures:Record<string,unknown>[]=[];
for(let seed=0;seed<180&&fixtures.length<2;seed++){
 const season=base(seed);let s=createRunningMate({players:season.players,relationships:season.relationships,contracts:[],socialSignals:[],day:1,matchId:season.mainMatchId!,rngSeed:seed,difficulty:'pro'});
 for(let step=0;step<260&&s.status!=='FINISHED';step++){
  if(s.status==='ROUND_RESULT'){s=advanceMateRound(s);continue;}
  const id=s.turn,o=buildMateObservation(s,id),a=chooseMateAction(o,createSeededRng(`${seed}:mate-ai:${s.round}:${s.commands.length}`));
  if(id==='human'&&s.status==='BID'&&!fixtures.some(f=>f.focus==='zero-contract')){
   fixtures.push({id:'runningMate',key:`mate-${seed}-zero-contract`,name:'竞选搭档',kind:'MAIN_MATCH',seed,focus:'zero-contract',action:{controls:[{testId:'rm-bid-target',value:0}],submit:'rm-bid',skipPeekBeforeAction:true},legalSetup:{seed,commands:s.commands,round:s.round},data:save(season,s)});
  }
  if(id==='human'&&s.status==='PLAY'&&o.trick.some(p=>p.card.special==='DICTATOR')&&o.ownHand.some(c=>c.special==='ASSASSIN')&&!fixtures.some(f=>f.focus==='assassin-kill')){
   fixtures.push({id:'runningMate',key:`mate-${seed}-assassin-kill`,name:'竞选搭档',kind:'MAIN_MATCH',seed,focus:'assassin-kill',action:{clicks:['rm-card-ASSASSIN'],controls:[],submit:'rm-play',skipPeekBeforeAction:true},legalSetup:{seed,commands:s.commands,round:s.round},data:save(season,s)});
  }
  let action:MateAction=a;
  if(id==='human'&&s.status==='PLAY'&&o.ownHand.some(c=>c.special==='ASSASSIN')&&!o.trick.some(p=>p.card.special==='DICTATOR')){
   const legal=o.ownHand.filter(c=>c.special!=='ASSASSIN');
   for(const c of legal){try{applyMateAction(s,id,{kind:'PLAY',id,cardId:c.id});action={kind:'PLAY',id,cardId:c.id};break;}catch{}}
  }
  s=applyMateAction(s,id,action);
 }
}
if(fixtures.length!==2)throw Error('Could not find both legal mate features.');
for(const f of fixtures){const state=JSON.parse((f.data as Record<string,string>)['black-box-protocol-saves-v2']!).slots.autosave.snapshot.runtimeSnapshots;for(const r of Object.values(state) as {state:unknown}[])if(!validateMateRuntime(r.state))throw Error('Invalid saved mate feature');}
writeFileSync(new URL('feature-fixtures-mate.json',root),JSON.stringify(fixtures));
console.log(JSON.stringify(fixtures.map(({data:_,...f})=>f),null,2));
