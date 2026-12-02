import test from 'node:test';
import assert from 'node:assert/strict';
import {createV2SeasonPlayers} from '../src/data/npcs';
import {createRelationshipMatrix} from '../src/ai/relationships';
import {createBackground} from '../src/v32/backgrounds';
import {backgroundLeaderPressure,publicLeaderThreat} from '../src/v2/difficulty';
import {createAuction} from '../src/minigames/blindAuction/engine';
import {buildAuctionObservation,chooseAuctionBid} from '../src/minigames/blindAuction/ai';
import {createMinorityGame,buildMinorityObservation} from '../src/minigames/minorityGame/engine';
import {chooseMinorityVote,scoreMinorityVotes} from '../src/minigames/minorityGame/ai';
import {createNewMain,buildNewMainObservation,chooseNewMain} from '../src/m3/mainEngine';
import {createDarkHorse,buildHorseObservation,chooseHorseOrder,isHorseOrderLegal} from '../src/minigames/darkHorseRace/engine';
import {createPsyche} from '../src/v3/psychology/engine';
import {createSilentContact,getSilentContactObservation,chooseContactAcceptance,chooseContactInvitation} from '../src/minigames/silentContact/engine';
import {createFormulaRush,buildFormulaObservation,chooseFormulaBid,scoreFormulaPicks,type FormulaCard} from '../src/minigames/formulaRush/engine';
import {createTrackedRng} from '../src/v2/random';
import type {DifficultyLevel} from '../src/v2/types';
import type {MainMatchInitContext} from '../src/v2/pluginTypes';
import type {Player,PieceItem} from '../src/types/game';

const coin=(id:string):PieceItem=>({id,source:'TRADE',glyphId:'NONE',isFlipped:false,rotation:0});
const roster=(active=false):Player[]=>createV2SeasonPlayers(8,()=>.4).slice(0,3).map(p=>({...p,psyche:undefined,personality:{logic:.6,risk:.5,loyalty:.2,vengeance:.5},...(p.isHuman&&active?{background:createBackground('insolvency_risk')}:{})}));
function context(active=false,difficulty:DifficultyLevel='rookie'):MainMatchInitContext&{allowExpandedPlayers:true} {
  const players=roster(active);return {players,relationships:createRelationshipMatrix(players),contracts:[],socialSignals:[],day:2,matchId:'public-risk-pressure',difficulty,allowExpandedPlayers:true};
}
const scores=(players:readonly Player[])=>Object.fromEntries(players.map(p=>[p.id,p.isHuman?4:0]));
const npc=(players:readonly Player[])=>players.find(p=>!p.isHuman)!;

test('risk pressure only uses an explicitly active, surviving, strictly leading human and complete public scores',()=>{
  const players=roster(true),id=npc(players).id;
  assert.equal(backgroundLeaderPressure(players,'human'),0);
  assert.ok(publicLeaderThreat(players,id,scores(players))!.weight>0);
  assert.equal(publicLeaderThreat(players,'human',scores(players)),undefined);
  assert.equal(publicLeaderThreat(players,id,{human:9}),undefined);
  assert.equal(publicLeaderThreat(players,id,Object.fromEntries(players.map(p=>[p.id,4]))),undefined);
  const inactive=players.map(p=>p.isHuman?{...p,background:{...p.background!,active:false}}:p);
  assert.equal(publicLeaderThreat(inactive,id,scores(players)),undefined);
  assert.equal(publicLeaderThreat(players.map(p=>p.isHuman?{...p,isAlive:false}:p),id,scores(players)),undefined);
  const wealthy=players.map(p=>p.isHuman?{...p,pieces:[coin('1')]}:p);
  assert.ok(publicLeaderThreat(wealthy,id)!.weight>0);
  Object.defineProperty(wealthy[0],'hand',{get(){throw Error('private hand read');}});
  assert.ok(publicLeaderThreat(wealthy,id)!.weight>0);
});

for(const difficulty of ['rookie','pro','god'] as const){
  test(`risk public score lead raises actual auction contest bids at ${difficulty}`,()=>{
    const get=(active:boolean)=>{const s=createAuction(context(active,difficulty));s.scores=scores(s.players);s.declarations={human:true};return chooseAuctionBid(buildAuctionObservation(s,npc(s.players).id),npc(s.players),()=>.5);};
    const before=get(false),after=get(true),old=before.probabilities.find(p=>p.action.strategy==='PRESSURE')!,next=after.probabilities.find(p=>p.action.strategy==='PRESSURE')!;
    assert.ok(next.utility>old.utility);assert.ok(next.action.bid>old.action.bid);
  });
  test(`risk public score lead crowds the announced minority camp at ${difficulty}`,()=>{
    const get=(active:boolean)=>{const s=createMinorityGame(context(active,difficulty));s.scores=scores(s.players);s.declarations=Object.fromEntries(s.players.map(p=>[p.id,p.isHuman?'A':'B']));return buildMinorityObservation(s,npc(s.players).id);};
    const before=get(false),after=get(true),a=(o:ReturnType<typeof get>)=>scoreMinorityVotes(o).candidates.find(c=>c.action==='A')!.utility;
    assert.ok(a(after)>a(before));assert.ok(after.relations.human!.grudge>before.relations.human!.grudge);
    assert.ok(chooseMinorityVote(after,()=>.5).probabilities.find(p=>p.action==='A')!.probability>chooseMinorityVote(before,()=>.5).probabilities.find(p=>p.action==='A')!.probability);
  });
  test(`risk lead changes actual commons decisions and tightens mean competition at ${difficulty}`,()=>{
    const get=(active:boolean,game:'commonsPlunder'|'goldenMean')=>{const s=createNewMain(game,context(active,difficulty));s.scores=scores(s.players);return buildNewMainObservation(s,npc(s.players).id);};
    const before=get(false,'commonsPlunder'),after=get(true,'commonsPlunder');
    const rate=(o:typeof before)=>Array.from({length:100},(_,i)=>chooseNewMain(o,()=>i/100)).filter(x=>x==='RAID').length;
    assert.ok(rate(after)>rate(before));
    assert.notEqual(chooseNewMain(get(true,'goldenMean'),()=>.7),chooseNewMain(get(false,'goldenMean'),()=>.7));
  });
  test(`risk public portfolio lead changes actual horse pushing at ${difficulty}`,()=>{
    const get=(active:boolean)=>{const s=createDarkHorse(context(active,difficulty),()=>.4);s.cash.human=40;s.intel[npc(s.players).id]=[];return buildHorseObservation(s,npc(s.players).id);};
    assert.ok(chooseHorseOrder(get(true),()=>.9).push>chooseHorseOrder(get(false),()=>.9).push);
    assert.ok(chooseHorseOrder(get(true),()=>.9).push<=3);
  });
  test(`risk public lead encourages healthy contact rivals to deny points at ${difficulty}`,()=>{
    const get=(active:boolean)=>{const s=createSilentContact(context(active,difficulty),()=>.4);s.scores=scores(s.players);s.knownInfected[npc(s.players).id]=false;return getSilentContactObservation(s,npc(s.players).id);};
    const before=get(false),after=get(true);
    assert.equal(chooseContactInvitation(before,()=>.5),'human');assert.notEqual(chooseContactInvitation(after,()=>.5),'human');
    assert.equal(chooseContactAcceptance(before,'human',()=>.5),true);assert.equal(chooseContactAcceptance(after,'human',()=>.5),false);
  });
  test(`risk public lead raises formula public symbol denial priority at ${difficulty}`,()=>{
    const get=(active:boolean)=>{const s=createFormulaRush(context(active,difficulty),()=>.4),id=npc(s.players).id;s.scores=scores(s.players);s.target=10;s.hands[id]=[{id:'five',kind:'NUMBER',value:5},{id:'two',kind:'NUMBER',value:2},{id:'plus',kind:'OPERATOR',value:'+'}];s.pool=[{id:'times',kind:'OPERATOR',value:'×'}];return buildFormulaObservation(s,id);};
    const before=get(false),after=get(true);before.publicHands.human=[{id:'public-five',kind:'NUMBER',value:5},{id:'public-two',kind:'NUMBER',value:2},{id:'public-plus',kind:'OPERATOR',value:'+'}];after.publicHands.human=structuredClone(before.publicHands.human);assert.ok(scoreFormulaPicks(after,()=>.5)[0]!.utility>scoreFormulaPicks(before,()=>.5)[0]!.utility);assert.equal(chooseFormulaBid(after,()=>.5).cardId,'times');assert.equal(chooseFormulaBid(after,()=>.5).amount,0);
  });
}

test('fog blocks score-based leader pressure in both scoring games, while visible piece wealth still counts',()=>{
  for(const game of ['commonsPlunder','goldenMean'] as const){const ctx=context(true),s=createNewMain(game,{...ctx,modifier:{id:'fog',name:'盲盘迷雾',description:'',appliesTo:'main',hideMidStats:true}});s.scores=scores(s.players);
    assert.equal(buildNewMainObservation(s,npc(s.players).id).leaderThreat,undefined);
    s.players.find(p=>p.isHuman)!.pieces=[coin('public')];assert.ok(buildNewMainObservation(s,npc(s.players).id).leaderThreat);
  }
});

test('horse collapse plus switch signal never produces an illegal four-chip push, with or without experience',()=>{
  for(const active of [false,true])for(const betrayal of [false,true]){
    const ctx=context(active),id=npc(ctx.players).id,s=createDarkHorse(ctx,()=>.4);s.cash.human=40;
    s.players=s.players.map(p=>p.id===id?{...p,psyche:{...createPsyche(p),panic:100}}:p);
    s.contracts=[{id:'switch-pact',members:['human',id],dayCreated:2,scope:'NO_ATTACK',isBroken:false,plannedBetrayerIds:betrayal?[id]:[],tactical:{proposalId:'switch-proposal',type:'horse_pool',roundsCovered:5,signal:'switch',trackIndex:0}}];
    const order=chooseHorseOrder(buildHorseObservation(s,id),()=>.9);assert.equal(order.push,3);assert.equal(isHorseOrderLegal(s,id,order),true);
  }
});

test('all seven pressure paths ignore sealed choices, undisclosed events, other hands and infections',()=>{
  const ctx=context(true),id=npc(ctx.players).id,forbid=(value:object,key:string)=>Object.defineProperty(value,key,{get(){throw Error(`private ${key} read`);}});
  const auction=createAuction(ctx);auction.scores=scores(ctx.players);forbid(auction,'bids');assert.ok(buildAuctionObservation(auction,id).leaderThreat);
  const minority=createMinorityGame(ctx);minority.scores=scores(ctx.players);forbid(minority,'votes');forbid(minority,'ghosts');assert.ok(buildMinorityObservation(minority,id).leaderThreat);
  for(const game of ['commonsPlunder','goldenMean'] as const){const s=createNewMain(game,ctx);s.scores=scores(ctx.players);forbid(s,'choices');assert.ok(buildNewMainObservation(s,id).leaderThreat);}
  const horse=createDarkHorse(ctx,()=>.4);horse.cash.human=40;forbid(horse,'events');forbid(horse,'orders');const intel=horse.intel;horse.intel=new Proxy(intel,{get(target,key:string){if(key!==id)throw Error('other private intel read');return target[key];}});assert.ok(buildHorseObservation(horse,id).leaderThreat);
  const contact=createSilentContact(ctx,()=>.4);contact.scores=scores(ctx.players);forbid(contact,'infected');forbid(contact,'choices');assert.ok(getSilentContactObservation(contact,id).leaderThreat);
  const formula=createFormulaRush(ctx,()=>.4);formula.scores=scores(ctx.players);forbid(formula,'bids');const ultimates=formula.ultimates;formula.ultimates=new Proxy(ultimates,{get(target,key:string):FormulaCard{if(key!==id)throw Error('other hidden ultimate read');return target[key]!;}});assert.ok(buildFormulaObservation(formula,id).leaderThreat);
});

test('without an active experience every actual AI path keeps exactly its prior decision and RNG consumption',()=>{
  for(const difficulty of ['rookie','pro','god'] as const){
    const normal=context(false,difficulty),inactive=context(true,difficulty);inactive.players[0]!.background!.active=false;
    const decisions=(ctx:MainMatchInitContext)=>{
      const stream=createTrackedRng(529),id=npc(ctx.players).id;
      const a=createAuction(ctx);a.scores=scores(ctx.players);a.declarations={human:true};
      const m=createMinorityGame(ctx);m.scores=scores(ctx.players);m.declarations={human:'A',[id]:'B'};
      const c=createNewMain('commonsPlunder',ctx),g=createNewMain('goldenMean',ctx);c.scores=scores(ctx.players);g.scores=scores(ctx.players);
      const h=createDarkHorse(ctx,stream.next),s=createSilentContact(ctx,stream.next),f=createFormulaRush(ctx,stream.next);s.scores=scores(ctx.players);f.scores=scores(ctx.players);
      const outcomes=[chooseAuctionBid(buildAuctionObservation(a,id),npc(a.players),stream.next),chooseMinorityVote(buildMinorityObservation(m,id),stream.next),chooseNewMain(buildNewMainObservation(c,id),stream.next),chooseNewMain(buildNewMainObservation(g,id),stream.next),chooseHorseOrder(buildHorseObservation(h,id),stream.next),chooseContactInvitation(getSilentContactObservation(s,id),stream.next),chooseFormulaBid(buildFormulaObservation(f,id),stream.next)];
      return {outcomes,step:stream.getStep()};
    };
    assert.deepEqual(decisions(normal),decisions(inactive));assert.deepEqual(decisions(normal),decisions(normal));
  }
});
