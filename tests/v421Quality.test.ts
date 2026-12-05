import test from 'node:test';
import assert from 'node:assert/strict';
import {createV2SeasonPlayers,V2_CONTESTANT_PRESETS} from '../src/data/npcs';
import {createConfiguredSeason} from '../src/season/engine';
import {createSeasonConfig} from '../src/v2/types';
import {ensureM2} from '../src/m2/engine';
import {negotiationAcceptedWeight} from '../src/m2/negotiation';
import {enableM5Plugins} from '../src/m5/register';
import {createPsyche,evolvePsyche} from '../src/v3/psychology/engine';
import {createInsightRuntime,performMindAction,type MindAction,type MindActor} from '../src/v3/psychology/mindReading';
import {activateBackground,recordBackgroundBurn,refundBackgroundWin,revealAuditorClue} from '../src/v32/backgroundCampaign';
import {BACKGROUND_IDS,BACKGROUNDS,BACKGROUND_PUBLIC_PRESENTATION,LEGACY_BACKGROUND_MAP,activeBackground,backgroundInitialResource,createBackground,getBackgroundPresentation,protagonistRoster,readBackground} from '../src/v32/backgrounds';
import {evolveBackgroundPsyche} from '../src/v32/psychePerks';

enableM5Plugins();
const season=()=>ensureM2(createConfiguredSeason('quality-421',createSeasonConfig('grand_5d','pro',421)));
const actor=():MindActor=>{
  const target=createV2SeasonPlayers(8,()=>.4)[1]!;
  return {...target,psyche:{...createPsyche(target),panic:95}};
};
const action=(target:MindActor,kind:'INSIGHT'|'PROBE',round=1):MindAction=>({kind,actorId:target.id,token:`quality-${kind}-${round}`,round,day:1,gameId:'blackAndWhite',seed:421,betweenRounds:true,probeType:'question_hand',background:{id:'insolvency_risk',deathMatch:true}});

test('three potato qualities keep the existing build IDs and legacy aliases',()=>{
  assert.deepEqual(BACKGROUND_IDS,['forensic_auditor','debt_broker','insolvency_risk']);
  assert.deepEqual(BACKGROUNDS.map(item=>item.id),BACKGROUND_IDS);
  assert.deepEqual(BACKGROUNDS.map(item=>item.title),['高山带泥薯','菜场特价薯','货架磕碰薯']);
  assert.deepEqual(BACKGROUNDS.map(item=>item.badge),['mud','price','bruise']);
  assert.deepEqual(LEGACY_BACKGROUND_MAP,{surgery:'insolvency_risk',vindication:'forensic_auditor',inheritance:'debt_broker'});
});

test('public presentation resolves old motivations without activating or rewriting a saved build',()=>{
  for(const [legacy,id] of Object.entries(LEGACY_BACKGROUND_MAP)){
    const state={...createBackground(id),active:false,applied:true,brokerWaiverUsed:true,refundUsed:true,burnMatchIds:['paid-match'],clueDays:[1],eventIds:['old-receipt']};
    const before=JSON.stringify(state),display=BACKGROUND_PUBLIC_PRESENTATION[id];
    assert.equal(getBackgroundPresentation(legacy),display);
    assert.equal(getBackgroundPresentation(id),display);
    assert.equal(getBackgroundPresentation(state),display);
    assert.equal(JSON.stringify(state),before);
    assert.deepEqual(readBackground(JSON.parse(before)),state);
    assert.equal(activeBackground({...createV2SeasonPlayers(8,()=>.4)[0]!,background:state}),undefined);
  }
  for(const invalid of [undefined,null,'unknown','__proto__','constructor',42,{},[],{id:'other'}])assert.equal(getBackgroundPresentation(invalid),undefined);
});

test('potato origin, marks and dossiers contain no former human career or invented panic immunity',()=>{
  for(const item of BACKGROUNDS){
    assert.ok(item.subtitle.length>0&&item.markName.length>0);
    const text=JSON.stringify(item);
    assert.doesNotMatch(text,/陈砚|商业财务|审计员|债务调解|破产清算|灰鲸保理|连带担保/);
    assert.match(item.profileStages.surface,/黄皮土豆/);
    assert.ok(item.profileStages.surface.includes(item.title));
  }
  assert.doesNotMatch(JSON.stringify(getBackgroundPresentation('insolvency_risk')),/抗恐慌|恐慌免疫|自身恐慌|降低恐慌/);
});

test('generic protagonist display keeps the existing codename and tie-order projection',()=>{
  const before=JSON.stringify(V2_CONTESTANT_PRESETS),projected=protagonistRoster(V2_CONTESTANT_PRESETS),human=projected.find(p=>p.isHuman)!;
  assert.equal(human.id,'human');
  assert.equal(human.name,'黄皮土豆');
  assert.equal(human.codename,'07');
  assert.equal(human.roleTitle,'品相待核验');
  assert.deepEqual(projected.map(p=>p.codename),['07','01','02','03','04','05','06','08']);
  assert.deepEqual(projected.map(p=>p.id),V2_CONTESTANT_PRESETS.map(p=>p.id));
  assert.deepEqual(projected.map(p=>p.personality),V2_CONTESTANT_PRESETS.map(p=>p.personality));
  assert.equal(JSON.stringify(V2_CONTESTANT_PRESETS),before);
  assert.equal('background' in human,false);
});

test('chosen-quality display preserves the player state and receipts',()=>{
  for(const item of BACKGROUNDS){
    const players=createV2SeasonPlayers(8,()=>.4),background={...createBackground(item.id),brokerWaiverUsed:true,burnMatchIds:['old-paid-match']};
    const input=players.map(p=>p.isHuman?{...p,background}:p),before=JSON.stringify(input),output=protagonistRoster(input),human=output.find(p=>p.isHuman)!;
    assert.equal(human.roleTitle,item.title);
    assert.equal(human.debtLabel,item.debtLabel);
    assert.deepEqual(human.profileStages,item.profileStages);
    assert.equal(human.background,background);
    assert.deepEqual(output.map(p=>[p.id,p.pieces,p.tempChips,p.personality,p.memory,p.isAlive]),input.map(p=>[p.id,p.pieces,p.tempChips,p.personality,p.memory,p.isAlive]));
    assert.equal(JSON.stringify(input),before);
  }
});

test('mud quality still grants only one insight and the original directed trust cost once',()=>{
  const before=season(),next=activateBackground(before,'forensic_auditor');
  for(const difficulty of ['rookie','pro','god'] as const)assert.equal(createInsightRuntime('mud',difficulty,{id:'forensic_auditor'}).insightRemaining,createInsightRuntime('mud',difficulty).insightRemaining+1);
  for(const npc of next.players.filter(p=>!p.isHuman))assert.equal(next.relationships[npc.id]!.human!.trust,before.relationships[npc.id]!.human!.trust-8);
  assert.equal(next.background!.clues!.length,1);
  assert.equal(revealAuditorClue(next),next);
  assert.equal(next.actionPoints,before.actionPoints);
  assert.equal(next.rngStep,before.rngStep);
  assert.equal(activateBackground(next,'debt_broker'),next);
});

test('price quality keeps the original twelve-percent weight and first-day ten-percent resource cost',()=>{
  const next=activateBackground(season(),'debt_broker'),human=next.players.find(p=>p.isHuman)!,npc=next.players.find(p=>!p.isHuman)!;
  assert.equal(negotiationAcceptedWeight(100,next,human),112.00000000000001);
  assert.equal(negotiationAcceptedWeight(100,next,npc),100);
  assert.equal(backgroundInitialResource(human,35,1),31);
  assert.equal(backgroundInitialResource(human,35,2),35);
  assert.equal(backgroundInitialResource(npc,35,1),35);
  assert.equal(next.background!.brokerWaiverUsed,false);
});

test('bruise quality reads opponent panic and keeps exactly one free death-match probe',()=>{
  const target=actor(),before=JSON.stringify(target);
  const insight=performMindAction(createInsightRuntime('bruise'),action(target,'INSIGHT'),target)!;
  assert.match(insight.runtime.clues[0]!.behavioralHint,/追加风险|缩减敞口|尚未定型/);
  assert.equal(insight.runtime.insightRemaining,1);
  assert.equal(JSON.stringify(target),before);
  const first=performMindAction(createInsightRuntime('bruise'),action(target,'PROBE'),target)!;
  assert.equal(first.runtime.probeRemaining,2);
  assert.equal(first.runtime.riskProbeUsed,true);
  const second=performMindAction(first.runtime,action(target,'PROBE',2),target)!;
  assert.equal(second.runtime.probeRemaining,1);
});

test('bruise quality keeps the ten-grudge betrayal receipt and one-coin paid-win refund',()=>{
  const initial=activateBackground(season(),'insolvency_risk'),target=initial.players.find(p=>!p.isHuman)!,event={id:'quality-betrayal',kind:'BETRAYED' as const,day:1,round:1,targetId:'human',severity:50};
  const psyche=target.psyche??createPsyche(target),ordinary=evolvePsyche(psyche,target,event),quality=evolveBackgroundPsyche(psyche,target,event,initial.players);
  assert.equal(quality.grudge,ordinary.grudge+10);
  assert.deepEqual(evolveBackgroundPsyche(quality,target,event,initial.players),quality);
  const burnt=recordBackgroundBurn(initial,'paid-win','human'),settled={...burnt,settledMainMatchIds:['paid-win']},paid=refundBackgroundWin(burnt,settled,'paid-win',['human'],'MAIN_MATCH');
  assert.equal(paid.players.find(p=>p.isHuman)!.pieces.length,settled.players.find(p=>p.isHuman)!.pieces.length+1);
  assert.equal(paid.background!.refundUsed,true);
  assert.equal(refundBackgroundWin(settled,paid,'paid-win',['human'],'MAIN_MATCH'),paid);
});
