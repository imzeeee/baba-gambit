import test from 'node:test';
import assert from 'node:assert/strict';
import {createConfiguredSeason} from '../src/season/engine';
import {createSeasonConfig} from '../src/v2/types';
import {createBackground} from '../src/v32/backgrounds';
import {ensureM2,canWaiveNegotiationDeposit,respondNegotiation} from '../src/m2/engine';
import {createPsyche,getBehaviorPolicy} from '../src/v3/psychology/engine';
import {createInsightRuntime,performMindAction,type MindActor} from '../src/v3/psychology/mindReading';
import type {NegotiationRecord,TacticalProposal} from '../src/m2/types';
import {enableM5Plugins} from '../src/m5/register';

enableM5Plugins();

test('deposit affordability offers the first waiver at zero coins and requires funds once it is spent',()=>{
  let season=ensureM2(createConfiguredSeason('waiver-ui',createSeasonConfig('grand_5d','pro',32)));
  const background=createBackground('debt_broker'),target=season.players.find(p=>!p.isHuman)!;
  const proposal:TacticalProposal={id:'deposit-ui',matchId:season.mainMatchId,type:'auction_yield',proposerId:'human',targetIds:[target.id],depositPieces:0,roundsCovered:2};
  const record:NegotiationRecord={id:proposal.id,targetId:target.id,proposal,state:'pending',attempts:0,outcome:{status:'countered',expression:'calm',dialogueLine:'先放一枚保证金。',counterCondition:'deposit',counterProposal:{...proposal,depositPieces:1}}};
  season={...season,mainSchedule:['blindAuction',...season.mainSchedule!.slice(1)],background,players:season.players.map(p=>p.isHuman?{...p,pieces:[],background}:p),m2:{...season.m2!,currentRoomId:'dining',locations:{...season.m2!.locations,[target.id]:'dining'},negotiations:[record],pendingNegotiationId:record.id}};
  assert.ok(canWaiveNegotiationDeposit(season,record));
  const signed=respondNegotiation(season,'accept');assert.equal(signed.background!.brokerWaiverUsed,true);assert.equal(signed.players.find(p=>p.isHuman)!.pieces.length,0);
  const used={...season,players:season.players.map(p=>p.isHuman?{...p,background:{...background,brokerWaiverUsed:true}}:p)};
  assert.equal(canWaiveNegotiationDeposit(used,record),false);
  assert.throws(()=>respondNegotiation(used,'accept'),/匹斯|保证金/);
});

for(const entry of [
  {id:'xia-zhi',risk:.55,logic:.5,panic:95,mode:'ALL_IN',hint:'追加风险'},
  {id:'lin-mo',risk:.1,logic:.5,panic:95,mode:'ALL_IN',hint:'追加风险'},
  {id:'su-wan',risk:.1,logic:.5,panic:95,mode:'FOLLOW',hint:'缩减敞口'},
  {id:'xia-zhi',risk:0,logic:1,panic:81,mode:'NONE',hint:'尚未定型'},
] as const)test(`risk insight follows actual ${entry.id} policy at risk ${entry.risk} rather than inventing a move`,()=>{
  const personality={logic:entry.logic,risk:entry.risk,loyalty:.5,vengeance:.5};
  const actor:MindActor={id:entry.id,name:'观察对象',avatarSeed:'fair',personality};
  actor.psyche={...createPsyche(actor),panic:entry.panic};
  for(const key of ['hiddenCard','dice','secretVote'])Object.defineProperty(actor,key,{get(){throw Error(`private ${key} access`);}});
  assert.equal(getBehaviorPolicy(actor,{round:1,gameId:'indianPoker'}).collapse,entry.mode);
  const result=performMindAction(createInsightRuntime('risk-policy'),{kind:'INSIGHT',actorId:actor.id,token:'observe',round:1,day:1,gameId:'indianPoker',seed:32,betweenRounds:true,background:{id:'insolvency_risk',deathMatch:true}},actor)!;
  assert.match(result.runtime.clues[0]!.behavioralHint,new RegExp(entry.hint));
  assert.equal(result.runtime.insightRemaining,1);
});
