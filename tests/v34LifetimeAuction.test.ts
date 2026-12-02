import test from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {createV2SeasonPlayers} from '../src/data/npcs';
import {createRelationshipMatrix} from '../src/ai/relationships';
import {createSeededRng} from '../src/utils/rng';
import {createTrackedRng} from '../src/v2/random';
import type {MainMatchInitContext} from '../src/v2/pluginTypes';
import {createLifetimeAuction,lifetimeHeldBid,lifetimeRiskBand,formatLifetime,safeLifetimeDraft,pendingLifetimeBid,lockLifetimeBid,submitLifetimePlayerBid,prepareLifetimeBids,resolveLifetimeRound,advanceLifetimeRound,canPeekLifetime,burnLifetimePeek,buildLifetimeObservation,chooseLifetimeBid,buildLifetimePublicView,buildLifetimeLedgerFrame,planLifetimeTrap,getLifetimeResult,validateLifetimeRuntime,type LifetimeState} from '../src/minigames/lifetimeAuction/engine';
import {LifetimeSnapshot} from '../src/minigames/lifetimeAuction/View';
import {LIFETIME_META} from '../src/minigames/lifetimeAuction/data';
import {quickLookCopyLength} from '../src/v31/quicklookData';

function context(n=4,difficulty:'rookie'|'pro'|'god'='pro',seed=37):MainMatchInitContext {
  const players=createV2SeasonPlayers(8,createSeededRng(seed)).slice(0,n).map(p=>({...p,pieces:Array.from({length:3},(_,i)=>({id:`piece-${p.id}-${i}`,source:'TRADE' as const,glyphId:'NONE' as const,isFlipped:false,rotation:0 as const}))}));
  return {players,relationships:createRelationshipMatrix(players),contracts:[],socialSignals:[],day:1,matchId:`lifetime-${n}-${seed}`,difficulty,rngSeed:seed,m2Enabled:true};
}
function sealed(s:LifetimeState,bids:number[]):LifetimeState {for(let i=0;i<s.players.length;i++)s=lockLifetimeBid(s,s.players[i]!.id,bids[i]!);return s;}
function round(s:LifetimeState,bids:number[]):LifetimeState{return resolveLifetimeRound(sealed(s,bids));}
function full(n=4,difficulty:'rookie'|'pro'|'god'='pro',seed=37){let s=createLifetimeAuction(context(n,difficulty,seed));const rng=createSeededRng(seed);while(s.status!=='FINISHED'){s=resolveLifetimeRound(submitLifetimePlayerBid(s,'human',Math.min(s.balances.human!,s.round*7),rng));if(s.status==='ROUND_RESULT')s=advanceLifetimeRound(s);}return s;}

test('lifetime initializes exactly600 private seconds and zero temporary chips for4–8 players',()=>{
  for(let n=4;n<=8;n++){const c=context(n),before=JSON.stringify(c),s=createLifetimeAuction(c);assert.equal(s.round,1);assert.equal(s.actionPoints,0);assert.equal(s.status,'BIDDING');assert.deepEqual(Object.values(s.balances),Array(n).fill(600));assert.ok(s.players.every(p=>p.tempChips===0));assert.equal(validateLifetimeRuntime(s),true);assert.equal(JSON.stringify(c),before);}
  for(const n of [2,3,9])assert.throws(()=>createLifetimeAuction({...context(),players:Array.from({length:n},(_,i)=>({...context().players[i%4]!,id:`x-${i}`}))}));
});
test('all submitted seconds are irreversibly paid, including losing and zero bids',()=>{
  const s=round(createLifetimeAuction(context()),[101,99,0,5]);assert.deepEqual(s.history,[{round:1,winnerId:'human',points:1}]);assert.deepEqual(Object.values(s.balances),[499,501,600,595]);assert.equal(validateLifetimeRuntime(s),true);assert.equal(advanceLifetimeRound(s).balances.human,499);
});
test('highest positive ties and all-zero auctions are void with no replay or point award',()=>{
  for(const bids of [[80,80,30,0],[0,0,0,0]]){const s=round(createLifetimeAuction(context()),bids);assert.deepEqual(s.history,[{round:1,winnerId:null,points:0}]);assert.deepEqual(Object.values(s.scores),[0,0,0,0]);assert.equal(s.status,'ROUND_RESULT');assert.equal(advanceLifetimeRound(s).round,2);assert.equal(validateLifetimeRuntime(s),true);}
});
test('600 seconds may be spent once; empty participants can only submit0 afterward',()=>{
  let s=round(createLifetimeAuction(context()),[600,10,20,30]);s=advanceLifetimeRound(s);assert.equal(s.balances.human,0);assert.throws(()=>lockLifetimeBid(s,'human',1));s=round(s,[0,10,20,30]);assert.equal(s.balances.human,0);assert.equal(validateLifetimeRuntime(s),true);
});
test('invalid, repeated or over-budget bids do not mutate state or consume the hidden decision stream',()=>{
  const s=createLifetimeAuction(context()),before=JSON.stringify(s);let calls=0;for(const bid of [-1,601,1.1,NaN,Infinity])assert.throws(()=>submitLifetimePlayerBid(s,'human',bid,()=>{calls++;return .5;}));assert.equal(calls,0);assert.equal(JSON.stringify(s),before);const next=lockLifetimeBid(s,'human',7);assert.throws(()=>submitLifetimePlayerBid(next,'human',1,()=>{calls++;return .5;}));assert.equal(calls,0);
});
test('hold uses monotonic 200ms ticks, clamps and settles identically to direct fill',()=>{
  assert.equal(lifetimeHeldBid(0,1000,600),5);assert.equal(lifetimeHeldBid(10,200,600),11);assert.equal(lifetimeHeldBid(10,199,600),10);assert.equal(lifetimeHeldBid(590,5000,600),600);assert.equal(lifetimeHeldBid(0,10_000,0),0);
  const a=submitLifetimePlayerBid(createLifetimeAuction(context()),'human',lifetimeHeldBid(5,2600,600),createSeededRng(7)),b=submitLifetimePlayerBid(createLifetimeAuction(context()),'human',18,createSeededRng(7));assert.deepEqual(a,b);
  for(const elapsed of [-1,NaN,Infinity])assert.throws(()=>lifetimeHeldBid(0,elapsed,600));for(const value of [NaN,Infinity,-1,1.2,601])assert.equal(safeLifetimeDraft(value),0);assert.equal(safeLifetimeDraft(20),20);assert.equal(safeLifetimeDraft(20,10),0);
});
test('public view, DOM and ledger never read unpurchased opponent times, sealed quotes or participation',()=>{
  const s=createLifetimeAuction(context()),npc=s.players[1]!.id;s.balances.human=481;
  s.balances=new Proxy(s.balances,{get(t,key:string){if(key!=='human')throw Error('private opponent clock');return t[key]!;}});s.bids=new Proxy({human:12},{get(t,key:string){if(key!=='human')throw Error('private bid');return t[key as 'human'];}});
  Object.defineProperty(s,'privateRounds',{get(){throw Error('private histories');}});
  const v=buildLifetimePublicView(s);assert.equal(v.ownSeconds,481);assert.equal(v.actors.find(p=>p.id===npc)!.seconds,null);assert.equal(v.ownBid,12);assert.ok(v.actors.filter(p=>p.id!=='human').every(p=>p.seconds===null));assert.deepEqual(v.history,[]);assert.equal('balances'in v,false);assert.equal('bids'in v,false);
  assert.doesNotThrow(()=>buildLifetimeLedgerFrame(s));const markup=renderToStaticMarkup(createElement(LifetimeSnapshot,{state:s}));assert.ok(markup.includes('??:??'));assert.ok(!markup.includes('privateRounds'));
});
test('AI sees only own time, winner history and own contract intention across all three tiers',()=>{
  for(const difficulty of ['rookie','pro','god'] as const){const s=createLifetimeAuction(context(4,difficulty)),id=s.players[1]!.id;s.balances=new Proxy(s.balances,{get(t,key:string){if(key!==id)throw Error('opponent seconds');return t[key]!;}});Object.defineProperty(s,'bids',{get(){throw Error('sealed bids');}});Object.defineProperty(s,'privateRounds',{get(){throw Error('private history');}});
    const o=buildLifetimeObservation(s,id);assert.equal(o.ownSeconds,600);assert.equal('balances'in o,false);assert.equal('bids'in o,false);assert.equal(chooseLifetimeBid(o,()=>.4)>=0,true);}
});
test('one paid target receipt is visible only to its owner and becomes visibly stale after later spending',()=>{
  let s=createLifetimeAuction(context());const target=s.players[1]!.id;s=burnLifetimePeek(s,'human',target);assert.equal(s.players[0]!.pieces.length,2);assert.equal(buildLifetimePublicView(s).actors.find(p=>p.id===target)!.seconds,600);assert.equal(buildLifetimePublicView(s,target).peek,null);assert.equal(canPeekLifetime(s,'human',s.players[2]!.id),false);assert.throws(()=>burnLifetimePeek(s,'human',target));
  s=round(s,[1,2,3,4]);assert.equal(buildLifetimePublicView(s).peek!.stale,true);s=advanceLifetimeRound(s);assert.equal(buildLifetimePublicView(s).peek!.seconds,600);assert.equal(buildLifetimePublicView(s).peek!.stale,true);assert.equal(canPeekLifetime(s,'human',target),true);assert.equal(validateLifetimeRuntime(s),true);
});
test('peek rejects no-burn, wrong target, empty funds and post-lock phases without fees',()=>{
  const s=createLifetimeAuction(context()),target=s.players[1]!.id;for(const bad of [{...s,modifier:{id:'no-burn',name:'裸装',description:'',appliesTo:'both' as const,disablePieceBurn:true}},{...s,players:s.players.map(p=>({...p,pieces:[]}))},lockLifetimeBid(s,'human',1)]){assert.equal(canPeekLifetime(bad,'human',target),false);assert.throws(()=>burnLifetimePeek(bad,'human',target));}assert.throws(()=>burnLifetimePeek(s,'human','human'));assert.throws(()=>burnLifetimePeek(s,'human','unknown'));assert.equal(s.players[0]!.pieces.length,3);
});
test('zero-second public bluff affects legal NPC bids but earns a discovery only through a real cheap win',()=>{
  const s=createLifetimeAuction(context()),target=s.players[1]!.id,plain=chooseLifetimeBid(buildLifetimeObservation(s,target),()=>.5),trap=planLifetimeTrap(s,'human'),fooled=chooseLifetimeBid(buildLifetimeObservation(trap,target),()=>.5);assert.ok(fooled<plain);assert.throws(()=>planLifetimeTrap(trap,'human'));assert.throws(()=>planLifetimeTrap(lockLifetimeBid(s,'human',0),'human'));
  const win=round(trap,[9,3,2,1]);assert.equal(win.loopholes!.uses[0]!.benefit,true);const lost=round(trap,[0,3,2,1]);assert.equal(lost.loopholes!.uses[0]!.benefit,false);
});
test('god opponents can recognize a zero declaration using public information only',()=>{
  const s=planLifetimeTrap(createLifetimeAuction(context(4,'god')),'human'),id=s.players[1]!.id,o=buildLifetimeObservation(s,id);assert.ok(chooseLifetimeBid(o,()=>0)>chooseLifetimeBid(o,()=>.99));
});
test('ten-round ties compare actual private remaining seconds before stable codename',()=>{
  let s=createLifetimeAuction(context());for(let n=1;n<=10;n++){s=round(s,[3,2,3,0]);if(n<10)s=advanceLifetimeRound(s);}const result=getLifetimeResult(s);assert.deepEqual(Object.values(s.scores),[0,0,0,0]);assert.equal(result.rankingIds[0],s.players[3]!.id);assert.equal(result.rankingIds[1],s.players[1]!.id);assert.equal(validateLifetimeRuntime(s),true);assert.ok(result.summaryLog.every(line=>!line.includes('秒')));
});
test('last-double awards2 only on round10 while all other winner records remain1',()=>{
  let s=createLifetimeAuction({...context(),modifier:{id:'last-double',name:'末轮双倍',description:'',appliesTo:'main',doubleFinalRound:true}});for(let n=1;n<=10;n++){s=round(s,[1,0,0,0]);if(n<10)s=advanceLifetimeRound(s);}assert.deepEqual(s.history.map(h=>h.points),[1,1,1,1,1,1,1,1,1,2]);assert.equal(s.scores.human,11);assert.equal(validateLifetimeRuntime(s),true);
});
test('three AI tiers keep nondegenerate legal pacing and deterministic RNG decisions',()=>{
  for(const difficulty of ['rookie','pro','god'] as const){const s=createLifetimeAuction(context(4,difficulty)),id=s.players[1]!.id,o=buildLifetimeObservation(s,id),bids=Array.from({length:24},(_,i)=>chooseLifetimeBid(o,createSeededRng(i)));assert.ok(bids.every(b=>Number.isInteger(b)&&b>=0&&b<=600));assert.ok(bids.some(b=>b>0&&b<600));assert.ok(new Set(bids).size>1);assert.equal(chooseLifetimeBid(o,createSeededRng(3)),chooseLifetimeBid(o,createSeededRng(3)));}
});
test('every legal4–8 player size completes ten rounds in every tier with reproducible results',()=>{
  for(const n of [4,5,6,7,8])for(const difficulty of ['rookie','pro','god'] as const){const s=full(n,difficulty);assert.equal(s.history.length,10);assert.equal(validateLifetimeRuntime(s),true);assert.equal(getLifetimeResult(s).rankingIds.length,n);assert.deepEqual(full(n,difficulty),s);}
});
test('a partially sealed checkpoint resumes with the same random cursor, bids and resource settlement',()=>{
  let s=createLifetimeAuction(context()),rng=createTrackedRng(417);s=prepareLifetimeBids(s,rng.next);const step=rng.getStep(),saved=JSON.parse(JSON.stringify(s));assert.equal(validateLifetimeRuntime(saved),true);const a=resolveLifetimeRound(lockLifetimeBid(s,'human',27)),b=resolveLifetimeRound(lockLifetimeBid(saved,'human',27));assert.deepEqual(a,b);assert.equal(createTrackedRng(417,step).getStep(),step);assert.deepEqual(full(),full());
});
test('corrupt authoritative clocks, scores, rounds and hidden bids are rejected rather than repaired',()=>{
  const initial=createLifetimeAuction(context()),settled=round(initial,[1,2,3,4]);for(const mutate of [(s:LifetimeState)=>s.balances.human=601,(s:LifetimeState)=>s.scores.human=-1,(s:LifetimeState)=>s.round=11,(s:LifetimeState)=>s.bids.human=900]){const bad=structuredClone(initial);mutate(bad);assert.equal(validateLifetimeRuntime(bad),false);}const forged=structuredClone(settled);forged.history[0]!.winnerId='human';assert.equal(validateLifetimeRuntime(forged),false);const changed=structuredClone(settled);changed.bids.human=99;assert.equal(validateLifetimeRuntime(changed),false);
});
test('rule quicklook is60–80 characters and makes positive tie/no-refund/blackbox boundaries explicit',()=>{
  const length=quickLookCopyLength(LIFETIME_META.quickLook!);assert.ok(length>=60&&length<=80,String(length));const rules=LIFETIME_META.rules!.join('\n');assert.match(rules,/600/);assert.match(rules,/最高并列.*流拍/);assert.match(rules,/不.*公开|只.*公布/);assert.equal(formatLifetime(600),'10:00');assert.equal(formatLifetime(61),'01:01');assert.equal(lifetimeRiskBand(301),'充裕');assert.equal(lifetimeRiskBand(300),'过半');assert.equal(lifetimeRiskBand(100),'告急');
});

test('targeted pressure applies only while the named public leader is ahead',()=>{
  let s=createLifetimeAuction(context());const ally=s.players[1]!.id,target=s.players[2]!.id;
  s.contracts=[{id:'pressure',members:['human',ally],dayCreated:1,scope:'NO_ATTACK',isBroken:false,plannedBetrayerIds:[],tactical:{proposalId:'pressure',type:'time_pressure',targetId:target,roundsCovered:10}}];
  const quiet=round(s,[0,0,0,0]);assert.equal(quiet.breaches.length,0);assert.equal(quiet.keptPacts.length,0);
  const lead=advanceLifetimeRound(round(s,[0,0,20,0]));const noPact={...lead,contracts:[]};assert.ok(chooseLifetimeBid(buildLifetimeObservation(lead,ally),()=>.4)>chooseLifetimeBid(buildLifetimeObservation(noPact,ally),()=>.4));
  const broken=round(lead,[0,0,0,0]);assert.ok(broken.breaches.some(b=>b.betrayerId===ally));assert.ok(broken.breaches.some(b=>b.betrayerId==='human'));assert.equal(broken.history.at(-1)!.winnerId,null);
});

test('pending hold receipts are round-bound and explicit null survives merged UI checkpoints',()=>{
 const oldUi={pendingTimeBid:7,pendingTimeRound:1};assert.equal(pendingLifetimeBid(oldUi,1,600),7);assert.equal(pendingLifetimeBid(oldUi,2,600),null);
 const merged={...oldUi,pendingTimeBid:null,pendingTimeRound:null};assert.equal(pendingLifetimeBid(merged,1,600),null);assert.equal(pendingLifetimeBid(merged,2,600),null);
 for(const ui of [{pendingTimeBid:8},{pendingTimeBid:NaN,pendingTimeRound:1},{pendingTimeBid:Infinity,pendingTimeRound:1},{pendingTimeBid:12,pendingTimeRound:1}])assert.equal(pendingLifetimeBid(ui,1,10),null);
});

test('a participant never learns a partner planned-betrayal flag through their AI contract projection',()=>{
 const s=createLifetimeAuction(context()),npc=s.players[1]!.id;s.contracts=[{id:'private-plans',members:['human',npc],scope:'NO_ATTACK',dayCreated:1,isBroken:false,plannedBetrayerIds:['human',npc],tactical:{proposalId:'yield',type:'time_yield',roundsCovered:3}}];
 assert.deepEqual(buildLifetimeObservation(s,npc).contracts[0]!.plannedBetrayerIds,[npc]);assert.deepEqual(buildLifetimeObservation(s,'human').contracts[0]!.plannedBetrayerIds,['human']);
});


test('later-day snapshots preserve historical pacts involving eliminated contestants without activating them',()=>{
  const ctx=context(8),retired=ctx.players.at(-1)!.id;
  const contract={id:'earlier-day',members:['human',retired] as [string,string],dayCreated:1,scope:'NO_ATTACK' as const,isBroken:false,plannedBetrayerIds:[],tactical:{proposalId:'earlier-day',type:'time_yield' as const,roundsCovered:10}};
  const s=createLifetimeAuction({...ctx,day:2,players:ctx.players.slice(0,-1),contracts:[contract]});
  assert.equal(validateLifetimeRuntime(s,s.players,s.matchId),true);
  assert.equal(validateLifetimeRuntime(JSON.parse(JSON.stringify(s)),s.players,s.matchId),true);
  assert.deepEqual(buildLifetimeObservation(s,'human').contracts,[]);
  assert.equal(validateLifetimeRuntime({...s,contracts:[{...contract,dayCreated:2}]}),false);
  assert.equal(validateLifetimeRuntime({...s,contracts:[{...contract,members:['human','unknown-person']}]}),false);
});
