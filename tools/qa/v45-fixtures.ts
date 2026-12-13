import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import '../../src/v40/bootstrap';
import {createConfiguredSeason,enterMainMatch,completeMainMatch,getSeasonMainGameId,pickEliminationOpponent} from '../../src/season/engine';
import {createSeasonConfig} from '../../src/v2/types';
import {createTrackedRng} from '../../src/v2/random';
import {createSeededRng} from '../../src/utils/rng';
import {createFoodSeasonPlayers} from '../../src/story/foodRoster';
import {startColdroom} from '../../src/story/campaign';
import {createRelationshipMatrix} from '../../src/ai/relationships';
import {ensureM2} from '../../src/m2/engine';
import {ensureCampaignPsychology} from '../../src/v3/psychology/campaign';
import {createSeasonTelemetry} from '../../src/story/seasonEndings';
import {INGREDIENT_BANTER,readIngredientBanterProgress,selectIngredientBanter} from '../../src/story/ingredientBanter';
import {PREFERENCES_STORAGE_KEY,PRESENTATION_SETTINGS_KEY} from '../../src/store/usePreferencesStore';
import {createSaveRecord,emptySaveSlots,parseSaveSlots,SAVE_SLOT_IDS,SAVE_STORAGE_KEY,serializeSaveSlots,type RunSnapshot} from '../../src/v2/saves';
import type {SeasonState} from '../../src/types/season';

/** Official checkpoint APIs in a new isolated profile; never a claim of natural full-season play. */
const root=new URL('../../artifacts/v4.5-qa/',import.meta.url);mkdirSync(root,{recursive:true});
const libraryKey='black-box-coldroom-library-v1';
const firstRoster=['lin-mo','xia-zhi','lu-xiao','blue-cheese','solo-garlic','golden-durian','su-wan'];
const secondRoster=['frost-saury','fresh-lemon','gu-an','soft-tofu','chen-yu','zhou-mingyuan','nine-lotus'];
const stats={bluffsAttempted:0,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:0};
function base(seed:number,id:string,roster=firstRoster):SeasonState {
 let season=startColdroom(createConfiguredSeason(`qa45-${id}-${seed}`,createSeasonConfig({mode:'grand_5d',difficulty:'rookie',rngSeed:seed,modifierMode:'off',skipStory:false,playMode:'story'})));
 const players=createFoodSeasonPlayers(8,createSeededRng(seed),roster).map(player=>({...player,pieces:Array.from({length:5},(_,i)=>({id:`qa45-${id}-${player.id}-${i}`,source:'TRADE' as const,glyphId:'NONE' as const,isFlipped:false,rotation:0 as const}))}));
 season={...season,players,relationships:createRelationshipMatrix(players),contracts:[],m2:undefined,mainSchedule:['blindAuction',...season.mainSchedule!.filter(game=>game!=='blindAuction')].slice(0,5),
  backgroundPending:false,seasonTelemetry:createSeasonTelemetry(),seasonTelemetryComplete:true,seasonTelemetryEventIds:[],finalDeathMatchCount:0,ingredientBanter:readIngredientBanterProgress(undefined),
  storyState:{...season.storyState!,seenPrologue:true,queue:[],unlockedStoryNodes:['prologue'],lastAliveCount:8}};
 return ensureM2(ensureCampaignPsychology(season));
}
function data(season:SeasonState) {
 const snapshot:RunSnapshot={season,runtimeSnapshots:{},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:2};
 const slots=emptySaveSlots();
 for(const slot of SAVE_SLOT_IDS)slots[slot]=createSaveRecord(slot,snapshot,'2026-12-13T00:00:00.000Z');
 const encoded=serializeSaveSlots(slots),read=parseSaveSlots(encoded);
 if(read.notice||Object.values(read.slots).some(slot=>!slot))throw Error('v4.5 official save read-back failed: '+read.notice);
 return {
  [SAVE_STORAGE_KEY]:encoded,
  [PREFERENCES_STORAGE_KEY]:JSON.stringify({version:1,state:{soundEnabled:false}}),
  [PRESENTATION_SETTINGS_KEY]:JSON.stringify({version:1,state:{bgmEnabled:false,sfxEnabled:false,bgmVolume:.38,sfxVolume:.8,reducedMotion:true,aiSpeed:'1x'}}),
  'black-box-protocol-quicklook-v31':JSON.stringify({version:1,state:{version:1,suppressGlobal:true,seen:[],suppressedRuns:[]}}),
  [libraryKey]:JSON.stringify({nodes:['prologue'],roster:{},receipts:[],unlockedBanterIds:['ginger_lotus'],unlockedEndingIds:[]}),
 };
}
const expected=(season:SeasonState)=>{
 const banter=selectIngredientBanter({rngSeed:season.rngSeed!,round:season.day,aliveIds:season.players.filter(p=>p.isAlive).map(p=>p.id),nominatedIds:season.eliminationPair},season.ingredientBanter);
 if(!banter)throw Error('Fixture has no eligible rivalry');
 return {sessionId:season.sessionId,rngSeed:season.rngSeed,rngStep:season.rngStep,day:season.day,phase:season.phase,pair:season.eliminationPair,banterId:banter.id,lines:banter.lines.map(line=>line.text),participants:banter.participants};
};
function nomination(seed:number) {
 let season=base(seed,'npc-nomination');
 const stream=createTrackedRng(seed,season.rngStep);
 season={...enterMainMatch(season,stream.next),rngStep:stream.getStep()};
 const ranking=['human',...season.players.filter(p=>!p.isHuman&&p.id!=='lin-mo').map(p=>p.id),'lin-mo'];
 return completeMainMatch(season,{gameId:getSeasonMainGameId(season),matchId:season.mainMatchId,rankingIds:ranking,winnerIds:['human'],loserId:'lin-mo',pieceRewards:{},playerStatsDelta:stats,breaches:[],summaryLog:['正式排名检查点：霜降和牛垫底，等待其公开提名。']},season.mainMatchId);
}
function findNpcRivalry() {
 for(let seed=450100;seed<451100;seed++){
  const before=nomination(seed),stream=createTrackedRng(seed,before.rngStep);
  const after={...pickEliminationOpponent(before,undefined,stream.next),rngStep:stream.getStep()};
  if(after.eliminationPair?.includes('human'))continue;
  const banter=INGREDIENT_BANTER.find(entry=>entry.participants.every(id=>after.eliminationPair!.includes(id)));
  if(!banter)continue;
  if(after.phase!=='DEATH_MATCH_SELECT')throw Error('Expected genuine three-card nomination stage');
  return {before,after};
 }
 throw Error('Could not find an official deterministic NPC-vs-NPC rivalry nomination');
}
const lobby=base(450045,'lobby'),second=base(450046,'second-season',secondRoster),npc=findNpcRivalry();
const fixtures={
 lobby:{data:data(lobby),expected:expected(lobby)},
 secondSeason:{data:data(second),expected:expected(second)},
 npcNomination:{data:data(npc.before),selectedData:data(npc.after),expected:expected(npc.after),nominationButton:'让 霜降和牛 指定对手'},
};
const version=JSON.parse(readFileSync(new URL('../../package.json',import.meta.url),'utf8')).version;
writeFileSync(new URL('fixtures.json',root),JSON.stringify({version,milestone:'v4.5.0',fixtures},null,2));
console.log(JSON.stringify({version,scope:'two official eight-seat seasons and a genuine NPC nomination',fixtures:Object.fromEntries(Object.entries(fixtures).map(([id,fixture])=>[id,fixture.expected]))},null,2));
