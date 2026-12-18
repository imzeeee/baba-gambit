import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import '../../src/v40/bootstrap';
import {createConfiguredSeason} from '../../src/season/engine';
import {createSeasonConfig} from '../../src/v2/types';
import {ensureGameRuntime} from '../../src/v40/registry';
import {brainPlayers} from '../../src/ai/kernel/bridge';
import {neutralProfiler} from '../../src/ai/kernel/profiler';
import {ensureM2} from '../../src/m2/engine';
import {ensureCampaignPsychology} from '../../src/v3/psychology/campaign';
import {readComicStory} from '../../src/v3/presentation/comicState';
import {startColdroom} from '../../src/story/campaign';
import {COLDROOM_LIBRARY_KEY} from '../../src/story/library';
import {STICKERS,STICKER_STORAGE_KEY,emptyStickerBook} from '../../src/archive/stickerBook';
import {PREFERENCES_STORAGE_KEY,PRESENTATION_SETTINGS_KEY} from '../../src/store/usePreferencesStore';
import {ROUND_RECAP_SETTINGS_KEY} from '../../src/v341/recapPreferences';
import {createSaveRecord,emptySaveSlots,parseSaveSlots,SAVE_SLOT_IDS,SAVE_STORAGE_KEY,serializeSaveSlots,type RunSnapshot} from '../../src/v2/saves';
import {createProgressStore} from '../../src/store/useProgressStore';
import type {SeasonState} from '../../src/types/season';
import type {PluginRuntimeSnapshot} from '../../src/v2/pluginTypes';

/** Official save-codec fixtures in disposable browser profiles, never player storage. */
const root=new URL('../../artifacts/v4.8-qa/',import.meta.url);mkdirSync(root,{recursive:true});
const at='2026-12-14T00:00:00.000Z';
function season(id:string):SeasonState {
 let s=startColdroom(createConfiguredSeason(`qa48-${id}`,createSeasonConfig({mode:'grand_5d',difficulty:'rookie',rngSeed:480048,modifierMode:'off',skipStory:true,playMode:'story'})));
 s=ensureCampaignPsychology(ensureM2(s));
 return {...s,storyState:{...s.storyState!,queue:[],seenPrologue:true},
  prologue:{version:1,stage:'complete',panel:7},presentation:{version:1,seenIds:[`${s.sessionId}:opening-comic`],queue:[],comic:readComicStory({version:1,introStep:7,signed:true})},
  m2:{...s.m2!,storyQueue:[]},...(s.mainline?{mainline:{...s.mainline,queue:[]}}:{})};
}
function bank(s:SeasonState,runtime?:PluginRuntimeSnapshot){
 const slots=emptySaveSlots();
 for(const [i,id]of SAVE_SLOT_IDS.entries()){
  const snapshot:RunSnapshot={season:id==='autosave'?s:season(`manual-${id}`),runtimeSnapshots:runtime&&id==='autosave'?{[runtime.matchId]:runtime}:{},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:i+1};
  slots[id]=createSaveRecord(id,snapshot,at);
 }
 const encoded=serializeSaveSlots(slots),read=parseSaveSlots(encoded);
 if(read.notice||SAVE_SLOT_IDS.some(id=>!read.slots[id]))throw Error('Official four-slot readback failed '+read.notice);
 return encoded;
}
function dataFor(s:SeasonState,runtime?:PluginRuntimeSnapshot,unlocked=false):Record<string,string>{
 const stickers=emptyStickerBook();if(unlocked)for(const item of STICKERS)stickers.unlocked[item.id]={id:item.id,unlockedAt:Date.parse(at),eventId:`qa48:${item.id}`};
 const data:Record<string,string>={
 [SAVE_STORAGE_KEY]:bank(s,runtime),[PREFERENCES_STORAGE_KEY]:JSON.stringify({version:1,state:{soundEnabled:false}}),
 [PRESENTATION_SETTINGS_KEY]:JSON.stringify({version:1,state:{bgmEnabled:false,sfxEnabled:false,bgmVolume:.38,sfxVolume:.8,reducedMotion:true,aiSpeed:'1x'}}),
 [ROUND_RECAP_SETTINGS_KEY]:JSON.stringify({version:1,state:{popupsEnabled:true}}),
 [STICKER_STORAGE_KEY]:JSON.stringify(stickers),[COLDROOM_LIBRARY_KEY]:JSON.stringify({nodes:['prologue'],roster:{},receipts:[],unlockedBanterIds:[],unlockedEndingIds:[],...(unlocked?{roster:Object.fromEntries(s.players.map(p=>[p.id,{appearances:2,eliminations:0}]))}:{})}),
 'black-box-protocol-quicklook-v31':JSON.stringify({version:1,state:{version:1,suppressGlobal:true,seen:[],suppressedRuns:[]}})};
 const storage={getItem:(k:string)=>data[k]??null,setItem:(k:string,v:string)=>{data[k]=v;},removeItem:(k:string)=>{delete data[k];}};createProgressStore({storage}).getState().setPureUnlocked(true);
 return data;
}
const fixtures:Record<string,{data:Record<string,string>}>= {fresh:{data:dataFor(season('fresh'))},fullBook:{data:dataFor(season('book'),undefined,true)}};
for(const id of ['blindAuction','blackAndWhite']){
 const {plugin}=await ensureGameRuntime(id);let s=season(id);const main=plugin.kind==='MAIN_MATCH';
 s={...s,phase:main?'MAIN_MATCH':'DEATH_MATCH',mainMatchId:`${s.sessionId}-main-1`,...(main?{mainSchedule:[id,...s.mainSchedule!.filter(g=>g!==id)].slice(0,5)}:{duelId:1,deathGameId:id,eliminationPair:['human',s.players.find(p=>!p.isHuman)!.id] as [string,string]})};
 const players=brainPlayers(main?s.players:s.players.filter(p=>s.eliminationPair!.includes(p.id)),neutralProfiler()),matchId=main?s.mainMatchId:`${s.sessionId}-duel-1`;
 let state=plugin.createInitialState({players,relationships:s.relationships,contracts:[],socialSignals:[],day:1,matchId,difficulty:'rookie',rngSeed:480048,m2Enabled:true} as never);
 if(id==='blackAndWhite')state=(state as {match:unknown}).match;
 const runtime:PluginRuntimeSnapshot={pluginId:id,matchId,state,rngStep:0,profileDelta:{},ui:{participantIds:players.map(p=>p.id),roundRecap:{version:1,last:null,dismissedIds:[]},aiKernel:{version:1,profile:neutralProfiler()}}};
 fixtures[id]={data:dataFor(s,runtime)};
}
writeFileSync(new URL('fixtures.json',root),JSON.stringify({version:JSON.parse(readFileSync(new URL('../../package.json',import.meta.url),'utf8')).version,
 scope:'Official four-slot checkpoints and supplied gallery unlocks, not natural achievement acquisition or sixty completed seasons.',fixtures,
 keys:{save:SAVE_STORAGE_KEY,stickers:STICKER_STORAGE_KEY,library:COLDROOM_LIBRARY_KEY,presentation:PRESENTATION_SETTINGS_KEY,recap:ROUND_RECAP_SETTINGS_KEY}},null,2));
console.log('v4.8 official four-slot fixtures: '+Object.keys(fixtures).join(', '));
