import assert from 'node:assert/strict';
import test from 'node:test';
import {createV2SeasonPlayers} from '../src/data/npcs';
import {createRelationshipMatrix} from '../src/ai/relationships';
import {createSeededRng} from '../src/utils/rng';
import type {PluginRuntimeSnapshot,MainMatchInitContext} from '../src/v2/pluginTypes';
import {createAuction,declareAuctionInterest,prepareAuctionBids,lockAuctionBid,resolveAuctionRound} from '../src/minigames/blindAuction/engine';
import {createMinorityGame,declareMinorityRound,lockMinorityVotes,resolveMinorityRound} from '../src/minigames/minorityGame/engine';
import {createNewMain,prepareNewMain,lockNewMain,resolveNewMain,commonsPayoffs,goldenPayoffs} from '../src/m3/mainEngine';
import {createDarkHorse,prepareHorseOrders,buildHorseObservation,chooseHorseOrder,resolveHorseRound,type DarkHorseState} from '../src/minigames/darkHorseRace/engine';
import {createSilentContact,prepareContactRound,lockContactChoice,respondToContactInvitations,resolveContactRound,advanceContactRound,getSilentContactObservation,inferContactRisk} from '../src/minigames/silentContact/engine';
import {prepareFormulaDraft,lockFormulaPick,formulaCurrentPicker,availableFormulaPool,formulaHand,createFormulaRush,prepareFormulaBids,lockFormulaBid,lockFormulaExpression,searchFormula,resolveFormulaRound,advanceFormulaRound,validateFormulaRushRuntime} from '../src/minigames/formulaRush/engine';
import {loopholeOptions,executeLoophole,getLoopholeBenefits,readHedgeMembers,evolveLoopholeReactions,type LoopholeContext} from '../src/v3/intrigue/loopholes';
import {readLoopholeRuntime} from '../src/v3/intrigue/loopholeTypes';
import {createPsyche} from '../src/v3/psychology/engine';
import type {IntelCommand,IntelGameId} from '../src/v3/intrigue/intelTypes';
import {evolveMatchRuntime} from '../src/v3/psychology/runtime';
import {takeRuntimePsychology} from '../src/v3/psychology/campaign';
import {createConfiguredSeason} from '../src/season/engine';
import {createSeasonConfig} from '../src/v2/types';

function fixture():MainMatchInitContext {
  const players=createV2SeasonPlayers(6,createSeededRng(41)).map(p=>({...p,pieces:[{id:`piece-${p.id}`,source:'TRADE' as const,glyphId:'NONE' as const,isFlipped:false,rotation:0 as const}]}));
  const relationships=createRelationshipMatrix(players),ally=players.find(p=>!p.isHuman)!.id;relationships[ally]!.human!.trust=70;
  return {players,relationships,contracts:[{id:'allied',members:['human',ally],dayCreated:1,scope:'SHARE_INFO',isBroken:false,plannedBetrayerIds:[]}],socialSignals:[],day:1,matchId:'loophole-test',difficulty:'pro',rngSeed:41,m2Enabled:true};
}
const ctx:LoopholeContext={humanId:'human',day:1,seed:41,difficulty:'pro'};
const runtime=(id:string,state:unknown):PluginRuntimeSnapshot=>({pluginId:id,matchId:'loophole-test',state,rngStep:23,profileDelta:{}});

test('auction mutual reveal requires an actual ally and only releases that ally prospective bid',()=>{
  const f=fixture(),ally=f.contracts[0]!.members[1],s=prepareAuctionBids(declareAuctionInterest(createAuction({...f,allowExpandedPlayers:true}),'human',true),()=>.4);
  const r=runtime('blindAuction',s),out=executeLoophole(r,ctx,{gameId:'blindAuction',targetId:ally})!;
  assert.equal((out.runtime.state as typeof s).loopholes!.uses[0]!.shownBid,s.bids[ally]);
  assert.equal(out.runtime.rngStep,23);assert.deepEqual((out.runtime.state as typeof s).players.map(p=>p.tempChips),s.players.map(p=>p.tempChips));
  assert.equal(executeLoophole(r,ctx,{gameId:'blindAuction',targetId:f.players[2]!.id}),null);
  assert.equal(executeLoophole(out.runtime,ctx,{gameId:'blindAuction',targetId:ally}),null);
});
test('planned betrayer may display a false proposed bid without leaking other bids',()=>{
  const f=fixture(),ally=f.contracts[0]!.members[1];f.contracts[0]!.plannedBetrayerIds=[ally];
  const s=prepareAuctionBids(declareAuctionInterest(createAuction({...f,allowExpandedPlayers:true}),'human',true),()=>.4),out=executeLoophole(runtime('blindAuction',s),ctx,{gameId:'blindAuction',targetId:ally})!;
  assert.notEqual((out.runtime.state as typeof s).loopholes!.uses[0]!.shownBid,s.bids[ally]);
  assert.ok(!out.notice.includes('蓄意'));assert.equal(getLoopholeBenefits(out.runtime).length,0);
});
test('auction discovery is awarded only after a public win, not pressing the button',()=>{
  const f=fixture(),ally=f.contracts[0]!.members[1],s=prepareAuctionBids(declareAuctionInterest(createAuction({...f,allowExpandedPlayers:true}),'human',true),()=>.4),out=executeLoophole(runtime('blindAuction',s),ctx,{gameId:'blindAuction',targetId:ally})!;
  const settled=resolveAuctionRound(lockAuctionBid({...out.runtime.state as typeof s,bids:Object.fromEntries(s.players.filter(p=>!p.isHuman).map(p=>[p.id,1]))},'human',2));
  assert.deepEqual(getLoopholeBenefits(runtime('blindAuction',settled)),['blindAuction']);
});
test('god auction counter changes only own legal prospective bids and is deterministic',()=>{
  const f=fixture(),ally=f.contracts[0]!.members[1],s=prepareAuctionBids(declareAuctionInterest(createAuction({...f,allowExpandedPlayers:true}),'human',true),()=>.4),r=runtime('blindAuction',s);
  let found=false;for(let seed=1;seed<100&&!found;seed++){const context={...ctx,seed,difficulty:'god' as const},a=executeLoophole(r,context,{gameId:'blindAuction',targetId:ally})!,b=executeLoophole(r,context,{gameId:'blindAuction',targetId:ally})!;assert.deepEqual(a,b);found=Boolean((a.runtime.state as typeof s).loopholes!.uses[0]!.countered);}
  assert.ok(found);
});
test('horse shout accepts own legal intel, rejects unknown event, and preserves the hidden event table',()=>{
  const s=createDarkHorse(fixture(),createSeededRng(5)),r=runtime('darkHorseRace',s),own=s.intel.human![0]!;
  assert.equal(executeLoophole(r,ctx,{gameId:'darkHorseRace',eventId:'not-owned'}),null);
  const out=executeLoophole(r,ctx,{gameId:'darkHorseRace',eventId:own.id})!,next=out.runtime.state as typeof s;
  assert.deepEqual(next.events,s.events);assert.deepEqual(next.loopholes!.uses[0]!.claimedDelta,own.delta);assert.deepEqual(getLoopholeBenefits(out.runtime),[]);
  assert.equal(executeLoophole(out.runtime,ctx,{gameId:'darkHorseRace',eventId:own.id}),null);
});
test('horse observers consume only announced claims, own intel and public market data',()=>{
  const s=createDarkHorse(fixture(),createSeededRng(6)),own=s.intel.human![0]!,next=executeLoophole(runtime('darkHorseRace',s),ctx,{gameId:'darkHorseRace',eventId:own.id,lie:true})!.runtime.state as typeof s;
  Object.defineProperty(next,'events',{get(){throw new Error('hidden-event-table');}});
  const observation=buildHorseObservation(next,next.players[1]!.id);assert.ok(observation.announcements.length);assert.equal('events' in observation,false);assert.equal('sharesByActor' in observation,false);
  assert.doesNotThrow(()=>chooseHorseOrder(observation,()=>.4));
});
test('a false horse announcement loses directional trust only when its event is publicly revealed',()=>{
  const s=createDarkHorse(fixture(),createSeededRng(8)),event=s.events[0]!;s.intel.human=[{...event,sourceId:'SYSTEM'}];
  let next=executeLoophole(runtime('darkHorseRace',s),ctx,{gameId:'darkHorseRace',eventId:event.id,lie:true})!.runtime.state as DarkHorseState;
  const target=next.players[1]!.id,trust=next.relationships[target]!.human!.trust;
  next=prepareHorseOrders(next,()=>.4);next.orders.human={trade:'HOLD',trackIndex:0,quantity:0,pushTrack:0,push:0};next.status='AWAITING_REVEAL';next=resolveHorseRound(next);
  assert.equal(next.relationships[target]!.human!.trust,trust-20);assert.equal(next.loopholes!.uses[0]!.exposed,true);
});
test('a shout earns a record after opposite-side trades capture a real favorable price impact',()=>{
  const s=createDarkHorse(fixture(),()=>.4),event=s.events[0]!;s.intel.human=[{...event,sourceId:'SYSTEM'}];
  let next=executeLoophole(runtime('darkHorseRace',s),ctx,{gameId:'darkHorseRace',eventId:event.id})!.runtime.state as DarkHorseState;
  next.shares.human![0]=1;next.orders=Object.fromEntries(next.players.map(p=>[p.id,{trade:p.isHuman?'SELL' as const:'BUY' as const,trackIndex:0,quantity:1,pushTrack:0,push:0}]));next.status='AWAITING_REVEAL';next=resolveHorseRound(next);
  assert.deepEqual(getLoopholeBenefits(runtime('darkHorseRace',next)),['darkHorseRace']);
});
test('minority hedge forces opposite own/ally ballots while preserving anonymous normal resolution',()=>{
  const f=fixture(),ally=f.contracts[0]!.members[1];let s=createMinorityGame({...f,allowExpandedPlayers:true});
  const out=executeLoophole(runtime('minorityGame',s),ctx,{gameId:'minorityGame',targetId:ally,side:'A'})!;s=declareMinorityRound(out.runtime.state as typeof s,'B',()=>.4);s=lockMinorityVotes(s,'B',()=>.4);
  assert.equal(s.votes.human,'A');assert.equal(s.votes[ally],'B');assert.deepEqual(readHedgeMembers(runtime('minorityGame',s)),['human',ally]);
  const next=resolveMinorityRound(s);assert.ok(['MINORITY','TIE'].includes(next.history[0]!.outcome));assert.ok(!('votes' in next.history[0]!));
});
test('minority hedge does not turn an actual tie into a free minority victory',()=>{
  const f=fixture(),ally=f.contracts[0]!.members[1],start=executeLoophole(runtime('minorityGame',createMinorityGame({...f,allowExpandedPlayers:true})),ctx,{gameId:'minorityGame',targetId:ally,side:'A'})!;
  let s=declareMinorityRound(start.runtime.state as ReturnType<typeof createMinorityGame>,'A',()=>.4);s={...s,phase:'REVEAL',votes:Object.fromEntries(s.players.map((p,i)=>[p.id,i%2?'B':'A']))};const next=resolveMinorityRound(s);
  assert.equal(next.history[0]!.outcome,'TIE');assert.deepEqual(getLoopholeBenefits(runtime('minorityGame',next)),[]);
});
test('minority low-trust, outsider and already-eliminated hedge partners are rejected',()=>{
  const f=fixture(),ally=f.contracts[0]!.members[1],s=createMinorityGame({...f,allowExpandedPlayers:true});s.relationships[ally]!.human!.trust=29;
  assert.equal(executeLoophole(runtime('minorityGame',s),ctx,{gameId:'minorityGame',targetId:ally,side:'A'}),null);
  assert.equal(executeLoophole(runtime('minorityGame',s),ctx,{gameId:'minorityGame',targetId:f.players[2]!.id,side:'A'}),null);
});
test('commons hire transfers one existing piece to the trailing actor, once, and creates no money',()=>{
  const s=prepareNewMain(createNewMain('commonsPlunder',fixture()),()=>.4),target=s.players[1]!.id;s.scores[target]=0;s.scores[s.players[2]!.id]=10;
  const r=runtime('commonsPlunder',s),out=executeLoophole(r,ctx,{gameId:'commonsPlunder',targetId:target})!,next=out.runtime.state as typeof s;
  assert.equal(next.players.find(p=>p.isHuman)!.pieces.length,0);assert.equal(next.players.find(p=>p.id===target)!.pieces.length,2);assert.equal(next.choices[target],'RAID');
  assert.equal(next.players.flatMap(p=>p.pieces).length,s.players.flatMap(p=>p.pieces).length);assert.equal(out.cost!.pieceId,'piece-human');assert.equal(executeLoophole(out.runtime,ctx,{gameId:'commonsPlunder',targetId:target}),null);
});
test('commons hire triggers the literal multiple-raider collision without modifying payoff rules',()=>{
  const s=prepareNewMain(createNewMain('commonsPlunder',fixture()),()=>.4),target=s.players[1]!.id,leader=s.players[2]!.id;s.scores[leader]=10;
  const out=executeLoophole(runtime('commonsPlunder',s),ctx,{gameId:'commonsPlunder',targetId:target})!;let next=out.runtime.state as typeof s;next={...next,choices:Object.fromEntries(next.players.filter(p=>!p.isHuman).map(p=>[p.id,[target,leader].includes(p.id)?'RAID':'BUILD']))};
  next=resolveNewMain(lockNewMain(next,'human','BUILD'));assert.equal(next.history[0]!.gains[leader],0);assert.equal(next.history[0]!.gains[target],0);assert.ok(next.history[0]!.gains.human!>0);assert.deepEqual(getLoopholeBenefits(runtime('commonsPlunder',next)),['commonsPlunder']);
  assert.deepEqual(commonsPayoffs({a:'RAID',b:'RAID',c:'BUILD'}),{a:0,b:0,c:4});
});
test('commons requires a trailing recruit and real payment; mist and equal opening scores do not reveal leaders',()=>{
  const s=createNewMain('commonsPlunder',fixture()),target=s.players[1]!.id;assert.equal(executeLoophole(runtime('commonsPlunder',s),ctx,{gameId:'commonsPlunder',targetId:target}),null);
  s.scores[s.players[2]!.id]=10;s.players=s.players.map(p=>({...p,pieces:[]}));assert.equal(loopholeOptions(runtime('commonsPlunder',s),ctx)[0]!.enabled,false);
  s.players=fixture().players;s.modifier={id:'fog',name:'迷雾',description:'隐藏中盘',appliesTo:'main',hideMidStats:true};assert.equal(loopholeOptions(runtime('commonsPlunder',s),ctx)[0]!.enabled,false);
});
test('public contact call is merely an invitation and never exposes infection or forcibly pairs actors',()=>{
  const s=prepareContactRound(createSilentContact(fixture(),createSeededRng(1)),()=>.4),target=s.players[1]!.id,out=executeLoophole(runtime('silentContact',s),ctx,{gameId:'silentContact',targetId:target})!;
  const next=out.runtime.state as typeof s;assert.equal(next.drafts.human,target);assert.equal(next.choices.human,undefined);assert.deepEqual(next.infected,s.infected);assert.equal(out.notice.includes('感染者'),false);
});
test('a public refused call adds suspicion but does not label a healthy player infected',()=>{
  const s=prepareContactRound(createSilentContact(fixture(),createSeededRng(1)),()=>.4),target=s.players[1]!.id;for(const p of s.players.filter(p=>!p.isHuman))s.choices[p.id]=null;s.infected[target]=false;
  const out=executeLoophole(runtime('silentContact',s),ctx,{gameId:'silentContact',targetId:target})!;let next=lockContactChoice(out.runtime.state as typeof s,'human',target,()=>.99999);if(next.status==='RESPONDING')next=respondToContactInvitations(next,'human',null);
  assert.equal(next.loopholes!.publicSuspicion![target],1);next=resolveContactRound(next);assert.equal(next.infected[target],false);assert.deepEqual(getLoopholeBenefits(runtime('silentContact',next)),['silentContact']);
  next=advanceContactRound(next);const observation=getSilentContactObservation(next,next.players[2]!.id);assert.ok(inferContactRisk(observation,target)>observation.initialCarrierCount/observation.players.length);
});
test('formula deferral skips one current pick then reserves two symbols before the next round draft',()=>{
  const f=fixture(),rng=createSeededRng(3),start=createFormulaRush(f,rng),out=executeLoophole(runtime('formulaRush',start),ctx,{gameId:'formulaRush'})!;
  let s=prepareFormulaDraft(out.runtime.state as typeof start,rng);s=lockFormulaPick(s,'human',availableFormulaPool(s)[0]!.id,rng);
  assert.deepEqual(s.pickHistory.find(p=>p.playerId==='human'),{playerId:'human',cardId:null});
  while(s.status==='CHOOSING')s=lockFormulaPick(s,'human',availableFormulaPool(s)[0]!.id,rng);
  assert.equal(s.hands.human!.length,5);assert.deepEqual(getLoopholeBenefits(runtime('formulaRush',s)),[]);
  s=lockFormulaExpression(s,'human',searchFormula(formulaHand(s,'human'),s.target));s=resolveFormulaRound(s);s=advanceFormulaRound(s,rng);
  assert.equal(s.hands.human!.length,5);const use=s.loopholes!.uses[0]!;assert.equal(use.reservedIds!.length,2);assert.ok(use.fulfilled);assert.deepEqual(getLoopholeBenefits(runtime('formulaRush',s)),['formulaRush']);
  assert.ok(use.reservedIds!.every(id=>!availableFormulaPool(s).some(c=>c.id===id)));assert.ok(validateFormulaRushRuntime(s));
  s=prepareFormulaDraft(s,rng);while(s.status==='CHOOSING')s=lockFormulaPick(s,'human',availableFormulaPool(s)[0]!.id,rng);
  assert.equal(s.hands.human!.length,8);assert.ok(s.pickHistory.filter(p=>!p.priority).every(p=>!use.reservedIds!.includes(p.cardId??'')));assert.ok(validateFormulaRushRuntime(s));
});

test('formula cannot defer at the last round, twice while outstanding, or after composition starts',()=>{
  const s=createFormulaRush(fixture(),createSeededRng(3));assert.equal(executeLoophole(runtime('formulaRush',{...s,round:5}),ctx,{gameId:'formulaRush'}),null);
  const out=executeLoophole(runtime('formulaRush',s),ctx,{gameId:'formulaRush'})!;assert.equal(executeLoophole(out.runtime,ctx,{gameId:'formulaRush'}),null);
  const composed=lockFormulaBid(prepareFormulaBids(s,()=>.4),'human',{cardId:null,amount:0});assert.equal(executeLoophole(runtime('formulaRush',composed),ctx,{gameId:'formulaRush'}),null);
});

test('loophole action cannot cross plugin IDs and older snapshots retain a safe empty optional state',()=>{
  const s=createFormulaRush(fixture(),()=>.4),r=runtime('formulaRush',s);assert.equal(executeLoophole(r,ctx,{gameId:'blindAuction'}),null);assert.deepEqual(getLoopholeBenefits(r),[]);assert.equal(readHedgeMembers(r),null);assert.deepEqual(loopholeOptions(runtime('blackAndWhite',{}),ctx),[]);
});
test('normal formula draft gives three exclusive public picks at zero temporary cash cost',()=>{
  let s=createFormulaRush(fixture(),()=>.4);const cash={...s.cash};s=prepareFormulaDraft(s,()=>.4);while(s.status==='CHOOSING')s=lockFormulaPick(s,'human',availableFormulaPool(s)[0]!.id,()=>.4);
  assert.equal(s.loopholes,undefined);assert.ok(s.players.every(p=>s.hands[p.id]!.length===6));assert.deepEqual(s.cash,cash);assert.ok(validateFormulaRushRuntime(s));
});

function directed(gameId:IntelGameId,command:IntelCommand){const f=fixture(),actor=f.players[1]!;actor.psyche={...createPsyche(actor),panic:99,intelDirectives:[{id:'coerce',kind:'BLACKMAIL',gameId,matchId:f.matchId,targetId:actor.id,day:1,command}]};return {f,actor};}
test('blackmail actual auction decision overrides even a collapsing personality',()=>{const {f,actor}=directed('blindAuction',{kind:'YIELD_AUCTION'}),s=prepareAuctionBids(declareAuctionInterest(createAuction({...f,allowExpandedPlayers:true}),'human',true),()=>.9);assert.equal(s.bids[actor.id],0);});
test('blackmail actual minority vote is exactly the ordered side',()=>{const {f,actor}=directed('minorityGame',{kind:'VOTE_A'});let s=declareMinorityRound(createMinorityGame({...f,allowExpandedPlayers:true}),'B',()=>.9);s=lockMinorityVotes(s,'B',()=>.9);assert.equal(s.votes[actor.id],'A');});
test('blackmail actual commons decision forbids an emotional raid',()=>{const {f,actor}=directed('commonsPlunder',{kind:'BUILD'}),s=prepareNewMain(createNewMain('commonsPlunder',f),()=>.9);assert.equal(s.choices[actor.id],'BUILD');});
test('blackmail actual golden mean follows the commanded low number',()=>{const {f,actor}=directed('goldenMean',{kind:'LOW_NUMBER'}),s=prepareNewMain(createNewMain('goldenMean',f),()=>.9);assert.equal(s.choices[actor.id],0);assert.equal(goldenPayoffs({a:0,b:100},4).gains.b,1);});
test('blackmail actual horse action pushes the ordered lane without seeing others intel',()=>{const {f,actor}=directed('darkHorseRace',{kind:'PUSH_LANE',lane:2}),s=prepareHorseOrders(createDarkHorse(f,()=>.4),()=>.9);assert.equal(s.orders[actor.id]!.pushTrack,2);assert.equal(s.orders[actor.id]!.push,3);});
test('blackmail actual contact invitation targets the player',()=>{const {f,actor}=directed('silentContact',{kind:'CONTACT_PLAYER'}),s=prepareContactRound(createSilentContact(f,()=>.4),()=>.9);assert.equal(s.choices[actor.id],'human');});
test('blackmail actual formula picks never take the forbidden symbol',()=>{const {f,actor}=directed('formulaRush',{kind:'YIELD_SYMBOL',symbol:'×'});let s=prepareFormulaDraft(createFormulaRush(f,()=>.4),()=>.9);while(s.status==='CHOOSING')s=lockFormulaPick(s,formulaCurrentPicker(s)!,null,()=>.9);assert.ok(s.pickHistory.filter(p=>p.playerId===actor.id).every(p=>!p.cardId||s.pool.find(c=>c.id===p.cardId)?.value!=='×'));});
test('expired coercion cannot carry to a different match',()=>{const {f,actor}=directed('commonsPlunder',{kind:'BUILD'});f.matchId='next-match';const s=prepareNewMain(createNewMain('commonsPlunder',f),()=>.9);assert.notEqual(s.choices[actor.id],undefined);assert.equal(s.players.find(p=>p.id===actor.id)!.psyche!.intelDirectives![0]!.matchId,'loophole-test');});


test('auction god counter cannot break a current blackmail instruction',()=>{
  const {f,actor}=directed('blindAuction',{kind:'YIELD_AUCTION'}),ally=f.players[2]!.id;f.contracts.push({id:'second-allied',members:['human',ally],dayCreated:1,scope:'SHARE_INFO',isBroken:false,plannedBetrayerIds:[]});
  const s=prepareAuctionBids(declareAuctionInterest(createAuction({...f,allowExpandedPlayers:true}),'human',true),()=>.4);
  for(let seed=1;seed<=40;seed++){const out=executeLoophole(runtime('blindAuction',s),{...ctx,seed,difficulty:'god'},{gameId:'blindAuction',targetId:ally})!;assert.equal((out.runtime.state as typeof s).bids[actor.id],0);}
});
test('public horse shout does not overwrite a previously coerced lane order',()=>{
  const {f,actor}=directed('darkHorseRace',{kind:'PUSH_LANE',lane:3}),s=prepareHorseOrders(createDarkHorse(f,()=>.4),()=>.9),event=s.intel.human![0]!;
  const out=executeLoophole(runtime('darkHorseRace',s),ctx,{gameId:'darkHorseRace',eventId:event.id,lie:true})!;
  assert.deepEqual((out.runtime.state as typeof s).orders[actor.id],s.orders[actor.id]);
});
test('a coerced builder cannot be hired as a contradictory raider',()=>{
  const {f,actor}=directed('commonsPlunder',{kind:'BUILD'}),s=prepareNewMain(createNewMain('commonsPlunder',f),()=>.9);s.scores[f.players[2]!.id]=10;
  assert.equal(executeLoophole(runtime('commonsPlunder',s),ctx,{gameId:'commonsPlunder',targetId:actor.id}),null);
});
test('a hedge cannot contradict a strict prior forced ballot',()=>{
  const {f,actor}=directed('minorityGame',{kind:'VOTE_A'}),s=createMinorityGame({...f,allowExpandedPlayers:true});
  assert.equal(executeLoophole(runtime('minorityGame',s),ctx,{gameId:'minorityGame',targetId:actor.id,side:'A'}),null);
  assert.ok(executeLoophole(runtime('minorityGame',s),ctx,{gameId:'minorityGame',targetId:actor.id,side:'B'}));
});
test('loophole metadata migrates missing fields and strips foreign secret data',()=>{
  assert.equal(readLoopholeRuntime(undefined),undefined);assert.equal(readLoopholeRuntime({version:1,uses:{}}),undefined);
  const clean=readLoopholeRuntime({version:1,uses:[{gameId:'formulaRush',round:1,humanId:'human',reservedIds:['a','a','b','c'],secretCard:10},{gameId:'unregistered',round:1,humanId:'human'}],publicSuspicion:{x:3,y:-1},hiddenIdentity:'canary'})!;
  assert.deepEqual(clean.uses[0]!.reservedIds,['a','b']);assert.equal(clean.uses.length,1);assert.deepEqual(clean.publicSuspicion,{x:3});assert.ok(!JSON.stringify(clean).includes('canary'));assert.ok(!JSON.stringify(clean).includes('secretCard'));
});
test('malformed optional metadata does not crash common options and benefits',()=>{
  const s=createFormulaRush(fixture(),()=>.4),r=runtime('formulaRush',{...s,loopholes:{version:1,uses:'broken'}});
  assert.doesNotThrow(()=>loopholeOptions(r,ctx));assert.deepEqual(getLoopholeBenefits(r),[]);
});
test('actual loophole success triggers one saved panic reaction with safe dialogue',()=>{
  const s=prepareNewMain(createNewMain('commonsPlunder',fixture()),()=>.4),target=s.players[1]!.id,leader=s.players[2]!.id;s.scores[leader]=10;
  const out=executeLoophole(runtime('commonsPlunder',s),ctx,{gameId:'commonsPlunder',targetId:target})!;let next=out.runtime.state as typeof s;next={...next,choices:Object.fromEntries(next.players.filter(p=>!p.isHuman).map(p=>[p.id,[target,leader].includes(p.id)?'RAID':'BUILD']))};next=resolveNewMain(lockNewMain(next,'human','BUILD'));
  const result=evolveLoopholeReactions(runtime('commonsPlunder',next),ctx),again=evolveLoopholeReactions(result,ctx);assert.equal(again,result);assert.equal((result.ui!.psycheLog as unknown[]).length,1);assert.equal((result.state as typeof s).players.find(p=>p.id===target)!.emotion,'sweat');assert.ok((result.state as typeof s).players.find(p=>p.id===target)!.psyche!.panic>0);
});
test('false public shout survives cognition checkpoints and writes season trust once',()=>{
  const f=fixture(),context={players:f.players,relationships:f.relationships,matchId:f.matchId,gameId:'darkHorseRace',day:1,seed:41};
  const initial=evolveMatchRuntime(runtime('darkHorseRace',createDarkHorse(f,createSeededRng(8))),context);
  const state=initial.state as DarkHorseState,event=state.events[0]!;state.intel.human=[{...event,sourceId:'SYSTEM'}];
  let issued=executeLoophole(initial,ctx,{gameId:'darkHorseRace',eventId:event.id,lie:true})!.runtime;
  let horse=prepareHorseOrders(issued.state as DarkHorseState,()=>.4);horse.orders.human={trade:'HOLD',trackIndex:0,quantity:0,pushTrack:0,push:0};horse.status='AWAITING_REVEAL';horse=resolveHorseRound(horse);
  const evolved=evolveLoopholeReactions(evolveMatchRuntime({...issued,state:horse},context,issued),ctx);
  const actor=state.players[1]!.id,before=(initial.state as DarkHorseState).players.find(p=>p.id===actor)!.psyche!;
  const after=(evolved.state as DarkHorseState).players.find(p=>p.id===actor)!.psyche!;
  assert.equal(after.trust,Math.max(0,before.trust-10));assert.equal(after.caughtPlayerLying,true);
  const campaign={...createConfiguredSeason('shout-campaign',createSeasonConfig('compact_3d','pro',41)),players:state.players,relationships:state.relationships};
  const committed=takeRuntimePsychology(campaign,evolved);assert.equal(committed.relationships[actor]!.human!.trust,after.trust*2-100);
  issued=JSON.parse(JSON.stringify(evolved));const repeated=evolveLoopholeReactions(evolveMatchRuntime(issued,context,issued),ctx);
  assert.equal((repeated.state as DarkHorseState).players.find(p=>p.id===actor)!.psyche!.trust,after.trust);
});
test('mutual bid disclosure validates the player proposed number without transferring chips',()=>{
  const f=fixture(),ally=f.contracts[0]!.members[1],s=prepareAuctionBids(declareAuctionInterest(createAuction({...f,allowExpandedPlayers:true}),'human',true),()=>.4),r=runtime('blindAuction',s);
  for(const ownBid of [-1,31,1.5,NaN])assert.equal(executeLoophole(r,ctx,{gameId:'blindAuction',targetId:ally,ownBid}),null);
  const out=executeLoophole(r,ctx,{gameId:'blindAuction',targetId:ally,ownBid:7})!;assert.equal((out.runtime.state as typeof s).loopholes!.uses[0]!.offeredBid,7);assert.deepEqual((out.runtime.state as typeof s).players.map(p=>p.tempChips),s.players.map(p=>p.tempChips));
});
