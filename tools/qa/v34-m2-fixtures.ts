import {mkdirSync,writeFileSync} from 'node:fs';
import '../../src/m6/bootstrap';
import {createConfiguredSeason} from '../../src/season/engine';
import {createSeasonConfig} from '../../src/v2/types';
import {createSaveStore} from '../../src/store/useSaveStore';
import {createProgressStore} from '../../src/store/useProgressStore';
import {ensureM2} from '../../src/m2/engine';
import {ensureCampaignPsychology} from '../../src/v3/psychology/campaign';
import {getMainPlugin} from '../../src/minigames/registry';
import {createTrackedRng} from '../../src/v2/random';
import {planLifetimeTrap,prepareLifetimeBids,type LifetimeState} from '../../src/minigames/lifetimeAuction/engine';
import type {MainMatchInitContext} from '../../src/v2/pluginTypes';
const root=new URL('../../artifacts/v3.4-m2-qa/',import.meta.url);mkdirSync(root,{recursive:true});
const fixtures:Record<string,{data:Record<string,string>;seed:number}>= {};
for(const gameId of ['uniqueMinimum','lifetimeAuction']){
  let seed=340201,season=createConfiguredSeason('placeholder',createSeasonConfig({mode:'grand_5d',difficulty:'pro',rngSeed:seed,modifierMode:'off',playMode:'pure'}));
  let context:MainMatchInitContext;
  for(let attempt=0;;attempt++){
    seed=340201+attempt;season=createConfiguredSeason(`qa342-${gameId}`,createSeasonConfig({mode:'grand_5d',difficulty:'pro',rngSeed:seed,modifierMode:'off',playMode:'pure'}));
    season=ensureCampaignPsychology(ensureM2({...season,phase:'MAIN_MATCH',mainMatchId:`qa342-${gameId}-main-1`,mainSchedule:[gameId,...season.mainSchedule!.filter(id=>id!==gameId)].slice(0,5),players:season.players.map(p=>({...p,pieces:Array.from({length:4},(_,i)=>({id:`qa342-${gameId}-${p.id}-${i}`,source:'TRADE' as const,glyphId:'NONE' as const,isFlipped:false,rotation:0 as const}))}))}));
    for(const p of season.players.filter(p=>!p.isHuman)){season.relationships[p.id]!.human!.trust=80;if(p.psyche)p.psyche.trust=90;p.memory.trustTowardPlayer=80;}
    if(gameId==='uniqueMinimum'){
      const a=season.players[1]!.id,b=season.players[2]!.id;
      season.contracts=[{id:'qa342-peer-collision',members:[a,b],scope:'NO_ATTACK',isBroken:false,plannedBetrayerIds:[],dayCreated:1,tactical:{proposalId:'qa342-collision',type:'unique_collision',roundsCovered:10}}];
    }
    season.m2={...season.m2!,storyQueue:[]};
    context={players:season.players,contracts:season.contracts,relationships:season.relationships,socialSignals:[],day:1,matchId:season.mainMatchId,difficulty:'pro',rngSeed:seed,m2Enabled:true};
    if(gameId!=='lifetimeAuction')break;
    const test=prepareLifetimeBids(planLifetimeTrap(getMainPlugin(gameId).createInitialState(context) as LifetimeState,'human'),createTrackedRng(seed).next);
    if(Object.values(test.bids).every(bid=>bid<10))break;
    if(attempt>300)throw Error('No deterministic cheap-win fixture found');
  }
  const data:Record<string,string>={
    'black-box-protocol-settings-v1':JSON.stringify({state:{soundEnabled:false,skipStory:true,reducedMotion:true},version:1}),
    'black-box-protocol-quicklook-v31':JSON.stringify({version:1,state:{version:1,suppressGlobal:true,seen:[],suppressedRuns:[]}}),
  };
  const storage={getItem:(k:string)=>data[k]??null,setItem:(k:string,v:string)=>{data[k]=v;},removeItem:(k:string)=>{delete data[k];}};
  createProgressStore({storage}).getState().setPureUnlocked(true);
  const store=createSaveStore({storage});
  const runtime={pluginId:gameId,matchId:season.mainMatchId,state:getMainPlugin(gameId).createInitialState(context!),rngStep:0,profileDelta:{}};
  const snapshot={season,runtimeSnapshots:{[season.mainMatchId]:runtime},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:1};
  for(const id of ['autosave','slot_1','slot_2','slot_3'] as const)if(!store.getState().save(id,snapshot))throw Error(`${gameId}: ${store.getState().notice}`);
  if(!store.getState().load('autosave'))throw Error('Fixture could not be read back');fixtures[gameId]={seed,data};
}
writeFileSync(new URL('fixtures.json',root),JSON.stringify(fixtures));console.log('M2 official fixtures saved and restored, including all manual slots.');
