import {mkdirSync,writeFileSync} from 'node:fs';
import '../../src/v40/bootstrap';
import {ensureGameRuntime} from '../../src/v40/registry';
import {createConfiguredSeason} from '../../src/season/engine';
import {createSeasonConfig} from '../../src/v2/types';
import {startColdroom} from '../../src/story/campaign';
import {activateBackground} from '../../src/v32/backgroundCampaign';
import {ensureM2} from '../../src/m2/engine';
import {ensureCampaignPsychology} from '../../src/v3/psychology/campaign';
import {createSaveStore} from '../../src/store/useSaveStore';
import {SAVE_SLOT_IDS,type RunSnapshot} from '../../src/v2/saves';
import {BUCKSHOT_ITEMS,type BuckshotState} from '../../src/minigames/buckshotRoulette/engine';
import {TOOLTIP_CATALOG,GAME_TOOLTIP_COVERAGE,TOOLTIP_GLOBAL_COVERAGE} from '../../src/data/tooltipCatalog';
import {GAME_CATALOGUE} from '../../src/v40/catalog';
import type {SeasonState} from '../../src/types/season';
import {PREFERENCES_STORAGE_KEY,PRESENTATION_SETTINGS_KEY} from '../../src/store/usePreferencesStore';
const root=new URL('../../artifacts/v4.2.2-qa/',import.meta.url);mkdirSync(root,{recursive:true});
function base(seed:number,id:string):SeasonState{let s=startColdroom(createConfiguredSeason(`qa422-${id}-${seed}`,createSeasonConfig({mode:'compact_3d',difficulty:'rookie',rngSeed:seed,modifierMode:'off',skipStory:true})));s=ensureM2(ensureCampaignPsychology(s));return {...s,players:s.players.map(p=>({...p,pieces:Array.from({length:5},(_,i)=>({id:`${id}-${p.id}-${i}`,source:'TRADE' as const,glyphId:'NONE' as const,isFlipped:false,rotation:0 as const}))}))};}
function save(season:SeasonState,runtime?:RunSnapshot['runtimeSnapshots'][string]){
 const data:Record<string,string>={
  [PREFERENCES_STORAGE_KEY]:JSON.stringify({version:1,state:{soundEnabled:false}}),
  [PRESENTATION_SETTINGS_KEY]:JSON.stringify({version:1,state:{bgmEnabled:false,sfxEnabled:false,bgmVolume:.38,sfxVolume:.8,reducedMotion:true}}),
  'black-box-protocol-quicklook-v31':JSON.stringify({version:1,state:{version:1,suppressGlobal:true,seen:[],suppressedRuns:[]}}),
 };
 const storage={getItem:(k:string)=>data[k]??null,setItem:(k:string,v:string)=>{data[k]=v;},removeItem:(k:string)=>{delete data[k];}},store=createSaveStore({storage});
 const snapshot:RunSnapshot={season,runtimeSnapshots:runtime?{[runtime.matchId]:runtime}:{},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:1};
 for(const slot of SAVE_SLOT_IDS){if(!store.getState().save(slot,snapshot))throw Error(store.getState().notice??'Invalid checkpoint');if(!store.getState().load(slot))throw Error('Checkpoint failed official read-back');}
 return data;
}
const fixtures:Record<string,unknown>={};
for(const gameId of ['buckshotRoulette','doubleSidedPoker','dotty','pointRoulette','airPoker']){
 const plugin=(await ensureGameRuntime(gameId)).plugin;
 const wanted=gameId==='buckshotRoulette'?[...BUCKSHOT_ITEMS]:['representative'];
 for(const item of wanted){
  for(let seed=42200;seed<43200;seed++){
   let season=base(seed,`${gameId}-${item}`);const main=plugin.kind==='MAIN_MATCH',matchId=main?`${season.sessionId}-main-1`:`${season.sessionId}-duel-1`;
   season={...season,phase:main?'MAIN_MATCH':'DEATH_MATCH',mainMatchId:main?matchId:season.mainMatchId,...(main?{mainSchedule:[gameId,...season.mainSchedule!.filter(id=>id!==gameId)].slice(0,3)}:{duelId:1,deathGameId:gameId,eliminationPair:['human',season.players.find(p=>!p.isHuman)!.id] as [string,string]})};
   const players=main?season.players:season.players.filter(p=>season.eliminationPair!.includes(p.id));
   const state=plugin.createInitialState({players,relationships:season.relationships,contracts:[],socialSignals:[],day:1,matchId,rngSeed:seed,difficulty:'rookie',m2Enabled:true} as never);
   if(gameId==='buckshotRoulette'&&!(state as BuckshotState).items.human!.includes(item as typeof BUCKSHOT_ITEMS[number]))continue;
   const runtime={pluginId:gameId,matchId,state,rngStep:0,profileDelta:{}};
   fixtures[`${gameId}-${item}`]={gameId,item,seed,data:save(season,runtime)};break;
  }
  if(!fixtures[`${gameId}-${item}`])throw Error('No legal seeded item checkpoint: '+item);
 }
}
for(const id of ['forensic_auditor','debt_broker','insolvency_risk'] as const){const s=activateBackground(base(422,id),id);fixtures[`quality-${id}`]={gameId:'social',quality:id,data:save(s)};}
writeFileSync(new URL('fixtures.json',root),JSON.stringify({fixtures,catalog:TOOLTIP_CATALOG,coverage:GAME_TOOLTIP_COVERAGE.map(row=>({...row,name:GAME_CATALOGUE.find(game=>game.id===row.gameId)!.name})),globalCoverage:TOOLTIP_GLOBAL_COVERAGE},null,2));
console.log('Official seeded tooltip checkpoints: '+Object.keys(fixtures).length);
