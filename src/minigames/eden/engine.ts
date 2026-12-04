import type {MainMatchInitContext,PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import type {MainMatchResult} from '../../types/mainMatch';
import type {Player} from '../../types/game';
import type {LedgerFrame} from '../../v3/ledger';
import type {WithLoopholes} from '../../v3/intrigue/loopholeTypes';
import {createSeededRng,type RandomSource} from '../../utils/rng';
import {record,validM3Players} from '../../m3/validation';
import {mentalPolicy,mentalMemory} from '../../v3/psychology/decision';
import {evolvePsyche,readPsyche} from '../../v3/psychology/engine';
import {highlight,prioritizeHighlights,recapId,type RoundRecap} from '../../v341/recapTypes';
import {chooseUtilityAction,type AiCandidate} from '../../ai/kernel';
export const EDEN_APPLES=['RED','GOLD','SILVER'] as const;
export type EdenApple=typeof EDEN_APPLES[number];
export const EDEN_NAMES:Record<EdenApple,string>={RED:'红苹果',GOLD:'金苹果',SILVER:'银苹果'};
export type EdenShout='CALL_RED'|'PROBE_BLOC';
export type EdenOutcome='ALL_RED'|'SOLE_TRAITOR'|'MIXED_RED'|'SOLO_RED'|'ONE_METAL'|'METAL_MAJORITY'|'METAL_TIE';
export const EDEN_REASONS:Record<EdenOutcome,string>={ALL_RED:'全员红苹果，各入账1亿',SOLE_TRAITOR:'唯一倒戈者入账2亿，其余各扣1亿',MIXED_RED:'红票至少两张，金银各入账1亿，红票各扣1亿',SOLO_RED:'孤红重罚10亿，金银各入账1亿',ONE_METAL:'全场单一金色或银色，各扣1亿',METAL_MAJORITY:'无红票，金银多数各入账1亿、少数各扣1亿',METAL_TIE:'无红票，金银同票，全场0变动'};
export interface EdenCounts {RED:number;GOLD:number;SILVER:number}
export interface EdenMatrix {outcome:EdenOutcome;perColor:Record<EdenApple,number>}
export interface EdenAnnouncement {round:number;actorId:string;kind:EdenShout}
export interface EdenRound {round:number;participants:string[];ballots:Record<string,EdenApple>;counts:EdenCounts;outcome:EdenOutcome;soloRedId:string|null;delta:Record<string,number>;balances:Record<string,number>;retiredIds:string[];announcement:EdenAnnouncement|null;promiseBroken:boolean}
export type EdenCommand={kind:'SHOUT';actorId:string;shout:EdenShout}|{kind:'OPEN'}|{kind:'VOTE';actorId:string;apple:EdenApple}|{kind:'PEEK';actorId:string;targetId:string}|{kind:'PLAN';actorId:string}|{kind:'NEXT'};
export interface EdenState extends MainMatchInitContext,WithLoopholes {
 gameId:'eden';rulesVersion:1;rngSeed:number;round:number;status:'SPEECH'|'VOTING'|'ROUND_RESULT'|'FINISHED';
 activeIds:string[];retiredAt:Record<string,number>;balances:Record<string,number>;ballots:Record<string,EdenApple>;
 announcement:EdenAnnouncement|null;history:EdenRound[];commands:EdenCommand[];
 peeks:Record<string,{round:number;targetId:string;red:boolean}>;burnRounds:Record<string,number[]>;
 terminalReason:null|'EIGHT_ROUNDS'|'SOLE_SURVIVOR'|'NO_SURVIVORS';
}
const copy=<T,>(v:T):T=>structuredClone(v);
const integer=(n:unknown,a:number,b:number):n is number=>Number.isSafeInteger(n)&&Number(n)>=a&&Number(n)<=b;
const validApple=(a:unknown):a is EdenApple=>EDEN_APPLES.includes(a as EdenApple);
const person=(s:Pick<EdenState,'players'>,id:string)=>{const p=s.players.find(p=>p.id===id);if(!p)throw Error('本场没有这个编号。');return p;};
/** Pure mutually-exclusive payoff table: never accepts identities or private checkpoints. */
export function edenMatrix(counts:EdenCounts):EdenMatrix {
 const{RED:r,GOLD:g,SILVER:s}=counts,n=r+g+s;if(![r,g,s].every(v=>integer(v,0,8))||!integer(n,1,8))throw Error('开箱总票无效。');
 if(r===n)return {outcome:'ALL_RED',perColor:{RED:1,GOLD:0,SILVER:0}};
 if(r===1)return {outcome:'SOLO_RED',perColor:{RED:-10,GOLD:1,SILVER:1}};
 if(r>1&&g+s===1)return {outcome:'SOLE_TRAITOR',perColor:{RED:-1,GOLD:2,SILVER:2}};
 if(r>1)return {outcome:'MIXED_RED',perColor:{RED:-1,GOLD:1,SILVER:1}};
 if(!g||!s)return {outcome:'ONE_METAL',perColor:{RED:0,GOLD:-1,SILVER:-1}};
 if(g===s)return {outcome:'METAL_TIE',perColor:{RED:0,GOLD:0,SILVER:0}};
 return {outcome:'METAL_MAJORITY',perColor:{RED:0,GOLD:g>s?1:-1,SILVER:s>g?1:-1}};
}
export function createEden(ctx:MainMatchInitContext):EdenState {
 if(!validM3Players(ctx.players,[4,8])||ctx.players.filter(p=>p.isHuman).length>1)throw Error('伊甸园需要4至8名不同参赛者。');
 const rngSeed=ctx.rngSeed??0;if(!integer(rngSeed,0,0xffffffff))throw Error('本局编号无效。');
 const players=copy(ctx.players).map(p=>({...p,tempChips:0}));
 return {players,relationships:copy(ctx.relationships),contracts:copy(ctx.contracts),socialSignals:copy(ctx.socialSignals),day:ctx.day,matchId:ctx.matchId,difficulty:ctx.difficulty??'pro',m2Enabled:ctx.m2Enabled??false,profileSnapshot:copy(ctx.profileSnapshot??{}),...(ctx.modifier?{modifier:copy(ctx.modifier)}:{}),gameId:'eden',rulesVersion:1,rngSeed,round:1,status:'SPEECH',activeIds:players.map(p=>p.id),retiredAt:{},balances:Object.fromEntries(players.map(p=>[p.id,0])),ballots:{},announcement:null,history:[],commands:[],peeks:{},burnRounds:{},terminalReason:null};
}
function personalEvent(s:EdenState,id:string,kind:'PRESSURE'|'BETRAYED'|'SAVED',targetId:string):void {
 s.players=s.players.map(p=>p.id!==id||p.isHuman?p:{...p,psyche:evolvePsyche(readPsyche(p.psyche,p),p,{id:`${s.matchId}:eden:${s.round}:${kind}:${id}`,kind,day:s.day,round:s.round,gameId:'eden',gameName:'伊甸园游戏',targetId,severity:kind==='PRESSURE'?22:kind==='BETRAYED'?65:30})});
}
export function shoutEden(s:EdenState,id:string,kind:EdenShout):EdenState {
 if(s.status!=='SPEECH'||!s.activeIds.includes(id)||!person(s,id).isHuman||s.announcement||!['CALL_RED','PROBE_BLOC'].includes(kind))throw Error('每轮进入密室前只可喊话一次。');
 const n=copy(s);n.announcement={round:s.round,actorId:id,kind};n.commands.push({kind:'SHOUT',actorId:id,shout:kind});if(kind==='PROBE_BLOC')for(const other of n.activeIds.filter(q=>q!==id))personalEvent(n,other,'PRESSURE',id);return n;
}
/** Explicit public history; never spread an EdenRound, which contains sealed ballots. */
const publicRound=(h:EdenRound)=>({round:h.round,participants:[...h.participants],counts:{...h.counts},outcome:h.outcome,soloRedId:h.soloRedId,delta:{...h.delta},balances:{...h.balances},retiredIds:[...h.retiredIds],announcement:h.announcement?{...h.announcement}:null});
export function buildEdenObservation(s:EdenState,id:string){const actor=person(s,id),peek=s.peeks[id],speaker=s.announcement?.actorId;return {actor:copy(actor),actorId:id,round:s.round,difficulty:s.difficulty??'pro',active:s.activeIds.includes(id),balance:s.balances[id]!,seats:s.players.map(p=>({id:p.id,name:p.name,codename:p.codename,balance:s.balances[p.id]!,active:s.activeIds.includes(p.id),retiredAt:s.retiredAt[p.id]??null})),activeIds:[...s.activeIds],announcement:s.announcement?{...s.announcement}:null,speakerTrust:speaker?s.relationships[id]?.[speaker]?.trust??0:0,history:s.history.map(publicRound),ownHistory:s.history.map(h=>({round:h.round,apple:h.ballots[id]??null})),ownVote:s.ballots[id]??null,peek:peek?.round===s.round?{...peek}:null};}
export type EdenObservation=ReturnType<typeof buildEdenObservation>;
const factorial=(n:number):number=>n<2?1:n*factorial(n-1);
/** Expected utility integrates public trend probabilities, not any current sealed choices. */
export function edenExpectedUtility(apple:EdenApple,n:number,probabilities:[number,number,number]):number {let u=0;for(let r=0;r<=n-1;r++)for(let g=0;g<=n-1-r;g++){const v=n-1-r-g,p=factorial(n-1)/factorial(r)/factorial(g)/factorial(v)*probabilities[0]**r*probabilities[1]**g*probabilities[2]**v;u+=p*edenMatrix({RED:r+(apple==='RED'?1:0),GOLD:g+(apple==='GOLD'?1:0),SILVER:v+(apple==='SILVER'?1:0)}).perColor[apple];}return u;}
export function edenUtilityCandidates(o:EdenObservation):AiCandidate<EdenApple>[] {
 const collapse=mentalPolicy(o.actor,{gameId:'eden',round:o.round})?.collapse;if(collapse==='FOLLOW'&&o.history.length){const counts=o.history.at(-1)!.counts,apple=[...EDEN_APPLES].sort((a,b)=>counts[b]-counts[a])[0]!;return [{action:apple,baseScore:100,tags:['defense'],label:'高压跟随公开多数',decisive:true}];}
 const last=o.history.at(-1),n=last?.participants.length??0,red=n?(last!.counts.RED+1)/(n+3):.55,nonRed=last?last.counts.GOLD+last.counts.SILVER:0,gold=nonRed?(last!.counts.GOLD+1)/(nonRed+2):.5;
 const probabilities:[number,number,number]=[Math.max(.04,Math.min(.9,red+(o.announcement?.kind==='CALL_RED'?o.speakerTrust*.001:0))),0,0];probabilities[1]=(1-probabilities[0])*gold;probabilities[2]=(1-probabilities[0])*(1-gold);
 return EDEN_APPLES.filter(a=>collapse!=='ALL_IN'||a!=='RED').map<AiCandidate<EdenApple>>(apple=>{const gain=edenExpectedUtility(apple,o.activeIds.length,probabilities),soloRisk=apple==='RED'?(1-probabilities[0])**Math.max(0,o.activeIds.length-1):0,pledge=o.announcement?.kind==='CALL_RED'&&apple==='RED'?Math.max(0,o.speakerTrust)/100*o.actor.personality.loyalty*2:0;return {action:apple,baseScore:Math.max(0,15+(gain+pledge)*8-(o.balance<=5?soloRisk*12:0)),tags:apple==='RED'?['cooperate','defense']:o.announcement?.kind==='CALL_RED'?['betray','offense']:['offense','control'],label:apple==='RED'?'维持红票互保':'分流金银收益'};});
}
export function chooseEdenApple(o:EdenObservation,rng:RandomSource):EdenApple {
 if(o.actor.aiBrain?.enabled){if(!o.active)throw Error('退席者不再投票。');return chooseUtilityAction({gameId:'eden',actor:o.actor,difficulty:o.difficulty,round:o.round},edenUtilityCandidates(o),rng);}
 if(!o.active)throw Error('退席者不再投票。');const policy=mentalPolicy(o.actor,{gameId:'eden',round:o.round,leading:o.balance===Math.max(...o.seats.filter(p=>p.active).map(p=>p.balance))}),last=o.history.at(-1),count=last?.counts,nonRed=count?count.GOLD+count.SILVER:0;
 const metal:EdenApple=!count||count.GOLD===count.SILVER?(rng()<.5?'GOLD':'SILVER'):count.GOLD>count.SILVER?'GOLD':'SILVER';
 if(policy?.collapse==='ALL_IN')return metal;
 if(policy?.collapse==='FOLLOW'&&count)return [...EDEN_APPLES].sort((a,b)=>count[b]-count[a])[0]!;
 if(o.difficulty==='rookie'){const red=.47+(o.actor.personality.loyalty-.5)*.28+(o.announcement?.kind==='CALL_RED'&&o.speakerTrust>0?.15:0);return rng()<red?'RED':metal;}
 const total=last?last.participants.length:0,memory=mentalMemory(o.actor,o.announcement?.actorId??'human');let red=total?(count!.RED+1)/(total+3):.53;
 if(o.announcement?.kind==='CALL_RED')red+=(o.speakerTrust/100)*.16+memory.alliance*.08;
 if(o.difficulty==='god'&&count&&count.RED<=2)red*=.45;
 red=Math.max(.035,Math.min(.92,red));let gold=(nonRed?(count!.GOLD+1)/(nonRed+2):.5);
 if(o.difficulty==='god')gold=count?.RED===0&&(!count.GOLD||!count.SILVER)?.5:Math.max(.12,Math.min(.88,gold+(gold-.5)*.4));
 const probabilities:[number,number,number]=[red,(1-red)*gold,(1-red)*(1-gold)];
 // A trusted appeal carries future reciprocal value; a collapsing red bloc sharply discounts it.
 const pact=o.announcement?.kind==='CALL_RED'?Math.max(0,o.speakerTrust)/100*o.actor.personality.loyalty*2.8*(count&&count.RED<=2?.25:1):0;
 const candidates=EDEN_APPLES.map(apple=>({apple,value:edenExpectedUtility(apple,o.activeIds.length,probabilities)+(apple==='RED'?(o.actor.personality.loyalty-.5)*.7+pact+memory.alliance*.3-memory.betrayal*.25:0)+rng()*(o.difficulty==='god'?.25:.65)}));candidates.sort((a,b)=>b.value-a.value);return candidates[0]!.apple;
}
export function openEdenVoting(s:EdenState,prepareNpcs=true):EdenState {
 if(s.status!=='SPEECH')throw Error('本轮密室已经封存。');let n:EdenState={...copy(s),status:'VOTING',commands:[...s.commands,{kind:'OPEN'}]};
 if(prepareNpcs)for(const id of n.activeIds.filter(id=>!person(n,id).isHuman)){const apple=chooseEdenApple(buildEdenObservation(n,id),createSeededRng(`${n.rngSeed}:eden:${n.round}:${id}`));n=submitEdenVote(n,id,apple);}return n;
}
export function lockEdenVote(s:EdenState,id:string,apple:EdenApple):EdenState {
 if(s.status!=='VOTING'||!s.activeIds.includes(id)||Object.hasOwn(s.ballots,id)||!validApple(apple))throw Error('每轮仅可投一枚合法苹果，退席者不能投票。');
 return {...copy(s),ballots:{...s.ballots,[id]:apple},commands:[...s.commands,{kind:'VOTE',actorId:id,apple}]};
}
export function resolveEdenRound(s:EdenState):EdenState {
 if(s.status!=='VOTING'||s.activeIds.some(id=>!validApple(s.ballots[id]))||Object.keys(s.ballots).length!==s.activeIds.length)throw Error('所有有效席封票后才可开箱。');
 const n=copy(s),counts:EdenCounts={RED:0,GOLD:0,SILVER:0};for(const id of s.activeIds)counts[s.ballots[id]!]++;
 const matrix=edenMatrix(counts),soloRedId=counts.RED===1?s.activeIds.find(id=>s.ballots[id]==='RED')!:null,delta=Object.fromEntries(s.players.map(p=>[p.id,s.activeIds.includes(p.id)?matrix.perColor[s.ballots[p.id]!]:0]));
 n.balances=Object.fromEntries(s.players.map(p=>[p.id,s.balances[p.id]!+delta[p.id]!]));const retiredIds=s.activeIds.filter(id=>n.balances[id]!<=-5);n.activeIds=s.activeIds.filter(id=>!retiredIds.includes(id));for(const id of retiredIds)n.retiredAt[id]=s.round;
 const speaker=s.announcement?.actorId,promiseBroken=!!speaker&&s.announcement!.kind==='CALL_RED'&&s.ballots[speaker]!=='RED';
 if(speaker&&(promiseBroken||matrix.outcome==='ALL_RED'))for(const id of s.activeIds.filter(id=>id!==speaker)){personalEvent(n,id,promiseBroken?'BETRAYED':'SAVED',speaker);const edge=n.relationships[id]?.[speaker];if(edge)n.relationships[id]![speaker]={...edge,trust:Math.max(-100,Math.min(100,edge.trust+(promiseBroken?-8:3))),grudge:Math.max(0,Math.min(100,edge.grudge+(promiseBroken?12:-2)))};}
 n.history.push({round:s.round,participants:[...s.activeIds],ballots:copy(s.ballots),counts,outcome:matrix.outcome,soloRedId,delta,balances:{...n.balances},retiredIds,announcement:s.announcement?{...s.announcement}:null,promiseBroken});
 n.terminalReason=n.activeIds.length===0?'NO_SURVIVORS':n.activeIds.length===1?'SOLE_SURVIVOR':s.round===8?'EIGHT_ROUNDS':null;n.status=n.terminalReason?'FINISHED':'ROUND_RESULT';
 if(n.loopholes)n.loopholes={...n.loopholes,uses:n.loopholes.uses.map(u=>{if(u.round!==s.round)return u;const prior=s.history.at(-1),peek=s.peeks[u.humanId],risk=!!prior&&prior.counts.RED<=2||peek?.round===s.round&&!peek.red;return {...u,fulfilled:true,benefit:!!risk&&s.ballots[u.humanId]!=='RED'&&counts.RED<=1&&(delta[u.humanId]??0)>0};})};
 return n;
}
export function submitEdenVote(s:EdenState,id:string,apple:EdenApple):EdenState {const n=lockEdenVote(s,id,apple);return n.activeIds.every(id=>Object.hasOwn(n.ballots,id))?resolveEdenRound(n):n;}
export function advanceEdenRound(s:EdenState):EdenState {if(s.status!=='ROUND_RESULT'||s.round>=8||s.activeIds.length<2)throw Error('本轮未结清或本场已经终裁。');return {...copy(s),round:s.round+1,status:'SPEECH',ballots:{},announcement:null,commands:[...s.commands,{kind:'NEXT'}]};}
export function canPeekEden(s:EdenState,id:string,targetId:string):boolean {return s.status==='VOTING'&&s.activeIds.includes(id)&&s.activeIds.includes(targetId)&&id!==targetId&&!Object.hasOwn(s.ballots,id)&&Object.hasOwn(s.ballots,targetId)&&!!s.players.find(p=>p.id===id)?.pieces.length&&!s.modifier?.disablePieceBurn&&!s.burnRounds[id]?.includes(s.round);}
export function burnEdenPeek(s:EdenState,id:string,targetId:string):EdenState {if(!canPeekEden(s,id,targetId))throw Error('查红窗口已关闭、重复或匹斯不足，未收费。');const n=copy(s);n.peeks[id]={round:s.round,targetId,red:s.ballots[targetId]==='RED'};n.burnRounds[id]=[...(s.burnRounds[id]??[]),s.round];n.players=n.players.map(p=>p.id===id?{...p,pieces:p.pieces.slice(1)}:p);n.commands.push({kind:'PEEK',actorId:id,targetId});return n;}
export function planEdenEscape(s:EdenState,id:string):EdenState {if(!['SPEECH','VOTING'].includes(s.status)||!s.activeIds.includes(id)||!person(s,id).isHuman||Object.hasOwn(s.ballots,id)||s.loopholes?.uses.some(u=>u.round===s.round))throw Error('每轮封票前可登记一次孤红跳车。');return {...copy(s),loopholes:{version:1,uses:[...(s.loopholes?.uses??[]),{gameId:'eden',round:s.round,humanId:id,accepted:true}]},commands:[...s.commands,{kind:'PLAN',actorId:id}]};}
export function getEdenPublicView(s:EdenState,id='human'){const o=buildEdenObservation(s,id);return {gameId:s.gameId,round:s.round,status:s.status,ownId:id,ownBalance:o.balance,ownVote:o.ownVote,ownActive:o.active,actors:o.seats,activeCount:s.activeIds.length,announcement:o.announcement,history:o.history,last:o.history.at(-1)??null,peek:o.peek,planned:!!s.loopholes?.uses.some(u=>u.round===s.round&&u.humanId===id),terminalReason:s.terminalReason};}
export function getEdenLedger(s:EdenState,_id='human'):LedgerFrame {return {gameId:s.gameId,matchId:s.matchId,round:s.round,actors:s.players.map(p=>({id:p.id,name:p.name,codename:p.codename})),events:s.history.flatMap(h=>[...h.participants.map(id=>({id:`${h.round}:${id}:balance`,round:h.round,actorId:id,kind:'chips' as const,value:h.balances[id]!,label:`公开账户净变动${h.delta[id]!>0?'+':''}${h.delta[id]}亿`})),...(h.soloRedId?[{id:`${h.round}:solo`,round:h.round,actorId:h.soloRedId,kind:'vote' as const,value:1,label:'开箱公开的唯一红票身份'}]:[]),...(h.outcome==='ALL_RED'?h.participants.map(id=>({id:`${h.round}:${id}:all-red`,round:h.round,actorId:id,kind:'cooperate' as const,value:1,label:'全员红票互利'})):[])])};}
export function getEdenResult(s:EdenState):MainMatchResult {
 if(s.status!=='FINISHED')throw Error('本场尚未完成开箱清算。');const rankingIds=[...s.players].sort((a,b)=>Number(s.activeIds.includes(b.id))-Number(s.activeIds.includes(a.id))||(!s.activeIds.includes(a.id)&&!s.activeIds.includes(b.id)?(s.retiredAt[b.id]??0)-(s.retiredAt[a.id]??0):0)||s.balances[b.id]!-s.balances[a.id]!||a.codename.localeCompare(b.codename)).map(p=>p.id),human=s.players.find(p=>p.isHuman)?.id??'',own=s.history.filter(h=>h.participants.includes(human)),betrayals=own.filter(h=>h.promiseBroken&&h.announcement?.actorId===human).length;
 return {gameId:'eden',matchId:s.matchId,rankingIds,winnerIds:[rankingIds[0]!],loserId:rankingIds.at(-1)!,detainedPlayerId:rankingIds.at(-2),pieceRewards:{},breaches:[],playerStatsDelta:{bluffsAttempted:s.history.filter(h=>h.announcement?.actorId===human).length,bluffsCaught:betrayals,betrayalsCommitted:betrayals,piecesBurned:s.burnRounds[human]?.length??0},profileDelta:{edenRounds:own.length,edenRedVotes:own.filter(h=>h.ballots[human]==='RED').length,edenGoldVotes:own.filter(h=>h.ballots[human]==='GOLD').length,edenSilverVotes:own.filter(h=>h.ballots[human]==='SILVER').length,edenSoloReds:own.filter(h=>h.soloRedId===human).length,edenPeeks:s.burnRounds[human]?.length??0,edenShouts:s.history.filter(h=>h.announcement?.actorId===human).length,edenBetrayals:betrayals},summaryLog:s.history.map(h=>`第${h.round}轮：红${h.counts.RED} / 金${h.counts.GOLD} / 银${h.counts.SILVER}；${EDEN_REASONS[h.outcome]}${h.soloRedId?`；孤红${person(s,h.soloRedId).name}`:''}。`)};
}
export function getEdenRecap(runtime:PluginRuntimeSnapshot,_players:readonly Player[],viewer='human'):RoundRecap|null {const s=runtime.state as EdenState,h=s.history.at(-1);if(!h)return null;const winners=s.players.filter(p=>(h.delta[p.id]??0)>0),rows=s.players.map(p=>highlight(p.id,p.name,h.delta[p.id]??0,h.balances[p.id]!, '亿',winners.some(w=>w.id===p.id))),own=rows.find(p=>p.actorId===viewer)!;return {id:recapId(runtime,h.round),gameId:'eden',round:h.round,roundLabel:`第 ${h.round} 轮开箱`,winnerTitle:winners.length?`${winners.slice(0,2).map(p=>p.name).join('、')}${winners.length>2?'等':''} 入账`:h.outcome==='METAL_TIE'?'本轮全场零变动':'本轮无人获利',reasonSummary:`红${h.counts.RED} / 金${h.counts.GOLD} / 银${h.counts.SILVER}；${EDEN_REASONS[h.outcome]}${h.soloRedId?`；孤红：${person(s,h.soloRedId).name}`:''}`,playerDelta:own.text,highlights:prioritizeHighlights(rows,viewer,4),mode:'popup',details:[h.retiredIds.length?`失乐园退席：${h.retiredIds.map(id=>person(s,id).name).join('、')}。仅退出本场，赛季存活状态未变。`:'本轮无人跌破−5亿退席线。','仅公开三色总票与孤红身份，其他席的具体选票继续封存。']};}
function verifyEdenReplay(s:EdenState):boolean {let r=createEden(s);if(s.commands.length>128)return false;for(const c of s.commands){if(c.kind==='SHOUT')r=shoutEden(r,c.actorId,c.shout);else if(c.kind==='OPEN')r=openEdenVoting(r,false);else if(c.kind==='VOTE')r=submitEdenVote(r,c.actorId,c.apple);else if(c.kind==='NEXT')r=advanceEdenRound(r);else if(c.kind==='PLAN')r=planEdenEscape(r,c.actorId);else if(c.kind==='PEEK'){r.players=r.players.map(p=>p.id===c.actorId?{...p,pieces:[{id:'audit-fee',source:'TRADE',glyphId:'NONE',isFlipped:false,rotation:0}]}:p);r=burnEdenPeek(r,c.actorId,c.targetId);}else return false;}
 const fields=['round','status','activeIds','retiredAt','balances','ballots','announcement','history','peeks','burnRounds','terminalReason'] as const,plans=(v:EdenState)=>(v.loopholes?.uses??[]).map(u=>({round:u.round,humanId:u.humanId,accepted:u.accepted,fulfilled:u.fulfilled,benefit:u.benefit}));return fields.every(k=>JSON.stringify(r[k])===JSON.stringify(s[k]))&&JSON.stringify(plans(r))===JSON.stringify(plans(s));}
export function validateEdenRuntime(value:unknown,players?:readonly Player[],matchId?:string):value is EdenState {try{if(!record(value))return false;const s=value as unknown as EdenState;if(s.gameId!=='eden'||s.rulesVersion!==1||!validM3Players(s.players,[4,8],players)||s.players.filter(p=>p.isHuman).length>1||typeof s.matchId!=='string'||matchId&&s.matchId!==matchId||!integer(s.day,1,100)||!integer(s.round,1,8)||!integer(s.rngSeed,0,0xffffffff)||!['SPEECH','VOTING','ROUND_RESULT','FINISHED'].includes(s.status)||!['rookie','pro','god'].includes(s.difficulty??'pro')||!record(s.relationships)||!Array.isArray(s.contracts)||!Array.isArray(s.socialSignals)||!Array.isArray(s.commands)||!Array.isArray(s.history)||s.players.some(p=>p.tempChips!==0))return false;return verifyEdenReplay(s);}catch{return false;}}


