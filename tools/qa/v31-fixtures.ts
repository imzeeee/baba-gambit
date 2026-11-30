import {writeFileSync,mkdirSync} from 'node:fs';
import {enableM5Plugins} from '../../src/m5/register';
import {listMainPlugins,listDeathPlugins} from '../../src/minigames/registry';
import {createConfiguredSeason} from '../../src/season/engine';
import {createSeasonConfig} from '../../src/v2/types';
import {createSaveStore} from '../../src/store/useSaveStore';
import {createSeededRng} from '../../src/utils/rng';
import {declareAuctionInterest,prepareAuctionBids} from '../../src/minigames/blindAuction/engine';
import {declareMinorityRound} from '../../src/minigames/minorityGame/engine';
import {prepareNewMain} from '../../src/m3/mainEngine';
import {prepareHorseOrders} from '../../src/minigames/darkHorseRace/engine';
import {prepareContactRound} from '../../src/minigames/silentContact/engine';
import {prepareFormulaBids,lockFormulaBid,resolveFormulaAuction} from '../../src/minigames/formulaRush/engine';
import {setCipherSecret} from '../../src/minigames/dualCipher/engine';
import {sealRpsCard} from '../../src/minigames/limitedRps/engine';
import {lockCard,resolveRound} from '../../src/minigames/blackAndWhite/engine';
import {ensureM2,enterRoom} from '../../src/m2/engine';
import {ensureCampaignPsychology} from '../../src/v3/psychology/campaign';
enableM5Plugins();
const seed=38131,rng=()=>createSeededRng(seed),fixtures:any[]=[];
function base(name:string){const s=createConfiguredSeason(`qa31-${name}`,createSeasonConfig({mode:'grand_5d',difficulty:'pro',rngSeed:seed,modifierMode:'off',skipStory:true}));s.players=s.players.map(p=>({...p,tempChips:30,pieces:Array.from({length:3},(_,i)=>({id:`qa31-${name}-${p.id}-${i}`,source:'TRADE' as const,glyphId:'NONE' as const,isFlipped:false,rotation:0 as const}))}));return s;}
function store(season:any,runtime?:any){const data:Record<string,string>={'black-box-protocol-settings-v1':JSON.stringify({state:{soundEnabled:false},version:1})},storage={getItem:(k:string)=>data[k]??null,setItem:(k:string,v:string)=>{data[k]=v;},removeItem:(k:string)=>{delete data[k];}};const saver=createSaveStore({storage});if(!saver.getState().save('autosave',{season,runtimeSnapshots:runtime?{[runtime.matchId]:runtime}:{},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:1}))throw Error(saver.getState().notice??'Invalidfixture');return data;}
for(const plugin of [...listMainPlugins(),...listDeathPlugins()]){
  const main=plugin.kind==='MAIN_MATCH',season=base(plugin.id);season.phase=main?'MAIN_MATCH':'DEATH_MATCH';
  if(main){season.mainMatchId=`${season.sessionId}-main-1`;season.mainSchedule=[plugin.id,...season.mainSchedule!.filter(id=>id!==plugin.id)].slice(0,5) as never;}else{season.duelId=1;season.eliminationPair=['human',season.players.find(p=>!p.isHuman)!.id];season.deathGameId=plugin.id;}
  const matchId=main?season.mainMatchId:`${season.sessionId}-duel-1`,players=main?season.players:season.players.filter(p=>season.eliminationPair!.includes(p.id)),context={players,contracts:[],relationships:season.relationships,socialSignals:[],day:1,matchId,difficulty:'pro' as const,rngSeed:seed,m2Enabled:false};
  let state:any=plugin.createInitialState(context);
  if(plugin.id==='blackAndWhite')state=state.match;
  if(plugin.id==='blindAuction')state=prepareAuctionBids(declareAuctionInterest(state,'human',true),rng());
  if(plugin.id==='minorityGame')state=declareMinorityRound(state,'A',rng());
  if(['commonsPlunder','goldenMean'].includes(plugin.id))state=prepareNewMain(state,rng());
  if(plugin.id==='darkHorseRace')state=prepareHorseOrders(state,rng());
  if(plugin.id==='silentContact')state=prepareContactRound(state,rng());
  if(plugin.id==='formulaRush')state=prepareFormulaBids(state,rng());
  const runtime={pluginId:plugin.id,matchId,state,rngStep:0,profileDelta:{},ui:{participantIds:players.map(p=>p.id)}};
  console.log(`validating ${plugin.id}`);
  fixtures.push({id:plugin.id,name:plugin.name,kind:plugin.kind,state:state.status??state.phase,data:store(season,runtime)});
  if(plugin.id==='formulaRush'){let composed=lockFormulaBid(state,'human',{cardId:null,amount:0});composed=resolveFormulaAuction(composed);fixtures.push({id:'formulaRush-compose',name:'公式竞逐·组式',kind:plugin.kind,state:composed.status,data:store(season,{...runtime,state:composed})});}
  if(plugin.id==='limitedRps'){const betting=sealRpsCard(sealRpsCard(state,'human','ROCK'),players.find(p=>!p.isHuman)!.id,'SCISSORS');fixtures.push({id:'limitedRps-betting',name:'限定猜拳·下注',kind:plugin.kind,state:betting.status,data:store(season,{...runtime,state:betting})});}
  if(plugin.id==='dualCipher'){const guessing=setCipherSecret(state,'human',[0,1,2,3]);fixtures.push({id:'dualCipher-guessing',name:'双向密码·猜测',kind:plugin.kind,state:guessing.status,data:store(season,{...runtime,state:guessing})});}
  if(plugin.id==='blackAndWhite'){const result=resolveRound(lockCard(lockCard(state,'human',8),'ai',0));fixtures.push({id:'blackAndWhite-result',name:'黑与白·回合结算',kind:plugin.kind,state:result.status,data:store(season,{...runtime,state:result})});}
}
for(const room of ['hall','dining','smoking','infirmary','data_wall'] as const){const season=enterRoom(ensureM2(ensureCampaignPsychology(base(`room-${room}`))),room);fixtures.push({id:`room-${room}`,name:`赛前房间·${room}`,kind:'ROOM',state:'PRE_MATCH_SOCIAL',data:store(season)});}
const output=new URL(`../../artifacts/${process.env.QA_SUITE??'v3.1-a-qa'}/`,import.meta.url);mkdirSync(output,{recursive:true});writeFileSync(new URL('fixtures.json',output),JSON.stringify(fixtures));console.log(`${fixtures.length} validated fixtures`);
