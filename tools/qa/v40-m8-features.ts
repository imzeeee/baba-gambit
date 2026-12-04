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
import {createHorrorRace,chooseHorrorSupport,buildHorrorObservation,chooseHorrorAction,sealHorrorVotes,advanceHorrorRound,validateHorrorRuntime,horrorTrapBenefit,type HorrorState,type HorrorAllocation} from '../../src/minigames/horrorRace/engine';
import {createPredictionRace,buildRaceObservation,chooseRaceAction,applyRaceAction,loadRaceCard,advancePredictionRound,moveRaceCars,validatePredictionRuntime,type PredictionState,type RaceAction} from '../../src/minigames/predictionRace/engine';

/** Legal engine commands only; the generator never replaces coins, support or track state. */
const root=new URL('../../artifacts/v4.0-m8-qa/',import.meta.url);mkdirSync(root,{recursive:true});
interface FeatureFixture {id:string;key:string;name:string;kind:'MAIN_MATCH';seed:number;focus:string;action:Record<string,unknown>;legalSetup:{seed:number;commands:unknown[];round:number};data:Record<string,string>}
const fixtures:FeatureFixture[]=[];
await ensureGameRuntime('horrorRace');await ensureGameRuntime('predictionRace');
function base(seed:number,gameId='horrorRace'):SeasonState {
 let s=createConfiguredSeason(`qa40m8-feature-${gameId}-${seed}`,createSeasonConfig({mode:'compact_3d',difficulty:'pro',rngSeed:seed,modifierMode:'off',skipStory:true,playMode:'pure'}));
 s={...s,players:s.players.map(p=>({...p,pieces:Array.from({length:5},(_,i)=>({id:`horror:${seed}:${p.id}:${i}`,source:'TRADE' as const,glyphId:'NONE' as const,isFlipped:false,rotation:0 as const}))})),prologue:{version:1,stage:'complete',panel:7},presentation:{version:1,seenIds:[`${s.sessionId}:opening-comic`],queue:[],comic:readComicStory({version:1,introStep:7,signed:true})}};
 s=ensureCampaignPsychology(ensureM2(s));return {...s,phase:'MAIN_MATCH',mainMatchId:`${s.sessionId}-main-1`,mainSchedule:[gameId,...s.mainSchedule!.filter(g=>g!==gameId)].slice(0,3),m2:{...s.m2!,storyQueue:[]}};
}
function save(season:SeasonState,state:HorrorState|PredictionState){
 const data:Record<string,string>={
  [PREFERENCES_STORAGE_KEY]:JSON.stringify({version:1,state:{soundEnabled:false}}),
  [PRESENTATION_SETTINGS_KEY]:JSON.stringify({version:1,state:{bgmEnabled:false,sfxEnabled:false,bgmVolume:.38,sfxVolume:.8,reducedMotion:true}}),
  'black-box-protocol-quicklook-v31':JSON.stringify({version:1,state:{version:1,suppressGlobal:true,seen:[],suppressedRuns:[]}}),
  [ROUND_RECAP_SETTINGS_KEY]:JSON.stringify({version:1,state:{popupsEnabled:true}}),
  'qa-legacy-m7-preserved':'old-progress-sentinel',
 };
 const storage={getItem:(k:string)=>data[k]??null,setItem:(k:string,v:string)=>{data[k]=v;},removeItem:(k:string)=>{delete data[k];}};
 createProgressStore({storage}).getState().setPureUnlocked(true);createMetaStore({storage,saveId:'m8-feature'}).getState().unlockNextArchive('m7-archive-retained');
 const preserved=Object.fromEntries([META_STORAGE_KEY,PREFERENCES_STORAGE_KEY,PRESENTATION_SETTINGS_KEY,'qa-legacy-m7-preserved'].map(key=>[key,data[key]]));
 const runtime:PluginRuntimeSnapshot={pluginId:state.gameId,matchId:state.matchId,state,rngStep:0,profileDelta:{},ui:{participantIds:state.players.map(p=>p.id),roundRecap:{version:1,last:null,dismissedIds:[]}}};
 const store=createSaveStore({storage,now:()=>Date.UTC(2026,11,3,0,0,0)}),snapshot:RunSnapshot={season,runtimeSnapshots:{[runtime.matchId]:runtime},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:1};
 for(const id of SAVE_SLOT_IDS)if(!store.getState().save(id,snapshot))throw Error(`horror/${id}: ${store.getState().notice}`);
 for(const id of SAVE_SLOT_IDS){const restored=store.getState().load(id);if(JSON.stringify(restored?.runtimeSnapshots[runtime.matchId]?.state)!==JSON.stringify(state))throw Error(`horror/${id}: official restore changed checkpoint`);}
 for(const[key,value]of Object.entries(preserved))if(data[key]!==value)throw Error(`Historical configuration changed: ${key}`);
 return data;
}
function record(season:SeasonState,s:HorrorState,focus:string,allocation:HorrorAllocation,result:HorrorState){
 if(!validateHorrorRuntime(s)||!validateHorrorRuntime(result))throw Error('Feature checkpoint did not replay legally.');
 const h=result.history.at(-1)!;
 fixtures.push({id:'horrorRace',key:`horrorRace-${s.rngSeed}-${focus}`,name:'恐怖竞速',kind:'MAIN_MATCH',seed:s.rngSeed,focus,
  action:{allocation,controls:allocation.map((value,i)=>({testId:`hr-zone-${i}`,value})),submit:'hr-vote',expected:h.zones.filter(z=>z.move).map(z=>({zone:z.zone,winner:z.winner,from:z.move!.from,to:z.move!.to,puddle:z.move!.puddle,carried:z.move!.moved.length-1,rejected:z.rejected})),trap:horrorTrapBenefit(h,s.humanId,s.supports[s.humanId]!)},
  legalSetup:{seed:s.rngSeed,commands:s.commands,round:s.round},data:save(season,s)});
}
// Evaluate full deterministic play. We inspect only already-resolved receipts to
// name representative examples; no hidden state is changed to force a mechanic.
for(let seed=0;seed<150&&(!fixtures.some(f=>f.focus==='tie-descent')||!fixtures.some(f=>f.focus==='puddle-stack'));seed++){
 const season=base(seed);let s=createHorrorRace({players:season.players,relationships:season.relationships,contracts:[],socialSignals:[],day:1,matchId:season.mainMatchId!,rngSeed:seed,difficulty:'pro'});
 s=chooseHorrorSupport(s,s.humanId,[0,2]);
 while(s.status!=='FINISHED'){
  if(s.status==='ROUND_RESULT'){s=advanceHorrorRound(s);continue;}
  const observation=buildHorrorObservation(s,s.turn),allocation=chooseHorrorAction(observation,createSeededRng(`${seed}:horror-feature:${s.round}:${s.turn}`)),next=sealHorrorVotes(s,s.turn,allocation);
  if(s.turn===s.humanId){const h=next.history.at(-1)!;
   if(!fixtures.some(f=>f.focus==='tie-descent')&&horrorTrapBenefit(h,s.humanId,s.supports[s.humanId]!))record(season,s,'tie-descent',allocation,next);
   if(!fixtures.some(f=>f.focus==='puddle-stack')&&h.zones.some(z=>z.move?.puddle&&z.move.moved.length>1))record(season,s,'puddle-stack',allocation,next);
  }
  s=next;
 }
}
for(const focus of ['tie-descent','puddle-stack'])if(!fixtures.some(f=>f.focus===focus))throw Error(`No legal feature fixture found: ${focus}`);

// Race search never reads any other seat's sealed rank. All candidate loads
// derive from the actor's won cards and visible slots, followed by public
// deterministic physics. Keep only candidates confirmed by a fully legal round.
function raceRoundEnd(s:PredictionState):PredictionState {let n=s;for(let i=0;i<80&&n.status==='LOADING';i++){
 const o=buildRaceObservation(n,n.turn),key=n.turn==='human'?`${n.rngSeed}:race-help:${n.commands.length}`:`${n.rngSeed}:race:${n.round}:${n.commands.length}`;n=applyRaceAction(n,n.turn,chooseRaceAction(o,createSeededRng(key)));
 }return n;}
for(let seed=0;seed<120&&(!fixtures.some(f=>f.focus==='race-crash')||!fixtures.some(f=>f.focus==='race-reverse'));seed++){
 const season=base(seed,'predictionRace');let s=createPredictionRace({players:season.players,relationships:season.relationships,contracts:[],socialSignals:[],day:1,matchId:season.mainMatchId!,rngSeed:seed,difficulty:'pro'});
 for(let step=0;step<800&&s.status!=='FINISHED';step++){
  if(s.status==='ROUND_RESULT'){s=advancePredictionRound(s);continue;}
  const o=buildRaceObservation(s,s.turn),rng=createSeededRng(`${seed}:race:${s.round}:${s.commands.length}`);
  if(s.status==='LOADING'&&s.turn==='human'){
   const options=o.ownInventory.flatMap((card,index)=>o.cars.filter(c=>!c.cooldown).flatMap(c=>c.slots.flatMap((v,slot)=>v===null&&c.slots[1-slot]!==null?[{card,index,targetId:c.id,slot:slot as 0|1}]:[])));
   for(const action of options){const cars=structuredClone(o.cars);cars.find(c=>c.id===action.targetId)!.slots[action.slot]=action.card;const physical=moveRaceCars(cars,[action.targetId],o.lanes,false).motions[0]!;
    for(const[focus,key]of [['race-crash','crashed'],['race-reverse','reversed']]as const){
     if(fixtures.some(f=>f.focus===focus)||!physical[key]||focus==='race-reverse'&&physical.after.position>=physical.before.position)continue;
     const n=raceRoundEnd(loadRaceCard(s,'human',action.index,action.targetId,action.slot)),h=n.history.at(-1),motion=h?.round===s.round?h.motions.find(m=>m.id===action.targetId):undefined;
     if(!motion?.[key]||focus==='race-reverse'&&motion.after.position>=motion.before.position)continue;if(!validatePredictionRuntime(s)||!validatePredictionRuntime(n))throw Error(`${focus}: failed strict legal replay`);
     fixtures.push({id:'predictionRace',key:`predictionRace-${seed}-${focus}`,name:'预测竞速',kind:'MAIN_MATCH',seed,focus,
      action:{index:action.index,targetId:action.targetId,slot:action.slot,controls:[{testId:'pr-load-card',value:action.index},{testId:'pr-load-target',value:action.targetId},{testId:'pr-load-slot',value:action.slot}],submit:'pr-load',expected:{targetId:motion.id,crashed:motion.crashed,reversed:motion.reversed,from:motion.before.position,to:motion.after.position,fromLane:motion.before.lane,toLane:motion.after.lane},followup:'pr-suggest',skipPeekBeforeAction:true},
      legalSetup:{seed,commands:s.commands,round:s.round},data:save(season,s)});
    }
   }
  }
  let action:RaceAction=chooseRaceAction(o,rng);
  // Public, seeded variety in the human's bid avoids a scripted unanimous
  // auction; it does not consult live opposing bids or private predictions.
  if(s.status==='BIDDING'&&s.turn==='human')action={kind:'BID',bid:{group:Math.floor(createSeededRng(`${seed}:race-feature-group:${s.round}`)()*4),card:o.ownCards.at(-1)!}};
  s=applyRaceAction(s,s.turn,action);
 }
}
for(const focus of ['race-crash','race-reverse'])if(!fixtures.some(f=>f.focus===focus))throw Error(`No legal feature fixture found: ${focus}`);
writeFileSync(new URL('feature-fixtures.json',root),JSON.stringify(fixtures));
writeFileSync(new URL('feature-fixtures-summary.json',root),JSON.stringify(fixtures.map(({id,seed,focus,action,legalSetup})=>({id,seed,focus,action,legalSetup})),null,2));
console.log(JSON.stringify(fixtures.map(f=>({id:f.id,seed:f.seed,focus:f.focus,round:f.legalSetup.round,commands:f.legalSetup.commands.length,action:f.action})),null,2));
