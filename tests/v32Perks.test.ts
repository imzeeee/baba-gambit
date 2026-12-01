import test from 'node:test';
import assert from 'node:assert/strict';
import {createV2SeasonPlayers} from '../src/data/npcs';
import {createRelationshipMatrix} from '../src/ai/relationships';
import {createConfiguredSeason} from '../src/season/engine';
import {createSeasonConfig} from '../src/v2/types';
import {createBackground,backgroundId,type BackgroundId} from '../src/v32/backgrounds';
import {evolveBackgroundPsyche} from '../src/v32/psychePerks';
import {createPsyche,evolvePsyche} from '../src/v3/psychology/engine';
import {createInsightRuntime,readInsightRuntime,performMindAction,insightAllowance,type MindAction,type MindActor} from '../src/v3/psychology/mindReading';
import {isAuditNeighbour,markRuleClause,isLoopholeKnown,emptyBookState} from '../src/v3/intrigue/rulebook';
import {getRulebookDefinition,getLoopholeDefinition} from '../src/v3/intrigue/rulebookData';
import {applyIntelAction,emptyIntelState,grantIntelChips,type IntelContext} from '../src/v3/intrigue/intel';
import {ensureM2,respondNegotiation} from '../src/m2/engine';
import {negotiationAcceptedWeight,evaluateNegotiation} from '../src/m2/negotiation';
import type {NegotiationRecord,TacticalProposal} from '../src/m2/types';
import {createMinorityGame,declareMinorityRound,advanceMinorityRound} from '../src/minigames/minorityGame/engine';
import {applyMinorityControl,readMinorityControl,brokerFreeBluffAvailable,closeMinorityControl} from '../src/minigames/minorityGame/control';
import {evolveMatchRuntime} from '../src/v3/psychology/runtime';
import type {PieceItem,Player} from '../src/types/game';
import type {SeasonState} from '../src/types/season';

const coin=(id:string):PieceItem=>({id,source:'TRADE',glyphId:'NONE',isFlipped:false,rotation:0});
const roster=(id?:BackgroundId):Player[]=>createV2SeasonPlayers(8,()=>.4).map(p=>({...p,psyche:createPsyche(p),...(p.isHuman&&id?{background:createBackground(id)}:{})}));
const actor=(panic=81,risk=.8):MindActor=>{const p=roster()[1]!;return {...p,personality:{...p.personality,risk},psyche:{...p.psyche!,panic}};};
const mind=(kind:'INSIGHT'|'PROBE',round=1):MindAction=>({kind,actorId:actor().id,token:`${kind}-${round}`,round,day:1,gameId:'blackAndWhite',seed:42,betweenRounds:true,probeType:'question_hand'});

for(const difficulty of ['rookie','pro','god'] as const)test(`auditor grants one initial insight at ${difficulty} without changing the baseline`,()=>{
  const base=insightAllowance(difficulty);assert.equal(insightAllowance(difficulty,{id:'forensic_auditor'}),base+1);assert.equal(createInsightRuntime('m',difficulty).insightRemaining,base);
  assert.equal(createInsightRuntime('m',difficulty,{id:'debt_broker'}).insightRemaining,base);
});
test('auditor insight allowance and spent receipts survive JSON restoration without refilling',()=>{
  const bg={id:'forensic_auditor' as const},initial=createInsightRuntime('m','rookie',bg),next=performMindAction(initial,mind('INSIGHT'),actor())!.runtime;
  assert.equal(next.insightRemaining,3);const saved=readInsightRuntime(JSON.parse(JSON.stringify(next)),'m','rookie',bg);assert.equal(saved.insightRemaining,3);
  assert.equal(performMindAction(saved,mind('INSIGHT'),actor()),null);assert.equal(readInsightRuntime(saved,'other','rookie',bg).insightRemaining,4);
});
test('legacy readers without an active build cannot obtain a fourth point from a crafted balance',()=>{
  assert.equal(readInsightRuntime({...createInsightRuntime('m','rookie'),insightRemaining:4},'m','rookie').insightRemaining,3);
  const players=roster('forensic_auditor');players[0]!.background!.active=false;assert.equal(backgroundId(players),undefined);
});
test('audit pulses identify adjacent printed clauses without unlocking the actual loophole',()=>{
  for(const game of ['blindAuction','darkHorseRace','minorityGame','commonsPlunder','silentContact','formulaRush']){
    const book=getRulebookDefinition(game)!,blind=getLoopholeDefinition(game)!,idx=book.clauses.findIndex(c=>c.id===blind.clauseId),adjacent=book.clauses[idx?idx-1:1]!;
    assert.ok(isAuditNeighbour(game,adjacent.id));assert.equal(isAuditNeighbour(game,blind.clauseId),false);
    const marked=markRuleClause(emptyBookState(),game,adjacent.id);assert.equal(marked.hit,false);assert.equal(isLoopholeKnown(marked.state,game),false);
  }
  assert.equal(isAuditNeighbour('blackAndWhite','unknown'),false);
});
test('risk analysis adds a direction only strictly above 80 panic and never exposes a card',()=>{
  const p=actor(95),bg={id:'insolvency_risk' as const,deathMatch:true};Object.defineProperty(p,'hiddenCard',{get(){throw Error('hidden card access');}});
  const high=performMindAction(createInsightRuntime('m'),{...mind('INSIGHT'),background:bg},p)!.runtime.clues[0]!;
  assert.match(high.behavioralHint,/风控核验/);assert.match(high.behavioralHint,/追加风险/);assert.ok(!('panic'in high)&&!('hiddenCard'in high));
  const exact=performMindAction(createInsightRuntime('m'),{...mind('INSIGHT'),background:bg},actor(80))!.runtime.clues[0]!;assert.ok(!exact.behavioralHint.includes('风控核验'));
});
test('risk analysis distinguishes low-risk retreat without revealing an intended move',()=>{
  const target={...actor(95,.1),id:'su-wan'};
  const clue=performMindAction(createInsightRuntime('m'),{...mind('INSIGHT'),actorId:target.id,background:{id:'insolvency_risk'}},target)!.runtime.clues[0]!;
  assert.match(clue.behavioralHint,/缩减敞口/);assert.ok(!Object.keys(clue).some(k=>/vote|hand|dice|intention/i.test(k)));
});
test('risk deathmatch first probe is free, later probes cost exactly one and the receipt survives refresh',()=>{
  const bg={id:'insolvency_risk' as const,deathMatch:true};let runtime=createInsightRuntime('m');
  for(let round=1;round<=3;round++){runtime=performMindAction(runtime,{...mind('PROBE',round),background:bg},actor())!.runtime;runtime=readInsightRuntime(JSON.parse(JSON.stringify(runtime)),'m','pro',bg);assert.equal(runtime.probeRemaining,round===1?2:3-round);}
  assert.equal(runtime.riskProbeUsed,true);assert.equal(performMindAction(runtime,{...mind('PROBE',4),background:bg},actor()),null);
  assert.equal(createInsightRuntime('next').probeRemaining,2);
});
test('risk free probe does not leak into main matches or permit duplicate/busy-window probes',()=>{
  const bg={id:'insolvency_risk' as const,deathMatch:false},first=performMindAction(createInsightRuntime('m'),{...mind('PROBE'),background:bg},actor())!;
  assert.equal(first.runtime.probeRemaining,1);assert.equal(first.runtime.riskProbeUsed,undefined);
  assert.equal(performMindAction(first.runtime,{...mind('PROBE'),background:{...bg,deathMatch:true}},actor()),null);
  assert.equal(performMindAction(createInsightRuntime('m'),{...mind('PROBE'),betweenRounds:false,background:{...bg,deathMatch:true}},actor()),null);
});

function pending(id?:BackgroundId,coins=2,condition:'deposit'|'shorter'='deposit'):SeasonState {
  let state=ensureM2(createConfiguredSeason('perk-negotiation',createSeasonConfig('grand_5d','pro',42)));
  const background=id?createBackground(id):undefined;
  state={...state,mainSchedule:['blindAuction',...state.mainSchedule!.slice(1)],...(background?{background}:{}),players:state.players.map(p=>({...p,psyche:createPsyche(p),pieces:p.isHuman?Array.from({length:coins},(_,i)=>coin(`held-${i}`)):[],...(p.isHuman&&background?{background}:{})}))};
  const proposal:TacticalProposal={id:'promise',matchId:state.mainMatchId,type:'auction_yield',proposerId:'human',targetIds:['lin-mo'],depositPieces:0,roundsCovered:4};
  const record:NegotiationRecord={id:'promise',targetId:'lin-mo',proposal,state:'pending',attempts:0,outcome:{status:'countered',expression:'calm',dialogueLine:'先放保证金。',counterCondition:condition,counterProposal:{...proposal,depositPieces:condition==='deposit'?1:0,roundsCovered:condition==='shorter'?2:4}}};
  return {...state,m2:{...state.m2!,currentRoomId:'dining',locations:{...state.m2!.locations,'lin-mo':'dining'},negotiations:[record],pendingNegotiationId:record.id}};
}
test('broker boosts only the human accepted utility by exactly twelve percent',()=>{
  const state=pending('debt_broker');assert.equal(negotiationAcceptedWeight(50,state,state.players[0]!),56.00000000000001);
  assert.equal(negotiationAcceptedWeight(50,pending(),pending().players[0]!),50);assert.equal(negotiationAcceptedWeight(50,state,state.players[1]!),50);
});
test('broker waives exactly the first one-coin counter without minting or transferring a coin',()=>{
  const before=pending('debt_broker'),next=respondNegotiation(before,'accept');
  assert.equal(next.players[0]!.pieces.length,before.players[0]!.pieces.length);assert.equal(next.players.find(p=>p.id==='lin-mo')!.pieces.length,0);
  assert.equal(next.background!.brokerWaiverUsed,true);assert.equal(next.players[0]!.background!.brokerWaiverUsed,true);assert.equal(next.m2!.negotiations[0]!.proposal.depositPieces,0);
  assert.throws(()=>respondNegotiation(next,'accept'));
});
test('broker first waiver works without coins, while a used waiver requires a real deposit',()=>{
  const free=respondNegotiation(pending('debt_broker',0),'accept');assert.equal(free.players[0]!.pieces.length,0);
  const used=pending('debt_broker');used.background!.brokerWaiverUsed=true;used.players[0]!.background!.brokerWaiverUsed=true;
  const paid=respondNegotiation(used,'accept');assert.equal(paid.players[0]!.pieces.length,1);assert.equal(paid.players.find(p=>p.id==='lin-mo')!.pieces.length,1);
});
test('broker does not waive a voluntary two-coin deposit or another counter condition',()=>{
  const two=pending('debt_broker');two.m2!.negotiations[0]!.outcome.counterProposal!.depositPieces=2;assert.equal(respondNegotiation(two,'accept').players[0]!.pieces.length,0);
  const shorter=respondNegotiation(pending('debt_broker',2,'shorter'),'accept');assert.equal(shorter.background!.brokerWaiverUsed,false);assert.equal(shorter.contracts.find(c=>c.members.includes('lin-mo'))!.tactical!.roundsCovered,2);
});
test('terminating a broker negotiation does not consume the waiver or transfer coins',()=>{
  const next=respondNegotiation(pending('debt_broker'),'walk');assert.equal(next.background!.brokerWaiverUsed,false);assert.equal(next.players[0]!.pieces.length,2);
});
test('risk refusal applies exactly ten directed grudge and cannot be replayed',()=>{
  const input=pending('insolvency_risk'),next=respondNegotiation(input,'walk');assert.equal(next.relationships['lin-mo']!.human!.grudge,input.relationships['lin-mo']!.human!.grudge+10);
  assert.equal(next.players.find(p=>p.id==='lin-mo')!.psyche!.grudge,next.relationships['lin-mo']!.human!.grudge);assert.throws(()=>respondNegotiation(next,'walk'));
  assert.equal(respondNegotiation(pending(),'walk').relationships['lin-mo']!.human!.grudge,0);
});
test('risk betrayal surcharge uses the existing receipt and never doubles on replay',()=>{
  const players=roster('insolvency_risk'),p=players[1]!,event={id:'betrayal-1',kind:'BETRAYED' as const,day:1,round:1,targetId:'human',severity:50},ordinary=evolvePsyche(p.psyche!,p,event),risk=evolveBackgroundPsyche(p.psyche,p,event,players);
  assert.equal(risk.grudge,ordinary.grudge+10);assert.deepEqual(evolveBackgroundPsyche(risk,p,event,players),risk);
  assert.deepEqual(evolveBackgroundPsyche(p.psyche,p,{...event,targetId:'another-npc'},players),evolvePsyche(p.psyche!,p,{...event,targetId:'another-npc'}));
});
test('negotiation evaluation remains fixed-seed and does not mutate a background receipt',()=>{
  const state=pending('debt_broker'),p=state.m2!.negotiations[0]!.proposal,target=state.players.find(p=>p.id==='lin-mo')!;
  assert.deepEqual(evaluateNegotiation(state,p,target,()=>.4),evaluateNegotiation(state,p,target,()=>.4));assert.equal(state.background!.brokerWaiverUsed,false);
});
test('broker blackmail reduces only the added grudge by thirty-five percent and preserves directive strength',()=>{
  const make=(id?:BackgroundId):IntelContext=>{const players=roster(id);return {players,relationships:createRelationshipMatrix(players),intel:grantIntelChips(emptyIntelState(),['lin-mo'],1),day:1,gameId:'blindAuction',matchId:'intel-perk',seed:3};};
  const plain=make(),broker=make('debt_broker'),act={kind:'blackmail' as const,chipId:plain.intel!.chips[0]!.id,command:{kind:'YIELD_AUCTION' as const}},base=applyIntelAction(plain,act)!,improved=applyIntelAction(broker,act)!;
  const old=plain.players.find(p=>p.id==='lin-mo')!.psyche!,normal=base.players.find(p=>p.id==='lin-mo')!.psyche!,reduced=improved.players.find(p=>p.id==='lin-mo')!.psyche!;
  assert.equal(reduced.grudge-old.grudge,(normal.grudge-old.grudge)*.65);assert.equal(reduced.panic,normal.panic);assert.equal(reduced.trust,normal.trust);assert.deepEqual(reduced.intelDirectives,normal.intelDirectives);
  assert.equal(applyIntelAction({...broker,...improved},act),null);
});
function minority(id?:BackgroundId){const players=roster(id);return declareMinorityRound(createMinorityGame({players,relationships:createRelationshipMatrix(players),contracts:[],socialSignals:[],matchId:'free-bluff',day:1,allowExpandedPlayers:true}),'A',()=>.4);}
test('broker first public bluff is free and a second costs one action',()=>{
  const first=applyMinorityControl(minority('debt_broker'),{kind:'BLUFF',crowdedSide:'A',token:'free'},()=>.4);assert.equal(first.control!.remaining,2);assert.equal(first.control!.events.at(-1)!.free,true);
  const second=applyMinorityControl(first,{kind:'BLUFF',crowdedSide:'B',token:'paid'},()=>.4);assert.equal(second.control!.remaining,1);assert.equal(second.control!.events.at(-1)!.free,undefined);
});
test('broker free bluff survives checkpoint normalization and cannot be replayed after refresh',()=>{
  const first=applyMinorityControl(minority('debt_broker'),{kind:'BLUFF',crowdedSide:'A',token:'free'},()=>.4),restored={...first,control:readMinorityControl(JSON.parse(JSON.stringify(first.control)),1,first.players.map(p=>p.id))};
  assert.equal(restored.control.remaining,2);assert.equal(brokerFreeBluffAvailable(restored),false);assert.throws(()=>applyMinorityControl(restored,{kind:'BLUFF',crowdedSide:'A',token:'free'},()=>.4));
  assert.equal(applyMinorityControl(restored,{kind:'BLUFF',crowdedSide:'A',token:'after-reload'},()=>.4).control!.remaining,1);
});
test('broker can use the unspent first free bluff at zero AP and gets one new receipt next round',()=>{
  const base=minority('debt_broker');base.control={...base.control!,remaining:0,actionIds:['a','b']};const free=applyMinorityControl(base,{kind:'BLUFF',crowdedSide:'A',token:'free-zero'},()=>.4);assert.equal(free.control!.remaining,0);
  assert.throws(()=>applyMinorityControl(free,{kind:'BLUFF',crowdedSide:'A',token:'spent'},()=>.4));
  const next=advanceMinorityRound({...free,phase:'ROUND_RESULT'});assert.ok(brokerFreeBluffAvailable(next));
});
test('unactivated builds, practice defaults and other backgrounds keep the original bluff cost',()=>{
  for(const id of [undefined,'forensic_auditor','insolvency_risk'] as const)assert.equal(applyMinorityControl(minority(id),{kind:'BLUFF',crowdedSide:'A',token:'paid'},()=>.4).control!.remaining,1);
  const inactive=minority('debt_broker');inactive.players.find(p=>p.isHuman)!.background!.active=false;assert.equal(applyMinorityControl(inactive,{kind:'BLUFF',crowdedSide:'A',token:'inactive'},()=>.4).control!.remaining,1);
});
test('risk explicitly terminating a pending hedge adds ten grudge exactly once',()=>{
  let game=minority('insolvency_risk');const target=game.players.find(p=>!p.isHuman)!;
  game={...game,players:game.players.map(p=>p.id===target.id?{...p,personality:{...p.personality,loyalty:.5}}:p),relationships:{...game.relationships,[target.id]:{...game.relationships[target.id],human:{...game.relationships[target.id]!.human!,trust:0}}}};
  const pending=applyMinorityControl(game,{kind:'HEDGE',targetId:target.id,humanSide:'A',token:'offer'},()=>.9);assert.equal(pending.control!.hedges[0]!.status,'COUNTER');
  const declined=applyMinorityControl(pending,{kind:'COUNTER',accept:false,token:'decline'},()=>.9);assert.equal(declined.relationships[target.id]!.human!.grudge,10);
  assert.equal(declined.control!.events.at(-1)!.declinedByPlayer,true);assert.throws(()=>applyMinorityControl(declined,{kind:'COUNTER',accept:false,token:'again'},()=>.9));
});
test('risk closing the preparation window also refuses a pending hedge without a repeat surcharge',()=>{
  let game=minority('insolvency_risk');const target=game.players.find(p=>!p.isHuman)!;
  game={...game,players:game.players.map(p=>p.id===target.id?{...p,personality:{...p.personality,loyalty:.5}}:p)};
  const pending=applyMinorityControl(game,{kind:'HEDGE',targetId:target.id,humanSide:'A',token:'offer'},()=>.9),closed=closeMinorityControl(pending),again=closeMinorityControl(closed);
  assert.equal(closed.relationships[target.id]!.human!.grudge,10);assert.equal(again.relationships[target.id]!.human!.grudge,10);assert.equal(again.control!.events.length,closed.control!.events.length);
});
test('risk refusal surcharge survives the shared psychology checkpoint and refresh',()=>{
  let game=minority('insolvency_risk');const target=game.players.find(p=>!p.isHuman)!;
  game={...game,players:game.players.map(p=>p.id===target.id?{...p,personality:{...p.personality,loyalty:.5}}:p)};
  const pending=applyMinorityControl(game,{kind:'HEDGE',targetId:target.id,humanSide:'A',token:'offer'},()=>.9),base={pluginId:'minorityGame',matchId:game.matchId,state:pending,rngStep:0,profileDelta:{}};
  const ctx={players:game.players,gameId:'minorityGame',matchId:game.matchId,day:1,seed:3},before=evolveMatchRuntime(base,ctx),closed=closeMinorityControl(pending),runtime=evolveMatchRuntime({...base,state:closed},ctx,before),restored=evolveMatchRuntime(runtime,ctx,runtime);
  const p=(runtime.state as typeof game).players.find(p=>p.id===target.id)!;assert.equal(p.psyche!.grudge,10);assert.deepEqual(restored.ui?.psycheActors,runtime.ui?.psycheActors);
});
