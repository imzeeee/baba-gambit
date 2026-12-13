import {chefInitialResource} from '../../season/chefModifiers';
import {selectLegacyUtility} from '../../ai/kernel/legacy';
import {registerEngineRuntime} from '../../v2/engineRuntimeRegistry';
import {registerGameExtension} from '../../v40/extensions';
import {HORSE_TRACKS} from '../../v40/publicHelpers/cardFacts';
export {HORSE_TRACKS} from '../../v40/publicHelpers/cardFacts';
import {backgroundInitialResource} from '../../v32/backgrounds';
import {resolveIntelDirective,getIntelTarget} from '../../v3/intrigue/intel';
import {changeLoophole,type WithLoopholes} from '../../v3/intrigue/loopholeTypes';
import type {Player} from '../../types/game';
import type {MainMatchInitContext} from '../../v2/pluginTypes';
import {mentalPolicy,mentalPersonality,forcedHeavy} from '../../v3/psychology/decision';
import type {MainMatchResult,ContractBreach} from '../../types/mainMatch';
import type {SecretContract,RelationshipMatrix} from '../../types/social';
import type {PlayerProfile} from '../../types/meta';
import type {RandomSource} from '../../utils/rng';
import {validM3Players,record} from '../../m3/validation';
import {modifierInitialResource} from '../../m6/modifiers';
import {publicLeaderThreat} from '../../v2/difficulty';


export const HORSE_PAYOUTS=[14,9,5,2] as const;
export interface HorseEvent {id:string;round:number;trackIndex:number;delta:number}
export interface HorseIntel extends HorseEvent {sourceId:string}
export interface HorseOrder {trade:'BUY'|'SELL'|'HOLD';trackIndex:number;quantity:number;pushTrack:number;push:number}
export interface HorseRound {round:number;events:HorseEvent[];orders:Record<string,HorseOrder>;prices:number[];positions:number[];summary:string}
export interface HorseClaim extends HorseIntel {recipientId:string;contractId:string}
export interface DarkHorseState extends WithLoopholes {
  gameId:'darkHorseRace';matchId:string;day:number;round:number;maxRounds:5;
  status:'DECLARE'|'CHOOSING'|'AWAITING_REVEAL'|'ROUND_RESULT'|'FINISHED';
  players:Player[];contracts:SecretContract[];relationships:RelationshipMatrix;
  events:HorseEvent[];intel:Record<string,HorseIntel[]>;claims:HorseClaim[];exchanged:boolean;shareModes:Record<string,'TRUTH'|'LIE'>;
  prices:number[];positions:number[];cash:Record<string,number>;shares:Record<string,number[]>;scores:Record<string,number>;orders:Record<string,HorseOrder>;
  history:HorseRound[];burnRounds:Record<string,number[]>;breaches:ContractBreach[];keptPacts:{contractId:string;round:number}[];
  difficulty:'rookie'|'pro'|'god';profileSnapshot:Partial<PlayerProfile>;m2Enabled:boolean;
}
const copy=<T,>(value:T):T=>structuredClone(value);
const track=(n:unknown):n is number=>Number.isInteger(n)&&Number(n)>=0&&Number(n)<4;
const money=(n:unknown):n is number=>Number.isInteger(n)&&Number(n)>=0;
const active=(s:DarkHorseState)=>s.contracts.filter(c=>!c.isBroken&&c.dayCreated===s.day&&c.tactical&&s.round<=c.tactical.roundsCovered);
export function createDarkHorse(ctx:MainMatchInitContext,rng:RandomSource):DarkHorseState {
  if(!validM3Players(ctx.players,[3,8]))throw new Error('暗股赛马需要3–8名不同参赛者。');
  const events:HorseEvent[]=Array.from({length:20},(_,i)=>({id:`horse-event-${i}`,round:Math.floor(i/4)+1,trackIndex:i%4,delta:Math.floor(rng()*7)-2}));
  const players=copy(ctx.players),initial=modifierInitialResource(ctx.initialChips??(ctx.difficulty==='rookie'?35:ctx.difficulty==='god'?27:30),ctx.modifier);
  const intel=Object.fromEntries(players.map(p=>[p.id,[{...events[Math.floor(rng()*events.length)]!,sourceId:'SYSTEM'}]]));
  // A pre-match rumour is sourced from the subject's own partial information, never from the full event table.
  for(const signal of ctx.socialSignals){const source=intel[signal.subjectId]?.[0];if(source&&intel[signal.observerId])intel[signal.observerId]!.push({...source,sourceId:signal.subjectId,...(!signal.truthful?{delta:source.delta===4?-2:source.delta+1}:{})});}
  return {gameId:'darkHorseRace',matchId:ctx.matchId,day:ctx.day,round:1,maxRounds:5,status:'DECLARE',players,contracts:copy(ctx.contracts),relationships:copy(ctx.relationships),events,intel,claims:[],exchanged:false,
    shareModes:Object.fromEntries(players.map(p=>[p.id,ctx.contracts.some(c=>c.members.includes(p.id)&&c.tactical?.type==='horse_intel'&&c.plannedBetrayerIds.includes(p.id))?'LIE':'TRUTH'])),
    prices:[5,5,5,5],positions:[0,0,0,0],cash:Object.fromEntries(players.map(p=>[p.id,chefInitialResource(p,backgroundInitialResource(p,initial,ctx.day))])),shares:Object.fromEntries(players.map(p=>[p.id,[0,0,0,0]])),scores:Object.fromEntries(players.map(p=>[p.id,chefInitialResource(p,backgroundInitialResource(p,initial,ctx.day))])),orders:{},history:[],burnRounds:{},breaches:[],keptPacts:[],difficulty:ctx.difficulty??'pro',profileSnapshot:copy(ctx.profileSnapshot??{}),m2Enabled:ctx.m2Enabled??false};
}
export function setHorseShareMode(s:DarkHorseState,id:string,mode:'TRUTH'|'LIE'):DarkHorseState {
  if(s.round!==1||s.status!=='DECLARE'||s.exchanged||!s.players.some(p=>p.id===id)||!['TRUTH','LIE'].includes(mode))throw new Error('只能在首轮情报交换前修改共享口径。');
  return {...s,shareModes:{...s.shareModes,[id]:mode}};
}
function exchangeHorseIntel(s:DarkHorseState):DarkHorseState {
  if(s.exchanged||!s.m2Enabled)return {...s,exchanged:true};
  const intel=copy(s.intel),claims:HorseClaim[]=[];
  for(const c of active(s).filter(c=>c.tactical?.type==='horse_intel'))for(const sender of c.members){
    const source=s.intel[sender]?.find(item=>item.sourceId==='SYSTEM');if(!source)continue;
    for(const recipientId of c.members.filter(id=>id!==sender)){
      const claim={...source,sourceId:sender,delta:s.shareModes[sender]==='LIE'?(source.delta===4?-2:source.delta+1):source.delta,recipientId,contractId:c.id};
      claims.push(claim);intel[recipientId]!.push({...source,sourceId:sender,delta:claim.delta});
    }
  }
  return {...s,intel,claims,exchanged:true};
}
/** This is the only decision boundary: no unrevealed event table or other actor's private information. */
export function buildHorseObservation(s:DarkHorseState,actorId:string) {
  const actor=s.players.find(p=>p.id===actorId);if(!actor)throw new Error('观察者无效。');
  const publicWorth=Object.fromEntries(s.players.map(p=>[p.id,s.cash[p.id]!+s.shares[p.id]!.reduce((sum,q,t)=>sum+q*s.prices[t]!,0)])),threat=publicLeaderThreat(s.players,actorId,publicWorth);
  return {actor:copy(actor),...(threat?{leaderThreat:threat}:{}),...(s.matchId?{matchId:s.matchId}:{}),round:s.round,prices:[...s.prices],positions:[...s.positions],cash:s.cash[actorId]!,shares:[...s.shares[actorId]!],
    participants:s.players.map(p=>({id:p.id,codename:p.codename,cash:s.cash[p.id]!,shares:[...s.shares[p.id]!]})),history:copy(s.history),intel:copy(s.intel[actorId]??[]),
    announcements:(s.loopholes?.uses??[]).filter(u=>u.gameId==='darkHorseRace'&&u.round<=s.round&&!u.exposed).map(u=>({sourceId:u.humanId,claimedDelta:u.claimedDelta!,eventId:u.eventId!,trackIndex:u.trackIndex!,eventRound:u.eventRound!,round:u.round})),
    relationships:copy(s.relationships[actorId]??{}),contracts:copy(active(s).filter(c=>c.members.includes(actorId))).map(c=>({...c,plannedBetrayerIds:c.plannedBetrayerIds.filter(id=>id===actorId)})),difficulty:s.difficulty,profile:copy(s.profileSnapshot)};
}
export type HorseObservation=ReturnType<typeof buildHorseObservation>;
export function chooseHorseOrderLegacyV40(o:HorseObservation,rng:RandomSource):HorseOrder {
  const command=resolveIntelDirective(o.actor,'darkHorseRace',o.matchId??'')?.command;
  if(command?.kind==='PUSH_LANE')return {trade:'HOLD',trackIndex:command.lane,quantity:0,pushTrack:command.lane,push:Math.min(3,o.cash)};
  const policy=mentalPolicy(o.actor,{gameId:'darkHorseRace',round:o.round,alliedWithPlayer:o.contracts.some(c=>c.members.includes('human'))});
  if(policy?.collapse==='FOLLOW')return {trade:'HOLD',trackIndex:0,quantity:0,pushTrack:0,push:0};
  const estimates=o.positions.map(position=>position+(6-o.round)*2);
  for(const a of o.announcements??[]){const known=o.intel.find(e=>e.id===a.eventId);const lane=a.trackIndex;
    if(lane>=0&&lane<4&&!(o.difficulty==='god'&&known&&known.delta!==a.claimedDelta))estimates[lane]!+=a.claimedDelta*(o.actor.psyche?.greed??35)/35;}
  const byEvent=new Map<string,HorseIntel>();
  for(const item of o.intel.filter(item=>item.round>=o.round)){
    const existing=byEvent.get(item.id);if(!existing||['SYSTEM','BURN'].includes(item.sourceId)||!['SYSTEM','BURN'].includes(existing.sourceId)&&(o.relationships[item.sourceId]?.trust??0)>(o.relationships[existing.sourceId]?.trust??0))byEvent.set(item.id,item);
  }
  for(const event of byEvent.values())estimates[event.trackIndex]!+=event.delta*(o.difficulty==='rookie'?.65:1);
  const ranks=[0,1,2,3].sort((a,b)=>estimates[b]!-estimates[a]!||a-b);
  const expected=estimates.map((_,i)=>HORSE_PAYOUTS[ranks.indexOf(i)]!);
  const pact=o.contracts.find(c=>c.tactical?.type==='horse_pool'&&o.round<=4),pactTrack=pact?.tactical?.trackIndex??0;
  const signal=pact?.tactical?.signal,plansBetray=policy?.noFirstBetrayal?false:policy?.abandonLosingGroup?true:Boolean(pact?.plannedBetrayerIds.includes(o.actor.id))&&!(signal==='warn'&&rng()<.3);
  const risk=forcedHeavy(policy)?1:mentalPersonality(o.actor,{gameId:'darkHorseRace',round:o.round}).risk,noise=o.difficulty==='rookie'?4:o.difficulty==='god'?.5:1.5;
  const rival=o.leaderThreat?o.participants.find(p=>p.id===o.leaderThreat!.targetId):undefined;
  const edge=(t:number)=>expected[t]!-o.prices[t]!-(rival?Math.max(0,rival.shares[t]!-o.shares[t]!)*o.leaderThreat!.weight*2:0);
  const preferred=[0,1,2,3].sort((a,b)=>edge(b)-edge(a)||a-b)[0]!;
  const chosen=pact&&!plansBetray?pactTrack:rng()<noise*.1?Math.floor(rng()*4):preferred;
  const basePush=Math.max(0,Math.floor((pact&&!plansBetray?2:risk*3)+(signal==='switch'?1:0)));
  // Add pressure within legal headroom; collapse plus a switch signal must also respect the three-chip cap.
  const extraPush=o.leaderThreat?Math.max(0,Math.min(3-basePush,Math.ceil(o.leaderThreat.weight*2))):0;
  const push=Math.min(3,o.cash,basePush+extraPush);
  const sellTrack=[0,1,2,3].filter(t=>o.shares[t]!>0).sort((a,b)=>(o.prices[b]!-expected[b]!)-(o.prices[a]!-expected[a]!))[0];
  const dumping=plansBetray&&o.shares[pactTrack]!>0;
  if(dumping||sellTrack!==undefined&&o.prices[sellTrack]!>expected[sellTrack]!+1){const t=dumping?pactTrack:sellTrack!;
    if(o.cash+Math.min(3,o.shares[t]!)*Math.max(2,o.prices[t]!-3)>=1+push)return {trade:'SELL',trackIndex:t,quantity:Math.min(3,o.shares[t]!),pushTrack:chosen,push};}
  const maxQuantity=Math.min(3,Math.floor((o.cash-push-1)/(o.prices[chosen]!+3)));
  if(maxQuantity>0&&(expected[chosen]!+risk*2+noise*(rng()-.5)>o.prices[chosen]!+1||pact&&!plansBetray))return {trade:'BUY',trackIndex:chosen,quantity:Math.max(1,Math.min(maxQuantity,Math.ceil(risk*2))),pushTrack:chosen,push};
  return {trade:'HOLD',trackIndex:chosen,quantity:0,pushTrack:chosen,push};
}
export function isHorseOrderLegal(s:DarkHorseState,id:string,order:HorseOrder):boolean {
  if(!s.players.some(p=>p.id===id)||!record(order)||!['BUY','SELL','HOLD'].includes(order.trade)||!track(order.trackIndex)||!track(order.pushTrack)||!money(order.push)||order.push>3||!money(order.quantity)||order.quantity>3)return false;
  if(order.trade==='HOLD')return order.quantity===0&&order.push<=s.cash[id]!;
  if(order.quantity<1||order.trade==='SELL'&&order.quantity>s.shares[id]![order.trackIndex]!)return false;
  return order.trade==='BUY'?order.push+1+order.quantity*(s.prices[order.trackIndex]!+3)<=s.cash[id]!:order.push+1<=s.cash[id]!+order.quantity*Math.max(2,s.prices[order.trackIndex]!-3);
}
export function prepareHorseOrders(input:DarkHorseState,rng:RandomSource):DarkHorseState {
  if(input.status!=='DECLARE')throw new Error('本轮已开始，不能重新抽取或重复交易。');const s=exchangeHorseIntel(input),orders:Record<string,HorseOrder>={};
  for(const p of s.players.filter(p=>!p.isHuman)){const d=resolveIntelDirective(p,'darkHorseRace',s.matchId),target=getIntelTarget(p,'darkHorseRace',s.matchId);let order=chooseHorseOrder(buildHorseObservation(s,p.id),rng);if(d?.command?.kind==='PUSH_LANE'){const lane=d.command.lane;order={trade:'HOLD',trackIndex:lane,quantity:0,pushTrack:lane,push:Math.min(3,s.cash[p.id]!)};}else if(target){const lane=s.shares[target]!.indexOf(Math.max(...s.shares[target]!));if(s.shares[p.id]![lane]!>0)order={trade:'SELL',trackIndex:lane,quantity:Math.min(3,s.shares[p.id]![lane]!),pushTrack:order.pushTrack,push:0};}orders[p.id]=order;}
  return {...s,orders,status:Object.keys(orders).length===s.players.length?'AWAITING_REVEAL':'CHOOSING'};
}
export function lockHorseOrder(s:DarkHorseState,id:string,order:HorseOrder):DarkHorseState {
  if(s.status!=='CHOOSING'||s.orders[id]||!isHorseOrderLegal(s,id,order))throw new Error('指令无效、余额不足或本轮已交易。买入须预留每股最多涨3及1筹码手续费。');
  const orders={...s.orders,[id]:copy(order)};return {...s,orders,status:Object.keys(orders).length===s.players.length?'AWAITING_REVEAL':'CHOOSING'};
}
export function horseClearingPrices(prices:readonly number[],orders:readonly HorseOrder[]):number[] {
  return prices.map((price,t)=>Math.max(2,price+Math.max(-3,Math.min(3,orders.filter(o=>o.trackIndex===t).reduce((net,o)=>net+(o.trade==='BUY'?o.quantity:o.trade==='SELL'?-o.quantity:0),0)))));
}
export function horseFinalValues(positions:readonly number[]):number[]{const ranking=[0,1,2,3].sort((a,b)=>positions[b]!-positions[a]!||a-b);return positions.map((_,i)=>HORSE_PAYOUTS[ranking.indexOf(i)]!);}
export function resolveHorseRound(s:DarkHorseState):DarkHorseState {
  if(s.status!=='AWAITING_REVEAL'||s.players.some(p=>!isHorseOrderLegal(s,p.id,s.orders[p.id]!)))throw new Error('请先封存所有合法交易。');
  const prices=horseClearingPrices(s.prices,Object.values(s.orders)),cash={...s.cash},shares=copy(s.shares),events=s.events.filter(e=>e.round===s.round),positions=s.positions.map((position,t)=>Math.max(0,position+2+events.find(e=>e.trackIndex===t)!.delta+Object.values(s.orders).filter(o=>o.pushTrack===t).reduce((a,o)=>a+o.push,0)));
  for(const p of s.players){const o=s.orders[p.id]!;cash[p.id]!-=o.push+(o.trade==='HOLD'?0:1);
    if(o.trade!=='HOLD'){shares[p.id]![o.trackIndex]!+=o.trade==='BUY'?o.quantity:-o.quantity;cash[p.id]!+=(o.trade==='SELL'?1:-1)*prices[o.trackIndex]!*o.quantity;}}
  const contracts=copy(s.contracts),breaches=[...s.breaches],keptPacts=[...s.keptPacts];
  if(s.m2Enabled)for(const c of contracts.filter(c=>!c.isBroken&&c.dayCreated===s.day)){
    let offender:string|undefined;
    if(c.tactical?.type==='horse_intel')offender=s.claims.find(claim=>claim.contractId===c.id&&claim.round===s.round&&events.some(e=>e.id===claim.id&&e.delta!==claim.delta))?.sourceId;
    if(c.tactical?.type==='horse_pool'&&s.round<=Math.min(4,c.tactical.roundsCovered)){const t=c.tactical.trackIndex??0;offender=c.members.find(id=>{const order=s.orders[id]!;return order.trade==='SELL'&&order.trackIndex===t||s.cash[id]!>0&&(order.pushTrack!==t||order.push<1);});
      if(!offender)keptPacts.push({contractId:c.id,round:s.round});}
    if(offender){c.isBroken=true;breaches.push({contractId:c.id,betrayerId:offender,round:s.round});}
    else if(c.tactical?.type==='horse_intel'&&s.round===5)keptPacts.push({contractId:c.id,round:1});
  }
  const values=s.round===5?horseFinalValues(positions):prices,scores=Object.fromEntries(s.players.map(p=>[p.id,cash[p.id]!+shares[p.id]!.reduce((sum,n,t)=>sum+n*values[t]!,0)]));
  let updated:DarkHorseState=s;
  for(const u of s.loopholes?.uses.filter(u=>u.gameId==='darkHorseRace'&&!u.exposed)??[]){const actual=events.find(e=>e.id===u.eventId);if(actual){const exposed=actual.delta!==u.claimedDelta;updated=changeLoophole(updated,'darkHorseRace',u.round,{exposed});if(exposed){const relations=copy(updated.relationships);for(const p of s.players.filter(p=>p.id!==u.humanId)){const edge=relations[p.id]?.[u.humanId];if(edge){edge.trust=Math.max(-100,edge.trust-20);edge.grudge=Math.min(100,edge.grudge+10);}}updated={...updated,relationships:relations};}}
    if(u.round===s.round){const h=s.orders[u.humanId],others=Object.entries(s.orders).filter(([id])=>id!==u.humanId);const lane=u.trackIndex!;const net=others.filter(([,o])=>o.trackIndex===lane).reduce((n,[,o])=>n+(o.trade==='BUY'?o.quantity:o.trade==='SELL'?-o.quantity:0),0);if(h&&h.trackIndex===lane&&(h.trade==='SELL'&&net>0||h.trade==='BUY'&&net<0))updated=changeLoophole(updated,'darkHorseRace',u.round,{benefit:true});}
  }
  const summary=`赛马第${s.round}轮：${positions.map((position,t)=>`${HORSE_TRACKS[t]} ${position}格 / 股价${prices[t]}`).join('；')}。`;
  return {...updated,status:s.round===5?'FINISHED':'ROUND_RESULT',prices,positions,cash,shares,scores,contracts,breaches,keptPacts,
    players:s.players.map(p=>({...p,emotion:breaches.some(b=>b.round===s.round&&s.contracts.find(c=>c.id===b.contractId)?.members.includes(p.id))?'tilt':'calm'})),
    history:[...s.history,{round:s.round,orders:copy(s.orders),events:copy(events),prices:[...prices],positions:[...positions],summary}]};
}
export function advanceHorseRound(s:DarkHorseState):DarkHorseState {if(s.status!=='ROUND_RESULT')throw new Error('本轮尚未结算。');return {...s,round:s.round+1,status:'DECLARE',orders:{}};}
export function horsePeekCandidates(s:DarkHorseState,id:string):HorseEvent[]{return s.events.filter(e=>e.round>=s.round&&!s.intel[id]?.some(i=>i.id===e.id&&['SYSTEM','BURN'].includes(i.sourceId))).map(e=>({...e,delta:0}));}
export function canBurnHorseIntel(s:DarkHorseState,id:string):boolean{return ['DECLARE','CHOOSING'].includes(s.status)&&!s.orders[id]&&!s.burnRounds[id]?.includes(s.round)&&!!s.players.find(p=>p.id===id)?.pieces.length&&horsePeekCandidates(s,id).length>0;}
export function burnHorseIntel(s:DarkHorseState,id:string,eventId:string):DarkHorseState {
  if(!canBurnHorseIntel(s,id)||!horsePeekCandidates(s,id).some(e=>e.id===eventId))throw new Error('本轮已窥探、匹斯不足或情报已公开。');
  return {...s,players:s.players.map(p=>p.id===id?{...p,pieces:p.pieces.slice(1)}:p),intel:{...s.intel,[id]:[...s.intel[id]!,{...s.events.find(e=>e.id===eventId)!,sourceId:'BURN'}]},burnRounds:{...s.burnRounds,[id]:[...(s.burnRounds[id]??[]),s.round]}};
}
export function getDarkHorseResult(s:DarkHorseState):MainMatchResult {
  if(s.status!=='FINISHED')throw new Error('赛马尚未结束。');const rankingIds=[...s.players].sort((a,b)=>s.scores[b.id]!-s.scores[a.id]!||a.codename.localeCompare(b.codename)).map(p=>p.id),human=s.players.find(p=>p.isHuman),orders=human?s.history.map(h=>h.orders[human.id]!):[];
  return {gameId:'darkHorseRace',matchId:s.matchId,rankingIds,winnerIds:[rankingIds[0]!],loserId:rankingIds.at(-1)!,pieceRewards:{},breaches:s.breaches,keptPacts:s.keptPacts,
    playerStatsDelta:{bluffsAttempted:0,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:human?s.burnRounds[human.id]?.length??0:0},
    profileDelta:human?{horseTrades:orders.filter(o=>o.trade!=='HOLD').length,horseDumps:orders.filter((o,i)=>o.trade==='SELL'&&i<4).length,horsePacts:s.contracts.filter(c=>c.members.includes(human.id)&&c.tactical?.type.startsWith('horse_')).length,horseBetrayals:s.breaches.filter(b=>b.betrayerId===human.id).length,horseIntelPeeks:s.burnRounds[human.id]?.length??0}:{},
    summaryLog:[...s.history.map(h=>h.summary),`终局每股份兑付：${horseFinalValues(s.positions).map((n,t)=>`${HORSE_TRACKS[t]} ${n}`).join(' / ')}。`,`暗股赛马净值：${rankingIds.map(id=>`${s.players.find(p=>p.id===id)!.name} ${s.scores[id]}`).join(' / ')}。`]};
}
export function validateDarkHorseRuntime(v:unknown,players?:readonly Player[],matchId?:string):v is DarkHorseState {
  if(!record(v))return false;const s=v as unknown as DarkHorseState;
  if(s.gameId!=='darkHorseRace'||!validM3Players(s.players,[3,8],players)||typeof s.matchId!=='string'||matchId&&s.matchId!==matchId||!money(s.round)||s.round<1||s.round>5||s.maxRounds!==5||!['DECLARE','CHOOSING','AWAITING_REVEAL','ROUND_RESULT','FINISHED'].includes(s.status)||!['rookie','pro','god'].includes(s.difficulty))return false;
  if(![s.intel,s.cash,s.shares,s.orders,s.scores,s.burnRounds,s.shareModes,s.relationships,s.profileSnapshot].every(record)||![s.contracts,s.events,s.history,s.claims,s.breaches,s.keptPacts].every(Array.isArray)||typeof s.exchanged!=='boolean'||typeof s.m2Enabled!=='boolean')return false;
  const vector=(a:unknown)=>Array.isArray(a)&&a.length===4&&a.every(money);
  const event=(e:unknown):e is HorseEvent=>record(e)&&typeof e.id==='string'&&money(e.round)&&e.round>=1&&e.round<=5&&track(e.trackIndex)&&Number.isInteger(e.delta)&&Number(e.delta)>=-4&&Number(e.delta)<=4;
  if(!vector(s.prices)||s.prices.some(p=>p<2)||!vector(s.positions)||s.events.length!==20||!s.events.every(event)||s.events.some(e=>e.delta< -2)||new Set(s.events.map(e=>e.id)).size!==20
    ||new Set(s.events.map(e=>`${e.round}:${e.trackIndex}`)).size!==20||s.history.length>5)return false;
  const ids=new Set(s.players.map(p=>p.id));
  if(!s.contracts.every(c=>record(c)&&typeof c.id==='string'&&Array.isArray(c.members)&&c.members.length>=2&&c.members.every(id=>typeof id==='string')&&Array.isArray(c.plannedBetrayerIds)&&c.plannedBetrayerIds.every(id=>c.members.includes(id))&&typeof c.isBroken==='boolean'
    &&(c.tactical===undefined||record(c.tactical)&&typeof c.tactical.type==='string'&&money(c.tactical.roundsCovered)&&c.tactical.roundsCovered>=1&&(c.tactical.trackIndex===undefined||track(c.tactical.trackIndex))))
    ||new Set(s.contracts.map(c=>c.id)).size!==s.contracts.length)return false;
  const matchingEvent=(e:HorseEvent)=>s.events.some(actual=>actual.id===e.id&&actual.round===e.round&&actual.trackIndex===e.trackIndex);
  if(!s.claims.every(c=>event(c)&&typeof c.sourceId==='string'&&ids.has(c.sourceId)&&typeof c.recipientId==='string'&&ids.has(c.recipientId)&&c.sourceId!==c.recipientId&&typeof c.contractId==='string'&&matchingEvent(c)
    &&s.contracts.some(contract=>contract.id===c.contractId&&contract.tactical?.type==='horse_intel'&&contract.members.includes(c.sourceId)&&contract.members.includes(c.recipientId)))
    ||!s.breaches.every(b=>record(b)&&typeof b.contractId==='string'&&typeof b.betrayerId==='string'&&ids.has(b.betrayerId)&&money(b.round)&&b.round>=1&&b.round<=s.round&&s.contracts.some(c=>c.id===b.contractId&&c.members.includes(b.betrayerId)))
    ||!s.keptPacts.every(k=>record(k)&&typeof k.contractId==='string'&&money(k.round)&&k.round>=1&&k.round<=s.round&&s.contracts.some(c=>c.id===k.contractId&&c.tactical&&k.round<=c.tactical.roundsCovered)))return false;
  return s.players.every(p=>money(s.cash[p.id])&&money(s.scores[p.id])&&vector(s.shares[p.id])&&Array.isArray(s.intel[p.id])&&s.intel[p.id]!.every(i=>event(i)&&typeof i.sourceId==='string'&&(['SYSTEM','BURN'].includes(i.sourceId)||ids.has(i.sourceId))&&matchingEvent(i)
      &&(!['SYSTEM','BURN'].includes(i.sourceId)||s.events.some(actual=>actual.id===i.id&&actual.delta===i.delta)))&&['TRUTH','LIE'].includes(s.shareModes[p.id]!)
    &&(!s.burnRounds[p.id]||Array.isArray(s.burnRounds[p.id])&&s.burnRounds[p.id]!.length<=5&&new Set(s.burnRounds[p.id]).size===s.burnRounds[p.id]!.length&&s.burnRounds[p.id]!.every(r=>money(r)&&r>=1&&r<=s.round)))
    &&Object.entries(s.orders).every(([id,o])=>s.players.some(p=>p.id===id)&&record(o)&&track(o.trackIndex)&&track(o.pushTrack)&&money(o.push)&&o.push<=3&&money(o.quantity)&&o.quantity<=3&&['BUY','SELL','HOLD'].includes(o.trade))
    &&s.history.every(h=>record(h)&&money(h.round)&&Array.isArray(h.events)&&h.events.every(event)&&record(h.orders)&&vector(h.prices)&&vector(h.positions)&&typeof h.summary==='string');
}

registerGameExtension('darkHorseRace',{recalculateDecision:(value,id,rng)=>chooseHorseOrder(buildHorseObservation(value as DarkHorseState,id),rng)});

registerEngineRuntime('darkHorseRace', {validate: (state, matchId) => validateDarkHorseRuntime(state, undefined, matchId)});

export function chooseHorseOrder(o:HorseObservation,rng:RandomSource):HorseOrder{return selectLegacyUtility("darkHorseRace",o,rng,brainRng=>chooseHorseOrderLegacyV40(o,brainRng));}
