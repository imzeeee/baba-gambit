import {selectLegacyUtility} from '../../ai/kernel/legacy';
import {registerEngineRuntime} from '../../v2/engineRuntimeRegistry';
import {resolveIntelDirective,getIntelTarget} from '../../v3/intrigue/intel';
import {latestLoophole,changeLoophole,type WithLoopholes} from '../../v3/intrigue/loopholeTypes';
import type {Player} from '../../types/game';
import type {ContractBreach,MainMatchResult} from '../../types/mainMatch';
import type {PlayerProfile} from '../../types/meta';
import type {RelationshipMatrix,SecretContract,MainSocialSignal} from '../../types/social';
import type {MainMatchInitContext} from '../../v2/pluginTypes';
import {mentalPolicy,mentalPersonality,mentalMemory} from '../../v3/psychology/decision';
import {shuffle,type RandomSource} from '../../utils/rng';
import {validM3Players,record} from '../../m3/validation';
import {publicLeaderThreat} from '../../v2/difficulty';

export type ContactChoice=string|null;
export interface ContactRound {
  round:number; pairs:[string,string][]; byes:string[]; aloneIds:string[];
  gains:Record<string,number>; summary:string;
}
export interface SilentContactState extends WithLoopholes {
  gameId:'silentContact';matchId:string;day:number;round:number;maxRounds:5;
  status:'DECLARE'|'CHOOSING'|'RESPONDING'|'AWAITING_REVEAL'|'ROUND_RESULT'|'FINISHED';
  players:Player[];relationships:RelationshipMatrix;contracts:SecretContract[];socialSignals:MainSocialSignal[];
  m2Enabled:boolean;difficulty:'rookie'|'pro'|'god';profileSnapshot:Partial<PlayerProfile>;
  initialCarrierIds:string[];infected:Record<string,boolean>;knownInfected:Record<string,boolean>;
  choices:Record<string,ContactChoice>;drafts:Record<string,ContactChoice>;responses:Record<string,boolean>;
  scores:Record<string,number>;solitudeStreak:Record<string,number>;contactCounts:Record<string,number>;spread:Record<string,number>;
  tests:Record<string,Record<string,{round:number;infected:boolean}>>;testRounds:Record<string,number[]>;
  history:ContactRound[];breaches:ContractBreach[];keptPacts:{contractId:string;round:number}[];
}
const clone=<T,>(value:T):T=>structuredClone(value);
const responseKey=(from:string,to:string)=>`${from}>${to}`;
const activePacts=(s:SilentContactState,id:string)=>s.contracts.filter(c=>s.m2Enabled&&!c.isBroken&&c.dayCreated===s.day&&c.members.includes(id)&&c.tactical&&s.round<=c.tactical.roundsCovered);
export function createSilentContact(ctx:MainMatchInitContext,rng:RandomSource):SilentContactState {
  if(!validM3Players(ctx.players,[3,8]))throw new Error('潜伏接触需要3–8名不同参赛者。');
  const ids=ctx.players.map(p=>p.id),initialCarrierIds=shuffle(ids,rng).slice(0,ids.length>=7?2:1);
  const infected=Object.fromEntries(ids.map(id=>[id,initialCarrierIds.includes(id)]));
  const zeros=()=>Object.fromEntries(ids.map(id=>[id,0]));
  return {gameId:'silentContact',matchId:ctx.matchId,day:ctx.day,round:1,maxRounds:5,status:'DECLARE',players:clone(ctx.players),relationships:clone(ctx.relationships),contracts:clone(ctx.contracts),socialSignals:clone(ctx.socialSignals),
    m2Enabled:ctx.m2Enabled??false,difficulty:ctx.difficulty??'pro',profileSnapshot:clone(ctx.profileSnapshot??{}),initialCarrierIds,infected,knownInfected:{...infected},choices:{},drafts:{},responses:{},scores:zeros(),solitudeStreak:zeros(),contactCounts:zeros(),spread:zeros(),tests:{},testRounds:{},history:[],breaches:[],keptPacts:[]};
}
/** No actual carrier list, infection map, sealed proposals, or another player's tests cross this boundary. */
export function getSilentContactObservation(s:SilentContactState,actorId:string) {
  const actor=s.players.find(p=>p.id===actorId);if(!actor)throw new Error('观察者不在场。');
  const threat=publicLeaderThreat(s.players,actorId,s.scores);
  return {actor:clone(actor),...(threat?{leaderThreat:threat}:{}),...(s.matchId?{matchId:s.matchId}:{}),round:s.round,ownInfected:s.knownInfected[actorId]!,initialCarrierCount:s.initialCarrierIds.length,
    players:s.players.map(p=>({id:p.id,codename:p.codename,isHuman:p.isHuman,score:s.scores[p.id]!,contactCount:s.contactCounts[p.id]!})),
    relationships:Object.fromEntries(s.players.filter(p=>p.id!==actorId).map(p=>[p.id,{trust:s.relationships[actorId]?.[p.id]?.trust??0,grudge:s.relationships[actorId]?.[p.id]?.grudge??0}])),
    publicSuspicion:{...(s.loopholes?.publicSuspicion??{})},history:clone(s.history),confirmed:clone(s.tests[actorId]??{}),solitudeStreak:s.solitudeStreak[actorId]!,
    contracts:clone(activePacts(s,actorId)).map(c=>({...c,plannedBetrayerIds:c.plannedBetrayerIds.filter(id=>id===actorId)})),
    signals:clone(s.socialSignals.filter(sig=>sig.observerId===actorId)),difficulty:s.difficulty,profile:clone(s.profileSnapshot)};
}
export type ContactObservation=ReturnType<typeof getSilentContactObservation>;
/** Probabilistic beliefs use only this observer's legal test results and the public contact chain. */
export function inferContactRisk(o:ContactObservation,targetId:string):number {
  const test=o.confirmed[targetId];if(test?.infected)return 1;if(test?.round===o.round)return .02;
  const suspicion=(o.publicSuspicion?.[targetId]??0)*.18;
  const base=Math.min(.9,o.initialCarrierCount/o.players.length+suspicion);if(o.difficulty==='rookie')return base;
  const lastNegative=test?.round??0;
  const exposures=o.history.filter(h=>h.round>=lastNegative).flatMap(h=>h.pairs).filter(pair=>pair.includes(targetId));
  const confirmedPositive=new Set(Object.entries(o.confirmed).filter(([,t])=>t.infected).map(([id])=>id));
  if(o.ownInfected)confirmedPositive.add(o.actor.id);
  let risk=test?.infected===false?.03:base;
  for(const pair of exposures){const other=pair.find(id=>id!==targetId)!;risk+=confirmedPositive.has(other)?.45:.04;}
  const career=(o.profile.contactInfectedBetrayals??0)/Math.max(1,o.profile.contactPacts??0);
  if(o.difficulty==='god'&&o.players.find(p=>p.id===targetId)?.isHuman)risk+=Math.min(.2,career*.2);
  return Math.min(.95,risk);
}
function guarded(o:ContactObservation,targetId:string) {return o.contracts.find(c=>c.tactical?.type==='contact_guard'&&c.members.includes(targetId));}
export function chooseContactInvitationLegacyV40(o:ContactObservation,rng:RandomSource):ContactChoice {
  if(resolveIntelDirective(o.actor,'silentContact',o.matchId??'')?.command?.kind==='CONTACT_PLAYER')return o.players.some(p=>p.id==='human')?'human':null;
  const policy=mentalPolicy(o.actor,{gameId:'silentContact',round:o.round}),p=mentalPersonality(o.actor,{gameId:'silentContact',round:o.round}),noise=o.difficulty==='rookie'?2:o.difficulty==='god'?.35:.8;
  let best:ContactChoice=null,bestUtility=(o.solitudeStreak>=1?-1:0)+(rng()-.5)*noise;
  for(const target of o.players.filter(t=>t.id!==o.actor.id)){
    const pact=guarded(o,target.id),planned=policy?.noFirstBetrayal?false:pact?.plannedBetrayerIds.includes(o.actor.id);
    if(pact&&o.ownInfected&&!planned)continue;
    const isolated=o.contracts.find(c=>c.tactical?.type==='contact_isolate'&&c.tactical.targetId===target.id);
    if(isolated&&!isolated.plannedBetrayerIds.includes(o.actor.id))continue;
    const rel=o.relationships[target.id]!,risk=inferContactRisk(o,target.id);
    let utility=3+rel.trust*.025-rel.grudge*p.vengeance*.035-risk*(o.ownInfected?.2:6*(1-p.risk));
    if(o.leaderThreat?.targetId===target.id)utility+=o.leaderThreat.weight*(o.ownInfected?5:-5);
    if(policy){utility+=mentalMemory(o.actor,target.id).contactWithPlayer*4;if(policy.revengeTargetId===target.id)utility+=o.ownInfected?20:-20;if(policy.collapse==='FOLLOW')utility+=rel.trust*.08;}
    if(o.ownInfected)utility+=1.5;
    if(pact)utility+=planned?(o.ownInfected?6:-2):4+p.loyalty*2;
    if(pact?.tactical?.signal==='warn'&&planned)utility-=2;
    if(o.signals.some(sig=>sig.subjectId===target.id&&sig.stance==='DECEPTIVE'))utility-=1;
    utility+=(rng()-.5)*noise;
    if(utility>bestUtility){best=target.id;bestUtility=utility;}
  }
  return best;
}
export function chooseContactAcceptanceLegacyV40(o:ContactObservation,inviterId:string,rng:RandomSource):boolean {
  if(inviterId===o.actor.id||!o.relationships[inviterId])return false;
  if(inviterId==='human'&&resolveIntelDirective(o.actor,'silentContact',o.matchId??'')?.command?.kind==='CONTACT_PLAYER')return true;
  const policy=mentalPolicy(o.actor,{gameId:'silentContact',round:o.round,alliedWithPlayer:inviterId==='human'});
  const pact=guarded(o,inviterId),planned=policy?.noFirstBetrayal?false:pact?.plannedBetrayerIds.includes(o.actor.id);
  if(policy?.rejectPlayerOffers&&inviterId==='human')return false;
  if(o.contracts.some(c=>c.tactical?.type==='contact_isolate'&&c.tactical.targetId===inviterId&&!c.plannedBetrayerIds.includes(o.actor.id)))return false;
  if(pact&&o.ownInfected&&!planned)return false;
  if(pact&&!planned)return true;
  const rel=o.relationships[inviterId]!,risk=inferContactRisk(o,inviterId),p=mentalPersonality(o.actor,{gameId:'silentContact',round:o.round});
  const pressure=o.leaderThreat?.targetId===inviterId?o.leaderThreat.weight*(o.ownInfected?.15:-.35):0;
  const threshold=Math.max(.04,Math.min(.98,.72+rel.trust*.006-rel.grudge*.004-risk*(o.ownInfected?.05:.45)*(1-p.risk)+(o.ownInfected?.15:0)+(policy?mentalMemory(o.actor,inviterId).contactWithPlayer*.25:0)+pressure));
  return rng()<threshold;
}
function sealNpcResponses(s:SilentContactState,rng:RandomSource):SilentContactState {
  const responses={...s.responses};
  for(const [from,to]of Object.entries(s.choices))if(to&&s.players.find(p=>p.id===to)&&!s.players.find(p=>p.id===to)!.isHuman){
    const actor=s.players.find(p=>p.id===to)!,d=resolveIntelDirective(actor,'silentContact',s.matchId),t=getIntelTarget(actor,'silentContact',s.matchId);
    responses[responseKey(from,to)]=d?.command?.kind==='CONTACT_PLAYER'&&s.players.find(p=>p.isHuman)?.id===from?true:t===from?false:chooseContactAcceptance(getSilentContactObservation(s,to),from,rng);
  }
  const human=s.players.find(p=>p.isHuman),incoming=human?Object.entries(s.choices).some(([id,to])=>id!==human.id&&to===human.id):false;
  let next:SilentContactState={...s,responses,status:incoming?'RESPONDING':'AWAITING_REVEAL'};
  const call=latestLoophole(s,'silentContact',s.round);if(call&&s.choices[call.humanId]===call.targetId){const accepted=responses[responseKey(call.humanId,call.targetId!)]===true;next=changeLoophole(next,'silentContact',s.round,{accepted});if(!accepted)next={...next,loopholes:{...next.loopholes!,publicSuspicion:{...next.loopholes?.publicSuspicion,[call.targetId!]:(next.loopholes?.publicSuspicion?.[call.targetId!]??0)+1}}};}
  return next;
}
export function prepareContactRound(s:SilentContactState,rng:RandomSource):SilentContactState {
  if(s.status!=='DECLARE')throw new Error('本轮已经开始。');
  const choices:Record<string,ContactChoice>={};for(const p of s.players.filter(p=>!p.isHuman)){const d=resolveIntelDirective(p,'silentContact',s.matchId),t=getIntelTarget(p,'silentContact',s.matchId);let choice=d?.command?.kind==='CONTACT_PLAYER'?s.players.find(p=>p.isHuman)!.id:chooseContactInvitation(getSilentContactObservation(s,p.id),rng);if(t===choice)choice=null;choices[p.id]=choice;}
  const human=s.players.find(p=>p.isHuman),drafts=human?{[human.id]:s.players.find(p=>p.id!==human.id)!.id}:{};
  const next:SilentContactState={...s,status:'CHOOSING',choices,drafts,responses:{}};
  return human?next:sealNpcResponses(next,rng);
}
export function setContactTarget(s:SilentContactState,id:string,targetId:ContactChoice):SilentContactState {
  if(s.status!=='CHOOSING'||!s.players.some(p=>p.id===id)||s.choices[id]!==undefined||targetId!==null&&(!s.players.some(p=>p.id===targetId)||targetId===id))throw new Error('拟邀约对象无效或已封存。');
  return {...s,drafts:{...s.drafts,[id]:targetId}};
}
export function lockContactChoice(s:SilentContactState,id:string,targetId:ContactChoice,rng:RandomSource):SilentContactState {
  const draft=setContactTarget(s,id,targetId),next={...draft,choices:{...draft.choices,[id]:targetId}};
  return sealNpcResponses(next,rng);
}
export function incomingContactInvitations(s:SilentContactState,id:string):string[]{return Object.entries(s.choices).filter(([from,to])=>from!==id&&to===id).map(([from])=>from);}
/** An accepted incoming invitation replaces the outgoing choice, preventing accidental double booking. */
export function respondToContactInvitations(s:SilentContactState,id:string,acceptId:string|null):SilentContactState {
  if(s.status!=='RESPONDING'||!s.players.some(p=>p.id===id&&p.isHuman))throw new Error('当前没有等待你的邀约。');
  const incoming=incomingContactInvitations(s,id);if(acceptId!==null&&!incoming.includes(acceptId))throw new Error('该人没有向你发出邀约。');
  const responses={...s.responses};for(const from of incoming)responses[responseKey(from,id)]=from===acceptId;
  return {...s,choices:acceptId===null?s.choices:{...s.choices,[id]:acceptId},responses,status:'AWAITING_REVEAL'};
}
export function contactPairs(s:SilentContactState):[string,string][] {
  const ids=s.players.map(p=>p.id),start=(s.round-1)%ids.length,order=[...ids.slice(start),...ids.slice(0,start)];
  const candidates=Object.entries(s.choices).filter((entry):entry is [string,string]=>entry[1]!==null&&s.responses[responseKey(entry[0],entry[1])]===true)
    .sort(([a,toA],[b,toB])=>Number(s.choices[toB]===b)-Number(s.choices[toA]===a)||order.indexOf(a)-order.indexOf(b));
  const used=new Set<string>(),pairs:[string,string][]=[];
  for(const [from,to]of candidates)if(!used.has(from)&&!used.has(to)){used.add(from);used.add(to);pairs.push([from,to]);}
  return pairs;
}
export function resolveContactRound(s:SilentContactState):SilentContactState {
  if(s.status!=='AWAITING_REVEAL'||s.players.some(p=>s.choices[p.id]===undefined))throw new Error('仍有邀约未处理。');
  const pairs=contactPairs(s),matched=new Set(pairs.flat()),infected={...s.infected},spread={...s.spread};
  const gains=Object.fromEntries(s.players.map(p=>[p.id,matched.has(p.id)?3:0]));
  const solitudeStreak={...s.solitudeStreak},contactCounts={...s.contactCounts};
  for(const p of s.players){if(matched.has(p.id)){solitudeStreak[p.id]=0;contactCounts[p.id]!++;}else if(s.choices[p.id]===null){solitudeStreak[p.id]!++;if(solitudeStreak[p.id]!>=2)gains[p.id]=-1;}else solitudeStreak[p.id]=0;}
  for(const [a,b]of pairs){if(s.infected[a]&&!s.infected[b]){infected[b]=true;spread[a]!++;}if(s.infected[b]&&!s.infected[a]){infected[a]=true;spread[b]!++;}}
  if(s.round===5)for(const p of s.players)if(contactCounts[p.id]!<2)gains[p.id]!-=2;
  const breaches=[...s.breaches],keptPacts=[...s.keptPacts],contracts=clone(s.contracts);
  if(s.m2Enabled)for(const c of contracts.filter(c=>!c.isBroken&&c.dayCreated===s.day&&['contact_guard','contact_isolate'].includes(c.tactical?.type??'')&&s.round<=c.tactical!.roundsCovered)){
    const contactsAlly=(id:string)=>pairs.some(pair=>pair.includes(id)&&pair.some(other=>other!==id&&c.members.includes(other)));
    const severe=c.members.find(id=>s.knownInfected[id]&&contactsAlly(id));
    let offender:string|undefined=severe;
    if(!offender&&c.tactical!.type==='contact_isolate')offender=c.members.find(id=>pairs.some(pair=>pair.includes(id)&&pair.includes(c.tactical!.targetId??'')));
    if(!offender&&c.tactical!.type==='contact_guard')offender=c.members.find(id=>{
      const other=c.members.find(ally=>ally!==id)!;
      const otherAllyMatched=pairs.some(pair=>pair.includes(id)&&pair.some(ally=>ally!==id&&activePacts(s,id).some(p=>p.tactical?.type==='contact_guard'&&p.members.includes(ally))));
      return !s.knownInfected[id]&&!otherAllyMatched&&s.choices[other]===id&&s.responses[responseKey(other,id)]===false;
    });
    if(offender){breaches.push({contractId:c.id,betrayerId:offender,round:s.round,...(severe?{severity:'severe' as const}:{})});c.isBroken=true;}
    else if(c.tactical!.type==='contact_isolate'||c.members.some(contactsAlly))keptPacts.push({contractId:c.id,round:s.round});
  }
  const aloneIds=s.players.filter(p=>!matched.has(p.id)&&s.choices[p.id]===null).map(p=>p.id),byes=s.players.filter(p=>!matched.has(p.id)&&s.choices[p.id]!==null).map(p=>p.id);
  const summary=`第${s.round}轮：${pairs.length}组接触，${byes.length}人未配对轮空，${aloneIds.length}人主动独处。新检测通知仅在下轮本人终端发出。`;
  const call=latestLoophole(s,'silentContact',s.round);let updated=s;
  if(call){const paired=pairs.some(p=>p.includes(call.humanId)&&p.includes(call.targetId!)),refused=call.accepted===false&&!pairs.some(p=>p.includes(call.targetId!));updated=changeLoophole(s,'silentContact',s.round,{benefit:paired&&gains[call.humanId]!>0||refused});}
  return {...updated,status:s.round===5?'FINISHED':'ROUND_RESULT',infected,spread,contactCounts,solitudeStreak,contracts,breaches,keptPacts,
    scores:Object.fromEntries(s.players.map(p=>[p.id,s.scores[p.id]!+gains[p.id]!])),
    players:s.players.map(p=>({...p,emotion:breaches.some(b=>b.round===s.round&&s.contracts.find(c=>c.id===b.contractId)?.members.includes(p.id))?'tilt':matched.has(p.id)?'smirk':'sweat'})),
    history:[...s.history,{round:s.round,pairs,byes,aloneIds,gains,summary}]};
}
export function advanceContactRound(s:SilentContactState):SilentContactState {
  if(s.status!=='ROUND_RESULT')throw new Error('请先完成本轮结算。');
  return {...s,round:s.round+1,status:'DECLARE',knownInfected:{...s.infected},choices:{},drafts:{},responses:{}};
}
export function canTestContact(s:SilentContactState,id:string,targetId:string):boolean {
  const legal=s.drafts[id]===targetId||s.choices[id]===targetId||s.history.at(-1)?.pairs.some(pair=>pair.includes(id)&&pair.includes(targetId));
  return ['CHOOSING','RESPONDING'].includes(s.status)&&id!==targetId&&s.players.some(p=>p.id===targetId)&&!!legal&&!s.testRounds[id]?.includes(s.round)&&!!s.players.find(p=>p.id===id)?.pieces.length;
}
export function testContact(s:SilentContactState,id:string,targetId:string):SilentContactState {
  if(!canTestContact(s,id,targetId))throw new Error('只能检测上轮接触者或拟邀约对象；每轮一次，须持有1匹斯。');
  return {...s,players:s.players.map(p=>p.id===id?{...p,pieces:p.pieces.slice(1)}:p),testRounds:{...s.testRounds,[id]:[...(s.testRounds[id]??[]),s.round]},
    tests:{...s.tests,[id]:{...s.tests[id],[targetId]:{round:s.round,infected:s.infected[targetId]!}}}};
}
export function getSilentContactResult(s:SilentContactState):MainMatchResult {
  if(s.status!=='FINISHED')throw new Error('接触实验尚未结束。');
  const allInfected=s.players.every(p=>s.infected[p.id]);
  const group=(id:string)=>allInfected?(s.initialCarrierIds.includes(id)?0:1):(s.infected[id]?1:0);
  const metric=(id:string)=>s.scores[id]!+(s.infected[id]?s.spread[id]!*2:0);
  const rankingIds=[...s.players].sort((a,b)=>group(a.id)-group(b.id)||metric(b.id)-metric(a.id)||a.codename.localeCompare(b.codename)).map(p=>p.id),human=s.players.find(p=>p.isHuman);
  return {gameId:'silentContact',matchId:s.matchId,rankingIds,winnerIds:[rankingIds[0]!],loserId:rankingIds.at(-1)!,pieceRewards:{},breaches:s.breaches,keptPacts:s.keptPacts,
    playerStatsDelta:{bluffsAttempted:0,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:human?s.testRounds[human.id]?.length??0:0},
    profileDelta:human?{contactRounds:s.history.length,contactAccepted:s.contactCounts[human.id]!,contactTests:s.testRounds[human.id]?.length??0,
      contactPacts:s.contracts.filter(c=>c.members.includes(human.id)&&['contact_guard','contact_isolate'].includes(c.tactical?.type??'')).length,
      contactInfectedBetrayals:s.breaches.filter(b=>b.betrayerId===human.id&&b.severity==='severe').length}:{},
    summaryLog:[...s.history.map(h=>h.summary),allInfected?'全员感染：初始载体优先，组内按积分＋每次成功传播2分排序。':'健康者优先按积分排序；感染者随后按积分＋每次成功传播2分排序。',
      `潜伏接触终场：${rankingIds.map(id=>`${s.players.find(p=>p.id===id)!.name} ${s.infected[id]?'感染':'健康'} ${s.scores[id]}分／传播${s.spread[id]}`).join(' / ')}`]};
}
export function validateSilentContactRuntime(value:unknown,players?:readonly Player[],matchId?:string):value is SilentContactState {
  if(!record(value))return false;const s=value as unknown as SilentContactState;
  if(s.gameId!=='silentContact'||!validM3Players(s.players,[3,8],players)||typeof s.matchId!=='string'||matchId!==undefined&&s.matchId!==matchId||s.maxRounds!==5||!Number.isInteger(s.round)||s.round<1||s.round>5||!Number.isInteger(s.day)||s.day<1
    ||!['DECLARE','CHOOSING','RESPONDING','AWAITING_REVEAL','ROUND_RESULT','FINISHED'].includes(s.status)||!['rookie','pro','god'].includes(s.difficulty)||typeof s.m2Enabled!=='boolean'||!record(s.profileSnapshot)
    ||![s.relationships,s.infected,s.knownInfected,s.choices,s.drafts,s.responses,s.scores,s.solitudeStreak,s.contactCounts,s.spread,s.tests,s.testRounds].every(record)||!Array.isArray(s.initialCarrierIds)||!Array.isArray(s.history)||s.history.length>5||!Array.isArray(s.contracts)||!Array.isArray(s.socialSignals)||!Array.isArray(s.breaches)||!Array.isArray(s.keptPacts))return false;
  const ids=s.players.map(p=>p.id),id=(v:unknown)=>typeof v==='string'&&ids.includes(v),idList=(v:unknown)=>Array.isArray(v)&&new Set(v).size===v.length&&v.every(id);
  const int=(v:unknown,min:number,max:number)=>Number.isInteger(v)&&Number(v)>=min&&Number(v)<=max;
  if(!idList(s.initialCarrierIds)||s.initialCarrierIds.length!==(ids.length>=7?2:1)||!s.initialCarrierIds.every(p=>s.infected[p]))return false;
  const choiceMap=(v:Record<string,ContactChoice>)=>Object.entries(v).every(([key,target])=>id(key)&&(target===null||id(target)&&target!==key));
  return ids.every(p=>typeof s.infected[p]==='boolean'&&typeof s.knownInfected[p]==='boolean'&&(!s.knownInfected[p]||s.infected[p])&&int(s.scores[p],-20,15)&&int(s.solitudeStreak[p],0,5)&&int(s.contactCounts[p],0,5)&&int(s.spread[p],0,7)&&record(s.relationships[p]))
    &&choiceMap(s.choices)&&choiceMap(s.drafts)&&Object.entries(s.responses).every(([key,v])=>{const [a,b]=key.split('>');return id(a)&&id(b)&&a!==b&&typeof v==='boolean';})
    &&Object.entries(s.testRounds).every(([p,rounds])=>id(p)&&idListRound(rounds,s.round))
    &&Object.entries(s.tests).every(([p,tests])=>id(p)&&record(tests)&&Object.entries(tests).every(([target,t])=>id(target)&&record(t)&&int(t.round,1,s.round)&&typeof t.infected==='boolean'))
    &&s.history.every((h,i)=>record(h)&&h.round===i+1&&Array.isArray(h.pairs)&&h.pairs.every(pair=>idList(pair)&&pair.length===2)&&new Set(h.pairs.flat()).size===h.pairs.length*2&&idList(h.byes)&&idList(h.aloneIds)&&record(h.gains)&&Object.values(h.gains).every(n=>int(n,-3,3))&&typeof h.summary==='string')
    &&s.contracts.every(c=>record(c)&&typeof c.id==='string'&&Array.isArray(c.members)&&c.members.length===2&&c.members.every(id)&&Array.isArray(c.plannedBetrayerIds)&&c.plannedBetrayerIds.every(id)&&typeof c.isBroken==='boolean')
    &&s.breaches.every(b=>record(b)&&typeof b.contractId==='string'&&id(b.betrayerId)&&int(b.round,1,s.round)&&(b.severity===undefined||b.severity==='severe'))
    &&s.keptPacts.every(k=>record(k)&&typeof k.contractId==='string'&&int(k.round,1,s.round))
    &&s.socialSignals.every(sig=>record(sig)&&id(sig.observerId)&&id(sig.subjectId)&&typeof sig.weight==='number'&&Number.isFinite(sig.weight))
    &&(s.status!=='FINISHED'||s.history.length===5)&&(s.status!=='RESPONDING'||s.players.some(p=>p.isHuman));
}
function idListRound(value:unknown,max:number):boolean{return Array.isArray(value)&&value.length<=5&&new Set(value).size===value.length&&value.every(n=>Number.isInteger(n)&&n>=1&&n<=max);}

registerEngineRuntime('silentContact', {validate: (state, matchId) => validateSilentContactRuntime(state, undefined, matchId)});

export function chooseContactInvitation(o:ContactObservation,rng:RandomSource):ContactChoice{return selectLegacyUtility("silentContact",o,rng,brainRng=>chooseContactInvitationLegacyV40(o,brainRng));}

export function chooseContactAcceptance(o:ContactObservation,inviterId:string,rng:RandomSource):boolean{return selectLegacyUtility("silentContact",o,rng,brainRng=>chooseContactAcceptanceLegacyV40(o,inviterId,brainRng));}
