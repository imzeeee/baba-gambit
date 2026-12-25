import {mysteryFixture,SAVE_STORAGE_KEY} from './v51-fixtures';
import {createSaveRecord,parseSaveSlots,serializeSaveSlots} from '../../src/v2/saves';
import {createConfiguredSeason,completeSeasonDuel,nextDay} from '../../src/season/engine';
import {coldroomFarewells,startColdroom,syncColdroom} from '../../src/story/campaign';
import {activateBackground} from '../../src/v32/backgroundCampaign';
import {ensureCampaignPsychology} from '../../src/v3/psychology/campaign';
import {ensureM2} from '../../src/m2/engine';
import {syncMystery} from '../../src/narrative/coldroomMystery';
import {answerBeat,closeBeat,currentBeat,openBeat} from '../../src/narrative/coldroomBeats';
import type {SeasonState} from '../../src/types/season';

export {SAVE_STORAGE_KEY};
type Scene='E09'|'E11'|'N3-B'|'N4-B'|'ledger';

// Resolve intervening knocks and mornings through the same choices as the UI.
// No card, role, ledger row or event receipt is injected into the save.
function resolve(s:SeasonState){
  const card=currentBeat(s)?.card;
  if(!card)throw Error('Missing beat on day '+s.day+' / '+s.phase);
  const answer=answerBeat(s,card.id,card.choices.findIndex(c=>!c.disabled));
  const closed=closeBeat(answer,card.id);
  if(closed.beats?.pending)throw Error('Unresolved '+card.id);
  return closed;
}

function advance(s:SeasonState,id:Scene){
  while(s.day<5){
    // Only the card game is skipped. Keep the visitor alive through night four.
    const [winner,loser]=s.players.filter(p=>!p.isHuman&&p.isAlive&&p.id!==s.judas?.judasId);
    const duel:SeasonState={...s,phase:'DEATH_MATCH',eliminationPair:[winner.id,loser.id],duelId:s.duelId+1};
    const result=completeSeasonDuel(duel,{winnerIds:[winner.id],loserId:loser.id,summaryLog:[],pieceRewards:{},
      playerStatsDelta:{bluffsAttempted:0,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:0}},duel.duelId);
    const night=openBeat(duel,syncColdroom(syncMystery(duel,coldroomFarewells(duel,result))));
    if(night.beats?.pending===id)return night;
    const rested=resolve(night);
    const morning=openBeat(rested,syncColdroom(syncMystery(rested,ensureM2(nextDay(rested)))));
    if(morning.beats?.pending===id)return morning;
    s=resolve(morning);
  }
  return s;
}

export function beatFixture(id:Scene):Record<string,string>{
  const data=mysteryFixture();
  const {slots,notice}=parseSaveSlots(data[SAVE_STORAGE_KEY]);
  if(notice||!slots.autosave)throw Error('Invalid M2 source '+notice);
  const {snapshot,meta}=slots.autosave,base=snapshot.season;
  // Both seeds use full five-day rosters. Day two opens E09 on 3, E11 on 1.
  const config={...base.config!,rngSeed:id==='E09'?3:1};
  const fresh=activateBackground(startColdroom(createConfiguredSeason(base.sessionId,config)),base.background!.id);
  const wallet=base.players.find(p=>p.isHuman)!.pieces;
  // Seed ordinary match earnings too, so the E11 witness can actually pay.
  const players=fresh.players.map((p,i)=>({...p,pieces:p.isHuman?wallet:id==='N4-B'?p.pieces:Array.from({length:2+i%4},(_,n)=>({
    id:'earned-'+p.id+'-'+n,source:'TRADE' as const,glyphId:'NONE' as const,isFlipped:false,rotation:0 as const,
  }))}));
  const start=syncMystery(undefined,ensureM2(ensureCampaignPsychology({...fresh,players,judas:undefined,exploration:base.exploration})));
  const s=advance(start,id);
  const season={...s,storyState:{...s.storyState!,seenFirstBlood:true,seenMidPressure:true,queue:[]},
    presentation:s.presentation?{...s.presentation,queue:[]}:undefined};
  slots.autosave=createSaveRecord('autosave',{...snapshot,season},meta.savedAt);
  const raw=serializeSaveSlots(slots),decoded=parseSaveSlots(raw);
  if(decoded.notice||!decoded.slots.autosave)throw Error('Invalid M3 checkpoint '+decoded.notice);
  for(const key of ['slot_1','slot_2','slot_3'] as const){
    if(!slots[key]||JSON.stringify(slots[key])!==JSON.stringify(decoded.slots[key]))throw Error('Manual slot changed '+key);
  }
  const loaded=syncMystery(undefined,decoded.slots.autosave.snapshot.season);
  if(id==='ledger'?loaded.beats?.pending||loaded.judas?.ledger.length!==5:currentBeat(loaded)?.card.id!==id)
    throw Error('Unexpected scene after reload '+id);
  return {...data,[SAVE_STORAGE_KEY]:raw};
}
