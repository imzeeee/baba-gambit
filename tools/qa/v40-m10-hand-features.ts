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
import {createHandkerchief,handRole,advanceHandClock,submitHandTime,nextHandHalf,planHandTrap,validateHandRuntime,getHandPublicView,burnHandTiming,type HandState} from '../../src/minigames/handkerchief/engine';
const root=new URL('../../artifacts/v4.0-qa/',import.meta.url);mkdirSync(root,{recursive:true});
await ensureGameRuntime('handkerchief');
interface Fixture {id:'handkerchief';key:string;name:string;kind:'DEATH_MATCH';seed:number;focus:string;action:Record<string,unknown>;legalSetup:{seed:number;commands:unknown[];round:number};data:Record<string,string>}
const fixtures:Fixture[]=[];
function base(seed:number):SeasonState {let s=createConfiguredSeason(`qa40m10-feature-handkerchief-${seed}`,createSeasonConfig({mode:'compact_3d',difficulty:'pro',rngSeed:seed,modifierMode:'off',skipStory:true,playMode:'pure'}));s={...s,players:s.players.map(p=>({...p,pieces:Array.from({length:8},(_,i)=>({id:`hand-feature:${seed}:${p.id}:${i}`,source:'TRADE'as const,glyphId:'NONE'as const,isFlipped:false,rotation:0 as const}))})),prologue:{version:1,stage:'complete',panel:7},presentation:{version:1,seenIds:[`${s.sessionId}:opening-comic`],queue:[],comic:readComicStory({version:1,introStep:7,signed:true})}};s=ensureCampaignPsychology(ensureM2(s));return {...s,phase:'DEATH_MATCH',duelId:1,deathGameId:'handkerchief',eliminationPair:['human',s.players.find(p=>!p.isHuman)!.id],m2:{...s.m2!,storyQueue:[]}};}
function save(season:SeasonState,state:HandState){const data:Record<string,string>={
 [PREFERENCES_STORAGE_KEY]:JSON.stringify({version:1,state:{soundEnabled:false}}),[PRESENTATION_SETTINGS_KEY]:JSON.stringify({version:1,state:{bgmEnabled:false,sfxEnabled:false,bgmVolume:.38,sfxVolume:.8,reducedMotion:true}}),
 'black-box-protocol-quicklook-v31':JSON.stringify({version:1,state:{version:1,suppressGlobal:true,seen:[],suppressedRuns:[]}}),[ROUND_RECAP_SETTINGS_KEY]:JSON.stringify({version:1,state:{popupsEnabled:true}}),'qa-legacy-m9-preserved':'old-progress-sentinel'};
 const storage={getItem:(k:string)=>data[k]??null,setItem:(k:string,v:string)=>{data[k]=v;},removeItem:(k:string)=>{delete data[k];}};createProgressStore({storage}).getState().setPureUnlocked(true);createMetaStore({storage,saveId:'m10-hand-feature'}).getState().unlockNextArchive('m9-archive-retained');const preserved=Object.fromEntries([META_STORAGE_KEY,PREFERENCES_STORAGE_KEY,PRESENTATION_SETTINGS_KEY,'qa-legacy-m9-preserved'].map(k=>[k,data[k]]));
 const runtime:PluginRuntimeSnapshot={pluginId:'handkerchief',matchId:state.matchId,state,rngStep:0,profileDelta:{},ui:{participantIds:state.players.map(p=>p.id),roundRecap:{version:1,last:null,dismissedIds:[]}}},snapshot:RunSnapshot={season:{...season,players:season.players.map(p=>({...p,pieces:state.players.find(a=>a.id===p.id)?.pieces??p.pieces}))},runtimeSnapshots:{[runtime.matchId]:runtime},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:1},store=createSaveStore({storage,now:()=>Date.UTC(2026,11,4)});
 for(const slot of SAVE_SLOT_IDS)if(!store.getState().save(slot,snapshot))throw Error(`${slot}: save rejected ${store.getState().notice}`);
 for(const slot of SAVE_SLOT_IDS)if(JSON.stringify(store.getState().load(slot)?.runtimeSnapshots[state.matchId]?.state)!==JSON.stringify(state))throw Error(`${slot}: official read changed checkpoint`);
 for(const[k,v]of Object.entries(preserved))if(data[k]!==v)throw Error(`${k}: previous storage changed`);return data;
}
function add(season:SeasonState,s:HandState,focus:string,seconds:number,expected:Record<string,unknown>){const terminal=submitHandTime(s,'human',seconds);if(!validateHandRuntime(s)||!validateHandRuntime(terminal))throw Error('Illegal handkerchief trajectory.');fixtures.push({id:'handkerchief',key:`handkerchief-${s.rngSeed}-${focus}`,name:'丢手绢',kind:'DEATH_MATCH',seed:s.rngSeed,focus,action:{seconds,controls:[{testId:'hdk-mode-exact',kind:'button'},{testId:'hdk-time',kind:'input',value:seconds}],submit:'hdk-submit',skipPeekBeforeAction:true,expected},legalSetup:{seed:s.rngSeed,commands:s.commands,round:s.round},data:save(season,s)});}
// Input plans are fixed before observing sealed opponent timing. Candidate filters inspect
// public settled receipts only; no state field is patched to manufacture a checkpoint.
for(let seed=0;seed<500&&!fixtures.some(f=>f.focus==='leap61-trap');seed++){
 const season=base(seed),players=season.players.filter(p=>season.eliminationPair!.includes(p.id));let s=planHandTrap(createHandkerchief({players,contracts:[],day:1,matchId:`${season.sessionId}-duel-1`,rngSeed:seed,difficulty:'pro'}),'human'),firstD=true;
 for(let half=1;half<=8;half++){
  const role=handRole(s,'human'),atEnd=advanceHandClock(s,'human',60),publicView=getHandPublicView(atEnd);
  if(role==='D'&&publicView.leapRevealed){const trial=submitHandTime(atEnd,'human',61);if(trial.history.at(-1)!.checkTime===60&&trial.loopholes?.uses[0]?.fulfilled){let end=trial;while(end.status!=='FINISHED'){end=nextHandHalf(end,'human');if(handRole(end,'human')==='C'){end=advanceHandClock(end,'human',60);end=submitHandTime(end,'human',getHandPublicView(end).publicDeadline);}else end=submitHandTime(end,'human',60);}if(end.loopholes?.uses[0]?.benefit){add(season,atEnd,'leap61-trap',61,{dropTime:61,checkTime:60,deadline:61,checkerFails:true,loopholeFulfilled:true,finalWinnerId:end.winnerId});break;}}
  }
  if(role==='C')s=submitHandTime(atEnd,'human',publicView.publicDeadline);else {s=submitHandTime(s,'human',firstD?1:60);firstD=false;}
  if(s.status==='FINISHED')break;s=nextHandHalf(s,'human');
 }
}
for(let seed=0;seed<30&&!fixtures.some(f=>f.focus==='toxin240-limit');seed++){
 const season=base(seed),players=season.players.filter(p=>season.eliminationPair!.includes(p.id));let s=createHandkerchief({players,contracts:[],day:1,matchId:`${season.sessionId}-duel-1`,rngSeed:seed,difficulty:'pro'});
 for(let half=1;half<=8;half++){
  if(handRole(s,'human')==='C'&&s.toxins.human===180){const end=submitHandTime(s,'human',1);if(end.toxins.human===240){add(season,s,'toxin240-limit',1,{checkerFails:true,injection:240,toxinAfter:240,deadId:null,note:'Eight half-rounds provide four checker turns only. A subsequent300-second injection is a pure boundary test, not a legal ninth half.'});break;}}
  s=submitHandTime(s,'human',handRole(s,'human')==='C'?1:60);if(s.status==='FINISHED')break;s=nextHandHalf(s,'human');
 }
}
// A fully paid, legal timing-only checkpoint verifies refresh cannot resell the same clue.
{const seed=901,season=base(seed),players=season.players.filter(p=>season.eliminationPair!.includes(p.id));let s=createHandkerchief({players,contracts:[],day:1,matchId:`${season.sessionId}-duel-1`,rngSeed:seed,difficulty:'pro'});s=burnHandTiming(s,'human');add(season,s,'timing-paid-binary',30,{peekBinary:getHandPublicView(s).peek,burnCount:1,pieceCost:1});}
for(const focus of ['leap61-trap','toxin240-limit','timing-paid-binary'])if(!fixtures.some(f=>f.focus===focus))throw Error(`No legal ${focus} checkpoint found.`);
writeFileSync(new URL('feature-fixtures-hand.json',root),JSON.stringify(fixtures));writeFileSync(new URL('feature-hand-summary.json',root),JSON.stringify(fixtures.map(({data:_,...rest})=>rest),null,2));console.log(JSON.stringify(fixtures.map(f=>({focus:f.focus,seed:f.seed,round:f.legalSetup.round,action:f.action})),null,2));
