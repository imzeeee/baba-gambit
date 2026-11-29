import assert from 'node:assert/strict';
import test from 'node:test';
import {createConfiguredSeason} from '../src/season/engine';
import {createSeasonConfig} from '../src/v2/types';
import {createSeededRng} from '../src/utils/rng';
import {createTrackedRng} from '../src/v2/random';
import type {DeathMatchInitContext} from '../src/v2/pluginTypes';
import {createNineGridFlip,flipCardTotal,FLIP_HAND_BUDGET,previewFlipPlacement,neighbouringFlipCells,placeFlipCard,flipScores,buildFlipObservation,chooseFlipMove,canPeekFlip,peekFlip,getFlipResult,validateNineGridFlipRuntime,type FlipCard,type FlipCell,type NineGridFlipState} from '../src/minigames/nineGridFlip/engine';
import {nineGridFlipPlugin} from '../src/minigames/nineGridFlip/plugin';

function context(seed=43):DeathMatchInitContext{const s=createConfiguredSeason('flip',createSeasonConfig('grand_5d','pro',seed));return {players:[s.players.find(p=>p.isHuman)!,s.players.find(p=>!p.isHuman)!].map(p=>({...p,pieces:[0,1,2].map(i=>({id:`${p.id}-coin-${i}`,source:'TRADE' as const,glyphId:'NONE' as const,isFlipped:false,rotation:0 as const}))})),contracts:[],day:1,matchId:'flip-duel',rngSeed:seed,difficulty:'pro'};}
function initial(seed=43){return createNineGridFlip(context(seed),createSeededRng(seed));}
const face=(id:string,n=5):FlipCard=>({id,edges:[n,n,n,n]});
const occupant=(id:string,ownerId='foe',n=5):FlipCell=>({card:face(id,n),ownerId,placedById:ownerId});
function full(s:NineGridFlipState,rng= createSeededRng(81)){while(s.status==='PLAYING'){const move=chooseFlipMove(buildFlipObservation(s,s.turn),rng);s=placeFlipCard(s,s.turn,move.cardId,move.cell);}return s;}

test('flip deals five bounded cards per side with identical budgets and a deterministic independent seed',()=>{
  for(let seed=0;seed<25;seed++){const ctx=context(seed),before=JSON.stringify(ctx),s=createNineGridFlip(ctx,createSeededRng(seed));
    assert.deepEqual(s,createNineGridFlip(ctx,createSeededRng(seed)));assert.equal(JSON.stringify(ctx),before);assert.equal(new Set(Object.values(s.hands).flat().map(c=>c.id)).size,10);
    for(const hand of Object.values(s.hands)){assert.equal(hand.length,5);assert.equal(hand.reduce((sum,c)=>sum+flipCardTotal(c),0),FLIP_HAND_BUDGET);assert.ok(hand.every(c=>c.edges.length===4&&c.edges.every(n=>Number.isInteger(n)&&n>=1&&n<=9)));}
    assert.equal(validateNineGridFlipRuntime(s),true);
  }
});
test('flip neighbour lookup never wraps rows or treats diagonal cards as adjacent',()=>{
  assert.deepEqual(neighbouringFlipCells(0).map(n=>n.cell),[1,3]);assert.deepEqual(neighbouringFlipCells(2).map(n=>n.cell),[5,1]);assert.deepEqual(neighbouringFlipCells(8).map(n=>n.cell),[5,7]);assert.deepEqual(neighbouringFlipCells(-1),[]);
  const board:(FlipCell|null)[]=Array(9).fill(null);board[3]=occupant('wrap');board[0]=occupant('diagonal');const next=previewFlipPlacement(board,'human',face('new',9),2);assert.equal(next.flippedCells.length,0);assert.equal(next.board[3]!.ownerId,'foe');
});
test('each of the four directions compares the touching opposite edge and requires strictly greater values',()=>{
  for(const direction of neighbouringFlipCells(4)){const board:(FlipCell|null)[]=Array(9).fill(null);const enemy=occupant('enemy', 'foe',1);enemy.card.edges[direction.opposite]=6;board[direction.cell]=enemy;
    const equal=face('equal',1);equal.edges[direction.edge]=6;assert.deepEqual(previewFlipPlacement(board,'human',equal,4).flippedCells,[]);
    const larger=face('larger',1);larger.edges[direction.edge]=7;assert.deepEqual(previewFlipPlacement(board,'human',larger,4).flippedCells,[direction.cell]);
  }
});
test('one placement may capture four direct neighbours but never triggers a capture chain',()=>{
  const board:(FlipCell|null)[]=Array(9).fill(null);for(const n of neighbouringFlipCells(4))board[n.cell]=occupant(`edge-${n.cell}`,'foe',3);board[0]=occupant('corner','foe',1);
  const next=previewFlipPlacement(board,'human',face('new',9),4);assert.equal(next.flippedCells.length,4);assert.equal(next.board[0]!.ownerId,'foe');assert.equal(board[1]!.ownerId,'foe');
});
test('friendly adjacent ownership is preserved without falsely increasing the captured metric',()=>{
  const board:(FlipCell|null)[]=Array(9).fill(null);board[1]=occupant('friendly','human',1);const next=previewFlipPlacement(board,'human',face('new',9),4);assert.deepEqual(next.flippedCells,[]);assert.equal(next.board[1]!.placedById,'human');
});
test('placing requires the acting player to own a legal unused card and choose a genuinely empty grid cell',()=>{
  const s=initial(),human=s.players[0]!.id,npc=s.players[1]!.id,card=s.hands[human]![0]!;
  assert.throws(()=>placeFlipCard(s,npc,s.hands[npc]![0]!.id,0));assert.throws(()=>placeFlipCard(s,human,'forged-card',0));assert.throws(()=>placeFlipCard(s,human,card.id,9));assert.throws(()=>placeFlipCard(s,human,card.id,-1));
  const n=placeFlipCard(s,human,card.id,0);assert.equal(n.hands[human]!.length,4);assert.equal(n.hands[npc]!.length,5);assert.equal(n.turn,npc);assert.throws(()=>placeFlipCard(n,npc,s.hands[npc]![0]!.id,0));assert.equal(validateNineGridFlipRuntime(n),true);
});
test('all difficulty levels complete exactly nine alternating moves with a unique winner and one undisclosed leftover card',()=>{
  for(const difficulty of ['rookie','pro','god'] as const)for(let seed=1;seed<=7;seed++){
    let s=createNineGridFlip({...context(seed),difficulty},createSeededRng(seed));const rng=createSeededRng(seed+400);
    while(s.status==='PLAYING'){const move=chooseFlipMove(buildFlipObservation(s,s.turn),rng);s=placeFlipCard(s,s.turn,move.cardId,move.cell);assert.equal(validateNineGridFlipRuntime(s),true,`${difficulty}/${seed}/${s.history.length}`);}
    const scores=flipScores(s.board,s.players.map(p=>p.id));assert.equal(s.history.length,9);assert.equal(Object.values(scores).reduce((a,b)=>a+b,0),9);assert.notEqual(scores[s.players[0]!.id],scores[s.players[1]!.id]);assert.ok(s.winnerId);assert.equal(s.hands[s.players[1]!.id]!.length,1);assert.equal(s.hands[s.players[0]!.id]!.length,0);assert.throws(()=>placeFlipCard(s,s.turn,s.hands[s.players[1]!.id]![0]!.id,0));
  }
});
test('AI observations and seeded actions are invariant when every unobserved opposing card is replaced',()=>{
  let s=initial();const human=s.players[0]!.id,npc=s.players[1]!.id;s=placeFlipCard(s,human,s.hands[human]![0]!.id,4);
  const altered={...s,hands:{...s.hands,[human]:s.hands[human]!.map(c=>({...c,edges:[9,9,9,9] as [number,number,number,number]}))}};
  const a=buildFlipObservation(s,npc),b=buildFlipObservation(altered,npc);assert.deepEqual(a,b);assert.equal('hands' in a,false);assert.equal('opponentHand' in a,false);
  for(const difficulty of ['rookie','pro','god'] as const)assert.deepEqual(chooseFlipMove({...a,difficulty},createSeededRng(8)),chooseFlipMove({...b,difficulty},createSeededRng(8)));
});
test('rookie picks a legal immediate capture and seeded tie breaking is repeatable',()=>{
  const s=initial(),o=buildFlipObservation(s,s.turn),card=o.ownHand[0]!;o.board[1]={card:{id:'known-enemy',edges:[1,1,1,1]},ownerId:o.opponentId,placedById:o.opponentId};
  const move=chooseFlipMove({...o,difficulty:'rookie'},createSeededRng(3));assert.ok(previewFlipPlacement(o.board,o.actorId,o.ownHand.find(c=>c.id===move.cardId)!,move.cell).flippedCells.length>=1);
  assert.deepEqual(chooseFlipMove({...o,difficulty:'god'},createSeededRng(5)),chooseFlipMove({...o,difficulty:'god'},createSeededRng(5)));assert.ok(card);
});
test('a paid peek reveals the highest total unobserved remaining card and cannot charge twice in the same turn',()=>{
  const s=initial(),human=s.players[0]!.id,npc=s.players[1]!.id,expected=[...s.hands[npc]!].sort((a,b)=>flipCardTotal(b)-flipCardTotal(a)||a.id.localeCompare(b.id))[0]!;
  const n=peekFlip(s,human);assert.equal(n.players[0]!.pieces.length,s.players[0]!.pieces.length-1);assert.deepEqual(n.revealed[human],[expected]);assert.equal(canPeekFlip(n,human),false);assert.throws(()=>peekFlip(n,human));assert.equal(validateNineGridFlipRuntime(n),true);assert.equal(buildFlipObservation(n,human).knownOpponentCards.length,1);assert.equal(buildFlipObservation(n,npc).knownOpponentCards.length,0);
});
test('peek persists into later turns, highlights cease to be secret after play, and the whole match is capped at two payments',()=>{
  let s=initial(),id=s.players[0]!.id;s=peekFlip(s,id);const revealed=s.revealed[id]![0]!;
  s=placeFlipCard(s,id,s.hands[id]![0]!.id,0);s=placeFlipCard(s,s.turn,revealed.id,4);assert.equal(buildFlipObservation(s,id).knownOpponentCards.length,0);assert.equal(s.revealed[id]!.length,1);
  s=peekFlip(s,id);s=placeFlipCard(s,id,s.hands[id]![0]!.id,1);s=placeFlipCard(s,s.turn,s.hands[s.turn]![0]!.id,2);assert.equal(s.peekRounds[id]!.length,2);assert.equal(canPeekFlip(s,id),false);assert.throws(()=>peekFlip(s,id));assert.equal(validateNineGridFlipRuntime(s),true);
});
test('peek never charges on another player turn, insufficient currency, a fully known hand or a finished game',()=>{
  const s=initial(),id=s.players[0]!.id,npc=s.players[1]!.id;
  assert.equal(canPeekFlip(s,npc),false);assert.equal(canPeekFlip({...s,players:s.players.map(p=>({...p,pieces:[]}))},id),false);assert.equal(canPeekFlip({...s,revealed:{[id]:s.hands[npc]!}},id),false);assert.throws(()=>peekFlip({...s,revealed:{[id]:s.hands[npc]!}},id));assert.equal(canPeekFlip(full(s),id),false);
});
test('actual private state and RNG steps round-trip and produce exactly the same remaining duel',()=>{
  const rng=createTrackedRng(67);let s=createNineGridFlip(context(67),rng.next);s=peekFlip(s,s.turn);let move=chooseFlipMove(buildFlipObservation(s,s.turn),rng.next);s=placeFlipCard(s,s.turn,move.cardId,move.cell);
  const saved=JSON.parse(JSON.stringify({s,step:rng.getStep()}));assert.equal(validateNineGridFlipRuntime(saved.s),true);const restored=createTrackedRng(67,saved.step);
  const run=(state:NineGridFlipState,next:()=>number)=>{while(state.status==='PLAYING'){const m=chooseFlipMove(buildFlipObservation(state,state.turn),next);state=placeFlipCard(state,state.turn,m.cardId,m.cell);}return state;};
  assert.deepEqual(run(s,rng.next),run(saved.s,restored.next));
});
test('runtime validation rejects corrupt hidden budgets, forged reveals, ownership, duplicated cards and histories',()=>{
  const s=initial(),id=s.players[0]!.id,npc=s.players[1]!.id;
  const badBudget=structuredClone(s);badBudget.hands[id]![0]!.edges[0]=9;badBudget.hands[id]![1]!.edges[0]=9;assert.equal(validateNineGridFlipRuntime(badBudget),false);
  assert.equal(validateNineGridFlipRuntime({...s,hands:{...s.hands,[npc]:{}}}),false);
  const reveal=peekFlip(s,id);reveal.revealed[id]![0]!.edges[0]=0;assert.equal(validateNineGridFlipRuntime(reveal),false);
  const played=placeFlipCard(s,id,s.hands[id]![0]!.id,0),wrong=structuredClone(played);wrong.board[0]!.ownerId=npc;assert.equal(validateNineGridFlipRuntime(wrong),false);
  assert.equal(validateNineGridFlipRuntime({...played,history:[null]}),false);assert.equal(validateNineGridFlipRuntime({...played,round:9}),false);
  const duplicated=structuredClone(s);duplicated.hands[npc]![0]!.id=duplicated.hands[id]![0]!.id;assert.equal(validateNineGridFlipRuntime(duplicated),false);
});
test('runtime validation accepts every generated stage and rejects invalid terminal declarations',()=>{
  const s=initial();assert.equal(validateNineGridFlipRuntime({...s,status:'FINISHED',winnerId:s.players[0]!.id}),false);assert.equal(validateNineGridFlipRuntime(s,undefined,'other-match'),false);
  const final=full(s);assert.equal(validateNineGridFlipRuntime(final),true);assert.equal(validateNineGridFlipRuntime({...final,winnerId:null}),false);assert.equal(validateNineGridFlipRuntime({...final,status:'PLAYING'}),false);
});
test('final telemetry reports only human observed decisions and does not duplicate the authoritative burn ledger',()=>{
  let s=initial(),id=s.players[0]!.id;s=peekFlip(s,id);s=full(s);const result=getFlipResult(s),moves=s.history.filter(h=>h.actorId===id);
  assert.equal(result.profileDelta!.flipMoves,5);assert.equal(result.profileDelta!.flipCaptured,moves.reduce((sum,h)=>sum+h.flippedCells.length,0));assert.equal(result.profileDelta!.flipCornerMoves,moves.filter(h=>[0,2,6,8].includes(h.cell)).length);assert.equal(result.profileDelta!.flipPeeks,1);assert.equal(result.playerStatsDelta.piecesBurned,1);assert.equal(result.profileDelta!.piecesBurned,undefined);assert.equal(result.winnerIds.length,1);assert.notEqual(result.winnerIds[0],result.loserId);
});
test('standard plugin adapts tier parameters and can simulate a complete seeded NPC duel',()=>{
  const input=context(),npcContext={...input,players:input.players.map(p=>({...p,isHuman:false}))};
  for(const difficulty of ['rookie','pro','god'] as const){const result=nineGridFlipPlugin.simulate!({...npcContext,difficulty},createSeededRng(2));assert.equal(result.winnerIds.length,1);assert.notEqual(result.winnerIds[0],result.loserId);assert.deepEqual(result,nineGridFlipPlugin.simulate!({...npcContext,difficulty},createSeededRng(2)));}
  assert.throws(()=>nineGridFlipPlugin.simulate!(input,createSeededRng(2)));assert.equal(nineGridFlipPlugin.metadata!.maxRounds,9);
});
