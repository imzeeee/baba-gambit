import {getSignatureHabits} from './habits';
import {hasChefModifier,chefPositiveDelta} from '../../season/chefModifiers';
import {readIntelDirectives} from '../intrigue/intelTypes';
import type {BehaviorContext,BehaviorPolicy,EmotionBand,MemoryTag,MemoryTagKind,NpcPsyche,PsycheActor,PsycheEvent,PsycheRelationship,TellObservation} from './types';

const finite=(v:unknown,fallback=0)=>typeof v==='number'&&Number.isFinite(v)?v:fallback;
const bounded=(v:unknown,fallback=0)=>Math.max(0,Math.min(100,finite(v,fallback)));
const integer=(v:unknown,fallback=0)=>Math.max(0,Math.floor(finite(v,fallback)));
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const text=(v:unknown,fallback='')=>typeof v==='string'?v.slice(0,500):fallback;
const kinds:readonly MemoryTagKind[]=['betrayed_by_player','saved_by_player','humiliated_in_dm','broken_alliance','pushed_under_pressure','caught_player_lying','blackmailed_by_player','secret_protected_by_player','blood_pact_with_player','framed_by_rumor','false_testimony_exposed'];
export const GAME_NAMES:Readonly<Record<string,string>>={blindAuction:'盲注竞拍',minorityGame:'少数决',commonsPlunder:'公地掠夺',goldenMean:'黄金均数',darkHorseRace:'暗股赛马',silentContact:'潜伏接触',formulaRush:'公式竞逐',blackAndWhite:'黑与白',indianPoker:'印第安扑克',dualCipher:'双向密码战',limitedRps:'限定卡片猜拳',liarsDice:'吹牛骰盅',twelveShogi:'十二将棋',nineGridFlip:'九宫翻色棋',uniqueMinimum:'唯一最小数',lifetimeAuction:'寿命拍卖',auditLedger:'真伪账本',smuggling:'走私通关',sniperPoker:'狙击扑克',siegeBlockade:'围城封锁',unknownLaw:'未知法则',buckshotRoulette:'恶魔轮盘',heavyThirteen:'沉重 13',choiceHoldem:'选择德州',liarsDeck:'骗子牌',doubleSidedPoker:'双面扑克',onePoker:'单张扑克',eCard:'E 卡',mysteryStock:'神秘股市',zoo:'动物园',negativeAuction:'负数拍卖',zeroNim:'零式尼姆',farmBattle:'决战农场',ambidex:'AB 博弈',eden:'伊甸园游戏',gradation:'渐变',pointRoulette:'点数俄罗斯轮盘',roulette24:'24 发俄罗斯轮盘',hitStay:'要牌/停牌',choicePoker:'选择扑克',balanceMancala:'平衡播棋',pointOmok:'点数五子棋',monorail:'单轨铁路',wallGo2:'墙壁围棋 II',grassLaying:'铺草坪',threeStoryOmok:'三层五子棋',cardChess:'卡牌国际象棋',cardJanggi:'卡牌将棋',predictionRace:'预测竞速',horrorRace:'恐怖竞速',fruitStand:'水果摊',auctionBingo:'拍卖宾果',runningMate:'竞选搭档',secretNumber:'秘密数字',zombieHunt:'僵尸狩猎',rpsChess:'猜拳国际象棋',airPoker:'空气扑克',handkerchief:'丢手绢',dotty:'多蒂游戏',blackWhite2:'黑与白II',social:'赛前密谋'};

export function createPsyche(actor:PsycheActor,relation?:PsycheRelationship):NpcPsyche{
  return {version:1,panic:Math.round(16+(1-actor.personality.risk)*10),greed:Math.round(28+actor.personality.risk*24),
    trust:relation?bounded((relation.trust+100)/2):50,grudge:bounded(relation?.grudge),memoryTags:[],lossStreak:0,winStreak:0,
    observedTellNotes:[],eventIds:[],pressureBy:{},lastProvokedRound:null,caughtPlayerLying:false,dialogue:{cursor:0,recent:[]}};
}
/** Restore only serializable cognition fields; raw game secrets are never accepted here. */
export function readPsyche(value:unknown,actor:PsycheActor,relation?:PsycheRelationship):NpcPsyche{
  const base=createPsyche(actor,relation);if(!object(value))return base;
  const memoryTags:MemoryTag[]=[],seen=new Set<string>();
  for(const candidate of Array.isArray(value.memoryTags)?value.memoryTags:[]){
    if(!object(candidate)||typeof candidate.id!=='string'||!kinds.includes(candidate.kind as MemoryTagKind)||seen.has(candidate.id))continue;
    seen.add(candidate.id);memoryTags.push({id:text(candidate.id),kind:candidate.kind as MemoryTagKind,day:Math.max(1,integer(candidate.day,1)),round:integer(candidate.round),
      gameId:text(candidate.gameId,'social'),gameName:text(candidate.gameName,GAME_NAMES[text(candidate.gameId)]??'赛前密谋'),severity:bounded(candidate.severity,40),targetId:text(candidate.targetId,'human')});
  }
  const knownHabits=new Map(getSignatureHabits(actor.id).map(h=>[h.id,h]));
  const notes:TellObservation[]=[];
  for(const n of Array.isArray(value.observedTellNotes)?value.observedTellNotes:[]){
    if(!object(n)||typeof n.id!=='string'||!knownHabits.has(n.id)||notes.some(note=>note.id===n.id))continue;
    notes.push({id:n.id,firstDay:Math.max(1,integer(n.firstDay,1)),lastDay:Math.max(1,integer(n.lastDay,1)),gameId:text(n.gameId,'social'),samples:Math.min(10000,integer(n.samples)),text:knownHabits.get(n.id)!.hint});
  }
  const pressureBy=object(value.pressureBy)?Object.fromEntries(Object.entries(value.pressureBy).filter(([id,n])=>id.length<=100&&typeof n==='number'&&Number.isFinite(n)).map(([id,n])=>[id,integer(n)])):{};
  const dialogue=object(value.dialogue)?value.dialogue:{};
  const result:NpcPsyche={version:1,panic:bounded(value.panic,base.panic),greed:bounded(value.greed,base.greed),trust:bounded(value.trust,base.trust),grudge:bounded(value.grudge,base.grudge),
    memoryTags:memoryTags.slice(-256),lossStreak:integer(value.lossStreak),winStreak:integer(value.winStreak),observedTellNotes:notes,
    eventIds:Array.isArray(value.eventIds)?[...new Set(value.eventIds.filter((v):v is string=>typeof v==='string').map(v=>v.slice(0,500)))].slice(-1024):[],pressureBy,
    lastProvokedRound:typeof value.lastProvokedRound==='number'&&Number.isInteger(value.lastProvokedRound)&&value.lastProvokedRound>=0?value.lastProvokedRound:null,
    caughtPlayerLying:value.caughtPlayerLying===true,dialogue:{cursor:integer(dialogue.cursor),recent:Array.isArray(dialogue.recent)?dialogue.recent.filter((v):v is string=>typeof v==='string').map(v=>v.slice(0,500)).slice(-12):[],...(Array.isArray(dialogue.spoken)?{spoken:[...new Set(dialogue.spoken.filter((v):v is string=>typeof v==='string'&&v.length>0&&v.length<=500))]}:{})},
    ...(Array.isArray(value.intelDirectives)?{intelDirectives:readIntelDirectives(value.intelDirectives)}:{})};
  return relation?syncPsycheFromRelationship(result,relation):result;
}
export function syncPsycheFromRelationship(psyche:NpcPsyche,edge:PsycheRelationship):NpcPsyche{return {...psyche,trust:bounded((edge.trust+100)/2),grudge:bounded(edge.grudge)};}
export function psycheRelationship(psyche:NpcPsyche):PsycheRelationship{return {trust:2*bounded(psyche.trust)-100,grudge:bounded(psyche.grudge)};}
export function addMemoryTag(psyche:NpcPsyche,tag:MemoryTag):NpcPsyche{
  if(psyche.memoryTags.some(t=>t.id===tag.id))return psyche;
  return {...psyche,memoryTags:[...psyche.memoryTags,{id:tag.id,kind:tag.kind,day:tag.day,round:tag.round,gameId:tag.gameId,gameName:tag.gameName,severity:bounded(tag.severity),targetId:tag.targetId}].slice(-256)};
}

/** Event ids make callbacks and refreshes idempotent. No random stream is consumed. */
export function evolvePsyche(input:NpcPsyche,actor:PsycheActor,event:PsycheEvent):NpcPsyche{
  if(!event.id||input.eventIds.includes(event.id))return input;
  let p=readPsyche(input,actor);const severity=bounded(event.severity,45),power=.5+severity/100;
  const pressureIds=[...new Set(event.pressureActorIds??[event.targetId??'human'])];
  const pressureFactor=actor.id==='gu-an'&&pressureIds.length>=2?1.5:1;
  const note=(kind:MemoryTagKind,weight=severity)=>{p=addMemoryTag(p,{id:`${event.id}:${kind}`,kind,day:Math.max(1,integer(event.day,1)),round:integer(event.round),gameId:event.gameId??'social',
    gameName:event.gameName??GAME_NAMES[event.gameId??'social']??'公开对局',severity:weight,targetId:event.targetId??'human'});};
  switch(event.kind){
    case 'LOSS':p={...p,panic:p.panic+(12+actor.personality.logic*5+(p.lossStreak>=1?8:0))*power,greed:p.greed+4,lossStreak:p.lossStreak+1,winStreak:0};break;
    case 'WIN':p={...p,panic:p.panic-14,greed:p.greed+9+(p.winStreak>=1?5:0),lossStreak:0,winStreak:p.winStreak+1};break;
    case 'LOW_RESOURCE':p={...p,panic:p.panic+(finite(event.amount)<=0?13:8)*power,greed:p.greed+3};break;
    case 'NOMINATED':p={...p,panic:p.panic+22*power,grudge:p.grudge+5};break;
    case 'BETRAYED':p={...p,panic:p.panic+23*power,trust:p.trust-24*power,grudge:p.grudge+29*power};note((event.targetId??'human')==='human'?'betrayed_by_player':'broken_alliance');note('broken_alliance');break;
    case 'SAVED':p={...p,panic:p.panic-13*power,trust:p.trust+17*power,grudge:p.grudge-12};note('saved_by_player');break;
    case 'BROKEN_ALLIANCE':p={...p,panic:p.panic+10*power,trust:p.trust-12*power,grudge:p.grudge+16*power};note('broken_alliance');break;
    case 'DM_PRESSURE':p={...p,panic:p.panic+14*power,grudge:p.grudge+13*power};note('humiliated_in_dm');break;
    case 'FALSE_TESTIMONY':p={...p,panic:p.panic+18*power,greed:p.greed-8};note('false_testimony_exposed');break;
    case 'CAUGHT_LIE':p={...p,caughtPlayerLying:true,trust:p.trust-20*power,grudge:p.grudge+17*power};note('caught_player_lying');break;
    case 'PROBE':case 'PRESSURE':{
      const provoked=finite(event.amount)>0||event.kind==='PRESSURE';
      const rise=(provoked?17:12)*(1-actor.personality.logic*.25)*pressureFactor*power;
      p={...p,panic:p.panic+rise,grudge:p.grudge+(provoked?8:4)*power,trust:p.trust-(provoked?4:1),lastProvokedRound:provoked?integer(event.round):p.lastProvokedRound,
        pressureBy:{...p.pressureBy,...Object.fromEntries(pressureIds.map(id=>[id,(p.pressureBy[id]??0)+1]))}};
      note('pushed_under_pressure');break;
    }
    case 'PROFIT':p={...p,panic:p.panic-6,greed:p.greed+Math.min(20,4+Math.abs(finite(event.amount))*.6)*power};break;
    case 'IMMUNITY':p={...p,panic:p.panic-20,greed:p.greed+6};break;
  }
  if(hasChefModifier(actor.chefModifiers,'overexposed'))p={...p,panic:chefPositiveDelta(input.panic,p.panic,1.35)};
  if(hasChefModifier(actor.chefModifiers,'double_grudge'))p={...p,grudge:chefPositiveDelta(input.grudge,p.grudge,2),trust:chefPositiveDelta(input.trust,p.trust,.5)};
  return {...p,panic:bounded(p.panic),greed:bounded(p.greed),trust:bounded(p.trust),grudge:bounded(p.grudge),eventIds:[...p.eventIds,event.id].slice(-1024)};
}
export const applyPsychEvent=evolvePsyche;
export const normalizePsyche=readPsyche;
export function collapseThreshold(actor:PsycheActor):number{return Math.round(80+(actor.personality.logic-.5)*4-(actor.personality.risk-.5)*3);}
export function emotionBand(p:NpcPsyche):EmotionBand{return p.panic>80?'PANIC':p.panic>=48?'TENSE':p.greed>=72?'EUPHORIC':'CALM';}

export function memoryUtility(p:NpcPsyche,targetId='human'){
  let alliance=0,betrayal=0,voteAgainstPlayer=0,contactWithPlayer=0,targetBias=0;
  for(const m of p.memoryTags.filter(m=>m.targetId===targetId)){
    const w=m.severity/100;
    if(['betrayed_by_player','broken_alliance','caught_player_lying'].includes(m.kind)){alliance-=w*.6;betrayal+=w*.4;voteAgainstPlayer+=w*.5;contactWithPlayer-=w*.5;targetBias+=w*.6;}
    if(m.kind==='false_testimony_exposed')betrayal-=w*.4;
    if(m.kind==='saved_by_player'){alliance+=w*.7;betrayal-=w*.7;voteAgainstPlayer-=w*.5;contactWithPlayer+=w*.6;targetBias-=w*.5;}
    if(m.kind==='secret_protected_by_player'||m.kind==='blood_pact_with_player'){alliance+=w;betrayal-=w;voteAgainstPlayer-=w;contactWithPlayer+=w;targetBias-=w;}
    if(m.kind==='framed_by_rumor'){alliance-=w*.8;betrayal+=w*.7;voteAgainstPlayer+=w*.8;contactWithPlayer-=w*.8;targetBias+=w;}
    if(['humiliated_in_dm','pushed_under_pressure','blackmailed_by_player'].includes(m.kind)){alliance-=w*.25;betrayal+=w*.25;voteAgainstPlayer+=w*.3;contactWithPlayer-=w*.2;targetBias+=w*.4;}
  }
  const clamp=(v:number)=>Math.max(-1,Math.min(1,v));
  return {alliance:clamp(alliance),betrayal:clamp(betrayal),voteAgainstPlayer:clamp(voteAgainstPlayer),contactWithPlayer:clamp(contactWithPlayer),targetBias:clamp(targetBias)};
}

export function getBehaviorPolicy(actor:PsycheActor,context:BehaviorContext={}):BehaviorPolicy{
  const policy:BehaviorPolicy={collapse:'NONE',aggression:1,bluffBias:0,loyaltyBias:0,followBias:0,revengeTargetId:null,rejectPlayerOffers:false,noFirstBetrayal:false,preferLargestGroup:false,abandonLosingGroup:false,reasoningLevel:2,signatureIds:[]};
  if(!actor.psyche)return policy;
  const p=readPsyche(actor.psyche,actor),memory=memoryUtility(p);
  policy.aggression=Math.max(.4,1+(p.greed-50)/180);policy.loyaltyBias=(p.trust-50)/100-p.grudge/180-memory.betrayal*.2;
  const mark=(id:string)=>policy.signatureIds.push(id);
  if(p.memoryTags.some(m=>m.kind==='false_testimony_exposed')){policy.aggression*=.8;policy.bluffBias=-.35;}
  if(actor.id==='human'){
    const betrayal=[...p.memoryTags].reverse().find(t=>['betrayed_by_player','broken_alliance'].includes(t.kind));
    policy.noFirstBetrayal=!betrayal;policy.loyaltyBias=policy.noFirstBetrayal?1:-1;mark(policy.noFirstBetrayal?'chen-first-loyal':'chen-revenge');
    if(betrayal){policy.revengeTargetId=betrayal.targetId;policy.aggression=2.1;}
  }
  if(actor.id==='lin-mo'){
    if(context.leading){policy.aggression=.45;policy.bluffBias=-1;mark('lin-control');}
    if(p.lossStreak>=2&&p.panic>70){policy.aggression=2.3;policy.bluffBias=.7;mark('lin-double');}
  }
  if(actor.id==='lu-xiao'){
    if(p.lossStreak>=2){policy.aggression=2.4;policy.bluffBias=.95;mark('k-loss-bluff');}
    if(context.gameId==='formulaRush'||context.gameId==='dualCipher'){policy.reasoningLevel=1;mark('k-logic-leak');}
  }
  if(actor.id==='xia-zhi'&&(p.caughtPlayerLying||p.memoryTags.some(t=>t.kind==='caught_player_lying'))){policy.rejectPlayerOffers=true;policy.loyaltyBias=-1;mark('su-counterread');}
  if(actor.id==='zhou-mingyuan'&&context.round!==undefined&&p.lastProvokedRound===context.round){policy.aggression=2.2;policy.bluffBias=.7;mark('zhou-provoked');}
  if(actor.id==='su-wan'){
    policy.preferLargestGroup=true;policy.followBias=.8;mark('bai-majority');
    if(context.teamLosing){policy.abandonLosingGroup=true;policy.loyaltyBias=-.9;policy.bluffBias=.5;mark('bai-turncoat');}
  }
  if(actor.id==='chen-yu'){
    policy.bluffBias=-1;mark('lu-honest');
    const threat=[...p.memoryTags].reverse().find(t=>t.kind==='blackmailed_by_player');
    if(threat){policy.rejectPlayerOffers=true;policy.revengeTargetId=threat.targetId;policy.aggression=2.2;mark('lu-blackmail');}
  }
  if(actor.id==='gu-an'){
    policy.reasoningLevel=(context.round??1)<3?1:3;policy.aggression=(context.round??1)<3?.7:1.25;mark('gu-level');
    if(new Set(context.pressureActorIds??[]).size>=2)mark('gu-pressure');
  }
  if(p.panic>collapseThreshold(actor)){
    policy.collapse=actor.personality.risk>=.5||policy.revengeTargetId||actor.id==='lin-mo'?'ALL_IN':'FOLLOW';
    policy.aggression=policy.collapse==='ALL_IN'?3:.3;policy.followBias=policy.collapse==='FOLLOW'?1:0;policy.bluffBias=policy.collapse==='ALL_IN'?.9:-.8;policy.reasoningLevel=1;
  }
  if(p.memoryTags.some(m=>m.targetId==='human'&&(m.kind==='secret_protected_by_player'||m.kind==='blood_pact_with_player'))){policy.noFirstBetrayal=true;policy.loyaltyBias=Math.max(.95,policy.loyaltyBias);}
  return policy;
}

/** Called only after a public matching action, never merely because a private habit is active. */
export function recordTellObservation(input:NpcPsyche,actor:PsycheActor,event:{id:string;day:number;gameId:string;eventId?:string}):NpcPsyche{
  const habit=getSignatureHabits(actor.id).find(h=>h.id===event.id);if(!habit)return input;
  const key=event.eventId?`tell:${event.eventId}:${event.id}`:`tell:${event.day}:${event.gameId}:${event.id}`;
  if(input.eventIds.includes(key))return input;
  const p=readPsyche(input,actor),old=p.observedTellNotes.find(n=>n.id===habit.id);
  const note:TellObservation={id:habit.id,firstDay:old?.firstDay??event.day,lastDay:event.day,gameId:event.gameId,samples:(old?.samples??0)+1,text:habit.hint};
  return {...p,observedTellNotes:[...p.observedTellNotes.filter(n=>n.id!==habit.id),note],eventIds:[...p.eventIds,key].slice(-1024)};
}
export function getVisibleHabitNotes(psyche:NpcPsyche,actor:PsycheActor,dossierStage=0):{id:string;title:string;text:string;samples:number}[]{
  return getSignatureHabits(actor.id).flatMap(h=>{const n=psyche.observedTellNotes.find(note=>note.id===h.id);return (n?.samples??0)>=2||dossierStage>=2?[{id:h.id,title:h.title,text:h.hint,samples:n?.samples??0}]:[];});
}




