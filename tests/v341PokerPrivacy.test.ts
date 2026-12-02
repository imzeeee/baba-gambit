import test from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {createSeededRng} from '../src/utils/rng';
import {createIndianPoker,applyPokerAction,advancePokerRound,type IndianPokerState} from '../src/minigames/indianPoker/engine';
import {IndianPokerHistory} from '../src/minigames/indianPoker/View';
import {PokerDashboard} from '../src/v3/DeathPanels';
import {buildPokerDashboard,buildPokerLedgerFrame} from '../src/v3/deathAdapters';
import {buildSealedRecap} from '../src/v341/sealedRecaps';
import {sealedRecapContext} from './helpers/v341SealedStates';

function start(){const c=sealedRecapContext();return createIndianPoker({...c,players:c.players.slice(0,2),contracts:[]},createSeededRng(37));}
function forbid(object:object,key:PropertyKey){Object.defineProperty(object,key,{configurable:true,enumerable:true,get(){throw new Error(`Unrevealed ${String(key)} was read`);}});}
function fold(winner:'human'|'opponent'){
  let s=start();
  if(winner==='human'){s=applyPokerAction(s,s.turn,{kind:'RAISE',amount:2});s=applyPokerAction(s,s.turn,{kind:'FOLD'});}
  else s=applyPokerAction(s,s.turn,{kind:'FOLD'});
  return s;
}
function receipt(s:IndianPokerState){return buildSealedRecap({pluginId:'indianPoker',matchId:s.matchId,state:s,rngStep:0,profileDelta:{}},s.players);}

for(const winner of ['human','opponent'] as const)test(`folded ${winner} winner never exposes an unrevealed face through dashboard, ledger or receipt`,()=>{
  const s=fold(winner);
  assert.ok(s.history[0]!.foldedId);
  forbid(s.history[0]!,'cards');forbid(s,'cards');forbid(s,'decks');
  const d=buildPokerDashboard(s),r=receipt(s);
  assert.deepEqual(d.cards.map(c=>c.value),[null,null]);
  assert.ok(d.wall.every(row=>row.counts.every(c=>c.count===0)));
  assert.ok(r);assert.match(r.reasonSummary,/弃牌/);assert.match(r.playerDelta,/筹码/);
  assert.doesNotThrow(()=>buildPokerLedgerFrame(s));
  const markup=renderToStaticMarkup(createElement(PokerDashboard,{data:d}));
  assert.match(markup,/盲牌与公开回收墙/);
  assert.doesNotMatch(JSON.stringify(r),/"cards"|摊牌 \[/);
});

test('folded history renders public betting actions without reading the sealed cards object',()=>{
  const s=fold('human');forbid(s.history[0]!,'cards');forbid(s,'cards');
  const markup=renderToStaticMarkup(createElement(IndianPokerHistory,{state:s}));
  assert.match(markup,/弃牌收池，未摊暗牌封存/);
  assert.match(markup,/RAISE 2/);assert.match(markup,/FOLD 0/);
  assert.doesNotMatch(markup,/:undefined|NaN/);
});

test('discard wall counts normal public showdowns but excludes a later folded hand',()=>{
  let s=start();const ids=s.players.map(p=>p.id);
  s={...s,cards:Object.fromEntries(ids.map(id=>[id,7]))};
  s=applyPokerAction(s,s.turn,{kind:'CHECK'});s=applyPokerAction(s,s.turn,{kind:'CHECK'});
  s=advancePokerRound(s);s=applyPokerAction(s,s.turn,{kind:'FOLD'});
  forbid(s.history[1]!,'cards');forbid(s,'cards');
  const d=buildPokerDashboard(s);
  assert.deepEqual(d.wall[6]!.counts.map(c=>c.count),[1,1]);
  assert.equal(d.wall.reduce((n,row)=>n+row.counts.reduce((m,c)=>m+c.count,0),0),2);
  const history=renderToStaticMarkup(createElement(IndianPokerHistory,{state:s}));
  for(const p of s.players)assert.ok(history.includes(`${p.name}:7`));
  assert.match(history,/第2局.*弃牌收池，未摊暗牌封存/);
});

test('new hand may expose the current opponent card while previous fold cards stay inaccessible',()=>{
  let s=fold('human');s=advancePokerRound(s);
  const enemy=s.players.find(p=>!p.isHuman)!.id,visible=s.cards[enemy];
  forbid(s.history[0]!,'cards');forbid(s.cards,'human');
  const d=buildPokerDashboard(s);
  assert.equal(d.cards[0]!.value,null);assert.equal(d.cards[1]!.value,visible);
  assert.ok(d.wall.every(row=>row.counts.every(c=>c.count===0)));
  assert.doesNotThrow(()=>renderToStaticMarkup(createElement(IndianPokerHistory,{state:s})));
});

test('ordinary showdown keeps both public cards and exact payout in all public views',()=>{
  let s=start();const enemy=s.players.find(p=>!p.isHuman)!.id;
  s={...s,cards:{human:9,[enemy]:4}};
  s=applyPokerAction(s,s.turn,{kind:'CHECK'});s=applyPokerAction(s,s.turn,{kind:'CHECK'});
  const d=buildPokerDashboard(s),r=receipt(s)!;
  assert.deepEqual(d.cards.map(c=>c.value),[9,4]);
  assert.equal(d.wall[8]!.counts[0]!.count,1);assert.equal(d.wall[3]!.counts[1]!.count,1);
  assert.match(r.reasonSummary,/\[9\].*\[4\].*大点数获胜/);
  assert.match(r.playerDelta,/\+1 筹码 → 21 筹码/);
  const history=renderToStaticMarkup(createElement(IndianPokerHistory,{state:s}));
  assert.ok(history.includes(`${s.players[0]!.name}:9`));
  assert.ok(history.includes(`${s.players[1]!.name}:4`));
});
