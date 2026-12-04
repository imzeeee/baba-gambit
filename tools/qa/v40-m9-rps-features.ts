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
import {createRpsChess,legalRpsMoves,playRpsMove,buildRpsObservation,chooseRpsMove,validateRpsRuntime,type RpsMove,type RpsSeat,type RpsState} from '../../src/minigames/rpsChess/engine';

/** Real legal trajectories only: neither piece arrangement nor cube faces are patched. */
const root=new URL('../../artifacts/v4.0-m9-qa/',import.meta.url);mkdirSync(root,{recursive:true});
interface FeatureFixture {id:'rpsChess';key:string;name:string;kind:'DEATH_MATCH';seed:number;focus:string;action:Record<string,unknown>;legalSetup:{seed:number;commands:unknown[];round:number};data:Record<string,string>}
const fixtures:FeatureFixture[]=[];await ensureGameRuntime('rpsChess');
function base(seed:number):SeasonState {let s=createConfiguredSeason(`qa40m9-feature-rpsChess-${seed}`,createSeasonConfig({mode:'compact_3d',difficulty:'pro',rngSeed:seed,modifierMode:'off',skipStory:true,playMode:'pure'}));s={...s,players:s.players.map(p=>({...p,pieces:Array.from({length:5},(_,i)=>({id:`rps-feature:${seed}:${p.id}:${i}`,source:'TRADE'as const,glyphId:'NONE'as const,isFlipped:false,rotation:0 as const}))})),prologue:{version:1,stage:'complete',panel:7},presentation:{version:1,seenIds:[`${s.sessionId}:opening-comic`],queue:[],comic:readComicStory({version:1,introStep:7,signed:true})}};s=ensureCampaignPsychology(ensureM2(s));return {...s,phase:'DEATH_MATCH',duelId:1,deathGameId:'rpsChess',eliminationPair:['human',s.players.find(p=>!p.isHuman)!.id],m2:{...s.m2!,storyQueue:[]}};}
function save(season:SeasonState,state:RpsState){const data:Record<string,string>={
 [PREFERENCES_STORAGE_KEY]:JSON.stringify({version:1,state:{soundEnabled:false}}),[PRESENTATION_SETTINGS_KEY]:JSON.stringify({version:1,state:{bgmEnabled:false,sfxEnabled:false,bgmVolume:.38,sfxVolume:.8,reducedMotion:true}}),
 'black-box-protocol-quicklook-v31':JSON.stringify({version:1,state:{version:1,suppressGlobal:true,seen:[],suppressedRuns:[]}}),[ROUND_RECAP_SETTINGS_KEY]:JSON.stringify({version:1,state:{popupsEnabled:true}}),'qa-legacy-m8-preserved':'old-progress-sentinel'};
 const storage={getItem:(k:string)=>data[k]??null,setItem:(k:string,v:string)=>{data[k]=v;},removeItem:(k:string)=>{delete data[k];}};createProgressStore({storage}).getState().setPureUnlocked(true);createMetaStore({storage,saveId:'m9-rps-feature'}).getState().unlockNextArchive('m8-archive-retained');const preserved=Object.fromEntries([META_STORAGE_KEY,PREFERENCES_STORAGE_KEY,PRESENTATION_SETTINGS_KEY,'qa-legacy-m8-preserved'].map(k=>[k,data[k]]));
 const runtime:PluginRuntimeSnapshot={pluginId:'rpsChess',matchId:state.matchId,state,rngStep:0,profileDelta:{},ui:{participantIds:state.players.map(p=>p.id),roundRecap:{version:1,last:null,dismissedIds:[]}}},snapshot:RunSnapshot={season,runtimeSnapshots:{[runtime.matchId]:runtime},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:1},store=createSaveStore({storage,now:()=>Date.UTC(2026,11,4)});
 for(const slot of SAVE_SLOT_IDS)if(!store.getState().save(slot,snapshot))throw Error(`${slot}: save rejected ${store.getState().notice}`);
 for(const slot of SAVE_SLOT_IDS)if(JSON.stringify(store.getState().load(slot)?.runtimeSnapshots[state.matchId]?.state)!==JSON.stringify(state))throw Error(`${slot}: strict official read changed checkpoint`);
 for(const[k,v]of Object.entries(preserved))if(data[k]!==v)throw Error(`${k}: previous storage changed`);return data;
}
function record(season:SeasonState,s:RpsState,focus:string,action:RpsMove,result:RpsState){if(!validateRpsRuntime(s)||!validateRpsRuntime(result))throw Error('Illegal checkpoint replay.');const seat=s.players.findIndex(p=>p.id==='human')as RpsSeat,all=legalRpsMoves(s.board,seat),to=action.path.at(-1)!,paths=all.filter(m=>m.from===action.from&&m.to===to),index=paths.findIndex(m=>m.path.join(',')===action.path.join(','));if(index<0)throw Error('Path not selectable.');fixtures.push({id:'rpsChess',key:`rpsChess-${s.rngSeed}-${focus}`,name:'猜拳国际象棋',kind:'DEATH_MATCH',seed:s.rngSeed,focus,action:{from:action.from,to,path:action.path,pathIndex:index,controls:[{testId:'rpsc-from',value:action.from},{testId:'rpsc-to',value:to},{testId:'rpsc-path',value:index}],submit:'rpsc-move',skipPeekBeforeAction:true,expected:{capturedId:result.history.find(h=>h.round===s.round)?.capturedId??null,reason:result.reason,winnerId:result.winnerId,holdClaims:result.claims}},legalSetup:{seed:s.rngSeed,commands:s.commands,round:s.round},data:save(season,s)});}
for(let seed=0;seed<100&&fixtures.length<2;seed++){
 const season=base(seed),players=season.players.filter(p=>season.eliminationPair!.includes(p.id)),matchId=`${season.sessionId}-duel-1`;let s=createRpsChess({players,contracts:[],day:1,matchId,rngSeed:seed,difficulty:'pro'});
 for(let ply=0;ply<60&&s.status==='PLAYING';ply++){
  if(s.turn==='human'){
   const own=legalRpsMoves(s.board,0);
   if(!fixtures.some(f=>f.focus==='rps-capture')){const capture=own.find(m=>m.captureId&&m.cube.top!==s.board[m.from]!.cube.top);if(capture)record(season,s,'rps-capture',capture,playRpsMove(s,'human',capture));}
   if(!fixtures.some(f=>f.focus==='rps-hold')&&Object.entries(s.claims).some(([id,n])=>n===1&&s.board.some(p=>p?.id===id&&p.seat===0))){
    for(const move of own){let n=playRpsMove(s,'human',move);if(n.status==='PLAYING')n=playRpsMove(n,n.turn,chooseRpsMove(buildRpsObservation(n,n.turn),createSeededRng(`${n.rngSeed}:rps-ai:${n.round}`)));if(n.winnerId==='human'&&n.reason==='HOLD'){record(season,s,'rps-hold',move,n);break;}}
   }
  }
  const key=s.turn==='human'?`${s.rngSeed}:rps-help:${s.round}`:`${s.rngSeed}:rps-ai:${s.round}`,o=buildRpsObservation(s,s.turn),action=chooseRpsMove({...o,difficulty:s.turn==='human'?'god':s.difficulty},createSeededRng(key));s=playRpsMove(s,s.turn,action);
 }
}
for(const focus of ['rps-capture','rps-hold'])if(!fixtures.some(f=>f.focus===focus))throw Error(`No legal ${focus} checkpoint found.`);
writeFileSync(new URL('feature-fixtures-rps.json',root),JSON.stringify(fixtures));writeFileSync(new URL('feature-fixtures-rps-summary.json',root),JSON.stringify(fixtures.map(({data:_,...rest})=>rest),null,2));console.log(JSON.stringify(fixtures.map(f=>({focus:f.focus,seed:f.seed,round:f.legalSetup.round,action:f.action})),null,2));
