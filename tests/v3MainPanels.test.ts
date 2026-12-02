import assert from 'node:assert/strict';
import test from 'node:test';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {createSeasonPlayers} from '../src/data/npcs';
import {createRelationshipMatrix} from '../src/ai/relationships';
import {createAuction,resolveAuctionRound} from '../src/minigames/blindAuction/engine';
import {createMinorityGame} from '../src/minigames/minorityGame/engine';
import {createNewMain,type NewMainState} from '../src/m3/mainEngine';
import {createFormulaRush,formulaHand,prepareFormulaDraft,lockFormulaPick,availableFormulaPool,lockFormulaExpression,resolveFormulaRound,type FormulaRushState} from '../src/minigames/formulaRush/engine';
import {createSeededRng} from '../src/utils/rng';
import {getModifier} from '../src/m6/modifiers';
import type {SecretContract} from '../src/types/social';
import {buildAuctionDashboard,buildMinorityDashboard,buildCommonsDashboard,buildGoldenDashboard,buildFormulaDashboard,readOwnMinorityVotes,buildAuctionLedgerFrame,buildMinorityLedgerFrame,buildCommonsLedgerFrame,buildGoldenLedgerFrame,buildFormulaLedgerFrame} from '../src/v3/mainAdapters';
import {AuctionPanel,MinorityPanel,CommonsPanel,GoldenPanel,FormulaPanel} from '../src/v3/MainPanels';

function context(n=6){const players=createSeasonPlayers().slice(0,n);return {players,contracts:[] as SecretContract[],relationships:createRelationshipMatrix(players),socialSignals:[],day:1,matchId:'v3-main-test',difficulty:'pro' as const,allowExpandedPlayers:true,rngSeed:18};}
function auction(){const s=createAuction(context());return resolveAuctionRound({...s,status:'AWAITING_REVEAL',bids:Object.fromEntries(s.players.map((p,i)=>[p.id,[12,12,9,4,2,0][i]!]))});}
function commons():NewMainState{const s=createNewMain('commonsPlunder',context()),choices=Object.fromEntries(s.players.map((p,i)=>[p.id,['BUILD','BUILD','RAID','RAID','FARM','BUILD'][i] as 'BUILD'|'RAID'|'FARM'])),gains=Object.fromEntries(s.players.map((p,i)=>[p.id,[4,4,0,0,2,4][i]!]));return {...s,round:2,status:'ROUND_RESULT',scores:gains,history:[{round:1,choices,gains,invalidIds:[],summary:'公开结算'}]};}
function golden():NewMainState{const s=createNewMain('goldenMean',context(4)),values=[16,16,20,28],choices=Object.fromEntries(s.players.map((p,i)=>[p.id,values[i]!])),gains=Object.fromEntries(s.players.map((p,i)=>[p.id,i===0?2:0]));return {...s,round:3,status:'ROUND_RESULT',scores:gains,history:[{round:3,target:16,choices,gains,invalidIds:[s.players[1]!.id],summary:'公开数值'}]};}
function formula():FormulaRushState{return createFormulaRush(context(3),createSeededRng(18));}
function pact(id:string,members:[string,string]):SecretContract{return {id,members,scope:'NO_ATTACK',dayCreated:1,isBroken:false,plannedBetrayerIds:[members[1]]};}

test('auction chart uses the highest unique clearing price, separate from cancelled top bids',()=>{
  const s=auction(),d=buildAuctionDashboard(s);assert.equal(d.history[0]!.price,9);assert.equal(d.history[0]!.highest,12);assert.equal(d.history[0]!.points,26);assert.equal(d.lots[0]!.points,26);assert.ok(d.lots.slice(1).every(l=>l.points===null));
  assert.deepEqual(d.history[0]!.bids.map(b=>b.band),['HIGH','HIGH','MID','LOW','LOW','LOW']);assert.equal(d.actors[0]!.chips,18);assert.equal(d.lots.length,5);
});
test('auction chart cannot disclose sealed bids, private personalities or planned betrayals',()=>{
  const s=auction(),changed=structuredClone(s);changed.bids={human:999};changed.players[1]!.personality.risk=.123456;changed.contracts=[pact('hidden-contract',[s.players[1]!.id,s.players[2]!.id])];changed.hiddenLots[1]!.trueValue=998877;changed.hiddenLots[1]!.clues[s.players[1]!.id]={kind:'RANGE',min:44,max:49};
  assert.deepEqual(buildAuctionDashboard(s),buildAuctionDashboard(changed));assert.deepEqual(buildAuctionLedgerFrame(s,'human'),buildAuctionLedgerFrame(changed,'human'));
});
test('auction legal peek exposes its band but never the sealed numeric bid',()=>{
  const s=auction();s.peekInfo={round:s.round,targetId:s.players[1]!.id,band:'高 11+'};s.bids[s.players[1]!.id]=29;
  assert.deepEqual(buildAuctionDashboard(s).clue,{round:1,targetId:s.players[1]!.id,band:'高 11+'});
});
test('minority matrix preserves anonymity and only records the viewer own submitted vote',()=>{
  const s=createMinorityGame(context());s.history=[{round:1,counts:{A:2,B:4},survivorIds:['human'],eliminatedIds:[],outcome:'MINORITY'}];
  const d=buildMinorityDashboard(s,'human',[{round:1,side:'B'}]);assert.deepEqual([d.history[0]!.a,d.history[0]!.b,d.history[0]!.minority],[2,4,'A']);
  assert.equal(d.history[0]!.votes.find(v=>v.id==='human')!.side,'B');assert.ok(d.history[0]!.votes.filter(v=>v.id!=='human').every(v=>v.side===null));
  const changed=structuredClone(s);changed.votes=Object.fromEntries(s.players.map(p=>[p.id,'A']));changed.ghosts={human:'B'};
  assert.deepEqual(buildMinorityDashboard(s,'human'),buildMinorityDashboard(changed,'human'));assert.deepEqual(buildMinorityLedgerFrame(s,'human'),buildMinorityLedgerFrame(changed,'human'));
});
test('legacy minority own-vote history safely defaults to unknown and malformed optional data is ignored',()=>{
  assert.deepEqual(readOwnMinorityVotes(undefined),[]);assert.deepEqual(readOwnMinorityVotes({round:1}),[]);
  assert.deepEqual(readOwnMinorityVotes([{round:1,side:'A',secret:'discard'},{round:0,side:'B'},{round:1,side:'C'},null]),[{round:1,side:'A'}]);
  const s=createMinorityGame(context());s.history=[{round:1,counts:{A:3,B:3},survivorIds:[],eliminatedIds:[],outcome:'REVOTE'}];
  assert.ok(buildMinorityDashboard(s,'human').history[0]!.votes.every(v=>v.side===null));assert.equal(buildMinorityDashboard(s,'human').history[0]!.minority,null);
});
test('commons chart calculates the public pool and flags every conflicting raider',()=>{
  const d=buildCommonsDashboard(commons());assert.equal(d.history[0]!.pool,16);assert.equal(d.history[0]!.yield,14);assert.equal(d.history[0]!.choices.filter(c=>c.conflict).length,2);
  assert.equal(d.history[0]!.choices.filter(c=>c.choice==='BUILD').length,3);assert.equal(d.actors[0]!.score,4);
});
test('commons fog redacts all midgame scoring, gain and pool data in charts and ledger',()=>{
  const s=commons();s.modifier=getModifier('fog');const changed=structuredClone(s);changed.scores={human:771001};changed.history[0]!.gains={human:771002};
  const d=buildCommonsDashboard(s);assert.equal(d.fog,true);assert.ok(d.actors.every(a=>a.score===null));assert.equal(d.history[0]!.pool,null);assert.equal(d.history[0]!.yield,null);assert.ok(d.history[0]!.choices.every(c=>c.gain===null));
  assert.deepEqual(d,buildCommonsDashboard(changed));assert.deepEqual(buildCommonsLedgerFrame(s,'human'),buildCommonsLedgerFrame(changed,'human'));
  const html=renderToStaticMarkup(createElement(CommonsPanel,{data:buildCommonsDashboard(changed)}));assert.ok(!html.includes('771001')&&!html.includes('771002'));assert.match(html,/遮蔽/);
  assert.equal(buildCommonsDashboard({...s,status:'FINISHED'}).actors[0]!.score,4);
});
test('commons never exposes current sealed choices, protection ownership or hidden plans',()=>{
  const s=commons(),changed=structuredClone(s);changed.choices={human:'RAID'};changed.protectionIds=[s.players[1]!.id];changed.profileSnapshot={bluffsAttempted:900001};changed.contracts=[pact('secret',[s.players[1]!.id,s.players[2]!.id])];
  assert.deepEqual(buildCommonsDashboard(s),buildCommonsDashboard(changed));assert.deepEqual(buildCommonsLedgerFrame(s,'human'),buildCommonsLedgerFrame(changed,'human'));
});
test('golden number-axis data uses only revealed targets and marks collision and exact hit independently',()=>{
  const d=buildGoldenDashboard(golden());assert.equal(d.history[0]!.target,16);assert.equal(d.history[0]!.choices[0]!.exact,true);assert.equal(d.history[0]!.choices[1]!.collision,true);assert.equal(d.history[0]!.choices[1]!.exact,false);assert.deepEqual(d.rules,{collision:true,exactDouble:true});
});
test('golden chart and ledger ignore current numbers and other players private peeks',()=>{
  const s=golden(),changed=structuredClone(s);changed.choices={human:998877};changed.peek[s.players[1]!.id]={targetId:'human',band:'秘密范围'};
  assert.deepEqual(buildGoldenDashboard(s),buildGoldenDashboard(changed));assert.deepEqual(buildGoldenLedgerFrame(s,'human'),buildGoldenLedgerFrame(changed,'human'));
  s.peek.human={targetId:s.players[1]!.id,band:'低 0–33'};assert.equal(buildGoldenDashboard(s).clue?.band,'低 0–33');
});
test('golden fog preserves public numeric choices without leaking scores or round gains',()=>{
  const s=golden();s.modifier=getModifier('fog');const d=buildGoldenDashboard(s);assert.equal(d.history[0]!.choices[0]!.value,16);assert.ok(d.actors.every(a=>a.score===null));assert.ok(d.history[0]!.choices.every(c=>c.gain===null));
});
test('formula dashboard includes own ultimate and never opens rival ultimates or sealed expressions',()=>{
  const s=formula(),changed=structuredClone(s),npc=s.players[1]!.id;changed.ultimates[npc]={id:'hidden-SECRET',kind:'NUMBER',value:99991};changed.expressions[npc]=['hidden-EXPRESSION'];changed.bids[npc]={cardId:'hidden-LOT',amount:99992};changed.awards[npc]='hidden-LOT';
  assert.deepEqual(buildFormulaDashboard(s,'human',32),buildFormulaDashboard(changed,'human',32));assert.deepEqual(buildFormulaLedgerFrame(s,'human'),buildFormulaLedgerFrame(changed,'human'));
  const d=buildFormulaDashboard(s,'human',s.target+2);assert.equal(d.distance,2);assert.deepEqual(d.hand,formulaHand(s,'human'));assert.deepEqual(d.hand.at(-1),s.ultimates.human);assert.equal(d.pool.length,s.pool.length);assert.ok(d.pool.every(c=>c.awardedTo===null));assert.equal(buildFormulaDashboard(s,'human',Infinity).preview,null);
  const serialized=JSON.stringify(buildFormulaDashboard(changed,'human',32));for(const canary of ['hidden-SECRET','99991','hidden-EXPRESSION','hidden-LOT','99992'])assert.ok(!serialized.includes(canary));
  changed.ultimates=new Proxy(changed.ultimates,{get(target,key:string){if(key!=='human')throw Error('rival secret ultimate read');return target[key];}});assert.doesNotThrow(()=>buildFormulaDashboard(changed,'human'));assert.doesNotThrow(()=>buildFormulaLedgerFrame(changed,'human'));
});

test('formula public picks reveal allocation immediately and settled history reveals expressions at zero bid cost',()=>{
  let s=formula();const rng=createSeededRng(31),first=s.pool[0]!.id;
  assert.equal(buildFormulaDashboard(s,'human').pool[0]!.awardedTo,null);s=lockFormulaPick(prepareFormulaDraft(s,rng),'human',first,rng);
  assert.equal(s.auctionResolved,false);assert.equal(buildFormulaDashboard(s,'human').pool[0]!.awardedTo,'human');assert.ok(!availableFormulaPool(s).some(c=>c.id===first));
  while(s.status==='CHOOSING')s=lockFormulaPick(s,'human',availableFormulaPool(s)[0]!.id,rng);
  assert.equal(buildFormulaDashboard(s,'human').history.length,0);s=lockFormulaExpression(s,'human',[s.hands.human![0]!.id]);assert.equal(buildFormulaDashboard(s,'human').history.length,0);s=resolveFormulaRound(s);
  assert.equal(buildFormulaDashboard(s,'human').history[0]!.results[0]!.text,s.history[0]!.expressions.human!.text);const ledger=buildFormulaLedgerFrame(s,'human');assert.equal(ledger.events.filter(e=>e.kind==='bid').length,3);assert.ok(ledger.events.filter(e=>e.kind==='bid').every(e=>e.value===0));assert.equal(ledger.events.filter(e=>e.kind==='play').length,3);
});

test('ledger includes only viewer-known contracts resolved in public history and strips betrayal planning',()=>{
  const s=commons(),npc=s.players[1]!.id,other=s.players[2]!.id;s.contracts=[pact('own',['human',npc]),pact('secret',[npc,other])];
  s.breaches=[{contractId:'own',betrayerId:npc,round:1},{contractId:'secret',betrayerId:other,round:1},{contractId:'own',betrayerId:npc,round:3}];s.keptPacts=[{contractId:'own',round:1},{contractId:'secret',round:1}];
  const f=buildCommonsLedgerFrame(s,'human');assert.equal(f.events.filter(e=>e.kind==='pact_broken').length,1);assert.equal(f.events.filter(e=>e.kind==='pact_kept').length,2);assert.ok(!JSON.stringify(f).includes('plannedBetrayerIds'));assert.ok(!f.events.some(e=>e.id.includes('secret')));
});
test('all five native main dashboards render accessible charts without revealing current private choices',()=>{
  const a=auction(),m=createMinorityGame(context()),c=commons(),g=golden(),f=formula();
  for(const [Component,data,label] of [[AuctionPanel,buildAuctionDashboard(a),'竞拍战场仪表盘'],[MinorityPanel,buildMinorityDashboard(m,'human'),'少数决历史投票矩阵'],[CommonsPanel,buildCommonsDashboard(c),'公地历史选择色块矩阵'],[GoldenPanel,buildGoldenDashboard(g),'黄金均数目标轨迹与公开报数数轴'],[FormulaPanel,buildFormulaDashboard(f,'human',30),'公式竞逐目标标尺']] as const){
    const html=renderToStaticMarkup(createElement(Component as React.ComponentType<{data:unknown}>,{data}));assert.match(html,new RegExp(label));assert.ok(!html.includes('plannedBetrayerIds'));
  }
});
