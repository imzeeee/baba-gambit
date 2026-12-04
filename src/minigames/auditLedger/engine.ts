import {registerEngineRuntime} from '../../v2/engineRuntimeRegistry';
import {chooseUtilityAction,type AiCandidate} from '../../ai/kernel';
import type {MainMatchInitContext} from '../../v2/pluginTypes';
import type {MainMatchResult,ContractBreach} from '../../types/mainMatch';
import type {Player} from '../../types/game';
import type {RandomSource} from '../../utils/rng';
import {createSeededRng} from '../../utils/rng';
import {validM3Players,record} from '../../m3/validation';
import {mentalPolicy} from '../../v3/psychology/decision';
import {resolveIntelDirective} from '../../v3/intrigue/intel';
import {breakContract,adjustRelationship} from '../../ai/relationships';
import {validateTacticalTerms} from '../../m2/persistence';
import {changeLoophole,latestLoophole,type WithLoopholes} from '../../v3/intrigue/loopholeTypes';
import type {LedgerFrame} from '../../v3/ledger';

export interface AuditClause {index:number;title:string;reference:string;amount:number;text:string}
export interface AuditFragment {clauseIndex:number;reference:string;recordedAmount:number;claim:boolean}
export interface AuditBrief {round:number;clauses:AuditClause[];actual:number[];truth:boolean;fakerIds:string[];fragments:Record<string,AuditFragment>}
export interface AuditTestimony {id:string;round:number;actorId:string;viewerId:string;clauseIndex:number;claim:boolean|null;exchange:boolean}
export interface AuditExchange {round:number;fromId:string;toId:string;fragment:AuditFragment}
export interface AuditBet {truth:boolean;multiplier:1|2}
export interface AuditDraft {targetId:string;clauseIndex:number;bet:AuditBet}
/** Optional interface choices never authorize a bet or expose another seat's data. */
export function readAuditDraft(ui:unknown,players:readonly Pick<Player,'id'|'isHuman'>[]):AuditDraft {
 const value=record(ui)&&record(ui.auditDraft)?ui.auditDraft:{},bet=record(value.bet)?value.bet:{};
 return {targetId:players.some(p=>!p.isHuman&&p.id===value.targetId)?String(value.targetId):players.find(p=>!p.isHuman)?.id??'',
  clauseIndex:clauseIndex(value.clauseIndex)?value.clauseIndex:0,
  bet:{truth:typeof bet.truth==='boolean'?bet.truth:true,multiplier:bet.multiplier===2?2:1}};
}
export interface AuditRound {round:number;truth:boolean;gains:Record<string,number>;checkerWrong:number;checkerCount:number;exposedFakerIds:string[];forgedActorIds:string[];winnerIds:string[]}
export interface AuditState extends MainMatchInitContext,WithLoopholes {
 gameId:'auditLedger';rulesVersion:1;actionPoints:number;round:number;status:'QUESTION'|'BETTING'|'AWAITING_REVEAL'|'ROUND_RESULT'|'FINISHED';
 /** Referee-only dossier; public projection never spreads this object. */
 briefs:AuditBrief[];scores:Record<string,number>;history:AuditRound[];questionRemaining:number;
 testimonies:AuditTestimony[];exchanges:AuditExchange[];publicStatements:AuditTestimony[];challengedClauses:number[];
 bets:Record<string,AuditBet>;paidChecks:Record<string,{round:number;targetId:string;isFaker:boolean}>;checkRounds:Record<string,number[]>;
 breaches:ContractBreach[];keptPacts:{contractId:string;round:number}[];
}
const clone=<T,>(v:T):T=>structuredClone(v);
const amount=(v:unknown)=>Number.isInteger(v)&&Number(v)>=10&&Number(v)<=1200;
const clauseIndex=(v:unknown):v is number=>Number.isInteger(v)&&Number(v)>=0&&Number(v)<4;
const current=(s:AuditState)=>s.briefs[s.round-1]!;
const actor=(s:AuditState,id:string)=>{const p=s.players.find(p=>p.id===id);if(!p)throw Error('该编号不在核查席。');return p;};
const titles=['应收账款核销','离岸保理拆借','抵押物重估','回购保证金划转'];
const offices=['东湾冷链','灰鲸保理','三港仓储','东区清算所'];
export function generateAuditBrief(players:readonly Player[],seed:number,round:number):AuditBrief {
 const rng=createSeededRng(`${seed}:audit:${round}`),truth=rng()<.5,actual=Array.from({length:4},()=>20+Math.floor(rng()*80)*10),falseIndex=Math.floor(rng()*4);
 const clauses=actual.map((n,i)=>{const value=!truth&&i===falseIndex?n+10*(1+Math.floor(rng()*3)):n,reference=`GW-${round}${i+1}-${Math.floor(100+rng()*899)}`;return {index:i,title:titles[i]!,reference,amount:value,text:`${offices[i]}，${titles[i]}申报${value}万元；凭证${reference}，原始划款回单另封。`};});
 const shuffled=players.filter(p=>!p.isHuman).map(p=>p.id);for(let i=shuffled.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[shuffled[i],shuffled[j]]=[shuffled[j]!,shuffled[i]!];}
 const fakerIds=shuffled.slice(0,players.length>=6?2:1),fragments=Object.fromEntries(players.map(p=>{const i=Math.floor(rng()*4);return[p.id,{clauseIndex:i,reference:clauses[i]!.reference,recordedAmount:actual[i]!,claim:actual[i]===clauses[i]!.amount}];}));
 return {round,clauses,actual,truth,fakerIds,fragments};
}
export function createAuditLedger(ctx:MainMatchInitContext):AuditState {
 if(!validM3Players(ctx.players,[4,8])||ctx.players.filter(p=>p.isHuman).length!==1)throw Error('真伪账本需要4至8席，07号固定担任核查方。');
 const players=clone(ctx.players).map(p=>({...p,tempChips:0})),seed=ctx.rngSeed??1;
 return {players,relationships:clone(ctx.relationships),contracts:clone(ctx.contracts),socialSignals:clone(ctx.socialSignals),day:ctx.day,matchId:ctx.matchId,difficulty:ctx.difficulty??'pro',rngSeed:seed,m2Enabled:ctx.m2Enabled??false,...(ctx.modifier?{modifier:clone(ctx.modifier)}:{}),
 gameId:'auditLedger',rulesVersion:1,actionPoints:0,round:1,status:'QUESTION',briefs:Array.from({length:4},(_,i)=>generateAuditBrief(players,seed,i+1)),scores:Object.fromEntries(players.map(p=>[p.id,0])),history:[],questionRemaining:2,testimonies:[],exchanges:[],publicStatements:[],challengedClauses:[],bets:{},paidChecks:{},checkRounds:{},breaches:[],keptPacts:[]};
}
const isFaker=(s:AuditState,id:string)=>current(s).fakerIds.includes(id);
const auditPacts=(s:AuditState,id:string)=>s.contracts.filter(c=>s.m2Enabled&&!c.isBroken&&c.members.includes(id)&&c.dayCreated===s.day&&c.tactical&&s.round<=c.tactical.roundsCovered&&['audit_verify','audit_mislead'].includes(String(c.tactical.type)));
function testimony(s:AuditState,viewerId:string,targetId:string,index:number,exchange:boolean,rng:RandomSource):AuditTestimony {
 const p=actor(s,targetId),brief=current(s),fragment=brief.fragments[targetId]!,usedIndex=exchange?fragment.clauseIndex:index;
 const command=resolveIntelDirective(p,'auditLedger',s.matchId)?.command;
 let claim:boolean|null=null;
 if(command?.kind==='VOTE_A'||command?.kind==='VOTE_B')claim=command.kind==='VOTE_A';
 else {
  const pacts=auditPacts(s,targetId),policy=mentalPolicy(p,{gameId:'auditLedger',round:s.round});
  const keeps=(type:string)=>pacts.some(c=>String(c.tactical!.type)===type&&(!c.plannedBetrayerIds.includes(targetId)||policy?.noFirstBetrayal)&&(viewerId==='PUBLIC'||c.members.includes(viewerId)));
  if(keeps('audit_verify')&&(brief.fakerIds.includes(targetId)||fragment.clauseIndex===usedIndex))claim=brief.actual[usedIndex]===brief.clauses[usedIndex]!.amount;
  else if(keeps('audit_mislead')&&viewerId==='PUBLIC'&&fragment.clauseIndex===usedIndex)claim=!fragment.claim;
  else if(brief.fakerIds.includes(targetId))claim=brief.actual[usedIndex]!==brief.clauses[usedIndex]!.amount;
  else if(fragment.clauseIndex===usedIndex&&(viewerId==='PUBLIC'||(s.relationships[targetId]?.[viewerId]?.trust??0)>=25||rng()<.45))claim=fragment.claim;
 }
 if(p.aiBrain?.enabled&&claim!==null&&command?.kind!=='VOTE_A'&&command?.kind!=='VOTE_B'){
  const roleFaker=brief.fakerIds.includes(targetId),trust=s.relationships[targetId]?.[viewerId]?.trust??0,pact=auditPacts(s,targetId).some(c=>c.tactical?.type==='audit_verify'&&(!c.plannedBetrayerIds.includes(targetId)||mentalPolicy(p,{gameId:'auditLedger',round:s.round})?.noFirstBetrayal));
  // The response candidates are made from this speaker's legally known fragment/role only.
  if(!pact)claim=chooseUtilityAction<boolean|null>({gameId:'auditLedger',actor:p,difficulty:s.difficulty??'pro',round:s.round,matchId:s.matchId},[
   {action:claim,baseScore:roleFaker?78:65+Math.max(-15,trust*.2),tags:roleFaker?['bluff']:['cooperate'],label:roleFaker?'提交掩护证词':'提供本人线索'},
   {action:null,baseScore:viewerId==='PUBLIC'?35:50-Math.max(-10,trust*.15),tags:['defense'],label:'保留核查意见'},
  ],rng);
 }
 return {id:`${s.matchId}:audit:${s.round}:${viewerId}:${s.testimonies.length+s.publicStatements.length}:${targetId}`,round:s.round,actorId:targetId,viewerId,clauseIndex:usedIndex,claim,exchange};
}
export function questionAudit(s:AuditState,viewerId:string,targetId:string,index:number,exchange=false,rng:RandomSource=()=>.5):AuditState {
 if(s.status!=='QUESTION'||s.questionRemaining<=0||!actor(s,viewerId).isHuman||viewerId===targetId||!clauseIndex(index))throw Error('每轮仅有两次质询或互换，须在押注前完成。');
 const receipt=testimony(s,viewerId,targetId,index,exchange,rng),brief=current(s),exchanges=[...s.exchanges];
 if(exchange&&receipt.claim!==null){const original=brief.fragments[targetId]!,printed=brief.clauses[original.clauseIndex]!.amount;exchanges.push({round:s.round,fromId:viewerId,toId:targetId,fragment:clone(brief.fragments[viewerId]!)},{round:s.round,fromId:targetId,toId:viewerId,fragment:{clauseIndex:original.clauseIndex,reference:original.reference,recordedAmount:receipt.claim?printed:original.claim?printed+10:original.recordedAmount,claim:receipt.claim}});}
 const cueRoll=rng();
 return {...s,questionRemaining:s.questionRemaining-1,testimonies:[...s.testimonies,receipt],exchanges,players:s.players.map(p=>p.id===targetId?{...p,emotion:cueRoll<(isFaker(s,targetId)?.68:.3)?'sweat':'calm',...(p.psyche?{psyche:{...p.psyche,panic:Math.min(100,p.psyche.panic+(isFaker(s,targetId)?5:2))}}:{})}:p)};
}
export function auditConflicts(s:Pick<AuditState,'round'|'testimonies'>,viewerId:string):number[]{
 return [0,1,2,3].filter(i=>{const rows=s.testimonies.filter(t=>t.round===s.round&&t.viewerId===viewerId&&t.clauseIndex===i);return rows.some(t=>t.claim===true)&&rows.some(t=>t.claim===false);});
}
export function planAuditCrosscheck(s:AuditState,humanId:string,index?:number):AuditState {
 const chosen=index??auditConflicts(s,humanId)[0];
 if(!actor(s,humanId).isHuman||!['QUESTION','BETTING'].includes(s.status)||chosen===undefined||!auditConflicts(s,humanId).includes(chosen)||latestLoophole(s,'auditLedger',s.round))throw Error('需先取得同一条款的两份相反证词，封盘前只能公开标疑一次。');
 const rows=s.testimonies.filter(t=>t.round===s.round&&t.viewerId===humanId&&t.clauseIndex===chosen),publicRows=rows.map(t=>({...t,viewerId:'PUBLIC'}));
 return {...s,challengedClauses:[...s.challengedClauses,chosen],publicStatements:[...s.publicStatements,...publicRows],loopholes:{version:1,uses:[...(s.loopholes?.uses??[]),{gameId:'auditLedger',round:s.round,humanId,trackIndex:chosen,accepted:true}]}};
}
export function openAuditBetting(s:AuditState,rng:RandomSource=()=>.5):AuditState {
 if(s.status!=='QUESTION')throw Error('质询阶段已经结束。');
 let next=s;for(const p of s.players.filter(p=>!p.isHuman)){const row=testimony(next,'PUBLIC',p.id,current(s).fragments[p.id]!.clauseIndex,false,rng);next={...next,publicStatements:[...next.publicStatements,row]};}
 return {...next,status:'BETTING'};
}
export function buildAuditObservation(s:AuditState,id:string){
 const p=actor(s,id),brief=current(s),role=brief.fakerIds.includes(id)?'FAKER' as const:'CHECKER' as const;
 return {actor:clone(p),actorId:id,matchId:s.matchId,round:s.round,difficulty:s.difficulty??'pro',role,...(role==='FAKER'?{authorizedTruth:brief.truth}:{}),ownFragment:clone(brief.fragments[id]!),clauses:brief.clauses.map(c=>({...c})),
 publicStatements:s.publicStatements.filter(t=>t.round===s.round).map(t=>({...t})),privateTestimonies:s.testimonies.filter(t=>t.viewerId===id&&t.round===s.round).map(t=>({...t})),receivedFragments:s.exchanges.filter(e=>e.toId===id&&e.round===s.round).map(e=>({fromId:e.fromId,fragment:clone(e.fragment)})),challengedClauses:[...s.challengedClauses],relations:clone(s.relationships[id]??{}),
 pacts:auditPacts(s,id).map(c=>({type:String(c.tactical!.type),partnerId:c.members.find(n=>n!==id)!,betrays:c.plannedBetrayerIds.includes(id),signal:c.tactical!.signal})),checked:s.paidChecks[id]?.round===s.round?{...s.paidChecks[id]!}:null,history:s.history.map(h=>({round:h.round,truth:h.truth,winnerIds:[...h.winnerIds],forgedActorIds:[...h.forgedActorIds]}))};
}
export type AuditObservation=ReturnType<typeof buildAuditObservation>;
export function chooseAuditBet(o:AuditObservation,rng:RandomSource):AuditBet {
 const command=resolveIntelDirective(o.actor,'auditLedger',o.matchId)?.command;
 if(command?.kind==='VOTE_A'||command?.kind==='VOTE_B')return {truth:command.kind==='VOTE_A',multiplier:1};
 if(o.role==='FAKER')return {truth:o.authorizedTruth!,multiplier:1};
 const policy=mentalPolicy(o.actor,{gameId:'auditLedger',round:o.round});
 if(!o.ownFragment.claim){if(o.actor.aiBrain?.enabled){const options:AiCandidate<AuditBet>[]=[{action:{truth:false,multiplier:1},baseScore:65,tags:['defense','callBluff'],label:'核对已知缺口'},{action:{truth:false,multiplier:2},baseScore:85,tags:['offense','callBluff'],label:'已核缺口加倍'}];return chooseUtilityAction<AuditBet>({gameId:'auditLedger',actor:o.actor,difficulty:o.difficulty,round:o.round,matchId:o.matchId},options.filter(c=>policy?.collapse==='FOLLOW'?c.action.multiplier===1:policy?.collapse==='ALL_IN'?c.action.multiplier===2:true),rng);}return {truth:false,multiplier:policy?.collapse==='FOLLOW'?1:2};}
 let belief=.25;
 for(const receipt of o.receivedFragments){const trust=o.relations[receipt.fromId]?.trust??0;belief+=receipt.fragment.claim?.06:-(trust>=25?.8:.18);}
 const rows=[...o.publicStatements,...o.privateTestimonies];
 for(const t of rows){if(t.claim===null||o.checked?.targetId===t.actorId&&o.checked.isFaker)continue;const trust=o.relations[t.actorId]?.trust??0;
  const conflicted=rows.some(q=>q.clauseIndex===t.clauseIndex&&q.claim!==null&&q.claim!==t.claim);
  const pact=o.pacts.find(c=>c.partnerId===t.actorId),loyalWeight=(pact?.type==='audit_verify'&&!pact.betrays) ? .12 : 0,publicMislead=pact?.type==='audit_mislead'&&!pact.betrays&&t.viewerId==='PUBLIC';
  const weight=(o.difficulty==='rookie'?.1:conflicted?(o.difficulty==='god'?.02:.08):.12+Math.max(-.08,trust/500))+loyalWeight;
  if(publicMislead){belief+=t.claim?-weight*2:weight;continue;}
  belief+=t.claim?weight:-weight*2;
 }
 if(o.challengedClauses.length&&o.difficulty!=='rookie')belief-=.3;
 const truth=policy?.collapse==='FOLLOW'?rows.filter(t=>t.claim===true).length>=rows.filter(t=>t.claim===false).length:belief+(rng()-.5)*(o.difficulty==='rookie'?1.2:o.difficulty==='god'?.18:.5)>=0;
 if(o.actor.aiBrain?.enabled){const probabilityTrue=Math.max(.04,Math.min(.96,.5+belief*.45)),options:AiCandidate<AuditBet>[]=[];for(const choice of policy?.collapse==='FOLLOW'?[truth]:[true,false])for(const multiplier of [1,2]as const){if(policy?.collapse==='FOLLOW'&&multiplier!==1||policy?.collapse==='ALL_IN'&&multiplier!==2)continue;const chance=choice?probabilityTrue:1-probabilityTrue,expected=(chance*3-(1-chance))*multiplier;options.push({action:{truth:choice,multiplier},baseScore:Math.max(2,45+expected*12-(multiplier===2?(1-chance)*8:0)),tags:[multiplier===2?'offense':'defense',...(!choice&&o.challengedClauses.length?['callBluff'as const]:['control'as const]),...(o.pacts.some(p=>p.type==='audit_verify'&&!p.betrays)?['cooperate'as const]:[])],label:multiplier===2?'核验加倍押注':'保留核查敞口'});}return chooseUtilityAction({gameId:'auditLedger',actor:o.actor,difficulty:o.difficulty,round:o.round,matchId:o.matchId},options,rng);}
 return {truth,multiplier:policy?.collapse==='ALL_IN'||o.difficulty==='god'&&Math.abs(belief)>.45?2:1};
}
const validBet=(v:unknown):v is AuditBet=>record(v)&&typeof v.truth==='boolean'&&(v.multiplier===1||v.multiplier===2);
export function lockAuditBet(s:AuditState,id:string,bet:AuditBet):AuditState {
 if(s.status!=='BETTING'||!validBet(bet)||s.bets[id]||isFaker(s,actor(s,id).id))throw Error('核查方只能封存一次真伪立场与倍率。');
 const bets={...s.bets,[id]:{...bet}},complete=s.players.filter(p=>!isFaker(s,p.id)).every(p=>bets[p.id]);return {...s,bets,status:complete?'AWAITING_REVEAL':'BETTING'};
}
export function submitAuditPlayerBet(s:AuditState,id:string,bet:AuditBet,rng:RandomSource):AuditState {
 if(!actor(s,id).isHuman||s.status!=='BETTING'||!validBet(bet)||s.bets[id])throw Error('当前立场不能封存。');
 const decisions=s.players.filter(p=>!p.isHuman&&!isFaker(s,p.id)&&!s.bets[p.id]).map(p=>({id:p.id,bet:chooseAuditBet(buildAuditObservation(s,p.id),rng)}));
 let next=s;for(const d of decisions)next=lockAuditBet(next,d.id,d.bet);return lockAuditBet(next,id,bet);
}
export function auditPayoff(truth:boolean,bets:Record<string,AuditBet>,fakerIds:readonly string[]){
 const checkerIds=Object.keys(bets),wrong=checkerIds.filter(id=>bets[id]!.truth!==truth).length,count=checkerIds.length;
 const gains=Object.fromEntries(checkerIds.map(id=>[id,bets[id]!.truth===truth?3*bets[id]!.multiplier:-bets[id]!.multiplier]));
 for(const id of fakerIds)gains[id]=wrong>count/2?6/fakerIds.length:wrong<count/2?-2:0;
 return {gains,checkerWrong:wrong,checkerCount:count};
}
export function resolveAuditRound(s:AuditState):AuditState {
 if(s.status!=='AWAITING_REVEAL')throw Error('核查立场尚未封存。');
 const brief=current(s),out=auditPayoff(brief.truth,s.bets,brief.fakerIds),human=s.players.find(p=>p.isHuman)!,use=latestLoophole(s,'auditLedger',s.round),rows=s.testimonies.filter(t=>t.round===s.round&&t.viewerId===human.id),publicRows=s.publicStatements.filter(t=>t.round===s.round);
 const forgedActorIds=[...new Set(publicRows.filter(t=>t.claim!==null&&t.claim!==(brief.actual[t.clauseIndex]===brief.clauses[t.clauseIndex]!.amount)).map(t=>t.actorId))];
 const benefit=!!use?.accepted&&s.bets[human.id]!.truth===brief.truth&&s.challengedClauses.some(i=>rows.some(t=>t.clauseIndex===i&&t.claim!==null&&t.claim!==(brief.actual[i]===brief.clauses[i]!.amount)));
 if(benefit)out.gains[human.id]!++;
 const culprit=use?s.testimonies.find(t=>t.viewerId===human.id&&t.round===s.round&&t.clauseIndex===use.trackIndex&&t.claim!==null&&t.claim!==(brief.actual[t.clauseIndex]===brief.clauses[t.clauseIndex]!.amount))?.actorId:undefined;
 let next=changeLoophole(s,'auditLedger',s.round,{fulfilled:true,benefit,...(culprit?{targetId:culprit}:{})});let relationships=next.relationships;
 for(const offender of forgedActorIds)for(const p of s.players.filter(p=>p.id!==offender))relationships=adjustRelationship(relationships,p.id,offender,{trust:-8,grudge:7});
 next={...next,relationships};
 const breaches=[...next.breaches],kept=[...next.keptPacts];
 for(const c of s.contracts.filter(c=>s.m2Enabled&&!c.isBroken&&c.dayCreated===s.day&&c.tactical&&s.round<=c.tactical.roundsCovered&&['audit_verify','audit_mislead'].includes(String(c.tactical.type)))){
  const speakers=c.members.filter(id=>publicRows.some(t=>t.actorId===id&&t.claim!==null));
  const violator=String(c.tactical!.type)==='audit_verify'?speakers.find(id=>forgedActorIds.includes(id)):speakers.find(id=>!forgedActorIds.includes(id));
  if(violator){next=breakContract(next,c.id,violator);breaches.push({contractId:c.id,betrayerId:violator,round:s.round});}else if(speakers.length&&c.members.every(id=>s.players.some(p=>p.id===id)))kept.push({contractId:c.id,round:s.round});
 }
 const winnerIds=s.players.filter(p=>out.gains[p.id]===Math.max(...Object.values(out.gains))).map(p=>p.id),history:AuditRound={round:s.round,truth:brief.truth,gains:out.gains,checkerWrong:out.checkerWrong,checkerCount:out.checkerCount,exposedFakerIds:out.checkerWrong<out.checkerCount/2?[...brief.fakerIds]:[],forgedActorIds,winnerIds};
 return {...next,breaches,keptPacts:kept,history:[...s.history,history],scores:Object.fromEntries(s.players.map(p=>[p.id,s.scores[p.id]!+out.gains[p.id]!])),status:s.round===4?'FINISHED':'ROUND_RESULT',players:next.players.map(p=>({...p,emotion:forgedActorIds.includes(p.id)?'sweat':winnerIds.includes(p.id)?'smirk':'calm'}))};
}
export function advanceAuditRound(s:AuditState):AuditState {if(s.status!=='ROUND_RESULT'||s.round>=4)throw Error('当前不能翻到下一份简报。');return {...s,round:s.round+1,status:'QUESTION',questionRemaining:2,bets:{},challengedClauses:[],paidChecks:{}};}
export function canCheckAudit(s:AuditState,id:string,targetId:string):boolean{return ['QUESTION','BETTING'].includes(s.status)&&!s.modifier?.disablePieceBurn&&!!s.players.find(p=>p.id===id)?.pieces.length&&!!s.players.find(p=>p.id===targetId&&!p.isHuman)&&id!==targetId&&!s.checkRounds[id]?.includes(s.round);}
export function burnAuditCheck(s:AuditState,id:string,targetId:string):AuditState {
 if(!canCheckAudit(s,id,targetId))throw Error('本轮已验真、匹斯不足或目标不在做账席。');
 return {...s,players:s.players.map(p=>p.id===id?{...p,pieces:p.pieces.slice(1)}:p),paidChecks:{...s.paidChecks,[id]:{round:s.round,targetId,isFaker:isFaker(s,targetId)}},checkRounds:{...s.checkRounds,[id]:[...(s.checkRounds[id]??[]),s.round]}};
}
const publicFragment=(f:AuditFragment):AuditFragment=>({clauseIndex:f.clauseIndex,reference:f.reference,recordedAmount:f.recordedAmount,claim:f.claim});
const publicTestimony=(t:AuditTestimony):AuditTestimony=>({id:t.id,round:t.round,actorId:t.actorId,viewerId:t.viewerId,clauseIndex:t.clauseIndex,claim:t.claim,exchange:t.exchange});
const publicAuditHistory=(s:AuditState):AuditRound[]=>s.history.map(h=>({round:h.round,truth:h.truth,gains:Object.fromEntries(s.players.map(p=>[p.id,h.gains[p.id]!])),checkerWrong:h.checkerWrong,checkerCount:h.checkerCount,exposedFakerIds:[...h.exposedFakerIds],forgedActorIds:[...h.forgedActorIds],winnerIds:[...h.winnerIds]}));
/** Safe projection does not even look at another actor's private fragment or current bet. */
export function getAuditPublicView(s:AuditState,viewerId='human') {
 const brief=current(s),settled=['ROUND_RESULT','FINISHED'].includes(s.status),fragment=brief.fragments[viewerId],history=publicAuditHistory(s),check=s.paidChecks[viewerId];
 return {gameId:s.gameId,matchId:s.matchId,round:s.round,status:s.status,fakerCount:s.players.length>=6?2:1,questionRemaining:s.questionRemaining,
 clauses:brief.clauses.map(c=>({index:c.index,title:c.title,reference:c.reference,amount:c.amount,text:c.text})),ownFragment:fragment?publicFragment(fragment):null,
 actors:s.players.map(p=>({id:p.id,name:p.name,codename:p.codename,score:s.scores[p.id]!,pieces:p.pieces.length})),testimonies:s.testimonies.filter(t=>t.viewerId===viewerId&&t.round===s.round).map(publicTestimony),publicStatements:s.publicStatements.filter(t=>t.round===s.round).map(publicTestimony),challengedClauses:[...s.challengedClauses],conflicts:auditConflicts(s,viewerId),paidCheck:check?.round===s.round?{round:check.round,targetId:check.targetId,isFaker:check.isFaker}:null,
 receivedFragments:s.exchanges.filter(e=>e.toId===viewerId&&e.round===s.round).map(e=>({fromId:e.fromId,fragment:publicFragment(e.fragment)})),outcome:settled?history.at(-1)??null:null,history};
}
export function getAuditLedger(s:AuditState,viewerId='human'):LedgerFrame {
 const v=getAuditPublicView(s,viewerId);return {gameId:s.gameId,matchId:s.matchId,round:s.round,actors:v.actors.map(p=>({id:p.id,name:p.name})),events:[...v.history.flatMap(h=>[...Object.entries(h.gains).map(([actorId,value])=>({id:`${h.round}:${actorId}:audit-score`,actorId,round:h.round,kind:'play' as const,value,label:'审计积分'})),...h.forgedActorIds.map(actorId=>({id:`${h.round}:${actorId}:forged`,actorId,round:h.round,kind:'pact_broken' as const,label:'证词与原始划款不符，已公开核对'}))]),...v.testimonies.map(t=>({id:t.id,actorId:t.actorId,round:t.round,kind:'guess' as const,label:`条款${t.clauseIndex+1}：${t.claim===null?'保留意见':t.claim?'证称相符':'证称有缺口'}（已取得证词）`}))]};
}
export function getAuditResult(s:AuditState):MainMatchResult {
 if(s.status!=='FINISHED'||s.history.length!==4)throw Error('四份简报尚未封盘。');
 const rankingIds=[...s.players].sort((a,b)=>s.scores[b.id]!-s.scores[a.id]!||b.pieces.length-a.pieces.length||a.codename.localeCompare(b.codename,undefined,{numeric:true})||a.id.localeCompare(b.id)).map(p=>p.id),human=s.players.find(p=>p.isHuman)!;
 return {gameId:s.gameId,matchId:s.matchId,rankingIds,winnerIds:[rankingIds[0]!],loserId:rankingIds.at(-1)!,pieceRewards:{},breaches:s.breaches,keptPacts:s.keptPacts,playerStatsDelta:{bluffsAttempted:0,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:s.checkRounds[human.id]?.length??0},
 profileDelta:{auditRounds:4,auditCorrect:s.history.filter(h=>h.gains[human.id]!>0).length,auditQuestions:s.testimonies.filter(t=>t.viewerId===human.id).length,auditExposures:s.loopholes?.uses.filter(u=>u.gameId===s.gameId&&u.benefit).length??0,auditChecks:s.checkRounds[human.id]?.length??0},summaryLog:s.history.map(h=>`审计第${h.round}份：${h.truth?'真账':'假账'}；${h.checkerCount-h.checkerWrong}/${h.checkerCount}名核查押对，公开揭穿${h.forgedActorIds.length}份伪证。`)};
}
export function validateAuditRuntime(raw:unknown,players?:readonly Player[],matchId?:string):raw is AuditState {
 if(!record(raw))return false;const s=raw as unknown as AuditState,integer=(v:unknown,min=0,max=1000)=>Number.isInteger(v)&&Number(v)>=min&&Number(v)<=max;
 if(s.gameId!=='auditLedger'||s.rulesVersion!==1||!validM3Players(s.players,[4,8],players)||s.players.filter(p=>p.isHuman).length!==1||typeof s.matchId!=='string'||matchId&&s.matchId!==matchId||!integer(s.round,1,4)||!integer(s.day,1,100)||!integer(s.questionRemaining,0,2)||!integer(s.rngSeed,0,0xffffffff)||!['rookie','pro','god'].includes(s.difficulty??'pro')||typeof s.m2Enabled!=='boolean'||s.actionPoints!==0||s.players.some(p=>p.tempChips!==0)||!['QUESTION','BETTING','AWAITING_REVEAL','ROUND_RESULT','FINISHED'].includes(s.status)||!record(s.relationships)||!record(s.scores)||!record(s.bets)||!record(s.paidChecks)||!record(s.checkRounds)||!Array.isArray(s.briefs)||s.briefs.length!==4||![s.history,s.testimonies,s.exchanges,s.publicStatements,s.challengedClauses,s.contracts,s.breaches,s.keptPacts,s.socialSignals].every(Array.isArray))return false;
 const ids=s.players.map(p=>p.id),human=s.players.find(p=>p.isHuman)!.id;
 for(let i=0;i<4;i++){const b=s.briefs[i];if(!record(b)||b.round!==i+1||typeof b.truth!=='boolean'||!Array.isArray(b.clauses)||b.clauses.length!==4||!Array.isArray(b.actual)||b.actual.length!==4||!b.actual.every(amount)||!Array.isArray(b.fakerIds)||b.fakerIds.length!==(ids.length>=6?2:1)||new Set(b.fakerIds).size!==b.fakerIds.length||b.fakerIds.some(id=>!ids.includes(id)||id===human)||!record(b.fragments))return false;
  if(!b.clauses.every((c,j)=>record(c)&&c.index===j&&typeof c.title==='string'&&typeof c.text==='string'&&typeof c.reference==='string'&&amount(c.amount))||b.truth!==b.clauses.every((c,j)=>c.amount===b.actual[j]))return false;
  if(!ids.every(id=>{const f=b.fragments[id];return record(f)&&clauseIndex(f.clauseIndex)&&f.reference===b.clauses[f.clauseIndex]!.reference&&f.recordedAmount===b.actual[f.clauseIndex]&&f.claim===(f.recordedAmount===b.clauses[f.clauseIndex]!.amount);}))return false;
 }
 const settled=s.status==='ROUND_RESULT'||s.status==='FINISHED';if(s.history.length!==(settled?s.round:s.round-1)||s.status==='FINISHED'&&s.round!==4||s.status==='ROUND_RESULT'&&s.round===4)return false;
 if(Object.keys(s.scores).length!==ids.length||!ids.every(id=>integer(s.scores[id],-8,28))||Object.keys(s.bets).some(id=>!ids.includes(id)||current(s).fakerIds.includes(id)||!validBet(s.bets[id])))return false;
 if(s.status==='BETTING'&&ids.filter(id=>!current(s).fakerIds.includes(id)).every(id=>s.bets[id]))return false;
 if(s.status==='QUESTION'&&Object.keys(s.bets).length||['AWAITING_REVEAL','ROUND_RESULT','FINISHED'].includes(s.status)&&!ids.filter(id=>!current(s).fakerIds.includes(id)).every(id=>s.bets[id]))return false;
 const validTestimony=(t:unknown)=>record(t)&&typeof t.id==='string'&&integer(t.round,1,s.round)&&ids.includes(String(t.actorId))&&(ids.includes(String(t.viewerId))||t.viewerId==='PUBLIC')&&clauseIndex(t.clauseIndex)&&(t.claim===null||typeof t.claim==='boolean')&&typeof t.exchange==='boolean';
 if(!s.exchanges.every(e=>record(e)&&integer(e.round,1,s.round)&&ids.includes(e.fromId)&&ids.includes(e.toId)&&e.fromId!==e.toId&&record(e.fragment)&&clauseIndex(e.fragment.clauseIndex)&&typeof e.fragment.reference==='string'&&amount(e.fragment.recordedAmount)&&typeof e.fragment.claim==='boolean'))return false;
 if(!s.testimonies.every(validTestimony)||!s.publicStatements.every(validTestimony)||s.testimonies.filter(t=>t.round===s.round&&t.viewerId===human).length!==2-s.questionRemaining||!s.challengedClauses.every(clauseIndex)||new Set(s.challengedClauses).size!==s.challengedClauses.length)return false;
 const sameIds=(a:unknown,b:readonly string[])=>Array.isArray(a)&&a.length===b.length&&new Set(a).size===a.length&&a.every(id=>typeof id==='string'&&b.includes(id));
 const totals=Object.fromEntries(ids.map(id=>[id,0]));
 for(let i=0;i<s.history.length;i++){
  const h=s.history[i],brief=s.briefs[i]!,checkers=ids.filter(id=>!brief.fakerIds.includes(id));
  if(!record(h)||h.round!==i+1||h.truth!==brief.truth||!record(h.gains)||Object.keys(h.gains).length!==ids.length||h.checkerCount!==checkers.length||!integer(h.checkerWrong,0,h.checkerCount)||![h.exposedFakerIds,h.forgedActorIds,h.winnerIds].every(Array.isArray)||!ids.every(id=>integer(h.gains[id],-2,7)))return false;
  const rows=s.testimonies.filter(t=>t.round===h.round&&t.viewerId===human),publicRows=s.publicStatements.filter(t=>t.round===h.round),use=latestLoophole(s,'auditLedger',h.round);
  const conflicting=use&&clauseIndex(use.trackIndex)&&rows.some(t=>t.clauseIndex===use.trackIndex&&t.claim===true)&&rows.some(t=>t.clauseIndex===use.trackIndex&&t.claim===false);
  const forged=rows.some(t=>t.clauseIndex===use?.trackIndex&&t.claim!==null&&t.claim!==(brief.actual[t.clauseIndex]===brief.clauses[t.clauseIndex]!.amount));
  const bonus=Number(!!use?.accepted&&!!conflicting&&forged&&h.gains[human]!>0);
  if(use&&(use.fulfilled!==true||use.benefit!==Boolean(bonus)))return false;
  for(const id of checkers){const gain=h.gains[id]!-(id===human?bonus:0);if(![-2,-1,3,6].includes(gain))return false;}
  const wrong=checkers.filter(id=>h.gains[id]!<0).length;
  if(h.checkerWrong!==wrong||brief.fakerIds.some(id=>h.gains[id]!== (wrong>checkers.length/2?6/brief.fakerIds.length:wrong<checkers.length/2?-2:0)))return false;
  const exposed=wrong<checkers.length/2?brief.fakerIds:[];
  const forgedIds=[...new Set(publicRows.filter(t=>t.claim!==null&&t.claim!==(brief.actual[t.clauseIndex]===brief.clauses[t.clauseIndex]!.amount)).map(t=>t.actorId))];
  const winners=ids.filter(id=>h.gains[id]===Math.max(...Object.values(h.gains)));
  if(!sameIds(h.exposedFakerIds,exposed)||!sameIds(h.forgedActorIds,forgedIds)||!sameIds(h.winnerIds,winners))return false;
  for(const id of ids)totals[id]!+=h.gains[id]!;
 }
 if(settled){
  const brief=current(s),out=auditPayoff(brief.truth,s.bets,brief.fakerIds),h=s.history.at(-1)!,bonus=h.gains[human]!-(out.gains[human]??0);
  if(![0,1].includes(bonus)||ids.some(id=>h.gains[id]!==out.gains[id]!+(id===human?bonus:0)))return false;
 }
 if(!ids.every(id=>totals[id]===s.scores[id]))return false;
 if(!Object.entries(s.checkRounds).every(([id,rs])=>ids.includes(id)&&Array.isArray(rs)&&new Set(rs).size===rs.length&&rs.every(r=>integer(r,1,s.round)))||!Object.entries(s.paidChecks).every(([id,p])=>ids.includes(id)&&record(p)&&p.round===s.round&&ids.includes(p.targetId)&&p.targetId!==human&&p.targetId!==id&&typeof p.isFaker==='boolean'&&p.isFaker===current(s).fakerIds.includes(p.targetId)&&s.checkRounds[id]?.includes(s.round)))return false;
 return s.contracts.every(c=>record(c)&&typeof c.id==='string'&&Array.isArray(c.members)&&c.members.length===2&&new Set(c.members).size===2&&c.members.every(id=>typeof id==='string'&&(ids.includes(id)||c.dayCreated<s.day&&record(s.relationships[id])))&&integer(c.dayCreated,1,s.day)&&typeof c.isBroken==='boolean'&&['NO_ATTACK','COOP_VOTE','SHARE_INFO'].includes(c.scope)&&Array.isArray(c.plannedBetrayerIds)&&c.plannedBetrayerIds.every(id=>c.members.includes(id))&&validateTacticalTerms(c.tactical))&&s.breaches.every(b=>record(b)&&s.contracts.some(c=>c.id===b.contractId&&c.members.includes(b.betrayerId))&&integer(b.round,1,s.round))&&s.keptPacts.every(k=>record(k)&&s.contracts.some(c=>c.id===k.contractId)&&integer(k.round,1,s.round));
}

registerEngineRuntime('auditLedger', {validate: (state, matchId) => validateAuditRuntime(state, undefined, matchId)});
