import test from 'node:test';
import assert from 'node:assert/strict';
import {startColdroom} from '../src/story/campaign';
import {createConfiguredSeason} from '../src/season/engine';
import {createSeasonConfig} from '../src/v2/types';
import {JUDAS_CANDIDATES} from '../src/narrative/judasRoster';
import {tableAside,priceGauge,tableCampaign} from '../src/narrative/tableAsides';
import {applyPokerAction,createIndianPoker} from '../src/minigames/indianPoker/engine';
import {createAuction,resolveAuctionRound} from '../src/minigames/blindAuction/engine';
import {createSeededRng} from '../src/utils/rng';
import {universallyPublicFrame} from '../src/ai/kernel/bridge';
import {buildRuntimeLedgerFrame} from '../src/v3/adapters';
import {buildRoundRecap} from '../src/v341/recaps';

function seated(id='lin-mo'){
  const s=startColdroom(createConfiguredSeason('table',createSeasonConfig('grand_5d','pro',515)));
  s.day=2;
  s.phase='DEATH_MATCH';
  s.players=['human',id,'xia-zhi'].map((pid,i)=>{
    const player=s.players.find(p=>p.isHuman===(i===0))!;
    return {...player,id:pid,isAlive:true,pieces:Array.from({length:[6,7,8][i]!},(_,i)=>({
      ...player.pieces[0]!,id:pid+'-'+i
    }))};
  });
  s.judas={...s.judas!,judasId:id};
  s.mystery={...s.mystery!,giftedToday:{day:2,ids:[id]},revised:true};
  return s;
}

// Use the same public projections as an in-progress match, including fold privacy.
function hand(id:string,fold:'human'|'rival',raised=false):Parameters<typeof tableAside>[1]{
  const players=seated(id).players.slice(0,2);
  const ctx={matchId:'test',day:2,players,contracts:[]};
  let game=createIndianPoker(ctx,createSeededRng(59));
  if(fold==='rival'||raised)game=applyPokerAction(game,'human',{kind:'CHECK'});
  if(raised)game=applyPokerAction(game,id,{kind:'RAISE',amount:1});
  const state=applyPokerAction(game,fold==='rival'?id:'human',{kind:'FOLD'});
  const raw={matchId:'test',pluginId:'indianPoker',state,rngStep:0,profileDelta:{}};
  const frame=universallyPublicFrame(players.map(p=>buildRuntimeLedgerFrame(raw,players,p.id)));
  const recap=buildRoundRecap(raw,players);
  assert.ok(recap);
  return {seats:players.map(p=>p.id),frame,recap,opening:false,spoken:false,logs:[]};
}
for(const id of JUDAS_CANDIDATES)test('牌桌 · '+id+' 的公开压线弃牌和同日转赠后主动让牌各有一句',()=>{
  const s=seated(id);
  const fold=tableAside(s,hand(id,'rival')),gift=tableAside(s,hand(id,'human'));
  assert.ok(fold?.spoken&&gift?.spoken);
  assert.equal(gift.logs[0]?.actorId,id);
  assert.notEqual(gift.logs[0]?.line,fold.logs[0]?.line);
  assert.doesNotMatch(JSON.stringify(gift.logs),/judas|内鬼|牌面|底牌/);
  const stored=JSON.parse(JSON.stringify(gift));
  assert.equal(tableAside(s,{...hand(id,'rival'),...stored}),undefined);
});

test('赠与不等于喂牌 · 正常输牌、被逼弃牌、多赢家、过日或跨轮均不算',()=>{
  const s=seated(),h=hand('lin-mo','human');
  assert.equal(tableAside(s,{...h,frame:{...h.frame,events:[]}}),undefined);
  assert.equal(tableAside(s,hand('lin-mo','human',true)),undefined);
  const pressured=hand('lin-mo','human',true);
  pressured.frame.events.unshift({actorId:'human',id:'raise',kind:'raise',round:1,value:2});
  assert.equal(tableAside(s,pressured),undefined);
  for(const gameId of ['roulette24','zombieHunt']){
    const exit=hand('lin-mo','rival');
    assert.equal(tableAside(s,{...exit,frame:{...exit.frame,gameId},recap:{...exit.recap!,gameId}}),undefined);
  }
  assert.equal(tableAside(s,{...h,recap:{...h.recap!,round:2}}),undefined);
  assert.equal(tableAside(s,{...h,recap:{...h.recap!,highlights:h.recap!.highlights.map(r=>({...r,winner:true}))}}),undefined);
  s.day=3;
  assert.equal(tableAside(s,h),undefined);
});

test('零标只认有余筹的盲注竞拍，公式竞逐占位与被迫停标不算让牌',()=>{
  const s=seated();
  const {players,relationships,day}=s;
  const lots=createAuction({matchId:'lots',players,relationships,day,allowExpandedPlayers:true,
    socialSignals:[],contracts:[]});
  const result=resolveAuctionRound({...lots,status:'AWAITING_REVEAL',bids:{human:0,'lin-mo':5,'xia-zhi':3}});
  const raw={matchId:'lots',pluginId:'blindAuction',state:result,rngStep:0,profileDelta:{}};
  const frame=universallyPublicFrame(players.map(p=>buildRuntimeLedgerFrame(raw,players,p.id)));
  const recap=buildRoundRecap(raw,players)!;
  const input={seats:players.map(p=>p.id),frame,recap,opening:false,spoken:false,logs:[]};
  assert.equal(tableAside(s,input)?.logs[0]?.line,'哼，一个土豆突然给我抬轿子？');
  const empty=frame.events.map(e=>e.actorId==='human'&&e.kind==='chips'?{...e,value:0}:e);
  assert.equal(tableAside(s,{...input,frame:{...frame,events:empty}}),undefined);
  const events=frame.events.map(e=>e.kind==='bid'?{...e,value:0}:e);
  const formula={...recap,gameId:'formulaRush',highlights:recap.highlights.map(r=>({...r,winner:false}))};
  assert.equal(tableAside(s,{...input,frame:{...frame,gameId:'formulaRush',events},recap:formula}),undefined);
});
test('牌桌 · 未上桌、已出局、旧档空案、未逼近榜首均沉默',()=>{
  const s=seated(),h=hand('lin-mo','rival');
  assert.equal(tableAside(s,{...h,seats:['human','xia-zhi']}),undefined);
  assert.equal(tableAside({...s,judas:{...s.judas!,judasId:null}},h),undefined);
  assert.equal(tableAside({...s,judas:{...s.judas!,judasEliminatedEarly:true}},h),undefined);
  s.players[1]!.pieces.pop();
  assert.equal(tableAside(s,h),undefined);
  s.players[1]!.isAlive=false;
  assert.equal(tableAside(s,hand('lin-mo','human')),undefined);
});
for(const id of ['lin-mo','red-lobster','golden-durian'])test('入座 · '+id+' 仅同日获赠的无辜者炫耀',()=>{
  const s=seated(id),open={...hand(id,'human'),opening:true,recap:null};
  assert.equal(tableAside(s,open),undefined);
  s.judas!.judasId='lu-xiao';
  const boast=tableAside(s,open);
  assert.equal(boast?.logs[0]?.actorId,id);
  assert.equal(boast?.spoken,false);
  assert.equal(tableAside(s,{...open,opening:false}),undefined);
  assert.equal(tableAside(s,{...open,logs:boast!.logs}),undefined);
  s.day++;
  assert.equal(tableAside(s,open),undefined);
});
test('控分标尺只看存活席位，翻面前、非本局和预览不展示',()=>{
  const s=seated();
  assert.equal(priceGauge(tableCampaign(s,s.sessionId,false)),'距头名差 2 枚');
  assert.equal(tableCampaign(s,s.sessionId,true),null);
  assert.equal(tableCampaign(s,'other',false),null);
  s.players[2]!.isAlive=false;
  assert.equal(priceGauge(s),'距头名差 1 枚');
  s.players[1]!.pieces.pop();
  assert.equal(priceGauge(s),'已压线留晚市');
  s.mystery!.revised=false;
  assert.equal(priceGauge(s),undefined);
  assert.equal(priceGauge(null),undefined);
});
