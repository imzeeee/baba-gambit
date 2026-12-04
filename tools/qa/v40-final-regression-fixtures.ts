import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import '../../src/v40/bootstrap';
import './v33-phase-fixtures';
import {ensureGameRuntime} from '../../src/v40/registry';
import {createConfiguredSeason} from '../../src/season/engine';
import {createSeasonConfig} from '../../src/v2/types';
import {createSaveStore} from '../../src/store/useSaveStore';
import {createProgressStore} from '../../src/store/useProgressStore';
import {SAVE_SLOT_IDS,type RunSnapshot} from '../../src/v2/saves';
import {ensureCampaignPsychology} from '../../src/v3/psychology/campaign';
import {ensureM2} from '../../src/m2/engine';
import {readComicStory} from '../../src/v3/presentation/comicState';
import {PREFERENCES_STORAGE_KEY,PRESENTATION_SETTINGS_KEY} from '../../src/store/usePreferencesStore';
import {ROUND_RECAP_SETTINGS_KEY} from '../../src/v341/recapPreferences';
import type {PluginRuntimeSnapshot,MainMatchInitContext,DeathMatchInitContext} from '../../src/v2/pluginTypes';
const root=new URL('../../artifacts/v4.0-qa/',import.meta.url);mkdirSync(root,{recursive:true});
const old=JSON.parse(readFileSync(new URL('../../artifacts/v3.3-qa/phase-fixtures.json',import.meta.url),'utf8'));
const settings={
 [PREFERENCES_STORAGE_KEY]:JSON.stringify({version:1,state:{soundEnabled:false}}),
 [PRESENTATION_SETTINGS_KEY]:JSON.stringify({version:1,state:{bgmEnabled:false,sfxEnabled:false,bgmVolume:.38,sfxVolume:.8,reducedMotion:true}}),
 'black-box-protocol-quicklook-v31':JSON.stringify({version:1,state:{version:1,suppressGlobal:true,seen:[],suppressedRuns:[]}}),
 [ROUND_RECAP_SETTINGS_KEY]:JSON.stringify({version:1,state:{popupsEnabled:true}}),
 'qa-v4-final-legacy-sentinel':'keep-old-archives-and-settings',
};
function pack(snapshot:RunSnapshot){const data:Record<string,string>={...settings},storage={getItem:(k:string)=>data[k]??null,setItem:(k:string,v:string)=>{data[k]=v;},removeItem:(k:string)=>{delete data[k];}};createProgressStore({storage}).getState().setPureUnlocked(true);const store=createSaveStore({storage,now:()=>Date.UTC(2026,11,4)});for(const slot of SAVE_SLOT_IDS)if(!store.getState().save(slot,snapshot))throw Error(`${slot}: ${store.getState().notice}`);for(const slot of SAVE_SLOT_IDS)if(!store.getState().load(slot))throw Error(`Official restore failed ${slot}`);return data;}
const fixtures:Record<string,{data:Record<string,string>;expected?:unknown}>={};
for(const id of ['social','room-hall','night-ordinary','night-isolated','nomination','choice']){const data=old.fixtures[id].data,snapshot=JSON.parse(data['black-box-protocol-saves-v2']).slots.autosave.snapshot as RunSnapshot;fixtures[id]={data:pack(snapshot),expected:old.fixtures[id].expected};}
for(const id of ['blackAndWhite','minorityGame','twelveShogi']){
 const module=await ensureGameRuntime(id),seed=4400+(id==='blackAndWhite'?1:id==='minorityGame'?2:3);let season=createConfiguredSeason(`qa40-final-legacy-${id}`,createSeasonConfig({mode:'compact_3d',difficulty:'rookie',rngSeed:seed,modifierMode:'off',skipStory:true}));
 season={...season,players:season.players.map(p=>({...p,pieces:Array.from({length:3},(_,i)=>({id:`legacy:${id}:${p.id}:${i}`,source:'TRADE'as const,glyphId:'NONE'as const,isFlipped:false,rotation:0 as const}))})),prologue:{version:1,stage:'complete',panel:7},presentation:{version:1,seenIds:[`${season.sessionId}:opening-comic`],queue:[],comic:readComicStory({version:1,introStep:7,signed:true})}};
 season=ensureCampaignPsychology(ensureM2(season));season={...season,m2:{...season.m2!,storyQueue:[]}};
 const matchId=`${season.sessionId}-${id==='minorityGame'?'main':'duel'}-1`,players=id==='minorityGame'?season.players:season.players.filter(p=>p.isHuman||p.id===season.players.find(p=>!p.isHuman)!.id);
 season=id==='minorityGame'?{...season,phase:'MAIN_MATCH',mainMatchId:matchId,mainSchedule:['minorityGame',...season.mainSchedule!.filter(g=>g!=='minorityGame')].slice(0,3)}:{...season,phase:'DEATH_MATCH',duelId:1,deathGameId:id,eliminationPair:[players[0]!.id,players[1]!.id]};
 const context={players,relationships:season.relationships,contracts:[],socialSignals:[],day:1,matchId,rngSeed:seed,difficulty:'rookie',m2Enabled:true} as MainMatchInitContext&DeathMatchInitContext,created=module.plugin.createInitialState(context as never),state=id==='blackAndWhite'?(created as {match:unknown}).match:created,runtime:PluginRuntimeSnapshot={pluginId:id,matchId,state,rngStep:0,profileDelta:{},ui:{participantIds:players.map(p=>p.id),roundRecap:{version:1,last:null,dismissedIds:[]}}};
 fixtures[id]={data:pack({season,runtimeSnapshots:{[matchId]:runtime},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:1}),expected:{matchId,phase:season.phase}};
}
writeFileSync(new URL('final-regression-fixtures.json',root),JSON.stringify({version:'4.0.0',rooms:old.rooms,fixtures}));console.log(`Final regression: ${Object.keys(fixtures).length} official four-slot fixtures.`);
