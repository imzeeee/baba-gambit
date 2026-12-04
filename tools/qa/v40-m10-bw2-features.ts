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
import type {SeasonState} from '../../src/types/season';
import type {PluginRuntimeSnapshot} from '../../src/v2/pluginTypes';
import {createBw2,sealBw2Bid,revealBw2,advanceBw2,planBw2LampBluff,validateBw2Runtime,type Bw2State} from '../../src/minigames/blackWhite2/engine';

/** Checkpoints use full legal command replay and every official slot serializer. */
const root=new URL('../../artifacts/v4.0-qa/',import.meta.url);mkdirSync(root,{recursive:true});
await ensureGameRuntime('blackWhite2');
function base(seed:number):SeasonState {let s=createConfiguredSeason(`qa40m10-feature-bw2-${seed}`,createSeasonConfig({mode:'compact_3d',difficulty:'pro',rngSeed:seed,modifierMode:'off',skipStory:true,playMode:'pure'}));s={...s,players:s.players.map(p=>({...p,pieces:Array.from({length:5},(_,i)=>({id:`bw2-feature:${seed}:${p.id}:${i}`,source:'TRADE'as const,glyphId:'NONE'as const,isFlipped:false,rotation:0 as const}))})),prologue:{version:1,stage:'complete',panel:7},presentation:{version:1,seenIds:[`${s.sessionId}:opening-comic`],queue:[],comic:readComicStory({version:1,introStep:7,signed:true})}};s=ensureCampaignPsychology(ensureM2(s));return {...s,phase:'DEATH_MATCH',duelId:1,deathGameId:'blackWhite2',eliminationPair:['human',s.players.find(p=>!p.isHuman)!.id],m2:{...s.m2!,storyQueue:[]}};}
function save(season:SeasonState,state:Bw2State){const data:Record<string,string>={
 [PREFERENCES_STORAGE_KEY]:JSON.stringify({version:1,state:{soundEnabled:false}}),[PRESENTATION_SETTINGS_KEY]:JSON.stringify({version:1,state:{bgmEnabled:false,sfxEnabled:false,bgmVolume:.38,sfxVolume:.8,reducedMotion:true}}),
 'black-box-protocol-quicklook-v31':JSON.stringify({version:1,state:{version:1,suppressGlobal:true,seen:[],suppressedRuns:[]}}),[ROUND_RECAP_SETTINGS_KEY]:JSON.stringify({version:1,state:{popupsEnabled:true}}),'qa-legacy-m9-preserved':'old-progress-sentinel'};
 const storage={getItem:(k:string)=>data[k]??null,setItem:(k:string,v:string)=>{data[k]=v;},removeItem:(k:string)=>{delete data[k];}};createProgressStore({storage}).getState().setPureUnlocked(true);createMetaStore({storage,saveId:'m10-bw2-feature'}).getState().unlockNextArchive('m9-archive-retained');const preserved=Object.fromEntries([META_STORAGE_KEY,PREFERENCES_STORAGE_KEY,PRESENTATION_SETTINGS_KEY,'qa-legacy-m9-preserved'].map(k=>[k,data[k]]));
 const runtime:PluginRuntimeSnapshot={pluginId:'blackWhite2',matchId:state.matchId,state,rngStep:0,profileDelta:{},ui:{participantIds:state.players.map(p=>p.id),roundRecap:{version:1,last:null,dismissedIds:[]}}},snapshot:RunSnapshot={season,runtimeSnapshots:{[runtime.matchId]:runtime},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:1},store=createSaveStore({storage,now:()=>Date.UTC(2026,11,4)});
 for(const slot of SAVE_SLOT_IDS)if(!store.getState().save(slot,snapshot))throw Error(`${slot}: save rejected ${store.getState().notice}`);
 for(const slot of SAVE_SLOT_IDS)if(JSON.stringify(store.getState().load(slot)?.runtimeSnapshots[state.matchId]?.state)!==JSON.stringify(state))throw Error(`${slot}: strict official read changed checkpoint`);
 for(const[k,v]of Object.entries(preserved))if(data[k]!==v)throw Error(`${k}: previous storage changed`);return data;
}
const fixtures:Record<string,unknown>[]=[];
for(let seed=0;seed<100&&fixtures.length<2;seed++){
 const season=base(seed),players=season.players.filter(p=>season.eliminationPair!.includes(p.id)),matchId=`${season.sessionId}-duel-1`;let s=createBw2({players,contracts:[],day:1,matchId,rngSeed:seed,difficulty:'pro'}),enemy=players.find(p=>!p.isHuman)!.id;
 if(s.turn==='human'&&!fixtures.some(f=>f.focus==='bw2-lamp-boundary')){
  s=sealBw2Bid(s,'human',39);s=sealBw2Bid(s,enemy,11);s=advanceBw2(revealBw2(s));s=planBw2LampBluff(s,'human');s=sealBw2Bid(s,'human',1);s=sealBw2Bid(s,enemy,20);
  const after=revealBw2(s);if(!validateBw2Runtime(s)||!after.loopholes?.uses[0]?.benefit)throw Error('Boundary trajectory was not legal and beneficial.');
  fixtures.push({id:'blackWhite2',key:`bw2-${seed}-lamp-boundary`,name:'黑与白II',kind:'DEATH_MATCH',seed,focus:'bw2-lamp-boundary',action:{submit:'bw2-reveal',peek:'bw2-peek',expected:{loophole:true,ownBefore:60,ownAfter:59,ownLamps:3,opponentColor:'WHITE',concealOpponentExact:true}},legalSetup:{seed,commands:s.commands,round:s.round},data:save(season,s)});
 }else if(s.turn!=='human'&&!fixtures.some(f=>f.focus==='bw2-coarse-range')){
  s=sealBw2Bid(s,enemy,28);if(!validateBw2Runtime(s))throw Error('Coarse receipt trajectory invalid.');
  fixtures.push({id:'blackWhite2',key:`bw2-${seed}-coarse-range`,name:'黑与白II',kind:'DEATH_MATCH',seed,focus:'bw2-coarse-range',action:{controls:[{kind:'input',testId:'bw2-bid',value:9}],submit:'bw2-submit',peek:'bw2-peek',reveal:'bw2-reveal',expected:{peek:'20–39',concealOpponentExact:true}},legalSetup:{seed,commands:s.commands,round:s.round},data:save(season,s)});
 }
}
if(fixtures.length!==2)throw Error('Missing seeded legal feature checkpoint.');
writeFileSync(new URL('feature-fixtures-bw2.json',root),JSON.stringify(fixtures));writeFileSync(new URL('feature-fixtures-bw2-summary.json',root),JSON.stringify(fixtures.map(({data:_,...f})=>f),null,2));console.log(JSON.stringify(fixtures.map(({data:_,...f})=>f),null,2));
