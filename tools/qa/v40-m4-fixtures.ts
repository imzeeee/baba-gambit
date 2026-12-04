import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import '../../src/v40/bootstrap';
import {GAME_CATALOGUE} from '../../src/v40/catalog';
import {ensureGameRuntime} from '../../src/v40/registry';
import {createConfiguredSeason} from '../../src/season/engine';
import {createSeasonConfig} from '../../src/v2/types';
import {createSaveStore} from '../../src/store/useSaveStore';
import {createProgressStore} from '../../src/store/useProgressStore';
import {SAVE_SLOT_IDS,type RunSnapshot} from '../../src/v2/saves';
import {PREFERENCES_STORAGE_KEY,PRESENTATION_SETTINGS_KEY} from '../../src/store/usePreferencesStore';
import {ROUND_RECAP_SETTINGS_KEY} from '../../src/v341/recapPreferences';
import {ensureM2} from '../../src/m2/engine';
import {ensureCampaignPsychology} from '../../src/v3/psychology/campaign';
import {readComicStory} from '../../src/v3/presentation/comicState';
import type {SeasonState} from '../../src/types/season';
import type {PluginRuntimeSnapshot} from '../../src/v2/pluginTypes';
import {createSeededRng} from '../../src/utils/rng';
import {currentFarmRoom,type FarmState} from '../../src/minigames/farmBattle/engine';
import {openEdenVoting,shoutEden,type EdenState} from '../../src/minigames/eden/engine';
import {buildAmbidexObservation,chooseAmbidexChoice,lockAmbidexChoice,resolveAmbidexRound,advanceAmbidexRound,type AmbidexState} from '../../src/minigames/ambidex/engine';

/** Official save/load fixtures, in an isolated in-memory store. No player slots are touched. */
const root=new URL('../../artifacts/v4.0-m4-qa/',import.meta.url);mkdirSync(root,{recursive:true});
const modules=await Promise.all(GAME_CATALOGUE.map(async d=>({descriptor:d,module:await ensureGameRuntime(d.id)})));
if(modules.length!==36||modules.filter(m=>m.descriptor.kind==='main').length!==19||modules.filter(m=>m.descriptor.kind==='knockout').length!==17)throw Error('Expected36 playable games, split19/17.');
interface Fixture {id:string;key:string;name:string;kind:'MAIN_MATCH'|'DEATH_MATCH';seed:number;focus?:string;policy?:'ally'|'betray';data:Record<string,string>}
const fixtures:Fixture[]=[];
function base(gameId:string,seed:number):SeasonState {
 let s=createConfiguredSeason(`qa40m4-${gameId}-${seed}`,createSeasonConfig({mode:'compact_3d',difficulty:'pro',rngSeed:seed,modifierMode:'off',skipStory:true,playMode:'pure'}));
 s={...s,players:s.players.map(p=>({...p,pieces:Array.from({length:5},(_,i)=>({id:`${gameId}:${seed}:${p.id}:${i}`,source:'TRADE' as const,glyphId:'NONE' as const,isFlipped:false,rotation:0 as const}))})),
  prologue:{version:1,stage:'complete',panel:7},presentation:{version:1,seenIds:[`${s.sessionId}:opening-comic`],queue:[],comic:readComicStory({version:1,introStep:7,signed:true})}};
 s=ensureCampaignPsychology(ensureM2(s));return {...s,m2:{...s.m2!,storyQueue:[]}};
}
function save(season:SeasonState,runtime:PluginRuntimeSnapshot){
 const data:Record<string,string>={
  [PREFERENCES_STORAGE_KEY]:JSON.stringify({version:1,state:{soundEnabled:false}}),
  [PRESENTATION_SETTINGS_KEY]:JSON.stringify({version:1,state:{bgmEnabled:false,sfxEnabled:false,bgmVolume:.38,sfxVolume:.8,reducedMotion:true}}),
  'black-box-protocol-quicklook-v31':JSON.stringify({version:1,state:{version:1,suppressGlobal:true,seen:[],suppressedRuns:[]}}),
  [ROUND_RECAP_SETTINGS_KEY]:JSON.stringify({version:1,state:{popupsEnabled:true}}),
 };
 const storage={getItem:(k:string)=>data[k]??null,setItem:(k:string,v:string)=>{data[k]=v;},removeItem:(k:string)=>{delete data[k];}};
 createProgressStore({storage}).getState().setPureUnlocked(true);const store=createSaveStore({storage,now:()=>Date.UTC(2026,11,3,0,0,0)});
 const snapshot:RunSnapshot={season,runtimeSnapshots:{[runtime.matchId]:runtime},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:1};
 for(const id of SAVE_SLOT_IDS)if(!store.getState().save(id,snapshot))throw Error(`${runtime.pluginId}/${id}: ${store.getState().notice}`);
 for(const id of SAVE_SLOT_IDS){const restored=store.getState().load(id);if(!restored||!restored.runtimeSnapshots[runtime.matchId])throw Error(`${runtime.pluginId}/${id}: official read-back rejected`);if(JSON.stringify(restored.runtimeSnapshots[runtime.matchId]!.state)!==JSON.stringify(runtime.state))throw Error(`${runtime.pluginId}/${id}: restore changed initial deal`);}
 return data;
}
function draft(id:string,seed:number){
 const loaded=modules.find(m=>m.descriptor.id===id)!,plugin=loaded.module.plugin,main=plugin.kind==='MAIN_MATCH';let season=base(id,seed);
 season={...season,phase:main?'MAIN_MATCH':'DEATH_MATCH',mainMatchId:`${season.sessionId}-main-1`,...(main?{mainSchedule:[id,...season.mainSchedule!.filter(g=>g!==id)].slice(0,3)}:{duelId:1,deathGameId:id,eliminationPair:['human',season.players.find(p=>!p.isHuman)!.id] as [string,string]})};
 const players=main?season.players:season.players.filter(p=>season.eliminationPair!.includes(p.id)),matchId=main?season.mainMatchId:`${season.sessionId}-duel-1`;
 const state=plugin.createInitialState({players,relationships:season.relationships,contracts:[],socialSignals:[],day:1,matchId,difficulty:'pro',rngSeed:seed,m2Enabled:true} as never);
 return {season,state,plugin,players,matchId};
}
function add(id:string,seed:number,focus?:string,prepared?:ReturnType<typeof draft>){
 const {season,state,plugin,players,matchId}=prepared??draft(id,seed),runtime:PluginRuntimeSnapshot={pluginId:id,matchId,state,rngStep:0,profileDelta:{},ui:{participantIds:players.map(p=>p.id),roundRecap:{version:1,last:null,dismissedIds:[]}}};
 fixtures.push({id,key:`${id}-${seed}${focus?`-${focus}`:''}`,name:plugin.name,kind:plugin.kind,seed,...(focus?{focus}:{}),policy:'ally',data:save(season,runtime)});
}
let farmSeed=-1,edenSeed=-1;
for(let seed=44001;seed<44501&&farmSeed<0;seed++){const s=draft('farmBattle',seed).state as FarmState;if(currentFarmRoom(s).members.filter(id=>id!=='human').every(id=>s.sealed[id]==='FOX'))farmSeed=seed;}
for(let seed=44001;seed<44501&&edenSeed<0;seed++){const s=draft('eden',seed).state as EdenState,n=openEdenVoting(shoutEden(s,'human','PROBE_BLOC'));if(n.activeIds.filter(id=>id!=='human').every(id=>n.ballots[id]!=='RED'))edenSeed=seed;}
if(farmSeed<0||edenSeed<0)throw Error('No legal seed for initial double fox/solo red feature');
for(const id of ['farmBattle','ambidex','eden','gradation'])for(const seed of [id==='farmBattle'?farmSeed:id==='eden'?edenSeed:44001,44002])add(id,seed);
// A feature checkpoint is the position BEFORE a decisive action. All state was
// generated by normal seeded engine actions; no hidden cards, BP or votes are patched.
for(const feature of ['escape','retired']){
 let found=false;
 for(let seed=44001;seed<44701&&!found;seed++){
  const prepared=draft('ambidex',seed);let s=prepared.state as AmbidexState;
  while(s.status!=='FINISHED'){
   if(s.status==='ROUND_RESULT'){s=advanceAmbidexRound(s);continue;}
   let ready=s;
   for(const id of ready.activeIds.filter(id=>id!=='human'&&id!==ready.byeId&&!ready.choices[id]))ready=lockAmbidexChoice(ready,id,chooseAmbidexChoice(buildAmbidexObservation(ready,id),createSeededRng(`${ready.rngSeed}:ab-choice:${ready.round}:${id}`)));
   const n=resolveAmbidexRound(ready,ready.activeIds.includes('human')&&ready.byeId!=='human'?'ALLY':undefined),h=n.history.at(-1)!;
   if(feature==='escape'?h.escapedIds.length>0:h.eliminatedIds.length>0){add('ambidex',seed,feature,{...prepared,state:ready});found=true;break;}s=n;
  }
 }
 if(!found)throw Error(`Could not find legal AB feature checkpoint ${feature}`);
}
writeFileSync(new URL('fixtures.json',root),JSON.stringify(fixtures));
const historicalFile=new URL('../../artifacts/v3.4.1-qa/fixtures.json',import.meta.url);
let legacy:{id:string;name:string;kind:string;data:Record<string,string>}|undefined,legacySource:string;
if(existsSync(historicalFile)){
 const old=JSON.parse(readFileSync(historicalFile,'utf8')) as {id:string;name:string;kind:string;data:Record<string,string>}[];
 legacy=old.find(f=>f.id==='minorityGame');if(!legacy)throw Error('Historical report exists but has no unchanged v341 minority save.');
 legacySource='copied the genuine unchanged v341 report fixture';
}else{
 // A clean clone has no ignored QA reports. Exercise the stable historical ID
 // with the unchanged rules and the same official four-slot save/read path.
 const loaded=modules.find(m=>m.descriptor.id==='minorityGame')!,plugin=loaded.module.plugin,seed=341;
 let season=base('minorityGame',seed);const matchId=`${season.sessionId}-main-1`;
 season={...season,phase:'MAIN_MATCH',mainMatchId:matchId,mainSchedule:['minorityGame',...season.mainSchedule!.filter(id=>id!=='minorityGame')].slice(0,3)};
 const state=plugin.createInitialState({players:season.players,relationships:season.relationships,contracts:[],socialSignals:[],day:1,matchId,rngSeed:seed,difficulty:'pro',m2Enabled:true} as never);
 legacy={id:'minorityGame',name:plugin.name,kind:plugin.kind,data:save(season,{pluginId:'minorityGame',matchId,state,rngStep:0,profileDelta:{},ui:{participantIds:season.players.map(p=>p.id)}})};
 legacySource='generated a stable historical-ID baseline through official save/read (no historical report was present)';
}
writeFileSync(new URL('legacy.json',root),JSON.stringify(legacy));
writeFileSync(new URL('catalogue.json',root),JSON.stringify(GAME_CATALOGUE.map(({loader:_,...metadata})=>metadata),null,2));
console.log(`Resolved ${modules.length} runtime modules; saved/read ${fixtures.length} official four-slot new-game fixtures; ${legacySource}; M4 feature checkpoints use only legal engine actions.`);



