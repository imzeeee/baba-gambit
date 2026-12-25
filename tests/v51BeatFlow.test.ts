import assert from 'node:assert/strict';
import test from 'node:test';
import '../src/v40/bootstrap';
import {useSeasonStore} from '../src/store/useSeasonStore';
import {answerBeat,closeBeat,currentBeat,openBeat} from '../src/narrative/coldroomBeats';
import {availableActions,investigate,mysteryTerms,syncMystery} from '../src/narrative/coldroomMystery';
import {observedEvidence} from '../src/narrative/judasCase';
import {startColdroom} from '../src/story/campaign';
import {observeColdroom,readColdroomLibrary} from '../src/story/library';
import {createConfiguredSeason} from '../src/season/engine';
import {createSeasonConfig} from '../src/v2/types';
import type {SeasonState} from '../src/types/season';

function pending(id:string){
  const dawn=id.startsWith('E');
  for(let seed=1;seed<=500;seed++){
    const start=syncMystery(undefined,startColdroom(createConfiguredSeason('box',createSeasonConfig('grand_5d','pro',seed))));
    // The first main match normally awards pieces before the second morning.
    start.players=start.players.map(p=>({...p,pieces:[{id:p.id+'-1',source:'TRADE',glyphId:'NONE',rotation:0,isFlipped:false}]}));
    const before:SeasonState={...start,day:1,phase:dawn?'NIGHT_SHIFT':'DEATH_MATCH'};
    const next=openBeat(before,{...start,day:dawn?2:1,phase:dawn?'PRE_MATCH_SOCIAL':'NIGHT_SHIFT'});
    if(next.beats?.pending===id)return next;
  }
  throw Error('未发到 '+id);
}
const reload=(s:SeasonState)=>syncMystery(undefined,JSON.parse(JSON.stringify(s)));
const pcs=(s:SeasonState,id:string)=>s.players.find(p=>p.id===id)!.pieces.length;

test('旧档无早晚手记时按原日续接，不倒补已过的清晨',()=>{
  const s=pending('E11');
  const legacy=reload({...s,beats:undefined});
  assert.deepEqual(legacy.beats,{returning:false,flags:{},history:[]});
  assert.equal(currentBeat(legacy),undefined);
  const empty=reload({...legacy,players:legacy.players.slice(0,3),judas:undefined});
  assert.equal(empty.judas!.judasId,null);
  assert.equal(currentBeat(empty),undefined);
  assert.equal(openBeat({...empty,phase:'NIGHT_SHIFT',day:1},empty),empty);
  assert.equal(currentBeat({...s,phase:'NIGHT_SHIFT'}),undefined);
  assert.equal(currentBeat({...s,developerSkipMain:true}),undefined);
  assert.equal(currentBeat({...s,config:{...s.config!,playMode:'pure'}}),undefined);
});

test('留存选择和回话，存档不重发、不重扣，已获证词自动汇入剪贴',()=>{
  const id='E11',s=pending(id),saved=reload(s);
  assert.deepEqual(currentBeat(saved),currentBeat(s));
  assert.equal(closeBeat(saved,id),saved);
  assert.equal(answerBeat(saved,'E09',0),saved);
  assert.equal(answerBeat(saved,id,-1),saved);
  const answered=answerBeat(saved,id,0),next=reload(answered);
  const entry=next.beats!.history[0]!;
  assert.ok(entry.changes.length&&entry.alibis.length===2);
  assert.deepEqual(observedEvidence(next).alibis,entry.alibis);
  assert.equal(currentBeat(next)?.resolved,0);
  assert.equal(answerBeat(next,id,2),next);
  assert.equal(currentBeat(reload(closeBeat(next,id))),undefined);
});

test('红圈只在当晚划拨一次，退场后不发生代付',()=>{
  const id='E07',start=pending(id),s=closeBeat(answerBeat(start,id,0),id);
  const j=s.judas!.judasId!;
  const duel:SeasonState={...s,phase:'DEATH_MATCH'};
  const night:SeasonState={...s,phase:'NIGHT_SHIFT'};
  const paid=openBeat(duel,night);
  assert.equal(pcs(paid,j),pcs(duel,j)-1);
  assert.equal(pcs(openBeat(duel,reload(paid)),j),pcs(paid,j));
  assert.match(paid.beats!.history[0]!.changes.join(''),/熄灯后/);
  const dead=openBeat(duel,{...night,players:s.players.map(p=>p.id===j?{...p,isAlive:false}:p)});
  assert.deepEqual(dead.players,s.players.map(p=>p.id===j?{...p,isAlive:false}:p));
  assert.equal(dead.beats!.flags.redCircle,false);
});

test('除霜水降价不降验资线，湿纸板可掀；门缝来纸可擦墙',()=>{
  const s=pending('E03');
  const wet=investigate(answerBeat(s,'E03',0),'egg_damp_soil','look');
  assert.equal(mysteryTerms(wet).solCost,mysteryTerms(s).solCost-1);
  assert.equal(mysteryTerms(wet).solThreshold,mysteryTerms(s).solThreshold);
  assert.ok(availableActions(wet,'egg_damp_soil').includes('lift'));
  const oil=reload(answerBeat(pending('N1-B'),'N1-B',0));
  const ready=investigate(oil,'egg_rule_poster','look');
  assert.ok(availableActions(ready,'egg_rule_poster').includes('wipe'));
  assert.ok(!ready.mystery?.keys.includes('KEY_OIL'),'门下的碎纸没有货架餐巾纸上的证人签名');
  assert.deepEqual(observedEvidence(ready).alibis,[]);
});

test('已证破口只认实际核实的旧纸，读回不丢，预览不会写入',()=>{
  const s=pending('N1-B');
  const proof:SeasonState={...s,mystery:{...s.mystery!,revisited:['egg_rule_poster']}};
  const lib=readColdroomLibrary(null);
  assert.equal(observeColdroom(lib,{...proof,developerSkipMain:true}).breaches,undefined);
  const learned=observeColdroom(lib,proof);
  assert.deepEqual(readColdroomLibrary(learned).breaches,['coarse']);
  const again=reload({...s,beats:{...s.beats!,returning:true}});
  assert.notEqual(currentBeat(again)!.card.body,currentBeat(s)!.card.body);
});

for(const mode of ['compact_3d','grand_5d'] as const)test(mode+' · 赛季仓库实际推进到半决赛，早晚不可跳步或重复交卷',()=>{
  const original=useSeasonStore.getState();
  const get=useSeasonStore.getState;
  const stats={bluffsAttempted:0,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:0};
  try{
    get().startSeason(createSeasonConfig({mode,difficulty:'pro',rngSeed:51037,skipStory:true}),true);
    const epoch=get().loadEpoch;
    get().beginBackground('forensic_auditor',epoch);
    const days=get().season.config!.days;
    function respond(prefix:string){
      const before=get().season;
      const {card}=currentBeat(before)!;
      assert.ok(card.id.startsWith(prefix));
      const advance=prefix==='E'?get().enterMain:get().advance;
      advance();
      get().answerPaper(card.id,0,epoch-1);
      assert.equal(get().season,before);
      const choice=card.choices.findIndex(c=>!c.disabled);
      get().answerPaper(card.id,choice,epoch);
      const resolved=get().season;
      assert.equal(currentBeat(resolved)?.resolved,0);
      assert.equal(resolved.actionPoints,before.actionPoints);
      get().answerPaper(card.id,choice,epoch);
      advance();
      assert.equal(get().season,resolved);
      get().closePaper(card.id,epoch);
      assert.equal(currentBeat(get().season),undefined);
    }
    for(let day=1;day<=days;day++){
      if(day>1)respond('E');
      get().enterMain();
      const s=get().season;
      assert.equal(s.phase,'MAIN_MATCH');
      const rankingIds=['human',...s.players.filter(p=>p.isAlive&&!p.isHuman).map(p=>p.id)];
      get().completeMain({gameId:s.mainSchedule![day-1]!,matchId:s.mainMatchId,rankingIds,
        winnerIds:['human'],loserId:rankingIds.at(-1)!,breaches:[],pieceRewards:{},summaryLog:[],
        playerStatsDelta:stats},s.sessionId,s.mainMatchId);
      get().nominate();
      const pick=get().season;
      get().chooseDeath(pick.eliminationPair!.includes('human')?pick.deathCandidates![0]:undefined);
      const duel=get().season;
      const pair=duel.eliminationPair!,winner=pair.includes('human')?'human':pair[0];
      get().complete({winnerIds:[winner],loserId:pair.find(p=>p!==winner)!,pieceRewards:{},summaryLog:[],
        playerStatsDelta:stats},duel.sessionId,duel.duelId);
      assert.equal(get().season.phase,'NIGHT_SHIFT');
      if(day<=4)respond('N'+(days===3?[1,3,4][day-1]:day)+'-');
      get().advance();
      assert.equal(get().error,null);
    }
    assert.equal(get().season.finalStage,'SEMIFINAL');
    assert.equal(get().season.beats!.history.length,days===3?5:8);
    assert.equal(currentBeat(get().season),undefined);
  }finally{useSeasonStore.setState(original,true);}
});
