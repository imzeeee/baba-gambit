import assert from 'node:assert/strict';
import test from 'node:test';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {createConfiguredSeason} from '../src/season/engine';
import {createSeasonConfig} from '../src/v2/types';
import {createSeededRng} from '../src/utils/rng';
import type {DeathMatchInitContext} from '../src/v2/pluginTypes';
import {createIndianPoker,applyPokerAction,advancePokerRound} from '../src/minigames/indianPoker/engine';
import {createLimitedRps,sealRpsCard,applyRpsBet} from '../src/minigames/limitedRps/engine';
import {createLiarsDice,submitDiceBid,challengeDice,advanceDiceRound} from '../src/minigames/liarsDice/engine';
import {createMatch,lockCard,resolveRound,advanceRound,peekOpponent} from '../src/minigames/blackAndWhite/engine';
import {createDualCipher,setCipherSecret,submitCipherGuess} from '../src/minigames/dualCipher/engine';
import {createTwelveShogi,applyShogiAction,legalShogiActions} from '../src/minigames/twelveShogi/engine';
import {createNineGridFlip,placeFlipCard,peekFlip} from '../src/minigames/nineGridFlip/engine';
import DualCipherView from '../src/minigames/dualCipher/View';
import {PokerDashboard,DiceDashboard,RpsDashboard,BlackWhiteDashboard,CipherDashboard,ShogiDashboard,FlipDashboard} from '../src/v3/DeathPanels';
import {buildPokerDashboard,buildRpsDashboard,buildDiceDashboard,buildBlackWhiteDashboard,buildCipherDashboard,buildShogiDashboard,buildFlipDashboard,buildPokerLedgerFrame,buildRpsLedgerFrame,buildDiceLedgerFrame,buildBlackWhiteLedgerFrame,buildCipherLedgerFrame,buildShogiLedgerFrame,buildFlipLedgerFrame} from '../src/v3/deathAdapters';
import {aggregateLedger} from '../src/v3/ledger';
import type {LedgerFrame} from '../src/v3/ledger';
import {createSaveRecord,emptySaveSlots,parseSaveSlots,serializeSaveSlots,type RunSnapshot} from '../src/v2/saves';
import {enableM5Plugins} from '../src/m5/register';

enableM5Plugins();

function context():DeathMatchInitContext{const season=createConfiguredSeason('v3-dashboard',createSeasonConfig('grand_5d','pro',44));return {players:season.players.slice(0,2).map(p=>({...p,pieces:[{id:`piece-${p.id}`,source:'TRADE',glyphId:'NONE',rotation:0,isFlipped:false}]})),contracts:[],day:1,matchId:'v3-death',difficulty:'pro',rngSeed:44};}
const own='human',enemy='lin-mo';
const forbidden=()=>{throw new Error('Attempted to read hidden data');};
function assertCurrentPieces(frame:LedgerFrame){const counts=frame.events.filter(e=>e.kind==='pieces');assert.equal(counts.length,2);assert.deepEqual(counts.map(e=>e.value),[1,1]);assert.ok(counts.every(e=>e.round===frame.round));}

test('v3 poker own face remains hidden and the exposed opponent face is visible',()=>{
  const s=createIndianPoker(context(),createSeededRng(2)),d=buildPokerDashboard(s);
  assert.equal(d.cards[0]!.value,null);assert.equal(d.cards[1]!.value,s.cards[enemy]);assert.equal(d.wall.length,10);assert.equal(d.pot,2);
  assert.ok(d.wall.every(v=>v.counts.every(c=>c.count===0)));
});
test('v3 poker adapter never reads own hidden card, future deck, or AI private hint',()=>{
  const s=createIndianPoker(context(),createSeededRng(2)),before=buildPokerDashboard(s),ledger=buildPokerLedgerFrame(s);
  Object.defineProperty(s.cards,own,{get:forbidden});Object.defineProperty(s,'decks',{get:forbidden});Object.defineProperty(s.hints,enemy,{get:forbidden});
  assert.deepEqual(buildPokerDashboard(s),before);assert.deepEqual(buildPokerLedgerFrame(s),ledger);
});
test('v3 poker legally probed hint is a corner clue without revealing own exact value',()=>{
  const s=createIndianPoker(context(),createSeededRng(2));s.hints[own]={kind:'BAND',value:'高位 6–10'};
  const d=buildPokerDashboard(s);assert.deepEqual(d.cards[0]!.hint,{kind:'BAND',value:'高位 6–10'});assert.equal(d.cards[0]!.value,null);
});
test('v3 poker settled public recovery wall counts both independent decks by actor',()=>{
  let s=createIndianPoker(context(),createSeededRng(2));s={...s,cards:{[own]:7,[enemy]:7}};
  s=applyPokerAction(s,s.turn,{kind:'CHECK'});s=applyPokerAction(s,s.turn,{kind:'CHECK'});
  const d=buildPokerDashboard(s);assert.equal(d.cards[0]!.value,7);assert.deepEqual(d.wall[6]!.counts.map(c=>c.count),[1,1]);
  s=advancePokerRound(s);assert.equal(buildPokerDashboard(s).cards[0]!.value,null);assert.deepEqual(buildPokerDashboard(s).wall[6]!.counts.map(c=>c.count),[1,1]);
});
test('v3 poker ledger reconstructs publicly settled chip history and excludes hidden card numbers',()=>{
  let s=createIndianPoker(context(),createSeededRng(2));s={...s,cards:{[own]:10,[enemy]:3}};s=applyPokerAction(s,own,{kind:'FOLD'});
  const frame=buildPokerLedgerFrame(s),summary=aggregateLedger([frame]);
  assert.equal(summary.find(a=>a.actor.id===own)!.counts.fold,1);assert.deepEqual(summary.find(a=>a.actor.id===own)!.chips,[16,16]);assert.deepEqual(summary.find(a=>a.actor.id===enemy)!.chips,[24,24]);
  assert.equal(JSON.stringify(frame).includes('cards'),false);assert.equal(frame.events.filter(e=>e.kind==='chips')[0]!.value,16);
  assertCurrentPieces(frame);
});
test('v3 RPS remaining composition is inferred from public history, not sealed enemy card or live hand',()=>{
  let s=createLimitedRps(context());s=sealRpsCard(s,own,'ROCK');s=sealRpsCard(s,enemy,'PAPER');
  const d=buildRpsDashboard(s);assert.deepEqual(d.rows[1]!.remaining.map(v=>v.count),[3,3,3]);assert.equal(d.rows[0]!.current,'ROCK');assert.equal(d.rows[1]!.current,null);
  Object.defineProperty(s.hands,enemy,{get:forbidden});Object.defineProperty(s.sealed,enemy,{get:forbidden});
  assert.deepEqual(buildRpsDashboard(s),d);assert.doesNotThrow(()=>buildRpsLedgerFrame(s));
});
test('v3 RPS reveals history only after public resolution including fold and updates one suit slot',()=>{
  let s=createLimitedRps(context());s=sealRpsCard(s,own,'ROCK');s=sealRpsCard(s,enemy,'PAPER');s=applyRpsBet(s,s.turn,{kind:'FOLD'});
  const d=buildRpsDashboard(s);assert.equal(d.rows[1]!.current,'PAPER');assert.deepEqual(d.rows[1]!.remaining.map(v=>v.count),[3,3,2]);assert.equal(d.rows[0]!.history.length,1);assert.equal(buildRpsLedgerFrame(s).events.filter(e=>e.kind==='fold').length,1);assertCurrentPieces(buildRpsLedgerFrame(s));
});
test('v3 dice show own pips and only legal enemy peek at its original index',()=>{
  const s=createLiarsDice(context(),createSeededRng(3));s.peeks[own]=[{index:2,value:6}];const d=buildDiceDashboard(s);
  assert.equal(d.revealed,false);assert.deepEqual(d.rows[0]!.dice,s.dice[own]);assert.deepEqual(d.rows[1]!.dice,[null,null,6,null,null]);assert.deepEqual(d.rows[1]!.knownIndices,[2]);
  const markup=renderToStaticMarkup(createElement(DiceDashboard,{data:d}));
  assert.equal(markup.match(/v3-pixel-die v3-covered-die/g)?.length,4);assert.equal(markup.match(/aria-label="隐藏骰面"/g)?.length,4);
  assert.equal(markup.match(/legally-known/g)?.length,1);assert.doesNotMatch(markup,/class="[^"]*\bhidden\b/);
});
test('v3 dice adapter does not read hidden enemy dice or enemy private peeks',()=>{
  const s=createLiarsDice(context(),createSeededRng(3)),before=buildDiceDashboard(s);Object.defineProperty(s.dice,enemy,{get:forbidden});Object.defineProperty(s.peeks,enemy,{get:forbidden});
  assert.deepEqual(buildDiceDashboard(s),before);assert.doesNotThrow(()=>buildDiceLedgerFrame(s));
});
test('v3 opened dice use public history and preserve pre-loss dice versus remaining life count',()=>{
  let s=createLiarsDice(context(),createSeededRng(3));s=submitDiceBid(s,s.turn,10,6);s=challengeDice(s,s.turn);
  const d=buildDiceDashboard(s),last=s.history[0]!;assert.equal(d.revealed,true);assert.deepEqual(d.rows[1]!.dice,last.dice[enemy]);assert.equal(d.rows.reduce((n,r)=>n+r.count,0),9);assert.equal(d.rows[0]!.dice.length+d.rows[1]!.dice.length,10);
  const markup=renderToStaticMarkup(createElement(DiceDashboard,{data:d}));assert.match(markup,/本盅已公开／扣骰前骰面/);assert.doesNotMatch(markup,/legally-known|合法透视/);
  s=advanceDiceRound(s,createSeededRng(8));assert.equal(buildDiceDashboard(s).revealed,false);assert.ok(buildDiceDashboard(s).rows[1]!.dice.every(v=>v===null));
});
test('v3 dice ledger aggregates public call escalation without leaking dice arrays',()=>{
  let s=createLiarsDice(context(),createSeededRng(3));s=submitDiceBid(s,s.turn,1,2);s=submitDiceBid(s,s.turn,2,2);
  const d=buildDiceDashboard(s),frame=buildDiceLedgerFrame(s),bids=frame.events.filter(e=>e.kind==='bid');assert.equal(d.calls.length,2);assert.equal(bids.length,2);assert.deepEqual(bids.map(e=>e.value),[1,2]);assert.equal(JSON.stringify(frame).includes('dice'),false);assertCurrentPieces(frame);
});
test('v3 BlackWhite exact enemy values remain hidden even on a resolved round',()=>{
  let s=createMatch();s=lockCard(s,'human',3);s=lockCard(s,'ai',8);s=resolveRound(s);
  const d=buildBlackWhiteDashboard(s);assert.equal(d.enemyCommitted.value,null);assert.equal(d.enemyCommitted.color,'white');assert.deepEqual(d.enemyColors.map(v=>v.count),[4,4]);assert.equal(d.history[0]!.enemyColor,'white');
  const changed=structuredClone(s);changed.committed.ai=2;changed.hands.ai=[0,1,3,4,5,6,7,8];assert.deepEqual(buildBlackWhiteDashboard(changed),d);
});
test('v3 BlackWhite current color deducted once, same-color hidden cards never change dashboard',()=>{
  let s=createMatch('ai');s=lockCard(s,'ai',7);const d=buildBlackWhiteDashboard(s);assert.deepEqual(d.enemyColors.map(v=>v.count),[3,5]);
  const changed=structuredClone(s);changed.committed.ai=5;changed.hands.ai=[0,1,2,3,4,6,7,8];assert.deepEqual(buildBlackWhiteDashboard(changed),d);
  s=lockCard(s,'human',8);s=resolveRound(s);assert.deepEqual(buildBlackWhiteDashboard(s).enemyColors.map(v=>v.count),[3,5]);
});
test('v3 BlackWhite lawful current committed peek is shown while stale peek is discarded',()=>{
  let s=createMatch('ai');s=lockCard(s,'ai',7);s=peekOpponent(s,'human').state;assert.equal(buildBlackWhiteDashboard(s).enemyCommitted.value,7);
  s=resolveRound(lockCard(s,'human',8));s=advanceRound(s);assert.equal(buildBlackWhiteDashboard(s).enemyCommitted.value,null);assert.equal(buildBlackWhiteDashboard(s).peek,null);
});
test('v3 BlackWhite ledger stores colors and score outcomes only, with real participants',()=>{
  let s=createMatch();s=resolveRound(lockCard(lockCard(s,'human',1),'ai',8));const frame=buildBlackWhiteLedgerFrame(s,context().players,'actual-duel');
  const plays=frame.events.filter(e=>e.kind==='play');assert.equal(frame.matchId,'actual-duel');assert.deepEqual(plays.map(e=>e.actorId),[own,enemy]);assert.ok(plays.every(e=>e.value===undefined));assert.match(plays[1]!.label!,/白牌/);assert.equal(JSON.stringify(frame).includes('committed'),false);assertCurrentPieces(frame);
});
test('v3 cipher double record boards clone public guesses and return only player lawful symbol clues',()=>{
  let s=createDualCipher(context(),createSeededRng(4));s=setCipherSecret(s,own,[0,1,2,3]);s=submitCipherGuess(s,s.turn,[0,2,4,5]);s.revealed[own]=[4];
  const d=buildCipherDashboard(s);assert.equal(d.rows[0]!.attempts[0]!.symbols.length,4);assert.deepEqual(d.legalHints,['✚']);assert.equal(buildCipherLedgerFrame(s).events.filter(e=>e.kind==='guess').length,1);assertCurrentPieces(buildCipherLedgerFrame(s));
  d.rows[0]!.attempts[0]!.symbols[0]='▲';assert.equal(s.attempts[own]![0]!.guess[0],0);
});
test('v3 cipher adapters never access either secret or enemy private symbol clues',()=>{
  const s=createDualCipher(context(),createSeededRng(4)),before=buildCipherDashboard(s);Object.defineProperty(s,'secrets',{get:forbidden});Object.defineProperty(s.revealed,enemy,{get:forbidden});
  assert.deepEqual(buildCipherDashboard(s),before);assert.doesNotThrow(()=>buildCipherLedgerFrame(s));
});
test('v3 cipher manual candidate notes safely restore UI data while absent legacy UI defaults to unknown',()=>{
  const s=createDualCipher(context(),createSeededRng(4)),base={...context(),onBurnPiece:()=>false,onComplete:()=>{}};
  const legacy=renderToStaticMarkup(createElement(DualCipherView,{...base,runtime:{pluginId:'dualCipher',matchId:s.matchId,state:s,rngStep:0,profileDelta:{}}}));
  assert.match(legacy,/◆ 手动笔记 未标记/);
  const saved=renderToStaticMarkup(createElement(DualCipherView,{...base,runtime:{pluginId:'dualCipher',matchId:s.matchId,state:s,rngStep:0,profileDelta:{},ui:{cipherNotes:[1,2,'bad',9]}}}));
  assert.match(saved,/◆ 手动笔记 排除/);assert.match(saved,/● 手动笔记 保留/);assert.match(saved,/■ 手动笔记 未标记/);
  const readOnly=renderToStaticMarkup(createElement(CipherDashboard,{data:buildCipherDashboard(s),notes:[1,2,0,0,0,0],onNote:()=>{},readOnly:true}));
  assert.equal(readOnly.match(/disabled=""/g)?.length,6);assert.match(readOnly,/快照笔记只读，显示保存时的标记/);assert.doesNotMatch(readOnly,/随本局存档保存/);
});
test('v3 shogi publishes previous start/end and captive icons without exposing internal search telemetry',()=>{
  let s=createTwelveShogi(context());const action=legalShogiActions(s)[0]!;s=applyShogiAction(s,own,action);const d=buildShogiDashboard(s);
  assert.deepEqual(d.lastMove,{from:action.kind==='MOVE'?action.from:null,to:action.to});assert.equal(d.captives.length,2);assert.deepEqual(d.captives[0]!.pieces.map(p=>p.label),['车','相','兵']);
  Object.defineProperty(s,'telemetry',{get:forbidden});Object.defineProperty(s,'positions',{get:forbidden});assert.deepEqual(buildShogiDashboard(s),d);assert.equal(buildShogiLedgerFrame(s).events.filter(e=>e.kind==='play'||e.kind==='capture').length,1);assertCurrentPieces(buildShogiLedgerFrame(s));
});
test('v3 shogi Try warning computes safety exclusively from public board attacks',()=>{
  const s=createTwelveShogi(context());s.board=Array.from({length:12},()=>null);s.board[4]={kind:'KING',owner:0};s.board[11]={kind:'KING',owner:1};
  let d=buildShogiDashboard(s);assert.ok(d.tryTargets.some(t=>t.side===0&&t.to===1&&t.safe));s.board[0]={kind:'ROOK',owner:1};d=buildShogiDashboard(s);assert.equal(d.tryTargets.find(t=>t.side===0&&t.to===1)!.safe,false);
});
test('v3 flip public scoreboard and flip highlight derive from public moves only',()=>{
  let s=createNineGridFlip(context(),createSeededRng(5));const actor=s.turn;s=placeFlipCard(s,actor,s.hands[actor]![0]!.id,4);const d=buildFlipDashboard(s);
  assert.equal(d.lastPlaced,4);assert.equal(d.scores.reduce((n,r)=>n+r.value,0),1);assert.deepEqual(d.lastFlipped,s.history[0]!.flippedCells);assert.equal(buildFlipLedgerFrame(s).events.filter(e=>e.kind==='capture').length,1);assertCurrentPieces(buildFlipLedgerFrame(s));
});
test('v3 flip unknown slots never inspect hidden cards, including their IDs or order',()=>{
  const s=createNineGridFlip(context(),createSeededRng(5)),before=buildFlipDashboard(s);Object.defineProperty(s,'hands',{get:forbidden});Object.defineProperty(s.revealed,enemy,{get:forbidden});
  assert.deepEqual(buildFlipDashboard(s),before);assert.equal(before.enemySlots.length,5);assert.ok(before.enemySlots.every(c=>c===null));assert.doesNotThrow(()=>buildFlipLedgerFrame(s));
});
test('v3 flip paid reveal shows only that card and disappears from hand slots after public placement',()=>{
  let s=createNineGridFlip(context(),createSeededRng(5));s.turn=own;s=peekFlip(s,own);const card=s.revealed[own]![0]!,d=buildFlipDashboard(s);assert.equal(d.enemySlots.filter(Boolean).length,1);assert.deepEqual(d.enemySlots[0]!.edges,card.edges);
  s.turn=enemy;s=placeFlipCard(s,enemy,card.id,0);const played=buildFlipDashboard(s);assert.equal(played.enemySlots.length,4);assert.ok(played.enemySlots.every(c=>c===null));
});
test('v3 death adapters return no raw state, player objects, secrets, hidden hands or profile fields',()=>{
  const c=context(),rng=createSeededRng(7),outputs=[buildPokerDashboard(createIndianPoker(c,rng)),buildRpsDashboard(createLimitedRps(c)),buildDiceDashboard(createLiarsDice(c,rng)),buildBlackWhiteDashboard(createMatch()),buildCipherDashboard(createDualCipher(c,rng)),buildShogiDashboard(createTwelveShogi(c)),buildFlipDashboard(createNineGridFlip(c,rng))];
  function check(value:unknown){if(!value||typeof value!=='object')return;for(const [key,v] of Object.entries(value)){assert.ok(!['state','players','secrets','decks','hands','personality','profile','profileSnapshot','telemetry','before'].includes(key),key);check(v);}}
  outputs.forEach(check);
});
test('v3 seven lightweight battle panels render accessible independent dashboards without canvas or third party charts',()=>{
  const c=context(),rng=createSeededRng(7),panels=[createElement(PokerDashboard,{data:buildPokerDashboard(createIndianPoker(c,rng))}),createElement(RpsDashboard,{data:buildRpsDashboard(createLimitedRps(c))}),createElement(DiceDashboard,{data:buildDiceDashboard(createLiarsDice(c,rng))}),createElement(BlackWhiteDashboard,{data:buildBlackWhiteDashboard(createMatch())}),createElement(CipherDashboard,{data:buildCipherDashboard(createDualCipher(c,rng)),notes:[],onNote:()=>{}}),createElement(ShogiDashboard,{data:buildShogiDashboard(createTwelveShogi(c))}),createElement(FlipDashboard,{data:buildFlipDashboard(createNineGridFlip(c,rng))})];
  for(const panel of panels){const markup=renderToStaticMarkup(panel);assert.match(markup,/v3-death-panel/);assert.match(markup,/aria-label=/);assert.doesNotMatch(markup,/<canvas|echarts|chartjs/i);}
});
test('v3 candidate notes persist with runtime UI through real save slots while legacy snapshots remain accepted',()=>{
  const season=createConfiguredSeason('v3-save',createSeasonConfig('grand_5d','pro',44));season.phase='DEATH_MATCH';season.eliminationPair=[own,enemy];season.deathGameId='dualCipher';season.duelId=1;
  const matchId=`${season.sessionId}-duel-1`,s=createDualCipher({...context(),matchId},createSeededRng(4));
  const snapshot:RunSnapshot={season,runtimeSnapshots:{[matchId]:{pluginId:'dualCipher',matchId,state:s,rngStep:0,profileDelta:{},ui:{cipherNotes:[1,2,0,0,0,0]}}},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:1};
  const slots=emptySaveSlots();slots.slot_1=createSaveRecord('slot_1',snapshot);const restored=parseSaveSlots(serializeSaveSlots(slots));assert.equal(restored.notice,null);assert.deepEqual(restored.slots.slot_1!.snapshot.runtimeSnapshots[matchId]!.ui?.cipherNotes,[1,2,0,0,0,0]);
  delete snapshot.runtimeSnapshots[matchId]!.ui;slots.slot_1=createSaveRecord('slot_1',snapshot);assert.equal(parseSaveSlots(serializeSaveSlots(slots)).notice,null);
});
