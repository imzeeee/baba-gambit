import test from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import '../src/v40/bootstrap';
import {createConfiguredSeason} from '../src/season/engine';
import {startColdroom} from '../src/story/campaign';
import {createSeasonConfig} from '../src/v2/types';
import {createSaveRecord,emptySaveSlots,parseSaveSlots,serializeSaveSlots,SAVE_SLOT_IDS} from '../src/v2/saves';
import {cyclePencil,observedEvidence} from '../src/narrative/judasCase';
import {syncMystery} from '../src/narrative/coldroomMystery';
import {TRACE_GROUPS,traceFor,type TraceId} from '../src/narrative/judasRoster';
import {useSeasonStore} from '../src/store/useSeasonStore';
import {PcsLedger,type LedgerFilter} from '../src/coldroom/PcsLedger';
import {TraceFile} from '../src/narrative/TraceFile';
import {PencilMark} from '../src/coldroom/PencilMark';
import type {SeasonState} from '../src/types/season';

const open=(days:3|5=5)=>startColdroom(createConfiguredSeason('pencil',createSeasonConfig(days===5?'grand_5d':'compact_3d','pro',952)));
const ledger=(season:SeasonState,filter:LedgerFilter='all')=>
  renderToStaticMarkup(createElement(PcsLedger,{season,filter,onMark:()=>{}}));
const cards=(season:SeasonState,focusId:string)=>
  renderToStaticMarkup(createElement(TraceFile,{season,focusId,onMark:()=>{}}));

for(const days of [3,5] as const){
  test('铅笔 · '+days+' 日制逐人循环，不参与推理、指认或 AP / RNG 结算',()=>{
    const first=open(days);
    for(const p of first.players.filter(p=>!p.isHuman)){
      let s=first;
      for(const mark of ['exclude','suspect','lock',undefined]){
        s=cyclePencil(s,p.id);
        assert.equal(s.judas?.marks?.[p.id],mark);
        assert.deepEqual(s,{...first,judas:{...first.judas!,...(mark?{marks:{[p.id]:mark}}:{})}});
        assert.deepEqual(observedEvidence(s),observedEvidence(first));
      }
    }
    for(const id of ['human','newcomer','__proto__'])assert.equal(cyclePencil(first,id),first);
    const blank={...first,judas:{...first.judas!,judasId:null}};
    assert.equal(cyclePencil(blank,first.players[1].id),blank);
  });

  test('铅笔 · '+days+' 日制四个槽独立恢复，旧档空白，异常记号不污染名单',()=>{
    const s=open(days),id=s.players[1].id,slots=emptySaveSlots();
    let written=s;
    for(const slot of SAVE_SLOT_IDS){
      slots[slot]=createSaveRecord(slot,{season:written,runtimeSnapshots:{},nightAttempts:{},nightRuntimes:{},
        overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:2});
      written=cyclePencil(written,id);
    }
    const parsed=parseSaveSlots(serializeSaveSlots(slots));
    assert.equal(parsed.notice,null);
    assert.deepEqual(SAVE_SLOT_IDS.map(k=>parsed.slots[k]!.snapshot.season.judas?.marks?.[id]),
      [undefined,'exclude','suspect','lock']);
    const bad={...s,judas:{...s.judas!,marks:{[id]:'lock',human:'exclude',ghost:'suspect',[s.players[2].id]:'truth'}}};
    assert.deepEqual(syncMystery(undefined,bad as SeasonState).judas?.marks,{[id]:'lock'});
  });
}

test('铅笔 · 只标出已经发现的镜缝同组，四组快筛不删改名单',()=>{
  const s=open(),posts=s.players.filter(p=>!p.isHuman);
  assert.match(ledger(s),/data-ledger-filter="mirror"[^>]*disabled/);
  assert.doesNotMatch(ledger(s,'mirror'),/data-highlight="true"/);
  const other=posts.find(p=>p.id!==s.judas!.judasId)!;
  assert.equal(ledger(s),ledger({...s,judas:{...s.judas!,judasId:other.id}}));
  const mirror:SeasonState={...s,mystery:{...s.mystery!,seen:['egg_box_mirror'],revisited:['egg_box_mirror']}};
  for(const group of ['mirror',...Object.keys(TRACE_GROUPS)] as LedgerFilter[]){
    const html=ledger(mirror,group);
    const trace=group==='mirror'?observedEvidence(mirror).trace:group as TraceId;
    assert.equal(html.match(/data-pcs-actor=/g)?.length,s.players.length);
    assert.deepEqual(Array.from(html.matchAll(/data-pcs-actor="([^"]+)" data-highlight="true"/g),m=>m[1]),
      posts.filter(p=>traceFor(p.id)===trace).map(p=>p.id));
  }
});

test('铅笔 · 账本、口供与封箱纸共享笔画，点击姓名提到卷首，不替玩家下判词',()=>{
  const s=open(),id=s.players.at(-1)!.id;
  let now=s;
  for(const mark of ['exclude','suspect','lock']){
    now=cyclePencil(now,id);
    const stamp=renderToStaticMarkup(createElement(PencilMark,{season:now,id}));
    assert.ok(stamp.includes('data-pencil-mark="'+mark+'"'));
    const sheet=ledger(now),slips=cards(now,id);
    assert.equal(sheet.match(/data-pencil="/g)?.length,7);
    assert.equal(slips.match(/data-pencil="/g)?.length,7);
    assert.ok(sheet.includes(stamp)&&slips.includes(stamp));
    assert.ok(sheet.includes('data-ledger-witness="'+id+'"'));
    assert.equal(slips.match(/data-journal-suspect="([^"]+)"/)?.[1],id);
    assert.doesNotMatch(sheet+slips,/猜对|猜错|指认正确|指认错误/);
  }
});

test('铅笔 · 换槽后迟到的点击和调试预览均不得写入现局',()=>{
  const old=useSeasonStore.getState(),s=open(),id=s.players[1].id;
  try{
    useSeasonStore.setState({season:s,hasRun:true,debugSession:false,loadEpoch:222});
    old.markOpponent(id,221,s.sessionId);
    old.markOpponent(id,222,'another');
    assert.equal(useSeasonStore.getState().season,s);
    useSeasonStore.setState({debugSession:true});
    old.markOpponent(id,222,s.sessionId);
    assert.equal(useSeasonStore.getState().season,s);
    useSeasonStore.setState({debugSession:false});
    old.markOpponent(id,222,s.sessionId);
    assert.deepEqual(useSeasonStore.getState().season,cyclePencil(s,id));
  }finally{useSeasonStore.setState(old,true);}
});
