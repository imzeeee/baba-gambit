import test from 'node:test';
import assert from 'node:assert/strict';
import {createSeasonConfig,type SeasonMode} from '../src/v2/types';
import type {SeasonState} from '../src/types/season';
import {createConfiguredSeason,completeSeasonDuel} from '../src/season/engine';
import {startColdroom,syncColdroom} from '../src/story/campaign';
import {useSeasonStore} from '../src/store/useSeasonStore';
import {readColdroomLibrary,useColdroomLibrary} from '../src/story/library';
import {archiveProgress} from '../src/v50/archiveData';
import {storyZone} from '../src/v50/location';
import {availableActions,redNoteFor,syncMystery} from '../src/narrative/coldroomMystery';
import {chooseEve,eveOptions,eveWindow,finalGiftWindow,readFateReceipt,restoreFinale,settleFate,carryFate} from '../src/narrative/finale';

function night(mode:SeasonMode='grand_5d'){
  const s=startColdroom(createConfiguredSeason('last',createSeasonConfig(mode,'pro',515)));
  const suspect=s.judas!.judasId!;
  const friends=s.players.filter(p=>!p.isHuman&&p.id!==suspect).map(p=>p.id);
  for(const p of s.players)if(!p.isHuman)s.relationships[p.id].human.trust=75;
  const state:SeasonState={...s,day:mode==='grand_5d'?4:3,phase:'NIGHT_SHIFT',
    mystery:{...s.mystery!,seen:['egg_damp_soil','egg_vent_draft'],keys:['KEY_PRICE','KEY_SOL12'],evidence:['photo'],confidants:friends}};
  return {state,suspect,friends};
}
function two(s:SeasonState,rival:string,balance=[7,10]):SeasonState {
  return {...s,phase:'DEATH_MATCH',finalStage:'FINAL',day:s.config!.days,duelId:42,
    players:s.players.map(p=>({...p,isAlive:p.isHuman||p.id===rival,
      pieces:Array.from({length:p.isHuman?balance[0]:p.id===rival?balance[1]:0},(_,i)=>({
        id:p.id+'-'+i,source:'TRADE' as const,glyphId:'NONE' as const,isFlipped:false,rotation:0 as const,
      }))})),eliminationPair:['human',rival]};
}
function result(rival:string,won=true){
  return {winnerIds:[won?'human':rival],loserId:won?rival:'human',pieceRewards:{},summaryLog:[],
    playerStatsDelta:{bluffsAttempted:0,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:0}};
}
const finish=(s:SeasonState,won=true)=>syncColdroom(settleFate(s,
  completeSeasonDuel(s,result(s.eliminationPair![1],won),s.duelId)));
const mud=(s:SeasonState)=>chooseEve(s,{type:'sprout'});
const seal=(s:SeasonState)=>chooseEve(s,{type:'seal'});
const name=(s:SeasonState,id:string)=>chooseEve(s,{type:'accuse',id});

for(const mode of ['grand_5d','compact_3d'] as const){
  test(mode+' / last night opens only after the knock and never rewrites a slip',()=>{
    const {state:s,friends,suspect}=night(mode);
    assert.equal(eveWindow({...s,day:s.day-1}),false);
    assert.equal(eveWindow({...s,beats:{...s.beats!,pending:{} as never}}),false);
    assert.equal(eveWindow(s),true);
    assert.ok(availableActions(s,'egg_damp_soil').includes('sprout'));
    const wrong=name(s,friends[0]);
    assert.equal(wrong.judas?.accusedId,friends[0]);
    assert.equal(name(wrong,suspect),wrong);
    assert.equal(wrong.log.at(-1)?.includes('无辜'),false);
    assert.equal(eveWindow(seal(wrong)),false);
    assert.equal(name(s,'human'),s);
    assert.equal(name({...s,players:s.players.filter(p=>p.id!==suspect)},suspect).judas?.accusedId,undefined);
    const noKey={...s,mystery:{...s.mystery!,keys:[]}};
    assert.equal(eveOptions(noKey).canSprout,false);
    assert.equal(eveOptions({...noKey,mystery:{...noKey.mystery,revisited:['egg_damp_soil']}}).canSprout,true);
    assert.equal(eveOptions({...noKey,lastNight:{known:['elder']}}).canSprout,true);
    assert.equal(eveOptions({...s,mystery:{...s.mystery!,sprout:'early'}}).canSprout,false);
  });
  test(mode+' / A and B are distinct, a normal loss retains the fryer',()=>{
    const {state:s,suspect}=night(mode);
    const a=finish(two(seal(name(s,suspect)),suspect,[15,2]));
    assert.equal(a.fate?.ending,'A');
    assert.equal(storyZone(a),'Z06_tasting');
    assert.equal(finish(two(seal(s),suspect),false).fate,undefined);
    const deal=chooseEve(s,{type:'trade'});
    assert.ok(deal.lastNight?.offered);
    assert.equal(mud(deal),deal);
    const b=syncColdroom(settleFate(deal,seal(deal)));
    assert.equal(b.fate?.ending,'B');
    assert.equal(storyZone(b),'Z02_screening');
    const signed:SeasonState={...s,beats:{...s.beats!,flags:{ultimatum:'deal'}}};
    assert.equal(chooseEve(signed,{type:'gift',id:suspect}),signed);
    assert.equal(settleFate(signed,seal(signed)).fate?.ending,'B');
    assert.equal(settleFate(signed,seal({...signed,mystery:{...s.mystery!,sprout:'timely'}})).fate?.ending,'B');
  });
  test(mode+' / D needs all three conditions, prices precede confiscation and ties go to the winner',()=>{
    const {state:s,suspect}=night(mode);
    const pending=seal(mud(name(s,suspect)));
    const d=finish(two(pending,suspect));
    assert.equal(d.fate?.ending,'D');
    assert.equal(d.fate?.topId,suspect);
    assert.equal(d.fate?.topPcs,10);
    assert.equal(d.players.find(p=>p.isHuman)!.pieces.length,17);
    assert.equal(storyZone(d),'Z07_dock');
    assert.equal(finish(two(pending,suspect,[8,8])).fate?.ending,'C');
    assert.equal(finish(two(pending,suspect,[8,8]),false).fate?.ending,'D');
    assert.equal(finish(two(seal(mud(s)),suspect)).fate?.ending,'C');
    assert.equal(finish(two(pending,suspect,[15,1])).fate?.ending,'C');
    assert.equal(finish(two(pending,suspect,[6,13]),false).fate?.ending,'D');
    assert.equal(readFateReceipt({...d.fate,topId:'human'}),undefined);
    const mirror=carryFate({...d,phase:'OVERRIDE'});
    assert.equal(mirror.fate,undefined);
    assert.deepEqual(carryFate({...mirror,phase:'SEASON_END'}).fate,d.fate);
  });
  test(mode+' / C names only an innocent actually weighed first. Early loss leaves an empty seat',()=>{
    const {state:s,suspect,friends:[good]}=night(mode);
    const late=seal(mud(name(s,good)));
    const wrong=finish(two(late,good));
    assert.equal(wrong.fate?.ending,'C');
    assert.equal(wrong.fate?.wrongedId,good);
    assert.equal(finish(two(late,good,[15,7])).fate?.wrongedId,undefined);
    const early:SeasonState={...s,players:s.players.map(p=>p.id===suspect?{...p,isAlive:false}:p),
      judas:{...s.judas!,judasEliminatedEarly:true,eliminatedDay:1}};
    assert.equal(name(early,suspect),early);
    for(const [choice,expected] of [[early,'A'],[mud(early),'C']] as const){
      const receipt=finish(two(seal(choice),good)).fate!;
      assert.equal(receipt.ending,expected);
      assert.equal(receipt.emptySeat,true);
      assert.equal(receipt.judasId,undefined);
    }
  });
}

test('only trusted living confidants may share mud. A rejected crate waits at D08 across a save',()=>{
  const {state:s,friends:[one,twoId,third],suspect}=night();
  s.relationships[one].human.trust=59;
  let r=mud(name(s,suspect));
  assert.equal(chooseEve(r,{type:'ally',id:one}),r);
  assert.equal(chooseEve(r,{type:'ally',id:suspect}),r);
  s.relationships[one].human.trust=60;
  for(const id of [one,twoId,third])r=chooseEve(r,{type:'ally',id});
  assert.deepEqual(r.lastNight?.selected,[one,twoId]);
  r=seal(r);
  for(const id of [one,twoId]){
    const before:SeasonState={...r,phase:'DEATH_MATCH',duelId:r.duelId+1,eliminationPair:['human',id]};
    r=restoreFinale(JSON.parse(JSON.stringify(settleFate(before,completeSeasonDuel(before,result(id),before.duelId)))));
    assert.ok(r.lastNight?.held?.includes(id));
  }
  assert.deepEqual(finish(two(r,suspect)).fate?.allies,[one,twoId]);
  assert.deepEqual(finish(two({...r,lastNight:{...r.lastNight,held:[]}},suspect)).fate?.allies,[]);
  assert.equal(readFateReceipt({...finish(two(r,suspect)).fate,allies:[one,one,suspect,twoId,third]})?.allies.length,2);
});

test('last weigh-in allows a final real transfer without reopening testimony',()=>{
  const {state:s,suspect}=night();
  const pending:SeasonState={...two(seal(mud(name(s,suspect))),suspect,[10,9]),phase:'NIGHT_SHIFT',finalStage:'SEMIFINAL'};
  assert.equal(finalGiftWindow(pending),true);
  assert.equal(name(pending,suspect),pending);
  const paid=chooseEve(pending,{type:'gift',id:suspect});
  assert.equal(paid.players.find(p=>p.id===suspect)!.pieces.at(-1)!.id,'human-0');
  assert.equal(paid.players.find(p=>p.isHuman)!.pieces.length,9);
  assert.equal(finish({...paid,phase:'DEATH_MATCH',finalStage:'FINAL'}).fate?.ending,'D');
  assert.equal(finalGiftWindow({...paid,mystery:{...paid.mystery!,keys:[]}}),false);
});

test('M1–M3 and v5.0 restore the original seats without pre-filling any decision',()=>{
  const {state:s}=night();
  for(const old of [s,{...s,beats:undefined},{...s,mystery:undefined,beats:undefined},{...s,mystery:undefined,beats:undefined,judas:undefined}]){
    const next=restoreFinale(syncMystery(undefined,JSON.parse(JSON.stringify(old))));
    assert.equal(next.fate,undefined);
    assert.equal(next.lastNight,undefined);
    assert.equal(next.judas?.judasId,s.judas?.judasId);
    assert.equal(eveWindow(next),true);
    assert.deepEqual(next.players.map(p=>p.id),old.players.map(p=>p.id));
  }
  // A v5.0 table with too few eligible groups must stay a null case.
  const oldSeats={...s,players:s.players.filter(p=>p.isHuman||p.id===s.judas!.judasId),judas:undefined,mystery:undefined,beats:undefined};
  const blank=restoreFinale(syncMystery(undefined,oldSeats));
  assert.equal(blank.judas?.judasId,null);
  assert.equal(eveWindow(blank),false);
  assert.equal(eveWindow({...s,developerSkipMain:true}),false);
  assert.equal(eveWindow({...s,config:{...s.config!,playMode:'pure'}}),false);
  assert.equal(restoreFinale({...s,lastNight:{known:['price','unknown']}}).lastNight?.known?.join(),'price');
});

test('returning runs use only proven shortcuts after seeing each object',()=>{
  const {state:s}=night();
  const clues=['egg_market_scale','egg_box_mirror','egg_rule_poster'] as const;
  const next:SeasonState={...s,lastNight:{known:['price','coarse','swap']},mystery:{...s.mystery!,keys:[],seen:[...clues]}};
  for(const [i,id] of clues.entries()){
    assert.ok(availableActions(next,id).includes((['pry','inspect','wipe'] as const)[i]));
    assert.ok(redNoteFor(next,id));
    assert.deepEqual(availableActions({...next,lastNight:undefined},id),[]);
  }
});

test('season store settles once, rejects stale clicks, saves D and retains historic dock permissions',()=>{
  const original=useSeasonStore.getState(),lib=useColdroomLibrary.getState();
  const {state:s,suspect}=night();
  const before=two(seal(mud(name(s,suspect))),suspect);
  const blank=readColdroomLibrary(null);
  try{
    useColdroomLibrary.setState({data:blank});
    useSeasonStore.setState({season:before,hasRun:true,debugSession:false,loadEpoch:81});
    const settle=()=>original.complete(result(suspect),before.sessionId,before.duelId);
    settle();
    const now=useSeasonStore.getState();
    assert.equal(now.error,null);
    assert.equal(now.season.fate?.ending,'D');
    assert.deepEqual(now.season.storyState?.queue,[]);
    settle();
    assert.equal(useSeasonStore.getState().season,now.season);
    original.closeFate(80);
    assert.equal(useSeasonStore.getState().season.fate?.seen,false);
    original.closeFate(81);
    assert.equal(useSeasonStore.getState().season.fate?.seen,true);
    const zone=()=>archiveProgress({library:readColdroomLibrary(useColdroomLibrary.getState().data),trueEnding:true,chefUnlocked:true}).cards.Z07_dock.action;
    assert.equal(zone(),'finale');
    const c=finish(two(seal(mud(s)),suspect));
    useColdroomLibrary.setState({data:blank});
    lib.observe(c);
    assert.equal(zone(),'sealed');
    useColdroomLibrary.setState({data:blank});
    lib.observe(c,true);
    assert.equal(zone(),'receipts');
  }finally{
    useSeasonStore.setState(original,true);
    useColdroomLibrary.setState(lib,true);
  }
});
