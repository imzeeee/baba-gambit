import {mkdirSync,writeFileSync} from 'node:fs';
import {enableM5Plugins} from '../../src/m5/register';
import {createConfiguredSeason,completeMainMatch,completeSeasonDuel,prepareDeathChoice} from '../../src/season/engine';
import {createSeasonConfig} from '../../src/v2/types';
import {createSaveStore} from '../../src/store/useSaveStore';
import {ensureM2,enterRoom} from '../../src/m2/engine';
import {validateM2State} from '../../src/m2/persistence';
import {ROOMS} from '../../src/m2/rooms';
import {activateBackground} from '../../src/v32/backgroundCampaign';
import {readComicStory} from '../../src/v3/presentation/comicState';
import {ensureCampaignPsychology} from '../../src/v3/psychology/campaign';
import {addMemoryTag} from '../../src/v3/psychology/engine';
import {ensureCampaignIntrigue} from '../../src/v3/intrigue/campaign';
import type {SeasonState} from '../../src/types/season';
import type {RoomId,TacticalProposal} from '../../src/m2/types';

enableM5Plugins();
const root=new URL('../../artifacts/v3.3-qa/',import.meta.url);
mkdirSync(root,{recursive:true});
const stats={bluffsAttempted:0,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:0};

function initial(seed:number,id:string):SeasonState {
  let season=createConfiguredSeason(`qa33-phase-${id}`,createSeasonConfig({mode:'grand_5d',difficulty:'pro',rngSeed:seed,modifierMode:'off',skipStory:true}));
  season={...season,mainSchedule:season.mainSchedule!.map((game,index)=>index===0?'blindAuction':game),
    players:season.players.map(player=>({...player,pieces:Array.from({length:3},(_,index)=>({id:`${season.sessionId}:${player.id}:${index}`,source:'TRADE' as const,glyphId:'NONE' as const,isFlipped:false,rotation:0 as const}))})),
    prologue:{version:1,stage:'complete',panel:7},presentation:{version:1,seenIds:[`${season.sessionId}:opening-comic`],queue:[],comic:readComicStory({version:1,introStep:7,signed:true})}};
  season=ensureCampaignPsychology(ensureM2(season));
  return {...season,m2:{...season.m2!,storyQueue:[]}};
}

// Use a genuine seeded layout with occupants in all five rooms. No invented room DTOs.
let seed=330340;
for(;seed<340340;seed++){
  const candidate=initial(seed,'seed-search');
  if(ROOMS.every(room=>candidate.players.some(player=>!player.isHuman&&candidate.m2!.locations[player.id]===room.id)))break;
}
if(seed===340340)throw Error('Could not find a genuine five-room layout');

function base(id:string):SeasonState {
  let season=activateBackground(initial(seed,id),'forensic_auditor');
  season={...season,players:season.players.map(player=>player.isHuman?player:{...player,psyche:addMemoryTag(player.psyche!,{
    id:`${season.sessionId}:public-save:${player.id}`,kind:'saved_by_player',day:1,round:1,gameId:'blindAuction',gameName:'盲注竞拍',severity:65,targetId:'human',
  })})};
  season=ensureCampaignIntrigue(season,['lin-mo','lu-xiao','su-wan']);
  const clue=season.background?.clues?.find(entry=>entry.day===season.day);
  if(!clue||!clue.actorIds.length||!clue.actorIds.every(id=>season.m2!.locations[id]===clue.roomId))throw Error('Auditor clue does not match actual seeded room occupants');
  return season;
}

function nomination(id:string):SeasonState {
  const season=base(id),main={...season,phase:'MAIN_MATCH' as const,mainMatchId:`${season.sessionId}-main-1`};
  const rankingIds=[...main.players.filter(player=>!player.isHuman).map(player=>player.id),'human'];
  return completeMainMatch(main,{gameId:'blindAuction',matchId:main.mainMatchId,rankingIds,winnerIds:[rankingIds[0]!],loserId:'human',
    pieceRewards:{},playerStatsDelta:stats,breaches:[],summaryLog:['正式主赛已结算，陈砚垫底；主赛排名与奖励已经归档。']},main.mainMatchId);
}

function night(detained:boolean):SeasonState {
  const season=base(detained?'night-isolated':'night-ordinary'),pair=season.players.filter(player=>!player.isHuman).slice(0,2);
  // Ordinary REC is unlocked from Day2; an isolated Day1 already has the hidden signal.
  const duel:SeasonState=ensureM2({...season,day:detained?1:2,m2:undefined,phase:'DEATH_MATCH',duelId:1,deathGameId:'blackAndWhite',eliminationPair:[pair[0]!.id,pair[1]!.id],
    players:season.players.map(player=>({...player,isDetained:player.isHuman&&detained}))});
  return completeSeasonDuel(duel,{winnerIds:[pair[0]!.id],loserId:pair[1]!.id,pieceRewards:{},playerStatsDelta:stats,
    summaryLog:[`${pair[0]!.name}赢下《黑与白》。`,`${pair[1]!.name}淘汰，全部未烧匹斯已转交胜者。`,detained?'陈砚进入隔离室，明日减少1 AP。':'陈砚留在安全席，等待下一轮清算。']},1);
}

function pending():SeasonState {
  let season=base('pending-counter');
  const room=ROOMS.find(entry=>season.players.filter(player=>!player.isHuman&&season.m2!.locations[player.id]===entry.id).length>=2)!.id;
  season=enterRoom(season,room);
  const target=season.players.find(player=>!player.isHuman&&season.m2!.locations[player.id]===room)!;
  const proposal:TacticalProposal={id:'qa33-pending-proposal',matchId:`${season.sessionId}-main-1`,type:'auction_yield',proposerId:'human',targetIds:[target.id],depositPieces:0,roundsCovered:2};
  return {...season,m2:{...season.m2!,pendingNegotiationId:'qa33-pending-counter',negotiations:[{
    id:'qa33-pending-counter',proposal,targetId:target.id,state:'pending',attempts:0,
    outcome:{status:'countered',dialogueLine:'先放一枚匹斯作保证金，我才接这份约。',expression:'calm',counterCondition:'deposit',counterProposal:{...proposal,depositPieces:1},secretWillBetray:false},
  }]}};
}

function store(season:SeasonState):Record<string,string> {
  if(!validateM2State(season.m2,season.players.map(player=>player.id),season.day))throw Error(`${season.sessionId}: invalid M2 fixture`);
  const data:Record<string,string>={'black-box-protocol-settings-v1':JSON.stringify({state:{soundEnabled:false,reducedMotion:true},version:1})};
  const storage={getItem:(key:string)=>data[key]??null,setItem:(key:string,value:string)=>{data[key]=value;},removeItem:(key:string)=>{delete data[key];}};
  const saver=createSaveStore({storage,now:()=>1796040000000});
  if(!saver.getState().save('autosave',{season,runtimeSnapshots:{},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:3}))throw Error(`${season.sessionId}: ${saver.getState().notice??'Invalid fixture'}`);
  const restored=saver.getState().load('autosave');
  if(!restored||!validateM2State(restored.season.m2,restored.season.players.map(player=>player.id),restored.season.day))throw Error(`${season.sessionId}: official save readback failed`);
  return data;
}

const states:Record<string,SeasonState>={social:base('social'),pending:pending(),nomination:nomination('nomination'),'night-ordinary':night(false),'night-isolated':night(true)};
for(const room of ROOMS)states[`room-${room.id}`]=enterRoom(base(`room-${room.id}`),room.id);
const choice=base('human-choice'),opponent=choice.players.find(player=>!player.isHuman)!;
states.choice=prepareDeathChoice({...choice,phase:'DEATH_MATCH',duelId:1,eliminationPair:[opponent.id,'human']},'human',['blackAndWhite','indianPoker','liarsDice'],()=>.4);
const fixtures=Object.fromEntries(Object.entries(states).map(([id,season])=>[id,{data:store(season),expected:{
  phase:season.phase,day:season.day,room:season.m2!.currentRoomId,ap:season.actionPoints,occupants:season.players.filter(player=>!player.isHuman&&season.m2!.locations[player.id]===season.m2!.currentRoomId).map(player=>({id:player.id,name:player.name})),
  auditor:season.background!.clues!.find(clue=>clue.day===season.day),chips:season.intrigue!.intel.chips.map(chip=>({id:chip.id,targetActorId:chip.targetActorId})),
  candidates:season.deathCandidates??[],pendingId:season.m2!.pendingNegotiationId,
}}]));
writeFileSync(new URL('phase-fixtures.json',root),JSON.stringify({version:'3.3.0',seed,rooms:ROOMS.map(room=>({id:room.id as RoomId,name:room.name})),fixtures}));
console.log(`${Object.keys(fixtures).length} phase fixtures validated and read back through createSaveStore; natural five-room seed ${seed}`);
