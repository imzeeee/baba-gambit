import {mkdirSync, writeFileSync} from 'node:fs';
import '../../src/m6/bootstrap';
import {createConfiguredSeason} from '../../src/season/engine';
import {createSeasonConfig} from '../../src/v2/types';
import {createSaveStore} from '../../src/store/useSaveStore';
import {ensureM2} from '../../src/m2/engine';
import {ensureCampaignPsychology} from '../../src/v3/psychology/campaign';
import {readComicStory} from '../../src/v3/presentation/comicState';
import {getMainPlugin, getDeathPlugin} from '../../src/minigames/registry';

const root = new URL('../../artifacts/v3.4-m1-qa/', import.meta.url), seed = 340101;
mkdirSync(root, {recursive:true});
const fixtures = {} as Record<string, {data:Record<string,string>; matchId:string; seed:number}>;
for (const id of ['blindAuction','minorityGame','formulaRush','dualCipher']) {
  let season = createConfiguredSeason(`qa34-${id}`, createSeasonConfig({mode:'grand_5d', difficulty:'pro', rngSeed:seed, modifierMode:'off', skipStory:true, playMode:'pure'}));
  season = ensureCampaignPsychology(ensureM2({...season,
    players:season.players.map(p => ({...p, pieces:Array.from({length:4},(_,i)=>({id:`qa34-${id}-${p.id}-${i}`,source:'TRADE' as const,glyphId:'NONE' as const,isFlipped:false,rotation:0 as const}))})),
    prologue:{version:1,stage:'complete',panel:7}, presentation:{version:1,seenIds:[`${season.sessionId}:opening-comic`],queue:[],comic:readComicStory({version:1,introStep:7,signed:true})}}));
  season.m2 = {...season.m2!, storyQueue:[]};
  const main = id !== 'dualCipher';
  season.phase = main ? 'MAIN_MATCH' : 'DEATH_MATCH';
  if (main) {
    season.mainMatchId = `${season.sessionId}-main-1`;
    season.mainSchedule = [id,...season.mainSchedule!.filter(game=>game!==id)].slice(0,5) as typeof season.mainSchedule;
  } else {
    season.duelId = 1;
    season.eliminationPair = ['human', season.players.find(p=>!p.isHuman)!.id];
    season.deathGameId = 'dualCipher';
  }
  const matchId = main ? season.mainMatchId! : `${season.sessionId}-duel-1`;
  const players = main ? season.players : season.players.filter(p=>season.eliminationPair!.includes(p.id));
  const plugin = main ? getMainPlugin(id)! : getDeathPlugin(id)!;
  const state = plugin.createInitialState({players,contracts:[],relationships:season.relationships,socialSignals:[],day:1,matchId,difficulty:'pro',rngSeed:seed,m2Enabled:true} as never);
  const runtime = {pluginId:id,matchId,state,rngStep:0,profileDelta:{},ui:{participantIds:players.map(p=>p.id)}};
  const data:Record<string,string> = {
    'black-box-protocol-settings-v1':JSON.stringify({state:{soundEnabled:false,skipStory:true,reducedMotion:true},version:1}),
    'black-box-protocol-quicklook-v31':JSON.stringify({version:1,state:{version:1,suppressGlobal:true,seen:[],suppressedRuns:[]}}),
  };
  const storage = {getItem:(key:string)=>data[key]??null,setItem:(key:string,value:string)=>{data[key]=value;},removeItem:(key:string)=>{delete data[key];}};
  const saver = createSaveStore({storage});
  if (!saver.getState().save('autosave',{season,runtimeSnapshots:{[matchId]:runtime},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:1})) throw Error(`${id}: ${saver.getState().notice}`);
  if (!saver.getState().load('autosave')) throw Error(`${id}: fixture failed readback`);
  fixtures[id] = {data, matchId, seed};
}
writeFileSync(new URL('fixtures.json',root), JSON.stringify(fixtures));
console.log('Four v3.4-M1 fixtures validated and read back through save store.');
