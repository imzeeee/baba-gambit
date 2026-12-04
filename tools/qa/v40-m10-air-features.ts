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
import {createAirPoker,chooseAirDecision,applyAirDecision,buildAirObservation,betAir,planAirCalamity,sealAirHand,advanceAir,selectedAirTarget,validateAirRuntime,airCombinations,type AirState} from '../../src/minigames/airPoker/engine';

const root=new URL('../../artifacts/v4.0-qa/',import.meta.url);mkdirSync(root,{recursive:true});await ensureGameRuntime('airPoker');
function base(seed:number):SeasonState {let s=createConfiguredSeason(`qa40m10-feature-air-${seed}`,createSeasonConfig({mode:'compact_3d',difficulty:'pro',rngSeed:seed,modifierMode:'off',skipStory:true,playMode:'pure'}));s={...s,players:s.players.map(p=>({...p,pieces:Array.from({length:5},(_,i)=>({id:`air-feature:${seed}:${p.id}:${i}`,source:'TRADE'as const,glyphId:'NONE'as const,isFlipped:false,rotation:0 as const}))})),prologue:{version:1,stage:'complete',panel:7},presentation:{version:1,seenIds:[`${s.sessionId}:opening-comic`],queue:[],comic:readComicStory({version:1,introStep:7,signed:true})}};s=ensureCampaignPsychology(ensureM2(s));return {...s,phase:'DEATH_MATCH',duelId:1,deathGameId:'airPoker',eliminationPair:['human',s.players.find(p=>!p.isHuman)!.id],m2:{...s.m2!,storyQueue:[]}};}
function save(season:SeasonState,state:AirState){const data:Record<string,string>={
 [PREFERENCES_STORAGE_KEY]:JSON.stringify({version:1,state:{soundEnabled:false}}),[PRESENTATION_SETTINGS_KEY]:JSON.stringify({version:1,state:{bgmEnabled:false,sfxEnabled:false,bgmVolume:.38,sfxVolume:.8,reducedMotion:true}}),
 'black-box-protocol-quicklook-v31':JSON.stringify({version:1,state:{version:1,suppressGlobal:true,seen:[],suppressedRuns:[]}}),[ROUND_RECAP_SETTINGS_KEY]:JSON.stringify({version:1,state:{popupsEnabled:true}}),'qa-legacy-m9-preserved':'old-progress-sentinel'};
 const storage={getItem:(k:string)=>data[k]??null,setItem:(k:string,v:string)=>{data[k]=v;},removeItem:(k:string)=>{delete data[k];}};createProgressStore({storage}).getState().setPureUnlocked(true);createMetaStore({storage,saveId:'m10-air-feature'}).getState().unlockNextArchive('m9-archive-retained');const preserved=Object.fromEntries([META_STORAGE_KEY,PREFERENCES_STORAGE_KEY,PRESENTATION_SETTINGS_KEY,'qa-legacy-m9-preserved'].map(k=>[k,data[k]]));
 const runtime:PluginRuntimeSnapshot={pluginId:'airPoker',matchId:state.matchId,state,rngStep:0,profileDelta:{},ui:{participantIds:state.players.map(p=>p.id),roundRecap:{version:1,last:null,dismissedIds:[]}}},snapshot:RunSnapshot={season,runtimeSnapshots:{[runtime.matchId]:runtime},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:1},store=createSaveStore({storage,now:()=>Date.UTC(2026,11,4)});
 for(const slot of SAVE_SLOT_IDS)if(!store.getState().save(slot,snapshot))throw Error(`${slot}: save rejected ${store.getState().notice}`);
 for(const slot of SAVE_SLOT_IDS)if(JSON.stringify(store.getState().load(slot)?.runtimeSnapshots[state.matchId]?.state)!==JSON.stringify(state))throw Error(`${slot}: strict official read changed checkpoint`);
 for(const[k,v]of Object.entries(preserved))if(data[k]!==v)throw Error(`${k}: previous storage changed`);return data;
}
const fixtures:Record<string,unknown>[]=[];
for(let seed=0;seed<70&&fixtures.length<2;seed++){
 const season=base(seed),players=season.players.filter(p=>season.eliminationPair!.includes(p.id)),matchId=`${season.sessionId}-duel-1`;let s=createAirPoker({players,contracts:[],day:1,matchId,rngSeed:seed,difficulty:'pro'});
 for(let step=0;step<100&&s.status!=='FINISHED';step++){
  if(s.status==='ROUND_RESULT'){s=advanceAir(s);continue;}
  if(s.turn==='human'&&s.status==='BETTING'){
   if(!fixtures.some(f=>f.focus==='air-fold-concealed')){const after=betAir(s,'human','FOLD');if(!validateAirRuntime(s)||!validateAirRuntime(after)||after.history.at(-1)!.hands!==null)throw Error('Invalid legal fold trajectory.');fixtures.push({id:'airPoker',key:`air-${seed}-fold`,name:'空气扑克',kind:'DEATH_MATCH',seed,focus:'air-fold-concealed',action:{submit:'air-fold',skipPeekBeforeAction:true,expected:{foldedId:'human',hiddenHands:true}},legalSetup:{seed,commands:s.commands,round:s.round},data:save(season,s)});}
   if(!s.loopholes?.uses.some(u=>u.round===s.round&&u.humanId==='human'))s=planAirCalamity(s,'human');
   const o=buildAirObservation(s,'human');s=betAir(s,'human',o.owed?'CALL':'CHECK');continue;
  }
  if(s.turn==='human'&&s.status==='ASSEMBLE'){
   // The selected hand uses only the player's pool, public target and own future targets.
   // Enemy private five-card choice is never read to choose or alter this hand.
   const target=selectedAirTarget(s,'human')!,future=s.metals.human!.filter(m=>m.id!==s.selected.human).map(m=>m.sum),cards=airCombinations(s.pools.human!,target,future,[])[0]!,after=sealAirHand(s,'human',cards),h=after.history.at(-1);
   if(h?.round===s.round&&h.winnerId==='human'&&h.calamity&&h.penalty>0&&after.loopholes?.uses.some(u=>u.round===s.round&&u.benefit)&&!fixtures.some(f=>f.focus==='air-calamity')){
    if(!validateAirRuntime(s)||!validateAirRuntime(after))throw Error('Calamity checkpoint fails legal command replay.');
    fixtures.push({id:'airPoker',key:`air-${seed}-calamity`,name:'空气扑克',kind:'DEATH_MATCH',seed,focus:'air-calamity',action:{clicks:['air-strongest'],submit:'air-hand-submit',skipPeekBeforeAction:true,expected:{winnerId:'human',calamity:true,penalty:h.penalty,loophole:true}},legalSetup:{seed,commands:s.commands,round:s.round},data:save(season,s)});
   }s=after;continue;
  }
  s=applyAirDecision(s,s.turn,chooseAirDecision(buildAirObservation(s,s.turn),createSeededRng(`${s.rngSeed}:air:ai:${s.round}:${s.commands.length}`)));
 }
}
if(fixtures.length!==2)throw Error('Could not find both fair legal calamity and concealed fold fixtures.');writeFileSync(new URL('feature-fixtures-air.json',root),JSON.stringify(fixtures));writeFileSync(new URL('feature-fixtures-air-summary.json',root),JSON.stringify(fixtures.map(({data:_,...f})=>f),null,2));console.log(JSON.stringify(fixtures.map(({data:_,...f})=>f),null,2));
