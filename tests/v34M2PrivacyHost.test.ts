import test from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import '../src/m6/bootstrap';
import {createV2SeasonPlayers} from '../src/data/npcs';
import {createRelationshipMatrix} from '../src/ai/relationships';
import {createSeededRng} from '../src/utils/rng';
import {getMainPlugin} from '../src/minigames/registry';
import {getRuntimeContract} from '../src/v34/runtimeRegistry';
import type {MainMatchInitContext,PluginRuntimeSnapshot} from '../src/v2/pluginTypes';
import {publicSeats} from '../src/v31/seats';
import {buildRuntimeLedgerFrame} from '../src/v3/adapters';
import RuntimeDashboard from '../src/v3/RuntimeDashboard';
import {publicPsychFacts} from '../src/v3/psychology/runtime';
import {createLifetimeAuction,lockLifetimeBid,resolveLifetimeRound,advanceLifetimeRound,burnLifetimePeek,type LifetimeState} from '../src/minigames/lifetimeAuction/engine';
import {createUniqueMinimum,lockUniqueOffer,burnUniquePeek,buildUniquePublicView} from '../src/minigames/uniqueMinimum/engine';

function context():MainMatchInitContext {
  const players=createV2SeasonPlayers(8,createSeededRng(342)).slice(0,4).map(p=>({...p,pieces:[{id:`privacy-${p.id}`,source:'TRADE' as const,glyphId:'NONE' as const,isFlipped:false,rotation:0 as const}]}));
  return {players,relationships:createRelationshipMatrix(players),contracts:[],socialSignals:[],day:1,matchId:'host-privacy',rngSeed:342,difficulty:'pro',m2Enabled:true};
}
const snapshot=(pluginId:string,state:unknown):PluginRuntimeSnapshot=>({pluginId,matchId:'host-privacy',state,rngStep:31,profileDelta:{},ui:{privateNeverRender:'UNREVEALED_PRIVATE_SENTINEL'}});
function inaccessible(target:object,key:string,reads:string[],label=key){Object.defineProperty(target,key,{configurable:true,enumerable:true,get(){reads.push(label);throw Error(`Unauthorized private read: ${label}`);}});}
function lifetimeNext():LifetimeState {
  let s=createLifetimeAuction(context());for(let i=0;i<s.players.length;i++)s=lockLifetimeBid(s,s.players[i]!.id,[0,183,205,299][i]!);
  return advanceLifetimeRound(resolveLifetimeRound(s));
}
function projections(runtime:PluginRuntimeSnapshot,players:MainMatchInitContext['players'],viewerId='human'){
  return {seats:publicSeats(runtime,players),ledger:buildRuntimeLedgerFrame(runtime,players,viewerId),facts:publicPsychFacts(runtime,players),markup:renderToStaticMarkup(createElement(RuntimeDashboard,{runtime,players,humanId:viewerId}))};
}
function assertNoPrivatePayload(output:unknown){const text=JSON.stringify(output);for(const forbidden of ['UNREVEALED_PRIVATE_SENTINEL','privateRounds','pendingTimeBid','plannedBetrayerIds','ownHiddenChoice','opponentFinalChoice'])assert.ok(!text.includes(forbidden),forbidden);}

test('production bootstrap registers both new public replay and ledger hooks',()=>{
  for(const id of ['uniqueMinimum','lifetimeAuction']){
    const plugin=getMainPlugin(id),contract=getRuntimeContract(id);assert.equal(typeof plugin.Replay,'function');assert.equal(typeof plugin.getPublicLedger,'function');assert.equal(typeof contract?.replay,'function');assert.equal(typeof contract?.ledger,'function');
  }
});

test('lifetime generic seats, ledger, replay and psychology never inspect sealed bids, private history or unpaid balances',()=>{
  const s=lifetimeNext(),reads:string[]=[];for(const p of s.players.filter(p=>!p.isHuman)){inaccessible(s.balances,p.id,reads,`balance:${p.id}`);inaccessible(s.bids,p.id,reads,`bid:${p.id}`);}
  inaccessible(s,'privateRounds',reads);for(const h of s.history){inaccessible(h,'bids',reads,'history.bids');inaccessible(h,'participatedIds',reads,'history.participatedIds');}
  const result=projections(snapshot('lifetimeAuction',s),s.players);assert.deepEqual(reads,[]);assert.match(result.markup,/10:00/);assert.equal((result.markup.match(/\?\?:\?\?/g)??[]).length,3);assert.ok(result.markup.length>100);
  assert.equal(result.ledger.events.length,1);assert.equal(result.ledger.events[0]!.kind,'play');assert.equal(result.ledger.events[0]!.value,1);assert.deepEqual(result.facts[0]!.heavy,[]);assert.deepEqual(result.facts[0]!.losses,[]);assert.ok(result.seats.every(p=>!p.resource.includes('筹码')));assertNoPrivatePayload(result);
});

test('a paid lifetime receipt is the sole opponent time shown, without rereading even that target live balance',()=>{
  let s=lifetimeNext();const target=s.players[1]!.id;s=burnLifetimePeek(s,'human',target);assert.equal(s.peekInfo.human!.seconds,417);const reads:string[]=[];
  for(const p of s.players.filter(p=>!p.isHuman)){inaccessible(s.balances,p.id,reads,`balance:${p.id}`);inaccessible(s.bids,p.id,reads,`bid:${p.id}`);}inaccessible(s,'privateRounds',reads);
  const result=projections(snapshot('lifetimeAuction',s),s.players);assert.deepEqual(reads,[]);assert.match(result.markup,/06:57/);assert.match(result.markup,/本轮合法探测/);assert.equal((result.markup.match(/\?\?:\?\?/g)??[]).length,2);assert.ok(!JSON.stringify(result.ledger).includes('417'));assertNoPrivatePayload(result);
});

test('unobserved lifetime participation and exact seconds cannot change any public host projection',()=>{
  const a=lifetimeNext(),b=structuredClone(a);for(const [i,p]of b.players.filter(p=>!p.isHuman).entries()){b.balances[p.id]=61+i*107;b.bids[p.id]=i%2?0:74+i;}
  b.privateRounds[0]!.bids=Object.fromEntries(b.players.map((p,i)=>[p.id,p.isHuman?0:100+i]));
  assert.deepEqual(projections(snapshot('lifetimeAuction',a),a.players),projections(snapshot('lifetimeAuction',b),b.players));
});

test('generic lifetime replay respects the supplied viewer rather than defaulting to human private time',()=>{
  const s=lifetimeNext(),viewer=s.players[2]!.id,reads:string[]=[];for(const p of s.players.filter(p=>p.id!==viewer)){inaccessible(s.balances,p.id,reads,`balance:${p.id}`);inaccessible(s.bids,p.id,reads,`bid:${p.id}`);}inaccessible(s,'privateRounds',reads);
  const result=projections(snapshot('lifetimeAuction',s),s.players,viewer);assert.deepEqual(reads,[]);assert.match(result.markup,/06:35/);assert.equal((result.markup.match(/\?\?:\?\?/g)??[]).length,3);assertNoPrivatePayload(result);
});

test('unique pre-reveal host hooks never read another actor candidates, hand or final lock',()=>{
  const s=createUniqueMinimum(context()),reads:string[]=[];for(const p of s.players.filter(p=>!p.isHuman)){inaccessible(s.offers,p.id,reads,`pair:${p.id}`);inaccessible(s.hands,p.id,reads,`hand:${p.id}`);inaccessible(s.frozen,p.id,reads,`frozen:${p.id}`);}inaccessible(s,'choices',reads);inaccessible(s,'ownHiddenChoice',reads);inaccessible(s,'opponentFinalChoice',reads);
  const result=projections(snapshot('uniqueMinimum',s),s.players);assert.deepEqual(reads,[]);assert.ok(result.markup.length>100);assert.match(result.markup,/唯一最小数/);assert.ok(result.ledger.actors.length===4);assert.deepEqual(result.facts,[]);assertNoPrivatePayload(result);
});

test('unique after simultaneous reveal displays public pairs while sealed choices stay inaccessible',()=>{
  const s=lockUniqueOffer(createUniqueMinimum(context()),'human',[1,8],createSeededRng(342)),reads:string[]=[];assert.equal(s.status,'LOCK');inaccessible(s,'choices',reads);for(const p of s.players.filter(p=>!p.isHuman))inaccessible(s.hands,p.id,reads,`hand:${p.id}`);
  const result=projections(snapshot('uniqueMinimum',s),s.players);assert.deepEqual(reads,[]);assert.ok(result.markup.length>100);assert.match(result.markup,/唯一最小数/);assert.deepEqual(result.facts,[]);assert.ok(result.ledger.events.every(e=>e.kind==='pieces'));assertNoPrivatePayload(result);
});

test('unique paid preview uses its authorized target receipt without rereading live sealed choices',()=>{
  let s=lockUniqueOffer(createUniqueMinimum(context()),'human',[2,8],createSeededRng(342));const target=s.players[1]!.id;s=burnUniquePeek(s,'human',target);const value=s.peeks.human!.value,reads:string[]=[];inaccessible(s,'choices',reads);for(const p of s.players.filter(p=>!p.isHuman))inaccessible(s.hands,p.id,reads,`hand:${p.id}`);
  const result=projections(snapshot('uniqueMinimum',s),s.players),view=buildUniquePublicView(s);assert.deepEqual(reads,[]);assert.ok(result.markup.length>100);assert.deepEqual(view.peek,{round:1,targetId:target,value});assert.deepEqual(result.facts,[]);assertNoPrivatePayload(result);
});
