import assert from 'node:assert/strict';
import test from 'node:test';
import {createRelationshipMatrix} from '../src/ai/relationships';
import {answerBeat, beatContext, drawBeat, restoreBeats} from '../src/narrative/coldroomBeats';
import {nightKnock} from '../src/narrative/nightKnocks';
import {createConfiguredSeason} from '../src/season/engine';
import {createFoodSeasonPlayers} from '../src/story/foodRoster';
import type {SeasonState} from '../src/types/season';
import {createSeededRng} from '../src/utils/rng';
import {createSeasonConfig} from '../src/v2/types';

function night(day:number, short=false):SeasonState {
  const season=createConfiguredSeason('box',createSeasonConfig(short?'compact_3d':'grand_5d','pro',37));
  const ids=['su-wan','gu-an','zhou-mingyuan','lin-mo','xia-zhi','soft-tofu','solo-garlic'];
  const players=createFoodSeasonPlayers(short?6:8,createSeededRng(37),ids.slice(0,short?5:7));
  return {...season,day,phase:'NIGHT_SHIFT',coldroom:true,actionPoints:0,
    players,relationships:createRelationshipMatrix(players),
    judas:{judasId:'su-wan',ledger:[],statements:[]},
    beats:{returning:false,history:[],flags:{}}};
}
function purse(s:SeasonState,id:string,count:number) {
  return {...s,players:s.players.map(p=>p.id!==id?p:{...p,pieces:Array.from({length:count},(_,i)=>({
    id:id+i, source:'TRADE' as const, glyphId:'NONE' as const, isFlipped:false, rotation:0 as const,
  }))})};
}
function earlyLoss(s:SeasonState):SeasonState {
  return {...s,judas:{...s.judas!,judasEliminatedEarly:true,eliminatedDay:1},
    players:s.players.map(p=>p.id===s.judas!.judasId?{...p,isAlive:false}:p)};
}

test('N1 · a witnessed receipt clears an innocent, an empty purse cannot lend, and the paper corner is optional',()=>{
  const c=beatContext(night(1));
  const [comfort,lend]=nightKnock('N1-A',c)!.choices;
  assert.deepEqual(comfort.effect?.alibis,['gu-an']);
  assert.ok(lend.disabled);
  const one=nightKnock('N1-A',beatContext(purse(c.s,'human',1)))!.choices[1];
  assert.ok(!one.disabled);
  assert.deepEqual(one.effect?.pcs,[{from:'human',to:'gu-an',amount:1}]);
  const [take,listen]=nightKnock('N1-B',c)!.choices;
  assert.equal(take.effect?.flags?.posterGrease,true);
  assert.ok(!listen.effect?.flags?.posterGrease);
});

test('N2 · two PCS buy fresh testimony, never an alibi for the visitor or the foreman',()=>{
  const c=beatContext(purse(night(2),'human',2));
  const [buy]=nightKnock('N2-A',c)!.choices;
  assert.ok(!buy.disabled);
  const {pcs,alibis}=buy.effect!;
  assert.equal(pcs![0].amount,2);
  assert.equal(pcs![0].from,c.me.id);
  assert.ok(alibis?.length===1&&c.innocents.some(p=>p.id===alibis[0]&&p.id!==pcs![0].to));
  assert.ok(nightKnock('N2-A',beatContext(purse(c.s,'human',1)))!.choices[0].disabled);
  const known=c.innocents.map(p=>p.id);
  const fallback=nightKnock('N2-A',{...c,alibis:known})!;
  assert.ok(fallback.choices.every(option=>!option.effect?.pcs));
});

test('N2-B / N4-B · a glance is recorded, and an eliminated guest cannot return to the box',()=>{
  const c=beatContext(night(2));
  assert.equal(nightKnock('N2-B',c)!.choices[0].effect?.flags?.waryOf,c.judas!.id);
  const lost=beatContext(earlyLoss(c.s));
  for(const id of ['N2-B','N4-B']){
    assert.equal(nightKnock(id,lost),undefined);
    assert.equal(nightKnock(id,{...lost,judas:c.judas}),undefined);
  }
});

for(const short of [false,true]) {
  test('N3 · '+(short?'3':'5')+' days · a proud visitor needs the high-price seat, gifts use real wallets',()=>{
    const threshold=short?6:10;
    const rich=purse(purse(night(short?2:3,short),'lin-mo',12),'human',threshold);
    assert.equal(nightKnock('N3-A',beatContext(purse(rich,'human',threshold-1))),undefined);
    const c=beatContext(rich);
    const card=nightKnock('N3-A',c)!;
    assert.equal(card.actors[0],'lin-mo');
    assert.deepEqual(card.choices[0].effect?.pcs,[{from:c.me.id,to:'lin-mo',amount:2}]);
    assert.deepEqual(card.choices[1].effect?.pcs,[{from:'lin-mo',to:c.me.id,amount:1}]);
    assert.equal(card.choices[0].effect?.flags?.pedestalTarget,'lin-mo');
    const noGuest=beatContext({...rich,players:rich.players.map(p=>p.id==='lin-mo'?{...p,isAlive:false}:p)});
    assert.equal(nightKnock('N3-A',noGuest),undefined);
    const peel=nightKnock('N3-B',noGuest)!;
    assert.match(peel.note!,/三天.*抄箱/);
    assert.notEqual(peel.body,nightKnock('N3-B',{...noGuest,returning:true})!.body);
    assert.ok(short===peel.choices[0].reply.includes('头两天'));
  });
}

test('N4 · only the actual innocent leader can offer a farewell, with an empty doorway for a lone human leader',()=>{
  const s=night(4);
  const lead=beatContext(purse(s,'gu-an',6));
  assert.equal(nightKnock('N4-A',lead)!.choices[0].effect?.flags?.mudAlly,'gu-an');
  for(const id of ['su-wan','human']){
    assert.equal(nightKnock('N4-A',beatContext(purse(s,id,6))),undefined);
  }
  const lost=earlyLoss(purse(s,'human',6));
  const solo=drawBeat(lost)!;
  assert.equal(solo.id,'N4-C');
  assert.deepEqual(solo.actors,[]);
  assert.equal(drawBeat(purse(lost,'gu-an',7))!.id,'N4-A');
});

test('N4-B · three exclusive intentions persist without spending AP, triggering an ending or replaying the receipt',()=>{
  const s=purse(night(4),'su-wan',9);
  const id=drawBeat(s)!.id;
  assert.equal(id,'N4-B');
  const open={...s,beats:{...s.beats!,pending:id}};
  for(const [index,flag] of ['feign','deal','defy'].entries()){
    const next=answerBeat(open,id,index);
    assert.equal(next.phase,'NIGHT_SHIFT');
    assert.equal(next.actionPoints,0);
    assert.equal(next.endReason,null);
    assert.equal(next.beats?.flags.ultimatum,flag);
    assert.equal(restoreBeats(JSON.parse(JSON.stringify(next))).flags.ultimatum,flag);
    assert.equal(answerBeat(next,id,(index+1)%3),next);
  }
});
