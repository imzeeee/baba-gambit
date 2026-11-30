import assert from 'node:assert/strict';
import test from 'node:test';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {createConfiguredSeason} from '../src/season/engine';
import {createSeasonConfig} from '../src/v2/types';
import {createSeededRng} from '../src/utils/rng';
import type {MainMatchInitContext} from '../src/v2/pluginTypes';
import type {SecretContract} from '../src/types/social';
import {createDarkHorse,resolveHorseRound,advanceHorseRound,type DarkHorseState,type HorseOrder} from '../src/minigames/darkHorseRace/engine';
import {createSilentContact,type SilentContactState,type ContactRound} from '../src/minigames/silentContact/engine';
import {buildHorseDashboard,buildContactDashboard,buildHorseLedgerFrame,buildContactLedgerFrame} from '../src/v3/strategicAdapters';
import {aggregateLedger} from '../src/v3/ledger';
import {HorseDashboardPanel,ContactDashboardPanel} from '../src/v3/StrategicPanels';

function context(n=6):MainMatchInitContext {
  const s=createConfiguredSeason('visual-strategic',createSeasonConfig('grand_5d','pro',4));
  return {players:s.players.slice(0,n),relationships:s.relationships,contracts:[],socialSignals:[],day:1,matchId:'visual-match',rngSeed:4,difficulty:'pro',m2Enabled:true};
}
const hold:HorseOrder={trade:'HOLD',trackIndex:0,quantity:0,pushTrack:0,push:0};
function horse(n=6){return createDarkHorse(context(n),createSeededRng(3));}
function contact(n=6){return createSilentContact(context(n),createSeededRng(3));}
function trade(s:DarkHorseState,trade:'BUY'|'SELL'|'HOLD',quantity:number):DarkHorseState {
  const orders=Object.fromEntries(s.players.map(p=>[p.id,{...hold,...(p.id==='human'?{trade,quantity}:{})}]));
  return resolveHorseRound({...s,status:'AWAITING_REVEAL',orders});
}
function publicContact(s:SilentContactState,round:number,pairs:[string,string][],aloneIds:string[]=[],byes:string[]=[]):ContactRound {
  return {round,pairs,aloneIds,byes,gains:Object.fromEntries(s.players.map(p=>[p.id,pairs.some(pair=>pair.includes(p.id))?3:aloneIds.includes(p.id)?-1:0])),summary:'公开接触已结算'};
}
function pact(id:string,members:[string,string]):SecretContract{return {id,members,dayCreated:1,scope:'NO_ATTACK',isBroken:false,plannedBetrayerIds:[],tactical:{proposalId:'visual-pact',type:'horse_pool',roundsCovered:4,trackIndex:0}};}

test('horse visualization includes four public opening series, ranking and no projected future events at sizes 3–8',()=>{
  for(let n=3;n<=8;n++){
    const s=horse(n),d=buildHorseDashboard(s,'human');
    assert.equal(d.tracks.length,4);assert.equal(d.actors.length,n);assert.equal(d.completedRounds,0);
    assert.deepEqual(d.tracks.map(t=>t.rank),[1,2,3,4]);
    for(const t of d.tracks){assert.deepEqual(t.history,[{round:0,price:5,position:0,netBuy:0}]);assert.equal(t.floatingPnl,0);}
    assert.equal(d.ownIntel.length,1);assert.equal(d.ownIntel[0]!.certainty,'CONFIRMED');
    assert.equal('events' in d,false);assert.equal('orders' in d,false);assert.equal('players' in d,false);
  }
});

test('horse chart reconstructs actual clearing prices, net demand and cash from settled trades',()=>{
  const s=trade(horse(3),'BUY',2),d=buildHorseDashboard(s,'human'),t=d.tracks[0]!;
  assert.deepEqual(t.history.map(h=>[h.round,h.price,h.netBuy]),[[0,5,0],[1,7,2]]);
  assert.equal(t.price,7);assert.equal(t.change,2);assert.equal(t.changePercent,40);
  assert.equal(t.holding,2);assert.equal(d.actors[0]!.cash,15);assert.deepEqual(d.actors[0]!.cashHistory,[{round:0,value:30},{round:1,value:15}]);
  assert.equal(d.actors[0]!.marketValue,29);
});

test('horse weighted purchase basis includes fee and partial sale retains remaining average cost',()=>{
  let s=trade(horse(3),'BUY',2),d=buildHorseDashboard(s,'human');
  assert.equal(d.tracks[0]!.averageCost,7.5);assert.equal(d.tracks[0]!.costBasis,15);assert.equal(d.tracks[0]!.floatingPnl,-1);
  s=trade(advanceHorseRound(s),'SELL',1);d=buildHorseDashboard(s,'human');
  assert.equal(d.tracks[0]!.averageCost,7.5);assert.equal(d.tracks[0]!.costBasis,7.5);assert.equal(d.tracks[0]!.realizedPnl,-2.5);
  s=trade(advanceHorseRound(s),'BUY',1);d=buildHorseDashboard(s,'human');
  assert.equal(d.tracks[0]!.averageCost,7.75);assert.equal(d.tracks[0]!.costBasis,15.5);assert.equal(d.tracks[0]!.floatingPnl,-1.5);
});

test('horse full liquidation clears cost and a later purchase establishes its own new basis',()=>{
  let s=trade(horse(3),'BUY',2);s=trade(advanceHorseRound(s),'SELL',2);
  const liquidated=buildHorseDashboard(s,'human').tracks[0]!;
  assert.equal(liquidated.holding,0);assert.equal(liquidated.averageCost,null);assert.equal(liquidated.costBasis,0);assert.equal(liquidated.floatingPnl,0);
  s=trade(advanceHorseRound(s),'BUY',1);const t=buildHorseDashboard(s,'human').tracks[0]!;
  assert.equal(t.price,6);assert.equal(t.averageCost,7);assert.equal(t.costBasis,7);
});

test('horse unknown cost basis in incomplete old records is explicit instead of inventing profits',()=>{
  const s=horse(3);s.shares.human=[2,0,0,0];const t=buildHorseDashboard(s,'human').tracks[0]!;
  assert.equal(t.averageCost,null);assert.equal(t.costBasis,null);assert.equal(t.floatingPnl,null);
});

test('horse marker rescales public distances and ranks ties by track without adding a finish rule',()=>{
  const s={...horse(3),positions:[38,38,2,41]},d=buildHorseDashboard(s,'human');
  assert.equal(d.markerEnd,50);assert.deepEqual(d.tracks.map(t=>t.rank),[2,3,4,1]);
  assert.deepEqual(d.tracks.map(t=>t.markerRemaining),[12,12,48,9]);
});

test('horse legal rumors stay unverified until their public round, then truth labels use only revealed events',()=>{
  let s=horse(3);const e=s.events.find(e=>e.round===1&&e.trackIndex===0)!;
  s={...s,intel:{...s.intel,human:[{...e,sourceId:'lin-mo',delta:e.delta===4?-2:4}]}};
  assert.equal(buildHorseDashboard(s,'human').ownIntel[0]!.certainty,'CLAIMED');
  const hiddenChanged={...s,events:s.events.map(x=>({...x,delta:99}))};
  assert.deepEqual(buildHorseDashboard(s,'human'),buildHorseDashboard(hiddenChanged,'human'));
  const resolved=trade(s,'HOLD',0);assert.equal(buildHorseDashboard(resolved,'human').ownIntel[0]!.certainty,'DISPROVED');
});

test('horse fair-view whitelist is invariant under unrevealed event truth, AI intel and sealed orders',()=>{
  const s=trade(horse(6),'BUY',1),expected=buildHorseDashboard(s,'human'),frame=buildHorseLedgerFrame(s,'human');
  const altered:DarkHorseState={...s,events:s.events.map(e=>({...e,delta:777})),intel:Object.fromEntries(s.players.map(p=>[p.id,p.id==='human'?s.intel.human!:s.events.map(e=>({...e,delta:777,sourceId:'SECRET_AI'}))])),orders:{'lin-mo':{...hold,trade:'BUY',quantity:3,push:3}},shareModes:{human:'LIE','lin-mo':'LIE'},claims:[],scores:{human:777},profileSnapshot:{},players:s.players.map(p=>({...p,emotion:'tilt'}))};
  assert.deepEqual(buildHorseDashboard(altered,'human'),expected);assert.deepEqual(buildHorseLedgerFrame(altered,'human'),frame);
  const serialized=JSON.stringify(expected);for(const key of ['plannedBetrayerIds','profileSnapshot','avatarSeed','personality','SECRET_AI','777'])assert.ok(!serialized.includes(key));
});

test('contact ring draws 3–8 finite evenly spaced nodes without any unconfirmed infection identity',()=>{
  for(let n=3;n<=8;n++){
    const d=buildContactDashboard(contact(n),'human');assert.equal(d.nodes.length,n);assert.equal(d.links.length,0);assert.equal(d.initialCarrierCount,n>=7?2:1);
    for(const node of d.nodes){assert.ok(node.x>=0&&node.x<=360&&node.y>=0&&node.y<=330);assert.equal('infected' in node,false);if(node.id!=='human'){assert.equal(node.ownState,undefined);assert.equal(node.test,undefined);}}
  }
});

test('contact undirected edges aggregate repeated public pairs and preserve rounds and player-path flags',()=>{
  let s=contact(4);s={...s,round:4,history:[publicContact(s,1,[['human','lin-mo']]),publicContact(s,2,[['lin-mo','human']]),publicContact(s,3,[[s.players[2]!.id,s.players[3]!.id]]) ]};
  const d=buildContactDashboard(s,'human'),own=d.links.find(l=>l.playerLinked)!;
  assert.equal(d.links.length,2);assert.equal(own.count,2);assert.deepEqual(own.rounds,[1,2]);
  assert.equal(d.nodes.find(n=>n.id==='human')!.contacts,2);assert.equal(d.nodes.find(n=>n.id==='human')!.score,6);
  assert.equal(d.links.filter(l=>!l.playerLinked)[0]!.count,1);
});

test('contact public alone and bye history remain distinct and score uses revealed gains only',()=>{
  let s=contact(3);s={...s,round:3,history:[publicContact(s,1,[],['human'],['lin-mo']),publicContact(s,2,[['human','lin-mo']],[],['lu-xiao'])],scores:{human:999}};
  const d=buildContactDashboard(s,'human'),a=d.nodes.find(n=>n.id==='human')!,b=d.nodes.find(n=>n.id==='lin-mo')!;
  assert.deepEqual(a.aloneRounds,[1]);assert.deepEqual(a.byeRounds,[]);assert.equal(a.score,2);assert.deepEqual(b.byeRounds,[1]);
  assert.equal(buildContactLedgerFrame(s,'human').events.filter(e=>e.actorId==='human'&&e.kind==='alone').length,1);
});

test('contact uses delayed own notification and own sampled tests, marking old negative receipts stale',()=>{
  const original=contact(3),s={...original,round:3,infected:{...original.infected,human:true},knownInfected:{...original.knownInfected,human:false},tests:{human:{'lin-mo':{round:1,infected:false}},'lin-mo':{'lu-xiao':{round:3,infected:true}}}};
  const d=buildContactDashboard(s,'human');assert.equal(d.nodes[0]!.ownState,'HEALTHY');
  assert.deepEqual(d.nodes.find(n=>n.id==='lin-mo')!.test,{round:1,positive:false,stale:true});
  assert.equal(d.nodes.find(n=>n.id==='lu-xiao')!.test,undefined);
});

test('contact strict whitelist ignores all hidden infections, carrier identities, current proposals and NPC tests',()=>{
  let s=contact(6);s={...s,round:2,history:[publicContact(s,1,[['human','lin-mo']])],tests:{human:{'lin-mo':{round:1,infected:false}}}};
  const expected=buildContactDashboard(s,'human'),frame=buildContactLedgerFrame(s,'human');
  const altered:SilentContactState={...s,initialCarrierIds:['human','lin-mo','lu-xiao'],infected:Object.fromEntries(s.players.map(p=>[p.id,!s.infected[p.id]])),knownInfected:Object.fromEntries(s.players.map(p=>[p.id,p.id==='human'?s.knownInfected.human!:!s.knownInfected[p.id]])),choices:{'lin-mo':'human'},drafts:{'lu-xiao':'human'},responses:{'lin-mo>human':true},spread:{human:999},tests:{...s.tests,'lin-mo':{human:{round:2,infected:true}}},profileSnapshot:{},scores:{human:777}};
  assert.deepEqual(buildContactDashboard(altered,'human'),expected);assert.deepEqual(buildContactLedgerFrame(altered,'human'),frame);
  const json=JSON.stringify(expected);for(const key of ['initialCarrierIds','infected','knownInfected','spread','choices','drafts','responses','plannedBetrayerIds'])assert.ok(!json.includes(`"${key}"`),key);
});

test('strategic ledger counts actual trades, pushes and contacts once when frames repeat',()=>{
  let s=horse(3);const orders=Object.fromEntries(s.players.map(p=>[p.id,{...hold,...(p.id==='human'?{trade:'BUY' as const,quantity:1,push:2}:{})}]));s=resolveHorseRound({...s,status:'AWAITING_REVEAL',orders});
  const frame=buildHorseLedgerFrame(s,'human'),summary=aggregateLedger([frame,frame]).find(a=>a.actor.id==='human')!;
  assert.equal(summary.counts.bet,2);assert.deepEqual(summary.bets,[6,2]);assert.deepEqual(summary.chips,[30,21]);
  let c=contact(3);c={...c,history:[publicContact(c,1,[['human','lin-mo']])]};const f=buildContactLedgerFrame(c,'human');assert.equal(aggregateLedger([f,f]).find(a=>a.actor.id==='human')!.counts.contact,1);
});

test('strategic contract facts include only viewer agreements after their public settled round',()=>{
  let s=trade(horse(4),'HOLD',0);s={...s,contracts:[pact('own',['human','lin-mo']),pact('secret',['lu-xiao','xu-ce'])],keptPacts:[{contractId:'own',round:1},{contractId:'secret',round:1},{contractId:'own',round:2}],breaches:[{contractId:'secret',round:1,betrayerId:'lu-xiao'}]};
  const frame=buildHorseLedgerFrame(s,'human');assert.equal(frame.events.filter(e=>e.kind==='pact_kept').length,2);assert.equal(frame.events.filter(e=>e.kind==='pact_broken').length,0);assert.ok(!JSON.stringify(frame).includes('secret'));
  const altered={...s,contracts:s.contracts.map(c=>({...c,plannedBetrayerIds:['lin-mo']}))};assert.deepEqual(buildHorseLedgerFrame(altered,'human'),frame);
});

test('strategic old engine snapshots need no new visualization fields and adapters preserve original data',()=>{
  for(const s of [trade(horse(3),'BUY',1),contact(3)] as const){
    const before=JSON.stringify(s),loaded=JSON.parse(before);
    if(s.gameId==='darkHorseRace')assert.deepEqual(buildHorseDashboard(s,'human'),buildHorseDashboard(loaded,'human'));
    else assert.deepEqual(buildContactDashboard(s,'human'),buildContactDashboard(loaded,'human'));
    assert.equal(JSON.stringify(s),before);
  }
  assert.throws(()=>buildHorseDashboard(horse(),'unknown'));assert.throws(()=>buildContactDashboard(contact(),'unknown'));
});

test('strategic SVG panels render public series, physical tracks and neutral unknown nodes without raw secrets',()=>{
  const hs=trade(horse(3),'BUY',1),horseMarkup=renderToStaticMarkup(createElement(HorseDashboardPanel,{data:buildHorseDashboard(hs,'human')}));
  assert.match(horseMarkup,/四赛道已公开股价折线图/);assert.match(horseMarkup,/像素行情盘口/);assert.match(horseMarkup,/暗股赛马可视化仪表盘/);assert.match(horseMarkup,/标尺端不代表获胜阈值/);assert.equal((horseMarkup.match(/class="sv3-race-lane"/g)??[]).length,4);assert.equal((horseMarkup.match(/<polyline /g)??[]).length,4);
  const cs=contact(8),contactMarkup=renderToStaticMarkup(createElement(ContactDashboardPanel,{data:buildContactDashboard(cs,'human')}));
  assert.match(contactMarkup,/已结算轮次的公开环形接触网/);assert.equal((contactMarkup.match(/感染状态：未确认/g)??[]).length,7);assert.ok(!contactMarkup.includes('initialCarrierIds'));assert.ok(!contactMarkup.includes('knownInfected'));
});
