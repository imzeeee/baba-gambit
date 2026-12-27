import {beatFixture,SAVE_STORAGE_KEY} from './v51-m3-fixtures';
import {COLDROOM_LIBRARY_KEY,readColdroomLibrary,observeColdroom} from '../../src/story/library';
import {createSaveRecord,parseSaveSlots,serializeSaveSlots} from '../../src/v2/saves';
import {ensureM2} from '../../src/m2/engine';
import {completeSeasonDuel,nextDay} from '../../src/season/engine';
import {syncColdroom} from '../../src/story/campaign';
import {syncMystery} from '../../src/narrative/coldroomMystery';
import {answerBeat,closeBeat} from '../../src/narrative/coldroomBeats';
import {chooseEve,settleFate} from '../../src/narrative/finale';
import type {SeasonState} from '../../src/types/season';

export {SAVE_STORAGE_KEY,COLDROOM_LIBRARY_KEY};
type Scene='eve'|'A'|'B'|'C'|'D'|'archive'|'vacant'|'scale';
function ready(s:SeasonState):SeasonState {
  const night=closeBeat(answerBeat(s,'N4-B',0),'N4-B');
  const mates=night.players.filter(p=>!p.isHuman&&p.isAlive&&p.id!==s.judas!.judasId).map(p=>p.id);
  const relationships=structuredClone(night.relationships);
  for(const id of mates)relationships[id].human.trust=80;
  const players=night.players.map(p=>({...p,pieces:Array.from({length:p.isAlive?p.isHuman?10:p.id===s.judas!.judasId?9:5:0},(_,n)=>({
    id:'M4-'+p.id+'-'+n,source:'TRADE' as const,glyphId:'NONE' as const,isFlipped:false,rotation:0 as const,
  }))}));
  return syncMystery(undefined,{...night,players,relationships,config:{...night.config!,skipStory:false},
    runInstanceId:'qa-m4',mystery:{...night.mystery!,confidants:mates,shownTo:mates,elderConfessed:true,
      keys:['KEY_SOL12','KEY_OIL','KEY_PRICE','KEY_MENU'],evidence:['photo','scale'],
      seen:['egg_damp_soil','egg_box_mirror','egg_rule_poster','egg_torn_menu','egg_vent_draft'],
      revisited:['egg_damp_soil','egg_box_mirror','egg_rule_poster','egg_torn_menu','egg_vent_draft'],revised:true}});
}

function play(start:SeasonState,kind:Scene):SeasonState{
  if(kind==='eve'||kind==='archive')return start;
  const target=kind==='C'||kind==='vacant'?start.mystery!.confidants![0]:start.judas!.judasId!;
  let night=chooseEve(start,{type:'accuse',id:target});
  if(kind==='B')night=chooseEve(night,{type:'trade'});
  if(kind==='D'||kind==='C'||kind==='vacant'||kind==='scale'){
    night=chooseEve(night,{type:'sprout'});
    for(const id of start.mystery!.confidants!)if(id!==target)night=chooseEve(night,{type:'ally',id});
    const count=kind==='C'?4:kind==='scale'||kind==='vacant'?0:1;
    for(let i=0;i<count;i++)night=chooseEve(night,{type:'gift',id:target});
  }
  const sealed=chooseEve(night,{type:'seal'});
  if(kind==='B')return syncColdroom(settleFate(night,sealed));
  // Only the intervening games are simulated. Run each exit through the
  // same price slip and mud reservation as the season store.
  let s=ensureM2(nextDay(sealed));
  const duel=(rival:string,final:boolean)=>{
    const before:SeasonState={...s,day:5,phase:'DEATH_MATCH',finalStage:final?'FINAL':'SEMIFINAL',duelId:s.duelId+1,
      eliminationPair:['human',rival]};
    const after=completeSeasonDuel(before,{winnerIds:['human'],loserId:rival,summaryLog:[],pieceRewards:{},
      playerStatsDelta:{bluffsAttempted:0,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:0}},before.duelId);
    s=settleFate(before,after);
  };
  for(const p of s.players)if(p.isAlive&&!p.isHuman&&p.id!==target){
    // Opponents burn their reserves before going out.
    s={...s,players:s.players.map(a=>a.id===p.id?{...a,pieces:[]}:a)};
    duel(p.id,false);
  }
  if(kind==='scale')return {...s,storyState:{...s.storyState!,seenFinalEve:true,queue:[]}};
  if(kind==='vacant')s={...s,judas:{...s.judas!,judasEliminatedEarly:true,eliminatedDay:2}};
  duel(target,true);
  if(s.fate?.ending!==(kind==='vacant'?'C':kind))throw Error('Wrong fixture outcome '+kind+' / '+s.fate?.ending);
  return syncColdroom(syncMystery(s,s));
}

export function fateFixture(id:Scene){
  const data=beatFixture('N4-B');
  const {slots}=parseSaveSlots(data[SAVE_STORAGE_KEY]);
  const {snapshot,meta}=slots.autosave!;
  const s=ready(snapshot.season);
  const season=play(s,id);
  const library=['A','B','C','D'].reduce((lib,name)=>observeColdroom(lib,{...play(s,name as Scene),runInstanceId:'qa-'+name}),readColdroomLibrary(null));
  slots.autosave=createSaveRecord('autosave',{...snapshot,season},meta.savedAt);
  const raw=serializeSaveSlots(slots);
  if(!parseSaveSlots(raw).slots.autosave)throw Error('Cannot restore fixture '+id);
  return {...data,[SAVE_STORAGE_KEY]:raw,[COLDROOM_LIBRARY_KEY]:JSON.stringify(id==='archive'?library:readColdroomLibrary(null))};
}
