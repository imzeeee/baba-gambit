import {revealHitCard,applyHitBet,chooseHitAction,buildHitObservation,type HitState} from '../../src/minigames/hitStay/engine';
import {createSeededRng} from '../../src/utils/rng';
import {createChoicePoker,evaluateChoiceHand} from '../../src/minigames/choicePoker/engine';
import {createRoulette24,plantRoulette24,actRoulette24} from '../../src/minigames/roulette24/engine';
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

/** Official save/load fixtures, in an isolated in-memory store. No player slots are touched. */
const root=new URL('../../artifacts/v4.0-m5-qa/',import.meta.url);mkdirSync(root,{recursive:true});
const modules=await Promise.all(GAME_CATALOGUE.map(async d=>({descriptor:d,module:await ensureGameRuntime(d.id)})));
if(modules.length!==40||modules.filter(m=>m.descriptor.kind==='main').length!==21||modules.filter(m=>m.descriptor.kind==='knockout').length!==19)throw Error('Expected40 playable games, split21/19.');
interface Fixture {id:string;key:string;name:string;kind:'MAIN_MATCH'|'DEATH_MATCH';seed:number;focus?:string;data:Record<string,string>}
const fixtures:Fixture[]=[];
function base(gameId:string,seed:number):SeasonState {
 let s=createConfiguredSeason(`qa40m5-${gameId}-${seed}`,createSeasonConfig({mode:'compact_3d',difficulty:'pro',rngSeed:seed,modifierMode:'off',skipStory:true,playMode:'pure'}));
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
let lowSeed=0;for(;lowSeed<100000;lowSeed++){const season=base('choicePoker',lowSeed),p=season.players.slice(0,2),v=createChoicePoker({players:p,contracts:[],day:1,matchId:'search',difficulty:'pro',rngSeed:lowSeed}),enemy=v.hands[p[1]!.id]!;if(v.firstId==='human'&&evaluateChoiceHand(v.hands.human!).category===0&&enemy.every(card=>card.suit!=='J')&&evaluateChoiceHand(enemy,'LOW').category===6)break;}if(lowSeed===100000)throw Error('No legal weak-vs-full seed found');
let skipSeed=0;for(;skipSeed<100;skipSeed++){const season=base('roulette24',skipSeed),v=createRoulette24({players:season.players.slice(0,2),contracts:[],day:1,matchId:'search',rngSeed:skipSeed});if(v.firstId==='human')break;}
const cases=['pointRoulette','roulette24','hitStay','choicePoker'].flatMap(id=>[id==='choicePoker'?lowSeed:45001,45002].map(seed=>({id,seed,focus:undefined as string|undefined})));
cases.push({id:'roulette24',seed:skipSeed,focus:'five-skips'});
cases.push({id:'hitStay',seed:58,focus:'minus-reversal'});
for(const {id,seed,focus}of cases){
 const loaded=modules.find(m=>m.descriptor.id===id)!,plugin=loaded.module.plugin,main=plugin.kind==='MAIN_MATCH';let s=base(id,seed);
 s={...s,phase:main?'MAIN_MATCH':'DEATH_MATCH',mainMatchId:`${s.sessionId}-main-1`,...(main?{mainSchedule:[id,...s.mainSchedule!.filter(g=>g!==id)].slice(0,3)}:{duelId:1,deathGameId:id,eliminationPair:['human',s.players.find(p=>!p.isHuman)!.id] as [string,string]})};
 const players=main?s.players:s.players.filter(p=>s.eliminationPair!.includes(p.id)),matchId=main?s.mainMatchId:`${s.sessionId}-duel-1`;
 let state=plugin.createInitialState({players,relationships:s.relationships,contracts:[],socialSignals:[],day:1,matchId,difficulty:'pro',rngSeed:seed,m2Enabled:true} as never);
 if(id==='roulette24'&&focus==='five-skips'){let r=plantRoulette24(state as ReturnType<typeof createRoulette24>,'human',[0,7,15]);for(let i=0;i<4;i++)r=actRoulette24(r,r.turn,'SKIP');state=r;}
 if(id==='hitStay'&&focus==='minus-reversal'){
  let r=state as HitState;
  while(r.status==='REVEAL'){const who=r.turn,choice=chooseHitAction(buildHitObservation(r,who),createSeededRng(`${r.rngSeed}:hit:${r.round}:${r.commands.length}`));if(choice.kind!=='REVEAL')throw Error('Expected legal reveal');r=revealHitCard(r,who,who==='human'?0:choice.index);}
  while(r.status==='BETTING_1')r=applyHitBet(r,r.turn,{kind:'CHECK'});
  if(r.status!=='DRAWING'||r.turn!=='human'||r.hands.human!.reduce((a,b)=>a+b,0)!==r.limit+1||r.deck[r.cursor]!==-1)throw Error('Negative rescue fixture must be a legal over-limit-by-one draw window.');
  state=r;
 }
 const runtime:PluginRuntimeSnapshot={pluginId:id,matchId,state,rngStep:0,profileDelta:{},ui:{participantIds:players.map(p=>p.id),roundRecap:{version:1,last:null,dismissedIds:[]}}};
 fixtures.push({id,key:`${id}-${seed}${focus?`-${focus}`:''}`,name:plugin.name,kind:plugin.kind,seed,...(focus?{focus}:{}),data:save(s,runtime)});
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
console.log(`Resolved ${modules.length} runtime modules; saved/read ${fixtures.length} official four-slot new-game fixtures; ${legacySource}; M5 feature checkpoints use only legal engine actions.`);



