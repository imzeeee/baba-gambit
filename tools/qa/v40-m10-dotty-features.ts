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
import {createDotty,sealDottyBeads,planDottyTower,guessDotty,buildDottyObservation,chooseDottyGuess,publicDottyBounds,validateDottyRuntime,type DottyState} from '../../src/minigames/dotty/engine';

/** These checkpoints are generated only by printed legal actions and official slot serializers. */
const root=new URL('../../artifacts/v4.0-qa/',import.meta.url);mkdirSync(root,{recursive:true});await ensureGameRuntime('dotty');
interface Fixture {id:'dotty';key:string;name:string;kind:'DEATH_MATCH';seed:number;focus:string;action:Record<string,unknown>;legalSetup:{seed:number;commands:unknown[];round:number};data:Record<string,string>}
const fixtures:Fixture[]=[];
function base(seed:number):SeasonState {let s=createConfiguredSeason(`qa40m10-feature-dotty-${seed}`,createSeasonConfig({mode:'compact_3d',difficulty:'pro',rngSeed:seed,modifierMode:'off',skipStory:true,playMode:'pure'}));s={...s,players:s.players.map(p=>({...p,pieces:Array.from({length:5},(_,i)=>({id:`dotty-feature:${seed}:${p.id}:${i}`,source:'TRADE'as const,glyphId:'NONE'as const,isFlipped:false,rotation:0 as const}))})),prologue:{version:1,stage:'complete',panel:7},presentation:{version:1,seenIds:[`${s.sessionId}:opening-comic`],queue:[],comic:readComicStory({version:1,introStep:7,signed:true})}};s=ensureCampaignPsychology(ensureM2(s));return {...s,phase:'DEATH_MATCH',duelId:1,deathGameId:'dotty',eliminationPair:['human',s.players.find(p=>!p.isHuman)!.id],m2:{...s.m2!,storyQueue:[]}};}
function save(season:SeasonState,state:DottyState){const data:Record<string,string>={
 [PREFERENCES_STORAGE_KEY]:JSON.stringify({version:1,state:{soundEnabled:false}}),[PRESENTATION_SETTINGS_KEY]:JSON.stringify({version:1,state:{bgmEnabled:false,sfxEnabled:false,bgmVolume:.38,sfxVolume:.8,reducedMotion:true}}),
 'black-box-protocol-quicklook-v31':JSON.stringify({version:1,state:{version:1,suppressGlobal:true,seen:[],suppressedRuns:[]}}),[ROUND_RECAP_SETTINGS_KEY]:JSON.stringify({version:1,state:{popupsEnabled:true}}),'qa-pre-m10-preserved':'previous-progress-sentinel'};
 const storage={getItem:(k:string)=>data[k]??null,setItem:(k:string,v:string)=>{data[k]=v;},removeItem:(k:string)=>{delete data[k];}};createProgressStore({storage}).getState().setPureUnlocked(true);createMetaStore({storage,saveId:'m10-dotty-feature'}).getState().unlockNextArchive('retained-pre-m10-archive');const preserved=Object.fromEntries([META_STORAGE_KEY,PREFERENCES_STORAGE_KEY,PRESENTATION_SETTINGS_KEY,'qa-pre-m10-preserved'].map(k=>[k,data[k]]));
 const runtime:PluginRuntimeSnapshot={pluginId:'dotty',matchId:state.matchId,state,rngStep:0,profileDelta:{},ui:{participantIds:state.players.map(p=>p.id),roundRecap:{version:1,last:null,dismissedIds:[]}}},snapshot:RunSnapshot={season,runtimeSnapshots:{[runtime.matchId]:runtime},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:1},store=createSaveStore({storage,now:()=>Date.UTC(2026,11,4)});
 for(const slot of SAVE_SLOT_IDS)if(!store.getState().save(slot,snapshot))throw Error(`${slot}: save rejected ${store.getState().notice}`);
 for(const slot of SAVE_SLOT_IDS)if(JSON.stringify(store.getState().load(slot)?.runtimeSnapshots[state.matchId]?.state)!==JSON.stringify(state))throw Error(`${slot}: strict official read changed legal checkpoint`);
 for(const[k,v]of Object.entries(preserved))if(data[k]!==v)throw Error(`${k}: previous storage changed`);return data;
}
function add(season:SeasonState,s:DottyState,focus:string,sum:number,source:'ROOM'|'TOWER',result:DottyState){if(!validateDottyRuntime(s)||!validateDottyRuntime(result))throw Error('Illegal command replay checkpoint.');fixtures.push({id:'dotty',key:`dotty-${s.rngSeed}-${focus}`,name:'多蒂游戏',kind:'DEATH_MATCH',seed:s.rngSeed,focus,action:{clicks:source==='TOWER'?['dt-tower',`dt-guess-${sum}`]:[`dt-guess-${sum}`],submit:'dt-submit',skipPeekBeforeAction:true,expected:{sum,source,round:s.round,hand:s.hand,ownBeads:s.beads.human,publicOwnBounds:publicDottyBounds(result.guesses,s.hand,'human'),benefit:result.loopholes?.uses.some(u=>u.humanId==='human'&&u.benefit)??false,wins:result.wins}},legalSetup:{seed:s.rngSeed,commands:s.commands,round:s.round},data:save(season,s)});}
for(let seed=0;seed<100&&fixtures.length<2;seed++){
 const season=base(seed),players=season.players.filter(p=>season.eliminationPair!.includes(p.id)),matchId=`${season.sessionId}-duel-1`;let s=sealDottyBeads(createDotty({players,contracts:[],day:1,matchId,rngSeed:seed,difficulty:'pro'}),'human',5);if(s.turn!=='human')continue;
 const before=planDottyTower(s,'human');s=guessDotty(before,'human',20,'TOWER');const tower=s;
 for(let step=0;step<19&&s.status==='PLAYING';step++){
  const id=s.turn,observation=buildDottyObservation(s,id),a=chooseDottyGuess(observation,createSeededRng(`${s.rngSeed}:${id==='human'?'dotty-help':'dotty-ai'}:${s.round}`)),n=guessDotty(s,id,a.sum,a.source);
  if(id==='human'&&n.status==='ROUND_RESULT'&&n.loopholes?.uses.some(u=>u.humanId==='human'&&u.benefit)){
   if(publicDottyBounds(tower.guesses,1,'human').low!==1||publicDottyBounds(tower.guesses,1,'human').high!==10)throw Error('Tower falsely narrowed true bead bounds.');
   add(season,before,'dotty-tower-public-source',20,'TOWER',tower);add(season,s,'dotty-tower-bluff-benefit',a.sum,a.source,n);break;
  }s=n;
 }
}
if(fixtures.length!==2)throw Error('No legal outside-tower→opponent miss→own exact hit checkpoint found.');
writeFileSync(new URL('feature-fixtures-dotty.json',root),JSON.stringify(fixtures));writeFileSync(new URL('feature-fixtures-dotty-summary.json',root),JSON.stringify(fixtures.map(({data:_,...f})=>f),null,2));console.log(JSON.stringify(fixtures.map(f=>({focus:f.focus,seed:f.seed,round:f.legalSetup.round,action:f.action})),null,2));
