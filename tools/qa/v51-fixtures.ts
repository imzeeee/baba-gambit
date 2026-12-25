import {b1Fixture,SAVE_STORAGE_KEY} from './v50-fixtures';
import {readExploreState} from '../../src/coldroom/exploreState';
import {PIXEL_SECRETS,withPixelLocation} from '../../src/coldroom/pixelRooms';
import type {SecretId} from '../../src/coldroom/coldroomSecrets';
import {clues,syncMystery} from '../../src/narrative/coldroomMystery';
import {syncColdroom} from '../../src/story/campaign';
import {COLDROOM_LIBRARY_KEY} from '../../src/story/library';
import {createSaveRecord,parseSaveSlots,serializeSaveSlots} from '../../src/v2/saves';
import {ensureM2} from '../../src/m2/engine';
import {completeSeasonDuel,nextDay} from '../../src/season/engine';
import {seasonPixelPlacements} from '../../src/coldroom/formalActions';
import {pixelNpcApproach} from '../../src/coldroom/pixelRooms';
import type {SeasonState} from '../../src/types/season';

export {SAVE_STORAGE_KEY,COLDROOM_LIBRARY_KEY,clues,PIXEL_SECRETS};

function checkpoint(raw:string,edit:(state:SeasonState)=>SeasonState){
  const {slots,notice}=parseSaveSlots(raw);
  if(notice||!slots.autosave)throw Error('Invalid source checkpoint '+notice);
  const {snapshot,meta}=slots.autosave;
  slots.autosave=createSaveRecord('autosave',{...snapshot,season:edit(snapshot.season)},meta.savedAt);
  const saved=serializeSaveSlots(slots),decoded=parseSaveSlots(saved);
  if(decoded.notice||Object.values(decoded.slots).some(s=>!s))throw Error('Invalid QA checkpoint '+decoded.notice);
  return saved;
}

// A legacy day-one slot with ten pieces. Let Continue initialize mystery state.
export function mysteryFixture(){
  const data=b1Fixture('season');
  const saved=checkpoint(data[SAVE_STORAGE_KEY],s=>{
    const me=s.players.find(p=>p.isHuman)!;
    while(me.pieces.length<10)me.pieces.push({id:'qa-wallet-'+me.pieces.length,source:'TRADE',glyphId:'NONE',isFlipped:false,rotation:0});
    // The first public ledger must be opened after funding this fixture.
    return syncMystery(undefined,{...s,judas:undefined});
  });
  // Strip after serialization: the current save writer also normalizes old slots.
  const bank=JSON.parse(atClue(saved,'egg_rule_poster'));
  delete bank.slots.autosave.snapshot.season.mystery;
  data[SAVE_STORAGE_KEY]=JSON.stringify(bank);
  return data;
}

// Only move NO.09. All discoveries and payments must be earned in Chromium.
export function atClue(raw:string,id:SecretId){
  return checkpoint(raw,s=>{
    const {roomId,approach}=PIXEL_SECRETS[id];
    const pos=readExploreState(s.exploration,s.runInstanceId??s.sessionId);
    return {...s,exploration:withPixelLocation(pos,{roomId,position:approach})};
  });
}

/** Only the test driver chooses a witness by identity. Production sees the usual room and footpoint. */
export function besideWitness(raw:string){
  return checkpoint(raw,s=>{
    const seats=seasonPixelPlacements(s);
    const witness=seats.find(p=>p.id===s.judas?.judasId)!;
    const state=readExploreState(s.exploration,s.runInstanceId??s.sessionId);
    const position=pixelNpcApproach(witness.roomId,witness.position,{x:480,y:320},
      seats.filter(p=>p.roomId===witness.roomId&&p!==witness).map(p=>p.position));
    return {...s,exploration:withPixelLocation(state,{roomId:witness.roomId,position})};
  });
}

/** Skip the card game only. Use the real duel result and morning transitions for the order and ledger. */
export function nextMorning(raw:string,earlyLoss=false){
  return checkpoint(raw,s=>{
    const others=s.players.filter(p=>!p.isHuman&&p.isAlive&&p.id!==s.judas?.judasId);
    const winner=others[0]!.id, loser=earlyLoss?s.judas!.judasId!:others[1]!.id;
    const duel:SeasonState={...s,phase:'DEATH_MATCH',eliminationPair:[winner,loser],duelId:s.duelId+1};
    const night=syncMystery(duel,completeSeasonDuel(duel,{winnerIds:[winner],loserId:loser,summaryLog:[],pieceRewards:{},
      playerStatsDelta:{bluffsAttempted:0,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:0}},duel.duelId));
    const day=syncColdroom(syncMystery(night,ensureM2(nextDay(night))));
    return {...day,storyState:{...day.storyState!,seenFirstBlood:true,seenMidPressure:true,queue:[]}};
  });
}

// Skip match play, keeping the same purchased clause and opened cardboard.
export function finalEve(raw:string){
  const night=checkpoint(raw,s=>{
    const me=s.players.find(p=>p.isHuman)!,other=s.players.find(p=>!p.isHuman)!;
    const eve=syncMystery(s,ensureM2({...s,day:5,phase:'NIGHT_SHIFT',finalStage:'SEMIFINAL',
      players:s.players.map(p=>({...p,isAlive:p.id===me.id||p.id===other.id}))}));
    return syncColdroom({...eve,storyState:{...eve.storyState!,seenFirstBlood:true,seenMidPressure:true,seenFinalEve:true,queue:[]}});
  });
  return atClue(night,'egg_damp_soil');
}

export function afterFinal(raw:string){
  return winningCheckpoint(raw,true);
}
export function platedFinal(raw:string){
  return winningCheckpoint(raw,false);
}
function winningCheckpoint(raw:string,sprouted:boolean){
  return checkpoint(raw,s=>{
    if(s.mystery?.sprout!==(sprouted?'timely':'none'))throw Error('Unexpected sprout in victory fixture');
    return syncColdroom({...s,phase:'SEASON_END',endReason:'CHAMPION',ending:'NORMAL',championId:s.players.find(p=>p.isHuman)!.id,finalStage:'FINAL',
      players:s.players.map(p=>({...p,isAlive:p.isHuman}))});
  });
}
