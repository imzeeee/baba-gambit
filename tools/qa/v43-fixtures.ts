import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import '../../src/v40/bootstrap';
import {ensureGameRuntime} from '../../src/v40/registry';
import {createConfiguredSeason, enterMainMatch, completeMainMatch, getEligibleOpponents, getSeasonMainGameId, pickEliminationOpponent} from '../../src/season/engine';
import {createSeasonConfig} from '../../src/v2/types';
import {createTrackedRng} from '../../src/v2/random';
import {startColdroom} from '../../src/story/campaign';
import {ensureM2} from '../../src/m2/engine';
import {ensureCampaignPsychology} from '../../src/v3/psychology/campaign';
import {createSaveStore} from '../../src/store/useSaveStore';
import {SAVE_SLOT_IDS, type RunSnapshot} from '../../src/v2/saves';
import {PREFERENCES_STORAGE_KEY, PRESENTATION_SETTINGS_KEY} from '../../src/store/usePreferencesStore';
import type {SeasonState} from '../../src/types/season';

/** Official, isolated initial checkpoints; this does not claim a naturally played campaign. */
const root = new URL('../../artifacts/v4.3-m1-qa/', import.meta.url);
mkdirSync(root, {recursive:true});
const games = ['blindAuction','minorityGame','commonsPlunder','goldenMean','darkHorseRace','silentContact','formulaRush','uniqueMinimum','lifetimeAuction','auditLedger','smuggling','blackAndWhite','indianPoker','buckshotRoulette','twelveShogi','nineGridFlip','dotty','pointRoulette'];
function base(seed:number, id:string):SeasonState {
  const s = ensureM2(ensureCampaignPsychology(startColdroom(createConfiguredSeason(`qa43-${id}-${seed}`, createSeasonConfig({mode:'compact_3d',difficulty:'rookie',rngSeed:seed,modifierMode:'off',skipStory:true})))));
  return {...s, players:s.players.map(p=>({...p,pieces:Array.from({length:5},(_,i)=>({id:`${id}-${p.id}-${i}`,source:'TRADE' as const,glyphId:'NONE' as const,isFlipped:false,rotation:0 as const}))}))};
}
function save(season:SeasonState, runtime?:RunSnapshot['runtimeSnapshots'][string]) {
  const data:Record<string,string> = {
    [PREFERENCES_STORAGE_KEY]:JSON.stringify({version:1,state:{soundEnabled:false}}),
    [PRESENTATION_SETTINGS_KEY]:JSON.stringify({version:1,state:{bgmEnabled:false,sfxEnabled:false,bgmVolume:.38,sfxVolume:.8,reducedMotion:true}}),
    'black-box-protocol-quicklook-v31':JSON.stringify({version:1,state:{version:1,suppressGlobal:true,seen:[],suppressedRuns:[]}}),
  };
  const storage = {getItem:(k:string)=>data[k]??null,setItem:(k:string,v:string)=>{data[k]=v;},removeItem:(k:string)=>{delete data[k];}};
  const store = createSaveStore({storage});
  const snapshot:RunSnapshot = {season,runtimeSnapshots:runtime?{[runtime.matchId]:runtime}:{},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:1};
  for (const slot of SAVE_SLOT_IDS) {
    if (!store.getState().save(slot,snapshot)) throw Error(`${runtime?.pluginId??season.phase}: ${store.getState().notice??'Invalid checkpoint'}`);
    if (!store.getState().load(slot)) throw Error('Official save read-back failed: '+slot);
  }
  return data;
}
const fixtures:Record<string,unknown> = {};
for (const [index,gameId] of games.entries()) {
  const seed=43000+index, plugin=(await ensureGameRuntime(gameId)).plugin;
  let season=base(seed,gameId);
  const main=plugin.kind==='MAIN_MATCH', matchId=`${season.sessionId}-${main?'main':'duel'}-1`;
  season={...season,phase:main?'MAIN_MATCH':'DEATH_MATCH',mainMatchId:main?matchId:season.mainMatchId,...(main?{mainSchedule:[gameId,...season.mainSchedule!.filter(id=>id!==gameId)].slice(0,3)}:{duelId:1,deathGameId:gameId,eliminationPair:['human',season.players.find(p=>!p.isHuman)!.id] as [string,string]})};
  const players=main?season.players:season.players.filter(p=>season.eliminationPair!.includes(p.id));
  let state=plugin.createInitialState({players,relationships:season.relationships,contracts:[],socialSignals:[],day:1,matchId,rngSeed:seed,difficulty:'rookie',m2Enabled:true} as never);
  if(gameId==='blackAndWhite')state=(state as {match:unknown}).match;
  fixtures[gameId]={id:gameId,kind:main?'main':'death',seed,data:save(season,{pluginId:gameId,matchId,state,rngStep:0,profileDelta:{}})};
}
fixtures.lobby={id:'lobby',data:save(base(43100,'lobby'))};
// Same authoritative main-result -> nomination API used by death-choice-fixtures.ts.
let season=base(43101,'death-choice');
const stream=createTrackedRng(season.rngSeed!,season.rngStep);
season={...enterMainMatch(season,stream.next),rngStep:stream.getStep()};
const ranking=season.players.filter(p=>!p.isHuman).map(p=>p.id);ranking.push('human');
season=completeMainMatch(season,{gameId:getSeasonMainGameId(season),matchId:season.mainMatchId,rankingIds:ranking,winnerIds:[ranking[0]!],loserId:'human',pieceRewards:{},playerStatsDelta:{bluffsAttempted:0,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:0},breaches:[],summaryLog:['QA: official post-main-result checkpoint.']},season.mainMatchId);
const target=getEligibleOpponents(season)[0]!;
const nomination=createTrackedRng(season.rngSeed!,season.rngStep);
season={...pickEliminationOpponent(season,target.id,nomination.next),rngStep:nomination.getStep()};
if(season.phase!=='DEATH_MATCH_SELECT'||season.deathCandidates?.length!==3)throw Error('Official three-card selection failed');
fixtures['death-choice']={id:'death-choice',candidates:season.deathCandidates,data:save(season)};
const version=JSON.parse(readFileSync(new URL('../../package.json',import.meta.url),'utf8')).version;
writeFileSync(new URL('fixtures.json',root),JSON.stringify({version,milestone:'v4.3-M1',games,fixtures},null,2));
console.log(`v4.3-M1: ${games.length} games + lobby + official three-card choice, package ${version}`);
