import {mkdirSync,writeFileSync} from 'node:fs';
import {enableM5Plugins} from '../../src/m5/register';
import {createConfiguredSeason} from '../../src/season/engine';
import {createSeasonConfig} from '../../src/v2/types';
import {createSaveStore} from '../../src/store/useSaveStore';
import {createMetaStore} from '../../src/store/useMetaStore';
import {createProgressStore} from '../../src/store/useProgressStore';
import {activateBackground} from '../../src/v32/backgroundCampaign';
import {ensureM2} from '../../src/m2/engine';
import {readComicStory} from '../../src/v3/presentation/comicState';
import type {SeasonState} from '../../src/types/season';
import {createAuction,declareAuctionInterest,prepareAuctionBids,lockAuctionBid,resolveAuctionRound} from '../../src/minigames/blindAuction/engine';
import type {PluginRuntimeSnapshot} from '../../src/v2/pluginTypes';

enableM5Plugins();
const root=new URL('../../artifacts/v3.3-qa/',import.meta.url);mkdirSync(root,{recursive:true});
function make(mode:'grand_5d'|'compact_3d',day:number,phase:SeasonState['phase'],skipStory=false){
  const data:Record<string,string>={'black-box-protocol-settings-v1':JSON.stringify({state:{soundEnabled:false},version:1})};
  const storage={getItem:(key:string)=>data[key]??null,setItem:(key:string,value:string)=>{data[key]=value;},removeItem:(key:string)=>{delete data[key];}};
  const saver=createSaveStore({storage,now:()=>1796040000000}),meta=createMetaStore({storage,saveId:'qa33-meta'});
  for(let index=0;index<4;index++)meta.getState().unlockNextArchive(`qa33-log-${index}`);
  createProgressStore({storage}).getState().setPureUnlocked(true);
  let season=activateBackground(ensureM2(createConfiguredSeason(`qa33-${mode}-${day}-${phase}`,createSeasonConfig({mode,difficulty:'pro',rngSeed:330033,modifierMode:'off',skipStory}))),'forensic_auditor');
  season={...season,day,phase,prologue:{version:1,stage:'complete',panel:7},presentation:{version:1,seenIds:[`${season.sessionId}:opening-comic`],queue:[],comic:readComicStory({version:1,introStep:7,signed:true})},m2:undefined};season=ensureM2(season);season={...season,m2:{...season.m2!,storyQueue:[]}};
  let runtime:PluginRuntimeSnapshot|undefined;
  if(phase==='MAIN_MATCH'){
    season={...season,mainMatchId:`${season.sessionId}-main-${day}`,mainSchedule:season.mainSchedule!.map((id,index)=>index===day-1?'blindAuction':id)};
    if(mode==='grand_5d'&&day===3){
      let game=createAuction({players:season.players,relationships:season.relationships,contracts:[],socialSignals:[],day,matchId:season.mainMatchId,allowExpandedPlayers:true});
      game=resolveAuctionRound(lockAuctionBid(prepareAuctionBids(declareAuctionInterest(game,'human',true),()=>.4),'human',3));
      runtime={pluginId:'blindAuction',matchId:season.mainMatchId,state:game,rngStep:14,profileDelta:{}};
    }
  }
  if(day===(mode==='grand_5d'?5:3))season={...season,finalStage:'NONE',phase:'PRE_MATCH_SOCIAL'};
  if(phase==='NIGHT_SHIFT')season={...season,players:season.players.map(p=>p.isHuman?{...p,isDetained:true}:p)};
  for(const slot of ['slot_1','slot_2','slot_3','autosave'] as const){const selected={...season,sessionId:slot==='autosave'?season.sessionId:`qa33-${slot}`};if(!saver.getState().save(slot,{season:selected,runtimeSnapshots:slot==='autosave'&&runtime?{[runtime.matchId]:runtime}:{},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:3}))throw Error(`${mode}/day${day}/${slot}: ${saver.getState().notice??'Invalid v33 fixture'}`);}
  return data;
}
const fixtures:Record<string,Record<string,string>>={menu:make('grand_5d',1,'PRE_MATCH_SOCIAL',true)};
for(const mode of ['grand_5d','compact_3d'] as const){const final=mode==='grand_5d'?5:3;for(let day=1;day<=final;day++)fixtures[`${mode}-day${day}`]=make(mode,day,day===1||day===4?'NIGHT_SHIFT':day===2?'PRE_MATCH_SOCIAL':'MAIN_MATCH');}
writeFileSync(new URL('v33-fixtures.json',root),JSON.stringify(fixtures));
console.log(`${Object.keys(fixtures).length} validated v3.3 menu/mainline fixtures with 3 manual slots and 4 recovered Zhou records`);
