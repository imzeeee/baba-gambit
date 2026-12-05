import {mkdirSync,writeFileSync} from 'node:fs';
import '../../src/v40/bootstrap';
import {createConfiguredSeason,enterMainMatch,completeMainMatch,getEligibleOpponents,getSeasonMainGameId,pickEliminationOpponent} from '../../src/season/engine';
import {createSeasonConfig} from '../../src/v2/types';
import {createTrackedRng} from '../../src/v2/random';
import {createSaveRecord,emptySaveSlots,parseSaveSlots,SAVE_STORAGE_KEY,serializeSaveSlots,type RunSnapshot} from '../../src/v2/saves';
import {ensureM2} from '../../src/m2/engine';
import {ensureCampaignPsychology} from '../../src/v3/psychology/campaign';
import {startColdroom} from '../../src/story/campaign';
import {PREFERENCES_STORAGE_KEY,PRESENTATION_SETTINGS_KEY} from '../../src/store/usePreferencesStore';
import {listDeathMetadata} from '../../src/minigames/catalog';
import {recommendDeathGame} from '../../src/season/deathSelection';
import type {SeasonState} from '../../src/types/season';

const root=new URL('../../artifacts/death-choice-qa/',import.meta.url);mkdirSync(root,{recursive:true});
const pool=listDeathMetadata().map(game=>game.id);
if(pool.length!==30)throw Error('Expected the complete thirty-game knockout registry');
const fastGames=new Set(['blackAndWhite','indianPoker','dualCipher','limitedRps','liarsDice','twelveShogi','nineGridFlip','eCard','onePoker','zeroNim','gradation','monorail','pointOmok','handkerchief','dotty','blackWhite2']);
const stats={bluffsAttempted:0,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:0};
const settings={
  [PREFERENCES_STORAGE_KEY]:JSON.stringify({version:1,state:{soundEnabled:false}}),
  [PRESENTATION_SETTINGS_KEY]:JSON.stringify({version:1,state:{bgmEnabled:false,sfxEnabled:false,bgmVolume:.38,sfxVolume:.8,reducedMotion:true}}),
  'black-box-protocol-quicklook-v31':JSON.stringify({version:1,state:{version:1,suppressGlobal:true,seen:[],suppressedRuns:[]}}),
};

/** Prepare an authoritative post-main-result checkpoint, not a claimed natural full main-match run. */
function nomination(seed:number,kind:'human-bottom'|'npc-bottom'):SeasonState {
  let season=createConfiguredSeason(`qa-death-choice-${kind}-${seed}`,createSeasonConfig({mode:'compact_3d',difficulty:'pro',rngSeed:seed,modifierMode:'off',skipStory:true,playMode:'story'}));
  season=ensureM2(ensureCampaignPsychology(startColdroom(season)));
  const stream=createTrackedRng(seed,season.rngStep);
  season={...enterMainMatch(season,stream.next),rngStep:stream.getStep()};
  const loser=kind==='human-bottom'?season.players.find(player=>player.isHuman)!:season.players.find(player=>!player.isHuman)!;
  const ranking=season.players.filter(player=>player.id!==loser.id).map(player=>player.id);
  // Keep the protagonist eligible when an NPC must nominate them.
  if(kind==='npc-bottom')ranking.sort((a,b)=>Number(a==='human')-Number(b==='human'));
  ranking.push(loser.id);
  const gameId=getSeasonMainGameId(season);
  return completeMainMatch(season,{gameId,matchId:season.mainMatchId,rankingIds:ranking,winnerIds:[ranking[0]!],loserId:loser.id,pieceRewards:{},playerStatsDelta:stats,breaches:[],summaryLog:['本轮主赛排名已归档，进入淘汰提名。']},season.mainMatchId);
}
function nominate(season:SeasonState):{season:SeasonState;targetId?:string} {
  const bottom=season.players.find(player=>player.id===season.mainResult!.loserId)!;
  const targetId=bottom.isHuman?getEligibleOpponents(season)[0]!.id:undefined;
  const stream=createTrackedRng(season.rngSeed!,season.rngStep);
  return {season:{...pickEliminationOpponent(season,targetId,stream.next),rngStep:stream.getStep()},targetId};
}
function find(kind:'human-bottom'|'npc-nominates-human'|'npc-safe') {
  for(let seed=426100;seed<428100;seed++){
    const before=nomination(seed,kind==='human-bottom'?'human-bottom':'npc-bottom'),picked=nominate(before),after=picked.season;
    if(after.deathCandidates?.length!==3||!after.deathCandidates.every(id=>fastGames.has(id)))continue;
    if((kind==='npc-safe')===after.eliminationPair!.includes('human'))continue;
    if(after.phase!=='DEATH_MATCH_SELECT')throw Error('Missing actual selection stage');
    return {before,after,targetId:picked.targetId};
  }
  throw Error('Could not find a genuine seeded nomination for '+kind);
}
const snapshot=(season:SeasonState):RunSnapshot=>({season,runtimeSnapshots:{},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:2});
function data(season:SeasonState){
  const slots=emptySaveSlots();
  for(const id of ['autosave','slot_1','slot_2','slot_3'] as const)slots[id]=createSaveRecord(id,snapshot(season),'2026-12-06T00:00:00.000Z');
  const encoded=serializeSaveSlots(slots),read=parseSaveSlots(encoded);
  if(read.notice||Object.values(read.slots).some(slot=>!slot))throw Error('Official saved checkpoint rejected: '+read.notice);
  return {...settings,[SAVE_STORAGE_KEY]:encoded};
}
const fixtures=Object.fromEntries((['human-bottom','npc-nominates-human','npc-safe'] as const).map(id=>{
  const found=find(id),{before,after,targetId}=found;
  return [id,{data:data(before),selectData:data(after),expected:{id,seed:before.rngSeed,phase:before.phase,pair:after.eliminationPair,chooserId:after.deathChooserId,targetId,candidates:after.deathCandidates,recommended:recommendDeathGame(after),rngStepAfterNomination:after.rngStep,names:Object.fromEntries(after.players.map(player=>[player.id,player.name]))}}];
}));
writeFileSync(new URL('fixtures.json',root),JSON.stringify({version:'4.2.1',poolCount:pool.length,fixtures},null,2));
console.log(JSON.stringify(Object.fromEntries(Object.entries(fixtures).map(([id,fixture])=>[id,fixture.expected]))));
