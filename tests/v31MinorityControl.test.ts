import test from 'node:test';
import assert from 'node:assert/strict';
import {createSeasonPlayers} from '../src/data/npcs';
import {createRelationshipMatrix} from '../src/ai/relationships';
import {createSeededRng} from '../src/utils/rng';
import {createPsyche} from '../src/v3/psychology/engine';
import {advanceMinorityRound,buildMinorityObservation,createMinorityGame,declareMinorityRound,lockMinorityVote,lockMinorityVotes,resolveMinorityRound,type MinorityState,type VoteSide} from '../src/minigames/minorityGame/engine';
import {scoreMinorityVotes} from '../src/minigames/minorityGame/ai';
import {applyMinorityControl,canPayMinorityBribe,closeMinorityControl,createMinorityControl,getMinorityControlHedges,getMinorityControlSettlementFacts,getMinorityControlView,minorityControl,previewMinorityBribe,readMinorityControl,settleMinorityControl} from '../src/minigames/minorityGame/control';
import type {PieceItem} from '../src/types/game';
function fixture(count=5):MinorityState {
  const players=createSeasonPlayers().slice(0,count).map(p=>({...p,pieces:p.isHuman?[0,1,2].map(n=>({id:`coin-${n}`,source:'TRADE',glyphId:'NONE',rotation:0,isFlipped:false} as PieceItem)):[],psyche:createPsyche(p)}));
  return declareMinorityRound(createMinorityGame({players,relationships:createRelationshipMatrix(players),contracts:[],socialSignals:[],day:2,matchId:'minority-control',difficulty:'pro'}),'A',createSeededRng(12));
}
function relation(state:MinorityState,trust:number,grudge=0,loyalty=.9){const next=structuredClone(state),p=next.players[1]!;p.personality.loyalty=loyalty;next.relationships[p.id]!.human={...next.relationships[p.id]!.human!,trust,grudge};p.psyche={...p.psyche!,grudge};return next;}
const hedge=(s:MinorityState,rng=()=>.99)=>applyMinorityControl(s,{kind:'HEDGE',targetId:s.players[1]!.id,humanSide:'A',token:'hedge'},rng);
function manual(s:MinorityState,ballots:VoteSide[]){let next=s;for(const [i,id] of s.activeIds.entries())next=lockMinorityVote(next,id,ballots[i]!);return next;}

test('legacy and malformed optional control safely receive two fresh preparation actions',()=>{
  const initial=fixture(),legacy={...initial};delete legacy.control;
  assert.deepEqual(minorityControl(legacy),createMinorityControl(1));
  assert.deepEqual(readMinorityControl({version:99,remaining:-100,locks:{human:'Q'}},2),createMinorityControl(2));
});
test('two preparation actions are exact and cannot be replayed or spent a third time',()=>{
  const initial=fixture(),one=applyMinorityControl(initial,{kind:'BLUFF',crowdedSide:'A',token:'first'},()=>.8),two=applyMinorityControl(one,{kind:'BLUFF',crowdedSide:'B',token:'second'},()=>.8);
  assert.equal(minorityControl(two).remaining,0);assert.equal(minorityControl(initial).remaining,2);
  assert.throws(()=>applyMinorityControl(one,{kind:'BLUFF',crowdedSide:'A',token:'first'}));assert.throws(()=>applyMinorityControl(two,{kind:'BLUFF',crowdedSide:'A',token:'third'}));
});
test('skipping preparation locks only the preparation window and permits the ordinary ballot',()=>{
  const s=closeMinorityControl(fixture());assert.equal(s.phase,'VOTE');assert.equal(minorityControl(s).closed,true);
  assert.throws(()=>applyMinorityControl(s,{kind:'BLUFF',crowdedSide:'A',token:'late'}));assert.equal(lockMinorityVotes(s,'A',createSeededRng(3)).phase,'REVEAL');
});
test('accepted bribe transfers the original coin and guarantees the purchased side',()=>{
  const initial=fixture(),id=initial.players[1]!.id;assert.equal(previewMinorityBribe(initial,id,'B').accepted,true);
  const s=applyMinorityControl(initial,{kind:'BRIBE',targetId:id,side:'B',token:'buy'});
  assert.equal(s.players[0]!.pieces.length,2);assert.equal(s.players[1]!.pieces.at(-1)!.id,'coin-0');assert.equal(initial.players[0]!.pieces.length,3);
  assert.equal(lockMinorityVote(s,id,'A').votes[id],'B');assert.equal(lockMinorityVotes(s,'A',()=>0).votes[id],'B');assert.equal(minorityControl(s).remaining,1);
});
test('host payment authorization rejects stale rounds, foreign actors and duplicate purchases',()=>{
  const initial=fixture(),id=initial.players[1]!.id,reason=`MINORITY_BRIBE:1:${id}`;
  assert.equal(canPayMinorityBribe(initial,'human',reason),true);assert.equal(canPayMinorityBribe(initial,id,reason),false);assert.equal(canPayMinorityBribe(initial,'human',`MINORITY_BRIBE:2:${id}`),false);
  const s=applyMinorityControl(initial,{kind:'BRIBE',targetId:id,side:'A',token:'buy'});assert.equal(canPayMinorityBribe(s,'human',reason),false);assert.throws(()=>applyMinorityControl(s,{kind:'BRIBE',targetId:id,side:'B',token:'buy-again'}));
});
test('a hostile refusal costs an action but refunds every coin and creates no vote lock',()=>{
  const initial=relation(fixture(),-80,100),id=initial.players[1]!.id,preview=previewMinorityBribe(initial,id,'A');assert.equal(preview.accepted,false);assert.equal(preview.cost,0);
  const s=applyMinorityControl(initial,{kind:'BRIBE',targetId:id,side:'A',token:'refusal'});assert.deepEqual(s.players,initial.players);assert.deepEqual(minorityControl(s).locks,{});assert.equal(minorityControl(s).remaining,1);assert.equal(canPayMinorityBribe(initial,'human',`MINORITY_BRIBE:1:${id}`),false);
});
test('poverty, greed and panic can overcome an expensive rival while grudge can block them',()=>{
  const poor=fixture(),id=poor.players[1]!.id,rich=structuredClone(poor);rich.players[1]!.pieces=poor.players[0]!.pieces.map(p=>({...p,id:`rich-${p.id}`}));rich.players[1]!.psyche={...rich.players[1]!.psyche!,greed:0,panic:0};
  assert.equal(previewMinorityBribe(rich,id,'A').accepted,false);rich.players[1]!.psyche={...rich.players[1]!.psyche!,greed:100,panic:100};assert.equal(previewMinorityBribe(rich,id,'A').accepted,true);
});
test('zero balance, sealed votes, forbidden spending and invalid opponents never charge',()=>{
  const initial=fixture(),id=initial.players[1]!.id,noMoney=structuredClone(initial);noMoney.players[0]!.pieces=[];
  assert.throws(()=>previewMinorityBribe(noMoney,id,'A'));assert.throws(()=>previewMinorityBribe(lockMinorityVote(initial,'human','A'),id,'A'));assert.throws(()=>previewMinorityBribe({...initial,modifier:{disablePieceBurn:true} as never},id,'A'));assert.throws(()=>previewMinorityBribe(initial,'human','A'));
});
test('a paid lock survives ordinary contradictory alliance recommendations',()=>{
  const initial=fixture(),id=initial.players[1]!.id;
  initial.m2Enabled=true;initial.contracts=[{id:'sync',members:['human',id],dayCreated:2,scope:'COOP_VOTE',isBroken:false,plannedBetrayerIds:[],tactical:{type:'vote_sync',assignedSide:'A',roundsCovered:1} as never}];
  const s=applyMinorityControl(initial,{kind:'BRIBE',targetId:id,side:'B',token:'buy'});assert.equal(lockMinorityVotes(s,'A',()=>.5).votes[id],'B');
});
test('high-trust hedge is accepted, splits actual votes and records only a kept real promise',()=>{
  const initial=relation(fixture(),70),s=hedge(initial),id=initial.players[1]!.id;
  assert.equal(minorityControl(s).hedges[0]!.status,'ACCEPTED');assert.equal(lockMinorityVotes(s,'A',()=>.5).votes[id],'B');
  const resolved=resolveMinorityRound(manual(s,['A','B','A','A','A']));assert.deepEqual(getMinorityControlHedges(resolved),[['human',id]]);assert.equal(getMinorityControlSettlementFacts(resolved)[0]!.kept,true);assert.equal(resolved.relationships[id]!.human!.trust,76);
  assert.equal(resolved.players.flatMap(p=>p.pieces).length,3,'sharing cannot mint a reward');
});
test('neutral cautious hedge asks a real public-pledge countercondition',()=>{
  const initial=relation(fixture(),0,0,.2),s=hedge(initial);assert.equal(minorityControl(s).hedges[0]!.status,'COUNTER');
  const yes=applyMinorityControl({...s,declarations:{...s.declarations,human:'B'}},{kind:'COUNTER',accept:true,token:'yes'});assert.equal(yes.declarations.human,'A');assert.equal(minorityControl(yes).hedges[0]!.status,'ACCEPTED');assert.equal(minorityControl(yes).remaining,1);
  const no=applyMinorityControl(s,{kind:'COUNTER',accept:false,token:'no'});assert.equal(minorityControl(no).hedges[0]!.status,'TERMINATED');
});
test('a counterproposal can be answered after spending the second action without charging again',()=>{
  const initial=relation(fixture(),0,0,.2),one=applyMinorityControl(initial,{kind:'BLUFF',crowdedSide:'A',token:'bluff'},()=>.99),pending=hedge(one);
  assert.equal(minorityControl(pending).remaining,0);const yes=applyMinorityControl(pending,{kind:'COUNTER',accept:true,token:'yes'});assert.equal(minorityControl(yes).hedges[0]!.status,'ACCEPTED');assert.equal(minorityControl(yes).remaining,0);assert.throws(()=>applyMinorityControl(yes,{kind:'COUNTER',accept:true,token:'yes'}));
});
test('hostile or betrayed memory can reject an apparently useful hedge',()=>{
  const initial=relation(fixture(),-50,80);assert.equal(minorityControl(hedge(initial)).hedges[0]!.status,'REFUSED');
  const memory=relation(fixture(),0,0,.2);memory.players[1]!.psyche!.memoryTags=[{id:'old',kind:'betrayed_by_player',day:1,round:1,gameId:'commonsPlunder',gameName:'公地掠夺',severity:100,targetId:'human'}];assert.equal(minorityControl(hedge(memory)).hedges[0]!.status,'REFUSED');
});
test('a secretly broken hedge is revealed only after ballots and updates hostility exactly once',()=>{
  const initial=relation(fixture(),50,10,.2),s=hedge(initial,()=>0),id=initial.players[1]!.id;
  assert.equal(minorityControl(s).hedges[0]!.plannedBetrayal,true);assert.equal('plannedBetrayal' in getMinorityControlView(s).hedges[0]!,false);
  const resolved=resolveMinorityRound(manual(s,['A','A','B','B','B']));assert.deepEqual(getMinorityControlHedges(resolved),[]);assert.equal(getMinorityControlSettlementFacts(resolved)[0]!.betrayerId,id);assert.equal(resolved.relationships.human![id]!.grudge,35);assert.deepEqual(resolved.breaches,[],'new preparation promises never forge old parent contract ids');assert.deepEqual(settleMinorityControl(resolved),resolved);
});
test('player breaking a hedge also faces directed retaliation rather than blaming the partner',()=>{
  const s=hedge(relation(fixture(),70)),id=s.players[1]!.id,resolved=resolveMinorityRound(manual(s,['B','B','A','A','A']));assert.equal(getMinorityControlSettlementFacts(resolved)[0]!.betrayerId,'human');assert.equal(resolved.relationships[id]!.human!.grudge,35);
});
test('legacy loophole and new preparation cannot create contradictory double locks',()=>{
  const initial=fixture(),id=initial.players[1]!.id,old={...initial,loopholes:{version:1,uses:[{gameId:'minorityGame',round:1,humanId:'human',targetId:id,side:'A'}]}} as MinorityState;
  assert.throws(()=>previewMinorityBribe(old,id,'B'));assert.throws(()=>hedge(old));
  assert.throws(()=>previewMinorityBribe(hedge(relation(initial,70)),id,'A'));
});
test('public bluff adds actual utility to a nervous rival without revealing their final vote',()=>{
  const initial=fixture(),p=initial.players[1]!;p.personality.logic=.2;p.psyche={...p.psyche!,panic:95};
  const baseline=scoreMinorityVotes(buildMinorityObservation(initial,p.id)).candidates,s=applyMinorityControl(initial,{kind:'BLUFF',crowdedSide:'A',token:'pressure'},()=>0),biased=scoreMinorityVotes(buildMinorityObservation(s,p.id)).candidates;
  assert.ok(biased.find(v=>v.action==='B')!.utility>baseline.find(v=>v.action==='B')!.utility);assert.equal(getMinorityControlView(s).seats.find(v=>v.id===p.id)!.declaration,'SWAYING');assert.deepEqual(s.votes,{});
});
test('high-reasoning god rivals can read a bluff and exploit the falsely crowded side',()=>{
  const initial=fixture(),p=initial.players[1]!;initial.difficulty='god';p.personality.logic=1;
  const s=applyMinorityControl(initial,{kind:'BLUFF',crowdedSide:'A',token:'read'},()=>0);assert.equal(minorityControl(s).biases[p.id]!.side,'A');assert.equal(getMinorityControlView(s).seats.find(v=>v.id===p.id)!.declaration,'SILENT');
});
test('bluff and hedge outcomes reproduce from a fixed seed, with no wall clock or hidden votes',()=>{
  const initial=relation(fixture(),70);const run=()=>applyMinorityControl(hedge(initial,createSeededRng(73)),{kind:'BLUFF',crowdedSide:'A',token:'pressure'},createSeededRng(94));assert.deepEqual(run(),run());
});
test('a new round restores two actions but retains prior agreement receipts',()=>{
  const initial=fixture(4),tied=resolveMinorityRound(manual(hedge(relation(initial,70)),['A','B','A','B'])),next=advanceMinorityRound(tied);assert.equal(minorityControl(next).remaining,2);assert.deepEqual(minorityControl(next).locks,{});assert.equal(minorityControl(next).closed,false);assert.equal(minorityControl(next).hedges.length,1);
});
test('control state round-trips with ordinary JSON and excludes no actual gameplay state',()=>{
  const initial=fixture(),s=applyMinorityControl(initial,{kind:'BRIBE',targetId:initial.players[1]!.id,side:'B',token:'buy'}),saved=JSON.parse(JSON.stringify(s));assert.deepEqual(minorityControl(saved),minorityControl(s));assert.equal(lockMinorityVotes(saved,'A',()=>.5).votes[initial.players[1]!.id],'B');
});
test('public control projection never reads ballots, plans, intent biases or numerical psychology',()=>{
  const s=hedge(relation(fixture(),70));Object.defineProperty(s,'votes',{get:()=>{throw Error('ballots leaked');}});Object.defineProperty(s.control!,'biases',{get:()=>{throw Error('intent bias leaked');}});Object.defineProperty(s.control!.hedges[0]!,'plannedBetrayal',{get:()=>{throw Error('plan leaked');}});for(const p of s.players)Object.defineProperty(p,'psyche',{get:()=>{throw Error('psyche leaked');}});
  const view=getMinorityControlView(s);assert.equal(view.hedges.length,1);assert.ok(!JSON.stringify(view).includes('plannedBetrayal'));
});
test('other observers cannot receive the player secret bought locks or hedge agreements',()=>{
  const initial=fixture(),id=initial.players[1]!.id,s=applyMinorityControl(initial,{kind:'BRIBE',targetId:id,side:'B',token:'buy'}),view=getMinorityControlView(s,id);assert.ok(view.seats.every(seat=>!('boughtSide' in seat)));assert.deepEqual(view.events,[]);assert.deepEqual(view.hedges,[]);
});
test('damaged optional public preparation data cannot crash a restored board',()=>{
  const initial=fixture(),state={...initial,control:{version:1,round:1,remaining:NaN,hedges:[null,false,{}],events:[null,'bad'],indications:{},locks:{}}} as unknown as MinorityState;
  assert.doesNotThrow(()=>getMinorityControlView(state));assert.equal(getMinorityControlView(state).remaining,2);assert.deepEqual(getMinorityControlView(state).hedges,[]);
});
test('ordinary manual ballots retain strict-minority and tie outcomes with no preparation used',()=>{
  const initial=fixture(),resolved=resolveMinorityRound(manual(initial,['A','A','B','B','B']));assert.deepEqual(resolved.activeIds,initial.activeIds);assert.equal(resolved.scores.human,initial.odds.A);assert.equal(resolved.scores['su-wan'],-1);assert.equal(resolveMinorityRound(manual(fixture(4),['A','A','B','B'])).history[0]!.outcome,'TIE');
});
