import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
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
import {createLiarsDeck,playLiarCards,buildLiarObservation,chooseLiarAction} from '../../src/minigames/liarsDeck/engine';
import {selectOneCard,type OneState} from '../../src/minigames/onePoker/engine';
import {setECardStake,selectECard,type ECardState} from '../../src/minigames/eCard/engine';
import {createSeededRng} from '../../src/utils/rng';
import type {PluginRuntimeSnapshot} from '../../src/v2/pluginTypes';

/** Official save/load fixtures, in an isolated in-memory store. No player slots are touched. */
const root=new URL('../../artifacts/v4.0-m2-qa/',import.meta.url);mkdirSync(root,{recursive:true});
const modules=await Promise.all(GAME_CATALOGUE.map(async d=>({descriptor:d,module:await ensureGameRuntime(d.id)})));
if(modules.length!==28||modules.filter(m=>m.descriptor.kind==='main').length!==13||modules.filter(m=>m.descriptor.kind==='knockout').length!==15)throw Error('Expected28 playable games, split13/15.');
interface Fixture {id:string;key:string;name:string;kind:'MAIN_MATCH'|'DEATH_MATCH';seed:number;focus?:string;data:Record<string,string>}
const fixtures:Fixture[]=[];
function base(gameId:string,seed:number):SeasonState {
 let s=createConfiguredSeason(`qa40m2-${gameId}-${seed}`,createSeasonConfig({mode:gameId==='liarsDeck'?'compact_3d':'grand_5d',difficulty:'pro',rngSeed:seed,modifierMode:'off',skipStory:true,playMode:'pure'}));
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
// Pick a seed from a fresh legal deal, solely to exercise the published Devil mechanism.
let devilSeed=0;
for(let seed=0;seed<500;seed++){
 const season=base('liarsDeck',seed),ctx={players:season.players,relationships:season.relationships,contracts:[],socialSignals:[],day:1,matchId:'seed-search',rngSeed:seed,difficulty:'pro' as const};
 let state=createLiarsDeck(ctx),devil=state.hands.human!.find(c=>c.devil);if(!devil)continue;
 state=playLiarCards(state,'human',[devil.id]);
 const action=chooseLiarAction(buildLiarObservation(state,state.turn),createSeededRng(`${seed}:liar-ai:${state.round}:${state.serial}:${state.turn}`));
 if(action.kind==='CHALLENGE'){devilSeed=seed;break;}
}
let slaveSeed=42003;while(createSeededRng(`${slaveSeed}:ecard:side`)()<.5)slaveSeed++;
const cases=[...['liarsDeck','doubleSidedPoker','onePoker','eCard'].flatMap(id=>[42001,42002].map(seed=>({id,seed,focus:undefined as string|undefined}))),{id:'liarsDeck',seed:devilSeed,focus:'devil'},{id:'onePoker',seed:17,focus:'two-ace'},{id:'eCard',seed:slaveSeed,focus:'slave-five'}];
for(const {id,seed,focus}of cases){
 const loaded=modules.find(m=>m.descriptor.id===id)!,plugin=loaded.module.plugin,main=plugin.kind==='MAIN_MATCH';let s=base(id,seed);
 s={...s,phase:main?'MAIN_MATCH':'DEATH_MATCH',mainMatchId:`${s.sessionId}-main-1`,...(main?{mainSchedule:[id,...s.mainSchedule!.filter(g=>g!==id)].slice(0,3)}:{duelId:1,deathGameId:id,eliminationPair:['human',s.players.find(p=>!p.isHuman)!.id] as [string,string]})};
 const players=main?s.players:s.players.filter(p=>s.eliminationPair!.includes(p.id)),matchId=main?s.mainMatchId:`${s.sessionId}-duel-1`;
 let state=plugin.createInitialState({players,relationships:s.relationships,contracts:[],socialSignals:[],day:1,matchId,difficulty:'pro',rngSeed:seed,m2Enabled:true} as never);
 if(focus==='two-ace'){
  let one=state as OneState;for(let i=0;i<2;i++){const who=one.turn,hand=one.hands[who]!,index=hand.indexOf(who==='human'?2:14);if(index<0)throw Error('Expected seed17 reverse fixture cards');one=selectOneCard(one,who,index as 0|1);}state=one;
 }
 if(focus==='slave-five'){
  const initial=state as ECardState;let e=initial; e=setECardStake(e,e.slaveId,1);
  const npc=players.find(p=>!p.isHuman)!.id;if(e.slaveId!=='human')throw Error('Choose a fixture seed with human slave');
  e=selectECard(e,npc,e.hands[npc]!.indexOf('EMPEROR'));state=e;
 }
 const runtime:PluginRuntimeSnapshot={pluginId:id,matchId,state,rngStep:0,profileDelta:{},ui:{participantIds:players.map(p=>p.id),roundRecap:{version:1,last:null,dismissedIds:[]}}};
 fixtures.push({id,key:`${id}-${seed}${focus?`-${focus}`:''}`,name:plugin.name,kind:plugin.kind,seed,...(focus?{focus}:{}),data:save(s,runtime)});
}
writeFileSync(new URL('fixtures.json',root),JSON.stringify(fixtures));
const old=JSON.parse(readFileSync(new URL('../../artifacts/v3.4.1-qa/fixtures.json',import.meta.url),'utf8')) as {id:string;name:string;kind:string;data:Record<string,string>}[];
const legacy=old.find(f=>f.id==='minorityGame');if(!legacy)throw Error('Expected an unchanged v341 minority save.');writeFileSync(new URL('legacy.json',root),JSON.stringify(legacy));
writeFileSync(new URL('catalogue.json',root),JSON.stringify(GAME_CATALOGUE.map(({loader:_,...metadata})=>metadata),null,2));
console.log(`Resolved ${modules.length} runtime modules; saved/read ${fixtures.length} official four-slot new-game fixtures; copied unchanged v341 legacy fixture; M2 feature checkpoints use only legal engine actions.`);
