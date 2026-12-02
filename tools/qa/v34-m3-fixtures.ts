import {mkdirSync,writeFileSync} from 'node:fs';
import '../../src/m6/bootstrap';
import {createConfiguredSeason} from '../../src/season/engine';
import {createSeasonConfig} from '../../src/v2/types';
import {createSaveStore} from '../../src/store/useSaveStore';
import {createProgressStore} from '../../src/store/useProgressStore';
import {ensureM2} from '../../src/m2/engine';
import {ensureCampaignPsychology} from '../../src/v3/psychology/campaign';
import {getMainPlugin} from '../../src/minigames/registry';
import {createTrackedRng,deriveRngSeed} from '../../src/v2/random';
import type {MainMatchInitContext} from '../../src/v2/pluginTypes';
import {createAuditLedger,type AuditState} from '../../src/minigames/auditLedger/engine';
import {createSmuggling,lockSmugglingLoad,resolveNpcSmuggling,advanceSmugglingRound,resolveSmugglingInspection,offerSmugglingTip,currentSmugglingPlan} from '../../src/minigames/smuggling/engine';
const root=new URL('../../artifacts/v3.4-m3-qa/',import.meta.url);mkdirSync(root,{recursive:true});
const fixtures:Record<string,{data:Record<string,string>;seed:number;recipe:Record<string,unknown>}>= {};
for(const gameId of ['auditLedger','smuggling']){
 let seed=340301,season=createConfiguredSeason('placeholder',createSeasonConfig('grand_5d','pro',seed)),ctx:MainMatchInitContext,recipe:Record<string,unknown>={};
 for(let attempt=0;;attempt++){
  if(attempt>800)throw Error('No seed supplies the requested legitimate interaction coverage');seed=340301+attempt;
  season=createConfiguredSeason(`qa343-${gameId}`,createSeasonConfig({mode:'grand_5d',difficulty:'pro',rngSeed:seed,modifierMode:'off',playMode:'pure'}));
  season=ensureCampaignPsychology(ensureM2({...season,phase:'MAIN_MATCH',mainMatchId:`qa343-${gameId}-main-1`,mainSchedule:[gameId,...season.mainSchedule!.filter(id=>id!==gameId)].slice(0,5),players:season.players.map(p=>({...p,pieces:Array.from({length:4},(_,i)=>({id:`qa343-${gameId}-${p.id}-${i}`,source:'TRADE' as const,glyphId:'NONE' as const,isFlipped:false,rotation:0 as const}))}))}));
  for(const p of season.players.filter(p=>!p.isHuman)){season.relationships[p.id]!.human!.trust=80;if(p.psyche)p.psyche.trust=90;p.memory.trustTowardPlayer=80;}
  season.m2={...season.m2!,storyQueue:[]};
  ctx={players:season.players,contracts:season.contracts,relationships:season.relationships,socialSignals:[],day:1,matchId:season.mainMatchId,difficulty:'pro',rngSeed:deriveRngSeed(seed,'main-1'),m2Enabled:true};
  if(gameId==='auditLedger'){
   const s=createAuditLedger(ctx) as AuditState,b=s.briefs[0]!;if(!b.truth)continue;
   const normal=s.players.find(p=>!p.isHuman&&!b.fakerIds.includes(p.id))!;
   recipe={normalId:normal.id,fakerId:b.fakerIds[0],clause:b.fragments[normal.id]!.clauseIndex};break;
  }
  const rng=createTrackedRng(ctx.rngSeed!);let s=createSmuggling(ctx);
  s=resolveNpcSmuggling(lockSmugglingLoad(s,'human',0),rng.next);if(s.history[0]!.outcome!=='COMPENSATED')continue;
  s=advanceSmugglingRound(s,rng.next);s=resolveSmugglingInspection(s,'human','DOUBT',100);s=advanceSmugglingRound(s,rng.next);
  s=offerSmugglingTip(s,'human','PASS',rng.next);const tip=s.tips.at(-1)!;
  if(!tip.accepted||!tip.willHonor||!tip.willExpose)continue;
  recipe={teammateId:currentSmugglingPlan(s).smugglerId,buyerId:tip.inspectorId};break;
 }
 const data:Record<string,string>={
  'black-box-protocol-settings-v1':JSON.stringify({state:{soundEnabled:false,skipStory:true,reducedMotion:true},version:1}),
  'black-box-protocol-quicklook-v31':JSON.stringify({version:1,state:{version:1,suppressGlobal:true,seen:[],suppressedRuns:[]}}),
 };
 const storage={getItem:(k:string)=>data[k]??null,setItem:(k:string,v:string)=>{data[k]=v;},removeItem:(k:string)=>{delete data[k];}};
 createProgressStore({storage}).getState().setPureUnlocked(true);const store=createSaveStore({storage});
 const runtime={pluginId:gameId,matchId:season.mainMatchId,state:getMainPlugin(gameId).createInitialState(ctx!),rngStep:0,profileDelta:{}};
 const snapshot={season,runtimeSnapshots:{[season.mainMatchId]:runtime},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:1};
 for(const id of ['autosave','slot_1','slot_2','slot_3'] as const)if(!store.getState().save(id,snapshot))throw Error(`${gameId}: ${store.getState().notice}`);
 if(!store.getState().load('autosave'))throw Error('Fixture read-back failed');fixtures[gameId]={seed,data,recipe};
}
writeFileSync(new URL('fixtures.json',root),JSON.stringify(fixtures));console.log('M3 official four-slot fixtures saved/read; recipes cover real seeded events.');
