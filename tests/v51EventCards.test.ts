import assert from 'node:assert/strict';
import test from 'node:test';
import {eventCard} from '../src/narrative/coldroomEvents';
import {beatContext} from '../src/narrative/coldroomBeats';
import {clues,syncMystery} from '../src/narrative/coldroomMystery';
import {createConfiguredSeason} from '../src/season/engine';
import {startColdroom} from '../src/story/campaign';
import {createFoodSeasonPlayers} from '../src/story/foodRoster';
import type {SeasonState} from '../src/types/season';
import {createSeededRng} from '../src/utils/rng';
import {createSeasonConfig} from '../src/v2/types';

function morning(wallet=3) {
  const base=syncMystery(undefined,startColdroom(createConfiguredSeason('basket',createSeasonConfig('grand_5d','pro',17))));
  const seats=createFoodSeasonPlayers(8,createSeededRng('market'),[
    'lin-mo','blue-cheese','soft-tofu','xia-zhi','solo-garlic','chen-yu','gu-an'
  ]);
  const s:SeasonState={...base,day:2,phase:'PRE_MATCH_SOCIAL',judas:{judasId:'lin-mo',ledger:[],statements:[]},
    mystery:{...base.mystery!,seen:clues.slice(0,6).map(c=>c.id)},
    players:seats.map((p,i)=>({...p,pieces:Array.from({length:wallet?i===1?6:wallet:0},(_,n)=>({
      id:p.id+'-'+n,source:'TRADE',rotation:0,isFlipped:false,glyphId:'NONE'
    }))}))};
  return beatContext(s);
}

test('M3 · every morning card has a playable face and only uses the active cast',()=>{
  const c=morning();
  for(let n=1;n<=20;n++){
    const id='E'+String(n).padStart(2,'0');
    const card=eventCard(id,c);
    assert.ok(card,id);
    assert.equal(card.id,id);
    assert.ok(card.title&&card.body&&card.choices.some(choice=>!choice.disabled));
    assert.equal(new Set(card.actors).size,card.actors.length);
    assert.ok(card.actors.every(actor=>c.npcs.some(p=>p.id===actor)));
    for(const choice of card.choices) {
      assert.ok(choice.label&&choice.reply);
      for(const witness of choice.effect?.alibis??[])assert.ok(c.innocents.some(p=>p.id===witness));
      for(const r of choice.effect?.relations??[])assert.notEqual(r.id,r.target??c.me.id);
    }
    assert.doesNotMatch(JSON.stringify(card),/SOL-12|特级溢价回执|估值榜首|系统提示|undefined|null|\{judas\}/);
    assert.deepEqual(eventCard(id,c),card);
  }
  assert.equal(eventCard('E21',c),undefined);
});

test('M3 · blackouts work without cash; the water leak and surprise weighing respect earlier discoveries',()=>{
  const c=morning(0);
  const blackout=eventCard('E01',c)!.choices[0].effect!;
  assert.equal(blackout.pcs!.length,0);
  assert.equal(blackout.alibis!.length,1);
  assert.equal(eventCard('E03',c)!.choices[0].effect?.flags?.leakingPipe,true);
  c.s.mystery!.keys.push('KEY_SOL12');
  assert.equal(eventCard('E03',c),undefined);
  assert.equal(eventCard('E02',c)!.choices[0].effect?.relations?.length,0);
  c.s.mystery!.sprout='early';
  assert.ok(eventCard('E02',c)!.choices[0].effect!.relations!.every(r=>r.trust!<0));
  assert.ok(eventCard('E04',c)!.choices.every(a=>a.effect!.relations![0].aggression!>0));
});

test('M3 · a leading foreman passes up all three coins; swaps and bounty use the live table',()=>{
  const c=morning();
  assert.equal(c.top.id,c.judas!.id);
  for(const option of eventCard('E06',c)!.choices){
    assert.equal(option.effect!.pcs!.reduce((n,v)=>n+v.amount,0),3);
    assert.ok(option.effect!.pcs!.every(v=>v.to!==c.judas!.id));
  }
  assert.equal(eventCard('E07',c)!.choices[0].effect?.flags?.redCircle,c.judas!.id);
  const swap=eventCard('E08',c)!.choices[0].effect!;
  assert.ok(swap.relations!.some(r=>r.id===c.judas!.id&&r.panic!>0));
  assert.equal(swap.pcs![0].from,c.top.id);
  const bounty=eventCard('E09',c)!;
  assert.equal(bounty.note,'谁挤下头名，赏一筐好菜。');
  assert.equal(bounty.choices[0].effect?.relations?.length,c.npcs.length-1);
  assert.ok(bounty.choices[0].effect!.relations!.every(r=>r.target===c.top.id));
  assert.ok(eventCard('E10',c)!.choices[0].effect!.pcs!.every(p=>p.to!==c.top.id));
});

test('M3 · a torn pact can be exposed, sold or returned; witnesses take priority over old names',()=>{
  const c=morning();
  const [a,b]=c.innocents;
  c.alibis=c.innocents.slice(2).map(p=>p.id);
  const pact=eventCard('E11',c)!;
  assert.equal(pact.note,'你盯后门，我守筐。');
  assert.equal(pact.choices.length,3);
  assert.deepEqual(pact.choices[1].effect?.pcs,[{from:a.id,to:c.me.id,amount:1}]);
  assert.deepEqual(pact.choices[2].effect?.alibis,[a.id]);
  assert.deepEqual(eventCard('E12',c)!.choices[0].effect?.alibis,[a.id,b.id]);
  assert.deepEqual(eventCard('E15',c)!.choices[0].effect?.alibis,[a.id,b.id]);
  c.s.mystery!.seen.pop();
  assert.equal(eventCard('E14',c),undefined);
});

test('M3 · morning slots decline dead visitors and never hold a meeting for one',()=>{
  const {s}=morning();
  s.judas!.judasEliminatedEarly=true;
  s.players=s.players.map(p=>({...p,isAlive:p.isHuman||p.id==='blue-cheese'}));
  const c=beatContext(s);
  for(const id of ['E07','E08','E11','E12','E13','E14','E15','E16'])assert.equal(eventCard(id,c),undefined,id);
  assert.ok(eventCard('E01',c));
  assert.ok(eventCard('E10',c));
});

test('M3 · a repeat visitor gets short D-group lines; the elder never bills for an old alibi',()=>{
  const c=morning();
  for(const id of ['E16','E17','E18','E19','E20']){
    const normal=eventCard(id,c)!,again=eventCard(id,{...c,returning:true})!;
    assert.notEqual(normal.body,again.body);
    assert.deepEqual(normal.choices,again.choices);
  }
  const paid=eventCard('E20',c)!.choices[0].effect!;
  assert.deepEqual(paid.pcs,[{from:c.me.id,amount:2}]);
  assert.ok(['blue-cheese','soft-tofu'].includes(paid.alibis![0]));
  c.alibis=c.innocents.map(p=>p.id);
  assert.equal(eventCard('E20',c),undefined);
  assert.equal(eventCard('E20',morning(1)),undefined);
});

