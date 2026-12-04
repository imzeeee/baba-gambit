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
import {
 createMonorail,legalRailSingles,layRail,solveRail,validateRailRuntime,type RailState,
} from '../../src/minigames/monorail/engine';
import {
 createBalanceMancala,autoPlaceMancala,legalMancalaSlots,mancalaMovePreview,
 mancalaRanking,sowMancala,validateMancalaRuntime,type MancalaState,
} from '../../src/minigames/balanceMancala/engine';
import {
 createWallGo2,chooseWallGoAction,buildWallGoObservation,applyWallGoAi,
 canBreakWall,wallBreakTargets,validateWallGoRuntime,type WallState,
} from '../../src/minigames/wallGo2/engine';

/** Reproducible legal checkpoints only. Never patches a board, score or RNG cursor. */
const root=new URL('../../artifacts/v4.0-m6-qa/',import.meta.url);mkdirSync(root,{recursive:true});
interface FeatureFixture {
 id:string;key:string;name:string;kind:'MAIN_MATCH'|'DEATH_MATCH';seed:number;focus:string;
 action:Record<string,unknown>;legalSetup:{seed:number;commands:unknown[];round:number};data:Record<string,string>;
}
const fixtures:FeatureFixture[]=[];
for(const id of ['monorail','balanceMancala','wallGo2'])await ensureGameRuntime(id);
function base(id:string,seed:number):SeasonState {
 let s=createConfiguredSeason(`qa40m6-feature-${id}-${seed}`,createSeasonConfig({mode:'compact_3d',difficulty:'pro',rngSeed:seed,modifierMode:'off',skipStory:true,playMode:'pure'}));
 s={...s,players:s.players.map(p=>({...p,pieces:Array.from({length:5},(_,i)=>({id:`feature:${id}:${seed}:${p.id}:${i}`,source:'TRADE' as const,glyphId:'NONE' as const,isFlipped:false,rotation:0 as const}))})),
  prologue:{version:1,stage:'complete',panel:7},presentation:{version:1,seenIds:[`${s.sessionId}:opening-comic`],queue:[],comic:readComicStory({version:1,introStep:7,signed:true})}};
 s=ensureCampaignPsychology(ensureM2(s));return {...s,m2:{...s.m2!,storyQueue:[]}};
}
function context(id:string,seed:number){const main=id==='balanceMancala';let season=base(id,seed);
 season={...season,phase:main?'MAIN_MATCH':'DEATH_MATCH',mainMatchId:`${season.sessionId}-main-1`,...(main?{mainSchedule:[id,...season.mainSchedule!.filter(g=>g!==id)].slice(0,3)}:{duelId:1,deathGameId:id,eliminationPair:['human',season.players.find(p=>!p.isHuman)!.id]as[string,string]})};
 const players=main?season.players:season.players.filter(p=>season.eliminationPair!.includes(p.id)),matchId=main?season.mainMatchId!:`${season.sessionId}-duel-1`;
 return {season,ctx:{players,relationships:season.relationships,contracts:[],socialSignals:[],day:1,matchId,difficulty:'pro' as const,rngSeed:seed,m2Enabled:true}};
}
function save(season:SeasonState,runtime:PluginRuntimeSnapshot){
 const data:Record<string,string>={
  [PREFERENCES_STORAGE_KEY]:JSON.stringify({version:1,state:{soundEnabled:false}}),
  [PRESENTATION_SETTINGS_KEY]:JSON.stringify({version:1,state:{bgmEnabled:false,sfxEnabled:false,bgmVolume:.38,sfxVolume:.8,reducedMotion:true}}),
  'black-box-protocol-quicklook-v31':JSON.stringify({version:1,state:{version:1,suppressGlobal:true,seen:[],suppressedRuns:[]}}),
  [ROUND_RECAP_SETTINGS_KEY]:JSON.stringify({version:1,state:{popupsEnabled:true}}),
  'qa-legacy-m5-preserved':'old-progress-sentinel',
 };
 const storage={getItem:(k:string)=>data[k]??null,setItem:(k:string,v:string)=>{data[k]=v;},removeItem:(k:string)=>{delete data[k];}};
 createProgressStore({storage}).getState().setPureUnlocked(true);
 // Seed a real historical permanent archive record and protect its original bytes.
 createMetaStore({storage,saveId:'m6-feature'}).getState().unlockNextArchive('m5-archive-retained');
 const preserved=Object.fromEntries([META_STORAGE_KEY,PREFERENCES_STORAGE_KEY,PRESENTATION_SETTINGS_KEY,'qa-legacy-m5-preserved'].map(key=>[key,data[key]]));
 const store=createSaveStore({storage,now:()=>Date.UTC(2026,11,3,0,0,0)}),snapshot:RunSnapshot={season,runtimeSnapshots:{[runtime.matchId]:runtime},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:1};
 for(const id of SAVE_SLOT_IDS)if(!store.getState().save(id,snapshot))throw Error(`${runtime.pluginId}/${id}: ${store.getState().notice}`);
 for(const id of SAVE_SLOT_IDS){const restored=store.getState().load(id);if(JSON.stringify(restored?.runtimeSnapshots[runtime.matchId]?.state)!==JSON.stringify(runtime.state))throw Error(`${runtime.pluginId}/${id}: official restore changed checkpoint`);}
 for(const [key,value]of Object.entries(preserved))if(data[key]!==value)throw Error(`Historical configuration changed: ${key}`);
 return data;
}
function record(season:SeasonState,state:RailState|MancalaState|WallState,focus:string,action:Record<string,unknown>){
 const id=state.gameId,main=id==='balanceMancala',runtime:PluginRuntimeSnapshot={pluginId:id,matchId:state.matchId,state,rngStep:0,profileDelta:{},ui:{participantIds:state.players.map(p=>p.id),roundRecap:{version:1,last:null,dismissedIds:[]}}};
 fixtures.push({id,key:`${id}-${state.rngSeed}-${focus}`,name:main?'平衡播棋':id==='monorail'?'单轨铁路':'墙壁围棋 II',kind:main?'MAIN_MATCH':'DEATH_MATCH',seed:state.rngSeed,focus,action,legalSetup:{seed:state.rngSeed,commands:state.commands,round:state.round},data:save(season,runtime)});
}

// Initial board remains demonstrably solvable: the player may buy its boolean
// diagnosis, then deliberately challenge and inspect the visible counterexample.
for(let seed=0;seed<100;seed++){
 const {season,ctx}=context('monorail',seed),s=createMonorail(ctx);
 if(s.turn!=='human')continue;
 if(!solveRail(s).possible||!validateRailRuntime(s))throw Error('Expected legal solvable initial rail');
 record(season,s,'refuted',{kind:'IMPOSSIBLE',expected:'REFUTED'});break;
}

// Both players lay only legal public single-track actions. Prefer a continuation
// whose public remaining-budget closure test becomes impossible; no secret exists.
for(let seed=0;seed<100;seed++){
 const {season,ctx}=context('monorail',seed);let s=createMonorail(ctx);
 for(let i=0;i<15&&s.status==='PLAYING'&&solveRail(s).possible;i++){
  const choices=legalRailSingles(s).map(tile=>({tile,result:solveRail({tiles:[...s.tiles,tile],remaining:s.remaining-1})})).sort((a,b)=>Number(a.result.possible)-Number(b.result.possible)||b.result.solution.length-a.result.solution.length);
  if(!choices.length)break;s=layRail(s,s.turn,[choices[0]!.tile]);
 }
 if(s.status!=='PLAYING'||s.turn!=='human'||solveRail(s).possible)continue;
 if(!validateRailRuntime(s))throw Error('Trapped rail did not replay');
 record(season,s,'impossible',{kind:'IMPOSSIBLE',expected:'TRUE'});break;
}

// Search public legal Mancala play until a human move can send the leader's
// final piece to the demon slot and strictly reduce that leader's balance score.
for(let seed=0;seed<600&&!fixtures.some(f=>f.focus==='demon-attack');seed++){
 const {season,ctx}=context('balanceMancala',seed);let s=autoPlaceMancala(createBalanceMancala(ctx));
 const rng=createSeededRng(`${seed}:feature-public-mancala`);
 for(let step=0;step<60&&s.status==='PLAYING';step++){
  const choices=legalMancalaSlots(s,s.turn),leader=mancalaRanking(s)[0]!;
  if(s.turn==='human'&&leader!=='human'){
   const from=choices.find(from=>{const move=mancalaMovePreview(s,from);return move.slotColor==='DEMON'&&move.ownerId===leader&&move.delta[leader]!<0;});
   if(from!==undefined){const preview=mancalaMovePreview(s,from);if(!validateMancalaRuntime(s))throw Error('Mancala demon checkpoint did not replay');record(season,s,'demon-attack',{from,to:preview.to,ownerId:preview.ownerId,amount:preview.amount,leaderBefore:preview.before[leader],leaderAfter:preview.after[leader]});break;}
  }
  if(!choices.length)throw Error('Public Mancala lost all legal moves');s=sowMancala(s,s.turn,choices[Math.floor(rng()*choices.length)]!);
 }
}

// Optional wall fixture makes the first legal break available without having
// modified any wall directly. The normal suite also reaches this naturally.
for(let seed=0;seed<30;seed++){
 const {season,ctx}=context('wallGo2',seed);let s=createWallGo2(ctx);
 for(let i=0;i<40&&s.status!=='FINISHED';i++){
  if(s.status==='PLAYING'&&s.turn==='human'&&canBreakWall(s,'human')){
   if(!validateWallGoRuntime(s))throw Error('Wall break checkpoint did not replay');record(season,s,'break-wall',{wall:wallBreakTargets(s,'human')[0]});break;
  }
  s=applyWallGoAi(s,s.turn,chooseWallGoAction(buildWallGoObservation(s,s.turn),createSeededRng(`${seed}:wall-go-ii:${s.round}:${s.commands.length}`)));
 }
 if(fixtures.some(f=>f.focus==='break-wall'))break;
}
for(const focus of ['refuted','impossible','demon-attack'])if(!fixtures.some(f=>f.focus===focus))throw Error(`No legal feature fixture found: ${focus}`);
writeFileSync(new URL('feature-fixtures.json',root),JSON.stringify(fixtures));
writeFileSync(new URL('feature-fixtures-summary.json',root),JSON.stringify(fixtures.map(({id,seed,focus,action,legalSetup})=>({id,seed,focus,action,legalSetup})),null,2));
console.log(JSON.stringify(fixtures.map(f=>({id:f.id,seed:f.seed,focus:f.focus,round:f.legalSetup.round,commands:f.legalSetup.commands.length,action:f.action})),null,2));
