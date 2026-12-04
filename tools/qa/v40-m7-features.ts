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
import {createThreeStoryOmok,legalThreeActions,applyThreeAction,burnThreeRadar,validateThreeRuntime,type ThreeState} from '../../src/minigames/threeStoryOmok/engine';
import {createCardChess,legalChessActions,stepChessPosition,playChessAction,advanceChessBoard,swapChessCard,validateChessRuntime,type CardChessState} from '../../src/minigames/cardChess/engine';
import {createGrassLaying,transformGrass,legalGrassPlacements,grassPlacementCells,grassNeighbors,grassRanking,placeGrass,throwGrassStone,refreshGrass,skipGrassTurn,burnGrassPower,validateGrassRuntime,type GrassState} from '../../src/minigames/grassLaying/engine';

/** Reproducible legal checkpoints only. Never patches a board, score or RNG cursor. */
const root=new URL('../../artifacts/v4.0-m7-qa/',import.meta.url);mkdirSync(root,{recursive:true});
interface FeatureFixture {
 id:string;key:string;name:string;kind:'MAIN_MATCH'|'DEATH_MATCH';seed:number;focus:string;
 action:Record<string,unknown>;legalSetup:{seed:number;commands:unknown[];round:number};data:Record<string,string>;
}
const fixtures:FeatureFixture[]=[];
for(const id of ['threeStoryOmok','cardChess','grassLaying'])await ensureGameRuntime(id);
function base(id:string,seed:number):SeasonState {
 let s=createConfiguredSeason(`qa40m7-feature-${id}-${seed}`,createSeasonConfig({mode:'compact_3d',difficulty:'pro',rngSeed:seed,modifierMode:'off',skipStory:true,playMode:'pure'}));
 s={...s,players:s.players.map(p=>({...p,pieces:Array.from({length:5},(_,i)=>({id:`feature:${id}:${seed}:${p.id}:${i}`,source:'TRADE' as const,glyphId:'NONE' as const,isFlipped:false,rotation:0 as const}))})),
  prologue:{version:1,stage:'complete',panel:7},presentation:{version:1,seenIds:[`${s.sessionId}:opening-comic`],queue:[],comic:readComicStory({version:1,introStep:7,signed:true})}};
 s=ensureCampaignPsychology(ensureM2(s));return {...s,m2:{...s.m2!,storyQueue:[]}};
}
function context(id:string,seed:number){const main=id==='grassLaying';let season=base(id,seed);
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
  'qa-legacy-m6-preserved':'old-progress-sentinel',
 };
 const storage={getItem:(k:string)=>data[k]??null,setItem:(k:string,v:string)=>{data[k]=v;},removeItem:(k:string)=>{delete data[k];}};
 createProgressStore({storage}).getState().setPureUnlocked(true);
 // Seed a real historical permanent archive record and protect its original bytes.
 createMetaStore({storage,saveId:'m7-feature'}).getState().unlockNextArchive('m6-archive-retained');
 const preserved=Object.fromEntries([META_STORAGE_KEY,PREFERENCES_STORAGE_KEY,PRESENTATION_SETTINGS_KEY,'qa-legacy-m6-preserved'].map(key=>[key,data[key]]));
 const store=createSaveStore({storage,now:()=>Date.UTC(2026,11,3,0,0,0)}),snapshot:RunSnapshot={season,runtimeSnapshots:{[runtime.matchId]:runtime},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:1};
 for(const id of SAVE_SLOT_IDS)if(!store.getState().save(id,snapshot))throw Error(`${runtime.pluginId}/${id}: ${store.getState().notice}`);
 for(const id of SAVE_SLOT_IDS){const restored=store.getState().load(id);if(JSON.stringify(restored?.runtimeSnapshots[runtime.matchId]?.state)!==JSON.stringify(runtime.state))throw Error(`${runtime.pluginId}/${id}: official restore changed checkpoint`);}
 for(const [key,value]of Object.entries(preserved))if(data[key]!==value)throw Error(`Historical configuration changed: ${key}`);
 return data;
}
function record(season:SeasonState,state:ThreeState|CardChessState|GrassState,focus:string,action:Record<string,unknown>){
 const id=state.gameId,main=id==='grassLaying',runtime:PluginRuntimeSnapshot={pluginId:id,matchId:state.matchId,state,rngStep:0,profileDelta:{},ui:{participantIds:state.players.map(p=>p.id),roundRecap:{version:1,last:null,dismissedIds:[]}}};
 fixtures.push({id,key:`${id}-${state.rngSeed}-${focus}`,name:main?'铺草坪':id==='cardChess'?'卡牌国际象棋':'三层五子棋',kind:main?'MAIN_MATCH':'DEATH_MATCH',seed:state.rngSeed,focus,action,legalSetup:{seed:state.rngSeed,commands:state.commands,round:state.round},data:save(season,runtime)});
}

// Only public stacks drive the setup: seek a legal human action making height3.
for(let seed=0;seed<80&&!fixtures.some(f=>f.focus==='tower');seed++){
 const {season,ctx}=context('threeStoryOmok',seed);let s=createThreeStoryOmok(ctx);const rng=createSeededRng(`${seed}:public-towers`);
 for(let ply=0;ply<75&&s.status!=='FINISHED';ply++){
  const seat=s.players.findIndex(p=>p.id===s.turn)as 0|1,legal=legalThreeActions(s,seat,s.status==='SETUP');
  if(s.status==='PLAYING'&&s.turn==='human'){
   const action=legal.find(a=>a.kind==='STACK'&&s.board[a.to]!.length===2);
   if(action){if(!validateThreeRuntime(s))throw Error('Tower checkpoint failed legal replay');const paid=applyThreeAction(burnThreeRadar(s,'human'),'human',action);if(paid.board[action.to]!.length!==3||!validateThreeRuntime(paid))throw Error('Paid tower action failed');record(season,s,'tower',{...action,expectedHeight:3});break;}
  }
  if(!legal.length)throw Error('Three engine failed to auto-skip');
  const stacks=legal.filter(a=>a.kind==='STACK'),pool=stacks.length?stacks:legal;s=applyThreeAction(s,s.turn,pool[Math.floor(rng()*pool.length)]!);
 }
}

// Public random tactical play; preserve exact legal engine commands. Human
// candidate moves are inspected for a real promotion and an unanswerable claim.
for(let seed=0;seed<240&&(!fixtures.some(f=>f.focus==='queen')||!fixtures.some(f=>f.focus==='castle'));seed++){
 const {season,ctx}=context('cardChess',seed);let s=createCardChess(ctx);const rng=createSeededRng(`${seed}:public-chess`);
 for(let ply=0;ply<220&&s.status!=='FINISHED';ply++){
  if(s.status==='ROUND_RESULT'){s=advanceChessBoard(s);continue;}
  const id=s.players[s.turn]!.id,legal=legalChessActions(s);
  if(id==='human')for(const a of legal){if(a.kind!=='MOVE')continue;const result=stepChessPosition(s,a),burnCard=s.cards[s.turn].find(c=>c!==a.card)!;
   if(!fixtures.some(f=>f.focus==='queen')&&result.promoted.length&&result.winner===null){if(!validateChessRuntime(s))throw Error('Queen checkpoint failed replay');const paid=stepChessPosition(swapChessCard(s,'human',burnCard),a);if(!paid.promoted.length)throw Error('Paid queen move lost promotion');record(season,s,'queen',{...a,burnCard,promoted:result.promoted});}
   if(!fixtures.some(f=>f.focus==='castle')&&result.winner===null&&result.position.claims[0]&&result.position.board[2]?.seat===0){
    const replies=legalChessActions(result.position),allHold=replies.every(reply=>{const n=stepChessPosition(result.position,reply);return n.winner===0&&n.reason==='CASTLE';});
    if(allHold){if(!validateChessRuntime(s))throw Error('Castle checkpoint failed replay');const paid=stepChessPosition(swapChessCard(s,'human',burnCard),a);if(!legalChessActions(paid.position).every(reply=>{const n=stepChessPosition(paid.position,reply);return n.winner===0&&n.reason==='CASTLE';}))throw Error('Paid castle move no longer forced hold');record(season,s,'castle',{...a,burnCard,expected:'CASTLE',allReplies:replies.length});}
   }
  }
  if(fixtures.some(f=>f.focus==='queen')&&fixtures.some(f=>f.focus==='castle'))break;
  const moves=legal.filter(a=>a.kind==='MOVE'),captures=moves.filter(a=>a.kind==='MOVE'&&s.board[a.to]!==null),pool=captures.length&&rng()<.8?captures:moves.length?moves:legal;
  const action=pool[Math.floor(rng()*pool.length)]!;s=playChessAction(s,id,action);
 }
}

function frontierCount(s:GrassState,id:string,board=s.board){return board.reduce((n,v,c)=>n+Number(v===null&&grassNeighbors(c,s.size).some(a=>board[a]===id)&&!grassNeighbors(c,s.size).some(a=>board[a]!==null&&board[a]!=='#'&&board[a]!==id)),0);}
for(let seed=0;seed<120&&!fixtures.some(f=>f.focus==='border-lock');seed++){
 const {season,ctx}=context('grassLaying',seed);let s=createGrassLaying(ctx);const rng=createSeededRng(`${seed}:public-grass`);
 for(let turn=0;turn<130&&s.status!=='FINISHED';turn++){
  if(s.status==='ROCK'){s=throwGrassStone(s,s.turn,null);continue;}
  const legal=legalGrassPlacements(s,s.turn);
  if(s.turn==='human'&&legal.length){const leader=grassRanking(s).find(p=>p!=='human')!,before=frontierCount(s,leader);
   const pose=legal.find(pose=>{const board=[...s.board];for(const c of grassPlacementCells(s,pose))board[c]='human';return frontierCount(s,leader,board)<before;});
   if(pose){const result=placeGrass(s,'human',pose);if(!result.loopholes?.uses.some(u=>u.round===s.round&&u.humanId==='human'&&u.benefit))throw Error('Actual border action earned no benefit');if(!validateGrassRuntime(s))throw Error('Grass checkpoint failed replay');const covered=grassPlacementCells(s,pose),stoneCell=s.board.findIndex((v,c)=>v===null&&!covered.includes(c));const paid=placeGrass(throwGrassStone(burnGrassPower(s,'human','STONE'),'human',stoneCell),'human',pose);if(!paid.loopholes?.uses.some(u=>u.round===s.round&&u.humanId==='human'&&u.benefit)||!validateGrassRuntime(paid))throw Error('Paid border move failed');record(season,s,'border-lock',{pose,points:transformGrass(s.pool[pose.pool]!,pose.rotation,pose.mirror),burnPower:'STONE',stoneCell,targetId:leader,frontierBefore:before,frontierAfter:frontierCount(result,leader)});break;}
  }
  if(!legal.length){s=s.freeRefreshed?skipGrassTurn(s,s.turn):refreshGrass(s,s.turn,true);continue;}
  s=placeGrass(s,s.turn,legal[Math.floor(rng()*legal.length)]!);
 }
}

for(const focus of ['tower','queen','castle','border-lock'])if(!fixtures.some(f=>f.focus===focus))throw Error(`No legal feature fixture found: ${focus}`);
writeFileSync(new URL('feature-fixtures.json',root),JSON.stringify(fixtures));
writeFileSync(new URL('feature-fixtures-summary.json',root),JSON.stringify(fixtures.map(({id,seed,focus,action,legalSetup})=>({id,seed,focus,action,legalSetup})),null,2));
console.log(JSON.stringify(fixtures.map(f=>({id:f.id,seed:f.seed,focus:f.focus,round:f.legalSetup.round,commands:f.legalSetup.commands.length,action:f.action})),null,2));
