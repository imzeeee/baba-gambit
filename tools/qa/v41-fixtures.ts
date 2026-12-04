import {createSeededRng} from '../../src/utils/rng';
import {brainPlayers} from '../../src/ai/kernel/bridge';
import {neutralProfiler} from '../../src/ai/kernel/profiler';
import {mkdirSync,writeFileSync} from 'node:fs';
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

/** Official save/load fixtures, in an isolated in-memory store. No player slots are touched. */
const root=new URL('../../artifacts/v4.1-qa/',import.meta.url);mkdirSync(root,{recursive:true});
const modules=await Promise.all(GAME_CATALOGUE.map(async d=>({descriptor:d,module:await ensureGameRuntime(d.id)})));
if(modules.length!==60||modules.filter(m=>m.descriptor.kind==='main').length!==30||modules.filter(m=>m.descriptor.kind==='knockout').length!==30)throw Error('Expected60 playable games, split30/30.');
interface Fixture {id:string;key:string;name:string;kind:'MAIN_MATCH'|'DEATH_MATCH';seed:number;focus?:string;data:Record<string,string>}
const fixtures:Fixture[]=[];
function base(gameId:string,seed:number):SeasonState {
 let s=createConfiguredSeason(`qa41m1-${gameId}-${seed}`,createSeasonConfig({mode:'compact_3d',difficulty:'pro',rngSeed:seed,modifierMode:'off',skipStory:true,playMode:'pure'}));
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
const cases=['buckshotRoulette','liarsDeck','hitStay','sniperPoker','choicePoker','airPoker','roulette24','pointRoulette','indianPoker','ambidex'].flatMap(id=>[41301,41302].map(seed=>({id,seed,focus:undefined as string|undefined})));
for(const {id,seed,focus}of cases){
 const loaded=modules.find(m=>m.descriptor.id===id)!,plugin=loaded.module.plugin,main=plugin.kind==='MAIN_MATCH';let s=base(id,seed);
 s={...s,phase:main?'MAIN_MATCH':'DEATH_MATCH',mainMatchId:`${s.sessionId}-main-1`,...(main?{mainSchedule:[id,...s.mainSchedule!.filter(g=>g!==id)].slice(0,3)}:{duelId:1,deathGameId:id,eliminationPair:['human',s.players.find(p=>!p.isHuman)!.id] as [string,string]})};
 const players=brainPlayers(main?s.players:s.players.filter(p=>s.eliminationPair!.includes(p.id)),neutralProfiler()),matchId=main?s.mainMatchId:`${s.sessionId}-duel-1`;
 let state=plugin.createInitialState({players,relationships:s.relationships,contracts:[],socialSignals:[],day:1,matchId,difficulty:'pro',rngSeed:seed,m2Enabled:true} as never);
 // The original black/white View persists its bare match, while its plugin factory wraps it.
 if(id==='blackAndWhite')state=(state as {match:unknown}).match;
 const runtime:PluginRuntimeSnapshot={pluginId:id,matchId,state,rngStep:0,profileDelta:{},ui:{participantIds:players.map(p=>p.id),roundRecap:{version:1,last:null,dismissedIds:[]},aiKernel:{version:1,profile:neutralProfiler()}}};
 fixtures.push({id,key:`${id}-${seed}${focus?`-${focus}`:''}`,name:plugin.name,kind:plugin.kind,seed,...(focus?{focus}:{}),data:save(s,runtime)});
}
writeFileSync(new URL('fixtures.json',root),JSON.stringify(fixtures));

console.log('Saved/read '+fixtures.length+' official4-slot M3 ISMCTS fixtures.');
