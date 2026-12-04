import {selectLegacyUtility} from '../../ai/kernel/legacy';
import type {DeathMatchInitContext,PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import type {Player} from '../../types/game';
import type {MinigameResult} from '../../types/minigame';
import type {LedgerFrame} from '../../v3/ledger';
import type {LoopholeRuntime} from '../../v3/intrigue/loopholeTypes';
import {record,validM3Players} from '../../m3/validation';
import {createSeededRng,type RandomSource} from '../../utils/rng';
import {mentalPolicy} from '../../v3/psychology/decision';
import {highlight,prioritizeHighlights,recapId,type RoundRecap} from '../../v341/recapTypes';

export type HandPlan=number|'END';
export type HandRole='D'|'C';
export interface HandHalf {round:number;dropperId:string;checkerId:string;dropTime:number;checkTime:number|null;deadline:60|61;success:boolean;injection:number;delta:number;deadId:string|null;toxinsBefore:Record<string,number>;toxinsAfter:Record<string,number>;checksAfter:Record<string,number>;source:'exact'|'realtime'|'recovered';winnerId:string}
type HandCommand={kind:'CLOCK';actorId:string;elapsed:number;timing:boolean}|{kind:'SUBMIT';actorId:string;seconds:number|null;source:HandHalf['source']}|{kind:'NEXT';actorId:string}|{kind:'PEEK';actorId:string}|{kind:'PLAN';actorId:string};
export interface HandState {
 gameId:'handkerchief';rulesVersion:1;players:Player[];initialPlayers:Player[];contracts:DeathMatchInitContext['contracts'];day:number;matchId:string;rngSeed:number;difficulty:'rookie'|'pro'|'god';modifier?:DeathMatchInitContext['modifier'];
 round:number;status:'PLANNING'|'ROUND_RESULT'|'FINISHED';turn:string;firstDropperId:string;priorityId:string;toxins:Record<string,number>;checks:Record<string,number>;winnerId:string|null;reason:'TOXIN'|'CHECKS'|'PRIORITY'|'LETHAL'|null;
 /** Judge-only fields. Neither belongs to public projections or AI observations. */
 leapHalf:6|7;opponentPlan:HandPlan;
 clockElapsed:number;leapRevealed:boolean;timingDraft:null|{actorId:string;elapsed:number};peeks:Record<string,{round:number;early:boolean}[]>;burnRounds:Record<string,number[]>;history:HandHalf[];commands:HandCommand[];loopholes?:LoopholeRuntime;
}
const copy=<T,>(v:T):T=>structuredClone(v);
const int=(n:unknown,min:number,max:number):n is number=>Number.isInteger(n)&&Number(n)>=min&&Number(n)<=max;
const humanId=(s:Pick<HandState,'players'>)=>(s.players.find(p=>p.isHuman)??s.players[0])!.id;
const enemyId=(s:Pick<HandState,'players'>,id:string)=>{const p=s.players.find(p=>p.id!==id);if(!s.players.some(p=>p.id===id)||!p)throw Error('没有该席。');return p.id;};
export function handDropper(s:Pick<HandState,'round'|'firstDropperId'|'players'>){return s.round%2?s.firstDropperId:enemyId(s,s.firstDropperId);}
export function handRole(s:Pick<HandState,'round'|'firstDropperId'|'players'>,id:string):HandRole {enemyId(s,id);return handDropper(s)===id?'D':'C';}
export function handDeadline(s:Pick<HandState,'round'|'leapHalf'>):60|61{return s.round===s.leapHalf?61:60;}
/** 250ms is one game second; flooring avoids granting time which has not elapsed. */
export function handElapsed(realMilliseconds:number){if(!Number.isFinite(realMilliseconds)||realMilliseconds<0)throw Error('计时无效。');return Math.min(61,Math.floor(realMilliseconds/250));}
export interface HandOutcome {success:boolean;injection:number;delta:number;toxin:number;dead:boolean}
export function settleHandHalf(dropTime:number,checkTime:number|null,deadline:60|61,toxin:number):HandOutcome {
 if(!int(dropTime,1,deadline)||checkTime!==null&&!int(checkTime,1,deadline)||!int(toxin,0,10000)||![60,61].includes(deadline))throw Error('半场时间或毒槽不合法。');
 if(checkTime!==null&&checkTime>=dropTime){const delta=checkTime-dropTime;return {success:true,injection:0,delta,toxin:toxin+delta,dead:false};}
 const injection=60+toxin,dead=injection>=300;return {success:false,injection,delta:dead?0:60,toxin:dead?toxin:toxin+60,dead};
}
export interface HandObservation {actor:Player;actorId:string;role:HandRole;round:number;difficulty:HandState['difficulty'];toxins:Record<string,number>;checks:Record<string,number>;history:HandHalf[];clockElapsed:number;leapRevealed:boolean;publicDeadline:60|61}
/** Only the acting seat's own psychology and settled public outcomes are available. */
export function buildHandObservation(s:HandState,id:string):HandObservation {const actor=s.players.find(p=>p.id===id);if(!actor)throw Error('没有该席。');return {actor:copy(actor),actorId:id,role:handRole(s,id),round:s.round,difficulty:s.difficulty,toxins:{...s.toxins},checks:{...s.checks},history:copy(s.history),clockElapsed:s.clockElapsed,leapRevealed:s.leapRevealed,publicDeadline:s.leapRevealed?61:60};}
/** END follows the public minute endpoint when it actually arrives, not a future leap flag. */
export function chooseHandPlanLegacyV40(o:HandObservation,rng:RandomSource=()=>.5):HandPlan {
 const policy=mentalPolicy(o.actor,{gameId:'handkerchief',round:o.round}),panic=policy?.collapse,risk=o.actor.personality?.risk??.5,own=o.toxins[o.actorId]??0,opponent=Object.keys(o.toxins).find(id=>id!==o.actorId)!,past=o.history.filter(h=>o.role==='C'?h.dropperId===opponent:h.checkerId===opponent),times=past.map(h=>o.role==='C'?h.dropTime:h.checkTime??60),mean=times.length?times.reduce((a,b)=>a+b,0)/times.length:35;
 if(o.role==='C'){
  if(panic==='ALL_IN')return Math.max(1,Math.min(60,Math.round(mean-8-rng()*12)));
  if(panic==='FOLLOW'||own>=180)return 'END';
  if(o.difficulty==='rookie')return Math.min(60,Math.max(1,Math.round(22+rng()*38)));
  if(o.difficulty==='god'&&(own>=60||rng()<.65))return 'END';
  return Math.min(60,Math.max(1,Math.round(mean+12+rng()*(o.difficulty==='god'?7:14))));
 }
 if(panic==='ALL_IN'||o.difficulty==='god'&&risk>.65&&rng()<.3)return 'END';
 if(o.difficulty==='rookie')return Math.max(1,Math.min(60,Math.round(12+rng()*48)));
 const enemyRisk=(o.toxins[opponent]??0)>=120?8:0;
 return Math.max(1,Math.min(60,Math.round((times.length?mean+3:42)+enemyRisk+(rng()-.5)*(o.difficulty==='god'?12:24))));
}
function sealedOpponentPlan(s:HandState){const id=enemyId(s,humanId(s)),fixed={...s,players:s.initialPlayers},o=buildHandObservation(fixed,id);return chooseHandPlan(o,createSeededRng(`${s.rngSeed}:hand-plan:${s.round}:${id}`));}
export function createHandkerchief(ctx:DeathMatchInitContext):HandState {
 if(!validM3Players(ctx.players,2)||ctx.players.filter(p=>p.isHuman).length>1)throw Error('丢手绢需要两席。');
 const players=copy(ctx.players).sort((a,b)=>Number(b.isHuman)-Number(a.isHuman)),seed=ctx.rngSeed??0,firstDropperId=players[createSeededRng(`${seed}:hand:first`)()<.5?0:1]!.id,priorityId=players[createSeededRng(`${seed}:hand:priority`)()<.5?0:1]!.id;
 const s:HandState={gameId:'handkerchief',rulesVersion:1,players,initialPlayers:copy(players),contracts:copy(ctx.contracts),day:ctx.day,matchId:ctx.matchId,rngSeed:seed,difficulty:ctx.difficulty??'pro',...(ctx.modifier?{modifier:copy(ctx.modifier)}:{}),round:1,status:'PLANNING',turn:players[0]!.id,firstDropperId,priorityId,toxins:Object.fromEntries(players.map(p=>[p.id,0])),checks:Object.fromEntries(players.map(p=>[p.id,0])),winnerId:null,reason:null,leapHalf:createSeededRng(`${seed}:hand:leap`)()<.5?6:7,opponentPlan:30,clockElapsed:0,leapRevealed:false,timingDraft:null,peeks:{},burnRounds:{},history:[],commands:[]};s.opponentPlan=sealedOpponentPlan(s);return s;
}
function assertInput(s:HandState,id:string){if(s.status!=='PLANNING'||id!==humanId(s)||s.turn!==id)throw Error('不在本人计时窗口。');}
/** Clock movement is monotonic. Only the current minute can disclose its extra tick. */
export function advanceHandClock(s:HandState,id:string,elapsed:number,timing=false):HandState {
 assertInput(s,id);if(!int(elapsed,s.clockElapsed,handDeadline(s)))throw Error('世界钟不可倒拨或越过分钟终点。');
 if(s.timingDraft&&!timing)throw Error('计时已经开始，须先封存落点。');
 return {...s,clockElapsed:elapsed,leapRevealed:elapsed>=60&&handDeadline(s)===61,timingDraft:timing?{actorId:id,elapsed}:null,commands:[...s.commands,{kind:'CLOCK',actorId:id,elapsed,timing}]};
}
function adjudicate(s:HandState){const[a,b]=s.players;if(s.toxins[a!.id]!==s.toxins[b!.id])return {winnerId:s.toxins[a!.id]!<s.toxins[b!.id]!?a!.id:b!.id,reason:'TOXIN'as const};if(s.checks[a!.id]!==s.checks[b!.id])return {winnerId:s.checks[a!.id]!>s.checks[b!.id]!?a!.id:b!.id,reason:'CHECKS'as const};return {winnerId:s.priorityId,reason:'PRIORITY'as const};}
export function submitHandTime(s:HandState,id:string,seconds:number|null,source:HandHalf['source']='exact'):HandState {
 assertInput(s,id);const deadline=handDeadline(s),role=handRole(s,id);
 if(!['exact','realtime','recovered'].includes(source)||seconds===null&&(role!=='C'||s.clockElapsed<deadline)||seconds!==null&&(!int(seconds,Math.max(1,s.clockElapsed),deadline)||seconds===61&&!s.leapRevealed))throw Error('只能锁定当前合法时间；61秒须先见到公共加秒。');
 if(source==='exact'&&s.timingDraft)throw Error('拟投计时不可改填，须封存当前时间。');
 if(source!=='exact'&&(!s.timingDraft||seconds!==null&&seconds!==Math.max(1,s.clockElapsed)))throw Error('计时只能按已封存整数拍落点。');
 if(source==='recovered'&&!s.timingDraft)throw Error('没有可恢复的计时封存。');
 const npc=enemyId(s,id),dropperId=handDropper(s),checkerId=enemyId(s,dropperId),other=s.opponentPlan==='END'?deadline:s.opponentPlan,dropTime=role==='D'?seconds!:other,checkTime=role==='C'?seconds:other,out=settleHandHalf(dropTime,checkTime,deadline,s.toxins[checkerId]!),toxins={...s.toxins,[checkerId]:out.toxin},checks={...s.checks,[checkerId]:s.checks[checkerId]!+Number(out.success)},winnerId=out.success?checkerId:dropperId;
 const event:HandHalf={round:s.round,dropperId,checkerId,dropTime,checkTime,deadline,success:out.success,injection:out.injection,delta:out.delta,deadId:out.dead?checkerId:null,toxinsBefore:{...s.toxins},toxinsAfter:{...toxins},checksAfter:{...checks},source,winnerId};
 let n:HandState={...s,toxins,checks,timingDraft:null,clockElapsed:Math.max(s.clockElapsed,dropTime,checkTime??deadline),leapRevealed:deadline===61,history:[...s.history,event],commands:[...s.commands,{kind:'SUBMIT',actorId:id,seconds,source}],status:'ROUND_RESULT'};
 if(out.dead){n={...n,status:'FINISHED',winnerId:enemyId(s,checkerId),reason:'LETHAL'};}else if(s.round===8)n={...n,...adjudicate(n),status:'FINISHED'};
 if(n.loopholes)n.loopholes={...n.loopholes,uses:n.loopholes.uses.map(u=>{const trap=n.history.some(h=>h.round>=u.round&&h.dropperId===u.humanId&&h.deadline===61&&h.dropTime===61&&h.checkTime===60&&!h.success),kill=n.history.some(h=>h.round>=u.round&&h.dropperId===u.humanId&&h.deadId);return {...u,fulfilled:trap||kill,...(n.status==='FINISHED'?{benefit:(trap||kill)&&n.winnerId===u.humanId}:{})};})};
 void npc;return n;
}
export function sealHandRealtime(s:HandState,id:string,elapsed:number):HandState {const n=advanceHandClock(s,id,Math.max(s.clockElapsed,Math.min(handDeadline(s),elapsed)),true);return submitHandTime(n,id,Math.max(1,n.clockElapsed),'realtime');}
export function tickHandRealtime(s:HandState,id:string,elapsed:number):HandState {const n=advanceHandClock(s,id,Math.min(handDeadline(s),Math.max(s.clockElapsed,elapsed)),true);return n.clockElapsed===handDeadline(n)?submitHandTime(n,id,handRole(n,id)==='C'?null:n.clockElapsed,'realtime'):n;}
/** Reload cannot rewind a running draft or switch it into a cheaper exact plan. */
export function recoverHandDraft(s:HandState):HandState {if(!s.timingDraft||s.status!=='PLANNING')return s;const id=s.timingDraft.actorId;return submitHandTime(s,id,handRole(s,id)==='C'&&s.clockElapsed>=handDeadline(s)?null:Math.max(1,s.clockElapsed),'recovered');}
export function nextHandHalf(s:HandState,id:string):HandState {if(id!==humanId(s)||s.status!=='ROUND_RESULT'||s.round>=8)throw Error('本半场尚未结算，或全局已经结束。');const n:HandState={...s,round:s.round+1,status:'PLANNING',clockElapsed:0,leapRevealed:false,timingDraft:null,commands:[...s.commands,{kind:'NEXT',actorId:id}]};n.opponentPlan=sealedOpponentPlan(n);return n;}
export function canPeekHand(s:HandState,id:string){return s.status==='PLANNING'&&id===humanId(s)&&!s.modifier?.disablePieceBurn&&!!s.players.find(p=>p.id===id)?.pieces.length&&!s.burnRounds[id]?.includes(s.round);}
export function burnHandTiming(s:HandState,id:string):HandState {if(!canPeekHand(s,id))throw Error('每半场只查一次倾向；未收费。');return {...s,players:s.players.map(p=>p.id===id?{...p,pieces:p.pieces.slice(1)}:p),peeks:{...s.peeks,[id]:[...(s.peeks[id]??[]),{round:s.round,early:s.opponentPlan!=='END'&&s.opponentPlan<=30}]},burnRounds:{...s.burnRounds,[id]:[...(s.burnRounds[id]??[]),s.round]},commands:[...s.commands,{kind:'PEEK',actorId:id}]};}
export function planHandTrap(s:HandState,id:string):HandState {assertInput(s,id);if(s.loopholes?.uses.some(u=>u.humanId===id))throw Error('本局已登记分钟陷阱。');return {...s,loopholes:{version:1,uses:[...(s.loopholes?.uses??[]),{gameId:s.gameId,round:s.round,humanId:id,accepted:true}]},commands:[...s.commands,{kind:'PLAN',actorId:id}]};}
/** Never expose future minute length, hidden timings, foreign personality or raw wallets. */
export function getHandPublicView(s:HandState,viewer=humanId(s)){const me=s.players.find(p=>p.id===viewer);if(!me)throw Error('没有该席。');return {gameId:s.gameId,status:s.status,round:s.round,majorRound:Math.ceil(s.round/2),role:handRole(s,viewer),clockElapsed:s.clockElapsed,leapRevealed:s.leapRevealed,publicDeadline:s.leapRevealed?61:60,priorityId:s.priorityId,winnerId:s.winnerId,reason:s.reason,actors:s.players.map(p=>({id:p.id,name:p.name,toxin:s.toxins[p.id]!,checks:s.checks[p.id]!,role:handRole(s,p.id)})),peek:s.peeks[viewer]?.find(p=>p.round===s.round)?.early??null,draft:s.timingDraft?.actorId===viewer?copy(s.timingDraft):null,planned:!!s.loopholes?.uses.some(u=>u.humanId===viewer),history:copy(s.history),last:s.history.length?copy(s.history.at(-1)!):null};}
export function getHandLedger(s:HandState):LedgerFrame {return {gameId:s.gameId,matchId:s.matchId,round:s.round,actors:s.players.map(p=>({id:p.id,name:p.name})),events:s.history.flatMap(h=>s.players.map(p=>({id:`${h.round}:hand:${p.id}`,round:h.round,actorId:p.id,kind:'play'as const,value:h.toxinsAfter[p.id]!-h.toxinsBefore[p.id]!,label:p.id===h.checkerId?`检查${h.checkTime??'超时'}秒，${h.success?'成功':'失败'}；毒槽${h.toxinsAfter[p.id]}秒`:`丢下${h.dropTime}秒，毒槽${h.toxinsAfter[p.id]}秒`})))};}
export function getHandRecap(runtime:PluginRuntimeSnapshot,players:readonly Player[],viewer='human'):RoundRecap|null {const s=runtime.state as HandState,h=s.history.at(-1);if(!h)return null;const name=(id:string)=>players.find(p=>p.id===id)?.name??'该席',rows=s.players.map(p=>{const r=highlight(p.id,p.name,h.toxinsAfter[p.id]!-h.toxinsBefore[p.id]!,h.toxinsAfter[p.id]!,'秒毒槽',p.id===h.winnerId);return {...r,tone:r.delta>0?'loss'as const:'neutral'as const};}),reason=h.success?`检查${h.checkTime}秒 ≥ 丢下${h.dropTime}秒，差额${h.delta}秒累入检查者毒槽`:`${h.checkTime===null?'检查超时':`检查${h.checkTime}秒早于丢下${h.dropTime}秒`}，注射60＋${h.toxinsBefore[h.checkerId]}＝${h.injection}秒${h.deadId?'，达到300秒复苏上限':'，复苏后毒槽＋60秒'}`;return {id:recapId(runtime,h.round),gameId:s.gameId,round:h.round,roundLabel:`第${h.round}半场结算`,winnerTitle:`${name(h.winnerId)} ${h.success?'检查成功':'诱查成功'}`,reasonSummary:reason,playerDelta:rows.find(r=>r.actorId===viewer)?.text??rows[0]!.text,highlights:prioritizeHighlights(rows,viewer),mode:'popup',details:[`第${Math.ceil(h.round/2)}大轮 · 丢下者：${name(h.dropperId)}；检查者：${name(h.checkerId)}`,`世界钟本半场${h.deadline}秒；成功检查累计${h.checksAfter[h.checkerId]}次。`,h.deadId?'复苏失败，立即终裁。':'成功检查只累差额；失败注射才校验300秒致死线。']};}
export function getHandResult(s:HandState):MinigameResult {if(s.status!=='FINISHED'||!s.winnerId)throw Error('八半场尚未完成。');const id=humanId(s),own=s.history.filter(h=>h.checkerId===id),burns=s.burnRounds[id]?.length??0,trap=s.loopholes?.uses.some(u=>u.humanId===id&&u.benefit);return {winnerIds:[s.winnerId],loserId:enemyId(s,s.winnerId),pieceRewards:{},playerStatsDelta:{bluffsAttempted:s.loopholes?.uses.length??0,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:burns},profileDelta:{handHalves:s.history.length,handChecks:own.filter(h=>h.success).length,handFailures:own.filter(h=>!h.success).length,handInjections:own.reduce((n,h)=>n+h.injection,0),handLeapTraps:Number(trap),handPeeks:burns,handRealtime:s.history.filter(h=>h.source!=='exact').length}as MinigameResult['profileDelta'],summaryLog:[`${s.players.find(p=>p.id===s.winnerId)!.name}获胜：${s.reason==='LETHAL'?'对方触及300秒复苏上限':s.reason==='TOXIN'?'累计毒槽更低':s.reason==='CHECKS'?'毒槽同额、成功检查更多':'毒槽与成功次数同额，依公示优先席终裁'}。`]};}
export function validateHandRuntime(value:unknown,players?:readonly Player[],matchId?:string):value is HandState {try{
 if(!record(value))return false;const s=value as unknown as HandState;
 if(s.gameId!=='handkerchief'||s.rulesVersion!==1||!validM3Players(s.players,2,players)||!validM3Players(s.initialPlayers,2,s.players)||s.players.filter(p=>p.isHuman).length>1||!int(s.rngSeed,0,0xffffffff)||!int(s.day,1,100)||typeof s.matchId!=='string'||matchId&&s.matchId!==matchId||!['rookie','pro','god'].includes(s.difficulty)||!Array.isArray(s.contracts)||!Array.isArray(s.commands)||s.commands.length>650)return false;
 let replay=createHandkerchief({...s,players:s.initialPlayers});
 for(const c of s.commands){if(!record(c))return false;if(c.kind==='CLOCK')replay=advanceHandClock(replay,c.actorId,c.elapsed,c.timing);else if(c.kind==='SUBMIT')replay=submitHandTime(replay,c.actorId,c.seconds,c.source);else if(c.kind==='NEXT')replay=nextHandHalf(replay,c.actorId);else if(c.kind==='PLAN')replay=planHandTrap(replay,c.actorId);else if(c.kind==='PEEK'){replay.players=replay.players.map(p=>p.id===c.actorId?{...p,pieces:[{id:'audit',source:'TRADE',glyphId:'NONE',isFlipped:false,rotation:0}]}:p);replay=burnHandTiming(replay,c.actorId);}else return false;}
 const keys=['round','status','turn','firstDropperId','priorityId','toxins','checks','winnerId','reason','leapHalf','opponentPlan','clockElapsed','leapRevealed','timingDraft','peeks','burnRounds','history','commands']as const,uses=(n:HandState)=>(n.loopholes?.uses??[]).map(u=>[u.gameId,u.round,u.humanId,u.accepted,u.fulfilled,u.benefit]);return keys.every(k=>JSON.stringify(replay[k])===JSON.stringify(s[k]))&&JSON.stringify(uses(replay))===JSON.stringify(uses(s));
 }catch{return false;}}

export function chooseHandPlan(o:HandObservation,rng:RandomSource=()=>.5):HandPlan{return selectLegacyUtility("handkerchief",o,rng,brainRng=>chooseHandPlanLegacyV40(o,brainRng));}
