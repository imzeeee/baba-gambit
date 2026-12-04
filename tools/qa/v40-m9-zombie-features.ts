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
import {createSeededRng} from '../../src/utils/rng';
import type {SeasonState} from '../../src/types/season';
import type {PluginRuntimeSnapshot} from '../../src/v2/pluginTypes';
import {createZombieHunt,openZombieLock,sealZombieAction,advanceZombieRound,buildZombieObservation,chooseZombieAction,validZombieAction,validateZombieRuntime,type ZombieState,type ZombieAction} from '../../src/minigames/zombieHunt/engine';

/** Legal engine commands only; the generator never replaces coins, support or track state. */
const root=new URL('../../artifacts/v4.0-m9-qa/',import.meta.url);mkdirSync(root,{recursive:true});
interface FeatureFixture {id:string;key:string;name:string;kind:'MAIN_MATCH';seed:number;focus:string;action:Record<string,unknown>;legalSetup:{seed:number;commands:unknown[];round:number};data:Record<string,string>}
const fixtures:FeatureFixture[]=[];
await ensureGameRuntime('zombieHunt');
function base(seed:number,gameId='zombieHunt'):SeasonState {
 let s=createConfiguredSeason(`qa40m9-feature-${gameId}-${seed}`,createSeasonConfig({mode:'compact_3d',difficulty:'pro',rngSeed:seed,modifierMode:'off',skipStory:true,playMode:'pure'}));
 s={...s,players:s.players.map(p=>({...p,pieces:Array.from({length:5},(_,i)=>({id:`zombie:${seed}:${p.id}:${i}`,source:'TRADE' as const,glyphId:'NONE' as const,isFlipped:false,rotation:0 as const}))})),prologue:{version:1,stage:'complete',panel:7},presentation:{version:1,seenIds:[`${s.sessionId}:opening-comic`],queue:[],comic:readComicStory({version:1,introStep:7,signed:true})}};
 s=ensureCampaignPsychology(ensureM2(s));return {...s,phase:'MAIN_MATCH',mainMatchId:`${s.sessionId}-main-1`,mainSchedule:[gameId,...s.mainSchedule!.filter(g=>g!==gameId)].slice(0,3),m2:{...s.m2!,storyQueue:[]}};
}
function save(season:SeasonState,state:ZombieState){
 const data:Record<string,string>={
  [PREFERENCES_STORAGE_KEY]:JSON.stringify({version:1,state:{soundEnabled:false}}),
  [PRESENTATION_SETTINGS_KEY]:JSON.stringify({version:1,state:{bgmEnabled:false,sfxEnabled:false,bgmVolume:.38,sfxVolume:.8,reducedMotion:true}}),
  'black-box-protocol-quicklook-v31':JSON.stringify({version:1,state:{version:1,suppressGlobal:true,seen:[],suppressedRuns:[]}}),
  [ROUND_RECAP_SETTINGS_KEY]:JSON.stringify({version:1,state:{popupsEnabled:true}}),
  'qa-legacy-m8-preserved':'old-progress-sentinel',
 };
 const storage={getItem:(k:string)=>data[k]??null,setItem:(k:string,v:string)=>{data[k]=v;},removeItem:(k:string)=>{delete data[k];}};
 createProgressStore({storage}).getState().setPureUnlocked(true);createMetaStore({storage,saveId:'m9-feature'}).getState().unlockNextArchive('m8-archive-retained');
 const preserved=Object.fromEntries([META_STORAGE_KEY,PREFERENCES_STORAGE_KEY,PRESENTATION_SETTINGS_KEY,'qa-legacy-m8-preserved'].map(key=>[key,data[key]]));
 const runtime:PluginRuntimeSnapshot={pluginId:state.gameId,matchId:state.matchId,state,rngStep:0,profileDelta:{},ui:{participantIds:state.players.map(p=>p.id),roundRecap:{version:1,last:null,dismissedIds:[]}}};
 const store=createSaveStore({storage,now:()=>Date.UTC(2026,11,3,0,0,0)}),snapshot:RunSnapshot={season,runtimeSnapshots:{[runtime.matchId]:runtime},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:1};
 for(const id of SAVE_SLOT_IDS)if(!store.getState().save(id,snapshot))throw Error(`zombie/${id}: ${store.getState().notice}`);
 for(const id of SAVE_SLOT_IDS){const restored=store.getState().load(id);if(JSON.stringify(restored?.runtimeSnapshots[runtime.matchId]?.state)!==JSON.stringify(state))throw Error(`zombie/${id}: official restore changed checkpoint`);}
 for(const[key,value]of Object.entries(preserved))if(data[key]!==value)throw Error(`Historical configuration changed: ${key}`);
 return data;
}

function record(season:SeasonState,s:ZombieState,focus:string,action:ZombieAction,result:ZombieState){
 if(!validateZombieRuntime(s)||!validateZombieRuntime(result))throw Error('Zombie feature checkpoint did not replay.');
 const d=result.history.at(-1)!.duels.find(d=>d.pair.includes(s.humanId))!;
 const button=action.kind==='SUIT'?`zh-suit-${action.suit}`:action.kind==='SHOTGUN'?'zh-shotgun':action.kind==='VACCINE'?'zh-vaccine':'zh-zombie';
 fixtures.push({id:'zombieHunt',key:`zombieHunt-${s.rngSeed}-${focus}`,name:'僵尸狩猎',kind:'MAIN_MATCH',seed:s.rngSeed,focus,
  action:{clicks:[button],controls:[],submit:'zh-submit',expected:{reason:d.reason,infectedIds:d.infectedIds,curedIds:d.curedIds,killedIds:d.killedIds},skipPeekBeforeAction:true},
  legalSetup:{seed:s.rngSeed,commands:s.commands,round:s.round},data:save(season,s)});
}
// Search only legal initial deals and completed referee receipts. The browser
// receives a reachable pre-action checkpoint, never a patched role or a hand.
const required=['zombie-infection','zombie-shotgun','zombie-vaccine'];
for(let seed=0;seed<120&&required.some(f=>!fixtures.some(v=>v.focus===f));seed++){
 const season=base(seed);let s=createZombieHunt({players:season.players,relationships:season.relationships,contracts:[],socialSignals:[],day:1,matchId:season.mainMatchId!,rngSeed:seed,difficulty:'pro'});
 for(let step=0;step<140&&s.status!=='FINISHED';step++){
  if(s.status==='PREPARE'){s=openZombieLock(s);continue;}
  if(s.status==='ROUND_RESULT'){s=advanceZombieRound(s);continue;}
  const observation=buildZombieObservation(s,s.turn),defaultAction=chooseZombieAction(observation,createSeededRng(`${seed}:zombie-ai:${s.round}:${s.turn}`));
  if(s.turn===s.humanId){
   const choices:ZombieAction[]=[{kind:'SUIT',suit:'SPADE'},{kind:'SUIT',suit:'HEART'},{kind:'SUIT',suit:'CLUB'},{kind:'SUIT',suit:'DIAMOND'},{kind:'ZOMBIE'},{kind:'SHOTGUN'},{kind:'VACCINE'}];
   for(const action of choices.filter(a=>validZombieAction(a,observation.own))){const n=sealZombieAction(s,s.humanId,action),d=n.history.at(-1)!.duels.find(d=>d.pair.includes(s.humanId))!;
    if(!fixtures.some(f=>f.focus==='zombie-infection')&&d.infectedIds.includes(s.humanId))record(season,s,'zombie-infection',action,n);
    if(!fixtures.some(f=>f.focus==='zombie-shotgun')&&action.kind==='SHOTGUN'&&d.killedIds.includes(observation.targetId!))record(season,s,'zombie-shotgun',action,n);
    if(!fixtures.some(f=>f.focus==='zombie-vaccine')&&action.kind==='VACCINE'&&d.curedIds.includes(observation.targetId!))record(season,s,'zombie-vaccine',action,n);
   }
  }
  s=sealZombieAction(s,s.turn,defaultAction);
 }
}
for(const focus of required)if(!fixtures.some(f=>f.focus===focus))throw Error(`Could not reach ${focus}`);
writeFileSync(new URL('feature-fixtures-zombie.json',root),JSON.stringify(fixtures));
writeFileSync(new URL('feature-fixtures-zombie-summary.json',root),JSON.stringify(fixtures.map(({id,seed,focus,action,legalSetup})=>({id,seed,focus,action,legalSetup})),null,2));
console.log(JSON.stringify(fixtures.map(f=>({id:f.id,seed:f.seed,focus:f.focus,round:f.legalSetup.round,commands:f.legalSetup.commands.length,action:f.action})),null,2));
