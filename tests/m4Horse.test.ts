import assert from 'node:assert/strict';
import test from 'node:test';
import {createConfiguredSeason} from '../src/season/engine';
import {createSeasonConfig} from '../src/v2/types';
import {createSeededRng} from '../src/utils/rng';
import {createTrackedRng} from '../src/v2/random';
import type {MainMatchInitContext} from '../src/v2/pluginTypes';
import type {SecretContract} from '../src/types/social';
import {createDarkHorse,buildHorseObservation,chooseHorseOrder,prepareHorseOrders,lockHorseOrder,resolveHorseRound,advanceHorseRound,burnHorseIntel,canBurnHorseIntel,horsePeekCandidates,horseClearingPrices,horseFinalValues,isHorseOrderLegal,setHorseShareMode,getDarkHorseResult,validateDarkHorseRuntime,type DarkHorseState,type HorseOrder} from '../src/minigames/darkHorseRace/engine';

function context(n=6):MainMatchInitContext {
  const s=createConfiguredSeason('horse',createSeasonConfig('grand_5d','pro',2));
  return {players:s.players.slice(0,n).map(p=>({...p,pieces:[{id:`piece-${p.id}`,glyphId:'NONE',rotation:0,isFlipped:false,source:'TRADE'}]})),relationships:s.relationships,contracts:[],socialSignals:[],day:1,matchId:'horse-main',rngSeed:42,difficulty:'pro',m2Enabled:true};
}
const hold:HorseOrder={trade:'HOLD',trackIndex:0,quantity:0,pushTrack:0,push:0};
function sealed(s:DarkHorseState,orders:Record<string,HorseOrder>):DarkHorseState{return {...s,status:'AWAITING_REVEAL',orders};}
function allHold(s:DarkHorseState):DarkHorseState{return sealed(s,Object.fromEntries(s.players.map(p=>[p.id,{...hold}])));}
function pact(type:'horse_pool'|'horse_intel',planned:string[]=[]):SecretContract{return {id:`horse-pact-${type}`,members:['human','lin-mo'],dayCreated:1,scope:'NO_ATTACK',isBroken:false,plannedBetrayerIds:planned,tactical:{proposalId:'horse-proposal',type,roundsCovered:4,trackIndex:0}};}

test('horse seeded setup pre-generates twenty events and grants exactly one private initial event at sizes 3–8',()=>{
  for(let n=3;n<=8;n++){const ctx=context(n),a=createDarkHorse(ctx,createSeededRng(4)),b=createDarkHorse(ctx,createSeededRng(4));assert.deepEqual(a,b);assert.equal(a.events.length,20);assert.equal(a.events.filter(e=>e.round===1).length,4);assert.ok(a.players.every(p=>a.intel[p.id]!.length===1));assert.equal(validateDarkHorseRuntime(JSON.parse(JSON.stringify(a)),ctx.players,ctx.matchId),true);}
});
test('horse market clears all participants at the same net-demand price with a floor and bounded movement',()=>{
  assert.deepEqual(horseClearingPrices([5,5,5,5],[{...hold,trade:'BUY',quantity:3},{...hold,trade:'BUY',quantity:3}]),[8,5,5,5]);
  assert.deepEqual(horseClearingPrices([2,5,5,5],[{...hold,trade:'SELL',quantity:3}]),[2,5,5,5]);
  assert.equal(horseClearingPrices([5,5,5,5],[{...hold,trade:'BUY',quantity:3},{...hold,trade:'SELL',quantity:3}])[0],5);
});
test('horse locks exactly one trade each round and rejects wash trading, naked sales and unfunded buys',()=>{
  const initial=prepareHorseOrders(createDarkHorse(context(3),createSeededRng(4)),createSeededRng(2));
  assert.throws(()=>lockHorseOrder(initial,'human',{...hold,trade:'SELL',quantity:1}));assert.throws(()=>lockHorseOrder(initial,'human',{...hold,trade:'BUY',quantity:3,push:3.5}));
  const s=lockHorseOrder(initial,'human',{...hold,trade:'BUY',quantity:2});assert.throws(()=>lockHorseOrder(s,'human',{...hold,trade:'SELL',quantity:2}));assert.throws(()=>prepareHorseOrders(s,createSeededRng(3)));
  assert.equal(isHorseOrderLegal({...initial,cash:{...initial.cash,human:5}},'human',{...hold,trade:'BUY',quantity:1}),false);
});
test('horse sells only pre-existing inventory, pays one fee and safely permits liquidation at zero cash',()=>{
  let s=createDarkHorse(context(3),createSeededRng(2));s={...s,cash:{...s.cash,human:0},shares:{...s.shares,human:[2,0,0,0]}};
  const order={...hold,trade:'SELL' as const,quantity:2};assert.equal(isHorseOrderLegal(s,'human',order),true);
  const next=resolveHorseRound(sealed(s,{...Object.fromEntries(s.players.map(p=>[p.id,{...hold}])),human:order}));assert.equal(next.cash.human,5);assert.equal(next.shares.human![0],0);assert.equal(next.prices[0],3);
});
test('horse final track payouts are deterministic on equal distances and produce a complete 3–8 player ranking',()=>{
  assert.deepEqual(horseFinalValues([10,10,10,10]),[14,9,5,2]);
  for(let n=3;n<=8;n++){const rng=createSeededRng(70);let s=createDarkHorse(context(n),rng);while(s.status!=='FINISHED'){s=prepareHorseOrders(s,rng);s=lockHorseOrder(s,'human',hold);s=resolveHorseRound(s);if(s.status==='ROUND_RESULT')s=advanceHorseRound(s);}
    const result=getDarkHorseResult(s);assert.equal(result.rankingIds.length,n);assert.equal(new Set(result.rankingIds).size,n);assert.equal(result.winnerIds.length,1);assert.equal(validateDarkHorseRuntime(s),true);}
});
test('horse AI observation is invariant under every unknown event, other private intel and opponents sealed orders',()=>{
  const s=createDarkHorse(context(),createSeededRng(6)),id='lin-mo',known=new Set(s.intel[id]!.map(e=>e.id));const altered={...s,events:s.events.map(e=>known.has(e.id)?e:{...e,delta:e.delta===4?-2:4}),intel:{...s.intel,human:s.events.map(e=>({...e,sourceId:'BURN'}))},orders:{human:{...hold,trade:'BUY' as const,quantity:3}}};
  for(const difficulty of ['rookie','pro','god'] as const){const a={...buildHorseObservation(s,id),difficulty},b={...buildHorseObservation(altered,id),difficulty};assert.deepEqual(a,b);assert.deepEqual(chooseHorseOrder(a,createSeededRng(22)),chooseHorseOrder(b,createSeededRng(22)));assert.equal('events' in a,false);}
});
test('horse every AI tier emits legal orders for all participant counts and tracks changing cash/inventory',()=>{
  for(const difficulty of ['rookie','pro','god'] as const)for(let n=3;n<=8;n++){let s=createDarkHorse({...context(n),difficulty},createSeededRng(n));const rng=createSeededRng(65);for(let r=1;r<=5;r++){s=prepareHorseOrders(s,rng);for(const [id,order]of Object.entries(s.orders))assert.equal(isHorseOrderLegal(s,id,order),true,`${difficulty} ${r} ${id}`);s=resolveHorseRound(lockHorseOrder(s,'human',hold));if(r<5)s=advanceHorseRound(s);}}
});
test('horse purchased intel spends one actual piece, protects duplicate rounds and cannot buy public or known events',()=>{
  let s=createDarkHorse(context(3),createSeededRng(1));const id=horsePeekCandidates(s,'human')[0]!.id;s=burnHorseIntel(s,'human',id);assert.equal(s.players[0]!.pieces.length,0);assert.equal(s.intel.human!.at(-1)!.delta,s.events.find(e=>e.id===id)!.delta);assert.equal(canBurnHorseIntel(s,'human'),false);assert.throws(()=>burnHorseIntel(s,'human',horsePeekCandidates(s,'human')[0]!.id));assert.equal(validateDarkHorseRuntime(JSON.parse(JSON.stringify(s))),true);
  const next=advanceHorseRound(resolveHorseRound(allHold(s)));assert.ok(horsePeekCandidates(next,'human').every(e=>e.round>=2));
});
test('horse honest exchange gives the partner real local information while lies are exposed only at event reveal',()=>{
  const ctx={...context(3),contracts:[pact('horse_intel',['lin-mo'])]};let s=createDarkHorse(ctx,createSeededRng(3));s=prepareHorseOrders(s,createSeededRng(1));
  const claim=s.claims.find(c=>c.sourceId==='lin-mo'&&c.recipientId==='human')!;assert.ok(s.intel.human!.some(i=>i.id===claim.id&&i.sourceId==='lin-mo'));assert.notEqual(claim.delta,s.events.find(e=>e.id===claim.id)!.delta);assert.equal(s.breaches.length,0);
  for(let round=1;round<=claim.round;round++){s=resolveHorseRound(allHold(s));if(round<claim.round)s=advanceHorseRound(s);}
  assert.ok(s.breaches.some(b=>b.betrayerId==='lin-mo'&&b.round===claim.round));
});
test('horse pool keeping and deliberate dumps report facts once; final-round exits do not violate an expired promise',()=>{
  let s=createDarkHorse({...context(3),contracts:[pact('horse_pool')]},createSeededRng(2));
  const coordinated={...hold,push:1};s=resolveHorseRound(sealed(s,Object.fromEntries(s.players.map(p=>[p.id,{...coordinated}]))));assert.equal(s.keptPacts.length,1);
  s=advanceHorseRound(s);s={...s,shares:{...s.shares,human:[1,0,0,0]}};s=resolveHorseRound(sealed(s,Object.fromEntries(s.players.map(p=>[p.id,p.id==='human'?{...coordinated,trade:'SELL',quantity:1}:{...coordinated}]))));assert.equal(s.breaches[0]!.betrayerId,'human');
  s={...createDarkHorse({...context(3),contracts:[pact('horse_pool')]},createSeededRng(2)),round:5};assert.equal(resolveHorseRound(allHold(s)).breaches.length,0);
});
test('horse information choice and RNG cursor survive round checkpoint without rerolling sealed decisions',()=>{
  const rng=createTrackedRng(22);let s=createDarkHorse({...context(3),contracts:[pact('horse_intel')]},rng.next);s=setHorseShareMode(s,'human','LIE');s=prepareHorseOrders(s,rng.next);
  const loaded=JSON.parse(JSON.stringify({s,step:rng.getStep()}));const a=advanceHorseRound(resolveHorseRound(lockHorseOrder(s,'human',hold))),b=advanceHorseRound(resolveHorseRound(lockHorseOrder(loaded.s,'human',hold)));
  assert.deepEqual(prepareHorseOrders(a,rng.next),prepareHorseOrders(b,createTrackedRng(22,loaded.step).next));
});
test('horse runtime rejects corrupted events, invalid inventory and malformed snapshots without accepting a reroll',()=>{
  const s=createDarkHorse(context(3),createSeededRng(1));assert.equal(validateDarkHorseRuntime({...s,events:[]}),false);assert.equal(validateDarkHorseRuntime({...s,shares:{...s.shares,human:[-1,0,0,0]}}),false);assert.equal(validateDarkHorseRuntime({...s,players:[null,null,null]}),false);
});
test('horse runtime rejects null or unassociated claim/breach/pact entries while retaining genuine fake information',()=>{
  const s=prepareHorseOrders(createDarkHorse({...context(3),contracts:[pact('horse_intel',['lin-mo'])]},createSeededRng(3)),createSeededRng(1));
  assert.ok(s.claims.some(c=>s.events.some(e=>e.id===c.id&&e.delta!==c.delta)));
  assert.equal(validateDarkHorseRuntime(JSON.parse(JSON.stringify(s))),true,'A deliberately false claimed delta remains a valid private message.');
  for(const key of ['claims','breaches','keptPacts'] as const)assert.equal(validateDarkHorseRuntime({...s,[key]:[null]}),false,key);
  assert.equal(validateDarkHorseRuntime({...s,claims:[{...s.claims[0]!,contractId:'missing-contract'}]}),false);
  assert.equal(validateDarkHorseRuntime({...s,claims:[{...s.claims[0]!,recipientId:'missing-player'}]}),false);
  assert.equal(validateDarkHorseRuntime({...s,breaches:[{contractId:s.contracts[0]!.id,betrayerId:'missing-player',round:1}]}),false);
  assert.equal(validateDarkHorseRuntime({...s,keptPacts:[{contractId:'missing-contract',round:1}]}),false);
});
test('horse runtime requires a complete unique five-round by four-track event grid and matching intel references',()=>{
  const s=createDarkHorse(context(3),createSeededRng(1)),events=structuredClone(s.events);
  events[1]={...events[1]!,round:events[0]!.round,trackIndex:events[0]!.trackIndex};
  assert.equal(new Set(events.map(e=>e.id)).size,20);assert.equal(validateDarkHorseRuntime({...s,events}),false);
  assert.equal(validateDarkHorseRuntime({...s,intel:{...s.intel,human:[{...s.intel.human![0]!,id:'unknown-event'}]}}),false);
  const mismatched={...s.intel.human![0]!,trackIndex:(s.intel.human![0]!.trackIndex+1)%4};
  assert.equal(validateDarkHorseRuntime({...s,intel:{...s.intel,human:[mismatched]}}),false);
});
