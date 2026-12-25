import assert from 'node:assert/strict';
import test from 'node:test';
import {answerBeat, closeBeat, drawBeat, openBeat} from '../src/narrative/coldroomBeats';
import {clues, syncMystery} from '../src/narrative/coldroomMystery';
import {completeSeasonDuel, createConfiguredSeason, nextDay} from '../src/season/engine';
import {startColdroom} from '../src/story/campaign';
import type {SeasonState} from '../src/types/season';
import {createSeededRng, randomIndex, type RandomSource} from '../src/utils/rng';
import {createSeasonConfig} from '../src/v2/types';

const storms = ['E06','E07','E08','E09','E10'];
const witnesses = ['E01','E11','E12','E15'];
const needsForeman = ['E07','E08','E14','E16','N2-B','N4-B'];

function settle(s:SeasonState, expected:string, rng:RandomSource, coverage:Set<string>):SeasonState {
  const card = drawBeat(s);
  assert.ok(card, '漏发 '+expected);
  const {id, actors, choices} = card;
  assert.ok(id.startsWith(expected), '应发 '+expected+'，实际 '+id);
  assert.equal(s.beats!.pending,id);
  assert.ok(!s.beats!.history.some(h=>h.id===id), '重发 '+id);
  const alive = s.players.filter(p=>p.isAlive);
  const live = new Set(alive.map(p=>p.id));
  const judas = s.judas!.judasId;
  for(const actor of actors) assert.ok(live.has(actor),id+' 出现已淘汰者 '+actor);
  if(needsForeman.includes(id)) assert.ok(judas && live.has(judas),id+' 需要领班在场');
  if(id==='N2-B'||id==='N4-B') assert.deepEqual(actors,[judas]);
  if(id==='E13') assert.ok(new Set(actors).size>=2);
  if(id==='N4-A'){
    const first = alive.sort((a,b)=>b.pieces.length-a.pieces.length||a.codename.localeCompare(b.codename))[0]!;
    assert.ok(!first.isHuman && first.id!==judas);
    assert.deepEqual(actors,[first.id]);
  }
  if(id.startsWith('N')) assert.ok(choices.length>=2 && choices.length<=3);
  // E11 可以拒绝交证。保底必须提供实际能拿到证词的选项，不能替玩家选。
  if(witnesses.includes(id)) assert.ok(choices.some(c=>!c.disabled && c.effect?.alibis?.length));
  const options:SeasonState[] = [];
  for(const [i,choice] of choices.entries()){
    const next = answerBeat(s,id,i);
    if(choice.disabled){
      assert.ok(next===s);
      continue;
    }
    assert.equal(next.beats!.history.length,s.beats!.history.length+1,id+' 无法选 '+i);
    const row = next.beats!.history.at(-1)!;
    assert.deepEqual([row.id,row.day,row.choice],[id,s.day,i]);
    assert.equal(next.actionPoints,s.actionPoints);
    assert.equal(next.rngStep,s.rngStep);
    assert.deepEqual(row.alibis,choice.effect?.alibis??[]);
    for(const witness of row.alibis) assert.ok(witness!==judas && alive.some(p=>!p.isHuman&&p.id===witness));
    for(const player of s.players){
      let pcs = player.pieces.length;
      for(const transfer of choice.effect?.pcs??[]){
        if(transfer.from===player.id) pcs-=transfer.amount;
        if(transfer.to===player.id) pcs+=transfer.amount;
      }
      assert.equal(next.players.find(p=>p.id===player.id)!.pieces.length,pcs);
    }
    options.push(next);
  }
  assert.ok(options.length>0,id+' 无可用选项');
  const chosen = options[randomIndex(options.length,rng)]!;
  assert.ok(answerBeat(chosen,id,0)===chosen);
  const closed = closeBeat(chosen,id);
  assert.equal(closed.beats!.pending,undefined);
  assert.equal(drawBeat(closed),undefined);
  coverage.add(id);
  return closed;
}

function simulate(seed:number, days:3|5, lossDay:number, wallet:number, coverage:Set<string>){
  const rng = createSeededRng('seats:'+seed);
  const config = createSeasonConfig(days===3?'compact_3d':'grand_5d','pro',seed);
  let s = startColdroom(createConfiguredSeason('m3-test',config));
  const judas = s.judas!.judasId;
  assert.ok(judas);
  s = syncMystery(undefined,{...s,
    mystery:{...s.mystery!,seen:seed%2?clues.map(c=>c.id):[]},
    players:s.players.map(p=>{
      // 空袋、全员同分、主角独占头名、内鬼独占头名、随机分布。
      const count = [0,1,p.isHuman?15:1,p.id===judas?15:1,randomIndex(9,rng)][wallet]!;
      return {...p,pieces:Array.from({length:count},(_,i)=>({
        id:p.id+'-'+i,source:'TRADE' as const,glyphId:'NONE' as const,isFlipped:false,rotation:0 as const
      }))};
    }),
  });
  const nights = days===3 ? ['N1-','N3-','N4-'] : ['N1-','N2-','N3-','N4-'];
  assert.equal(drawBeat(s),undefined,'首晨留白');
  for(let day=1;day<=days;day++){
    assert.equal(s.day,day);
    if(day>1) s=settle(s,'E',rng,coverage);
    const seats = s.players.filter(p=>p.isAlive);
    const targets = seats.filter(p=>!p.isHuman&&p.id!==judas);
    const loser = day===lossDay ? judas : targets[randomIndex(targets.length,rng)]!.id;
    const winners = seats.filter(p=>p.id!==loser);
    const winner = winners[randomIndex(winners.length,rng)]!.id;
    const duel:SeasonState = {...s,phase:'DEATH_MATCH',duelId:day,eliminationPair:[winner,loser]};
    const result = completeSeasonDuel(duel,{
      winnerIds:[winner],loserId:loser,pieceRewards:{},summaryLog:[],
      playerStatsDelta:{bluffsAttempted:0,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:0},
    },day);
    s=openBeat(duel,syncMystery(duel,result));
    assert.equal(s.phase,'NIGHT_SHIFT');
    assert.equal(!!s.judas!.judasEliminatedEarly,lossDay>0&&day>=lossDay);
    const knock = nights[day-1];
    if(knock) s=settle(s,knock,rng,coverage);
    else assert.equal(s.beats!.pending,undefined);
    if(day<days) s=openBeat(s,syncMystery(s,nextDay(s)));
  }
  const dawns = s.beats!.history.filter(h=>h.id.startsWith('E')).map(h=>h.id);
  assert.equal(new Set(dawns).size,days-1);
  assert.ok(dawns.some(id=>storms.includes(id)),'缺少筹码风暴 '+dawns);
  assert.ok(dawns.some(id=>witnesses.includes(id)),'缺少不在场证明 '+dawns);
  assert.equal(s.beats!.history.length,days-1+nights.length);
}

test('M3 · 1,000 种子 × 双赛制，逐夜真实淘汰、三日内领班早退、双保底与所有抉择',()=>{
  const rng = createSeededRng('m3-reserve');
  const coverage = new Set<string>();
  const seeds = new Set<number>();
  while(seeds.size<1000) seeds.add(randomIndex(0x100000000,rng));
  let i=0;
  for(const seed of seeds){
    for(const days of [3,5] as const){
      try {simulate(seed,days,i%4,i%5,coverage);}
      catch(error){throw new Error('seed='+seed+' days='+days+' lossDay='+i%4+' wallet='+i%5+' '+String(error),{cause:error});}
    }
    i++;
  }
  for(let n=1;n<=20;n++) assert.ok(coverage.has('E'+String(n).padStart(2,'0')),'未命中 E'+n);
  for(const n of [1,2,3,4])for(const suffix of ['A','B']){
    const id='N'+n+'-'+suffix;
    assert.ok(coverage.has(id),'未命中 '+id);
  }
  assert.ok(coverage.has('N4-C'),'领班已出局且主角头名时无兜底');
});
