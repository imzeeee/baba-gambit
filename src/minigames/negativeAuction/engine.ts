import {chefResourceMap} from '../../season/chefModifiers';
import {selectLegacyUtility} from '../../ai/kernel/legacy';
import type {MainMatchInitContext,PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import type {MainMatchResult} from '../../types/mainMatch';
import type {Player} from '../../types/game';
import type {LedgerFrame} from '../../v3/ledger';
import type {WithLoopholes} from '../../v3/intrigue/loopholeTypes';
import {createSeededRng,shuffle,type RandomSource} from '../../utils/rng';
import {record,validM3Players} from '../../m3/validation';
import {mentalPolicy} from '../../v3/psychology/decision';
import {highlight,prioritizeHighlights,recapId,deltaText,type RoundRecap} from '../../v341/recapTypes';

export interface NegativeRun {cards:number[];anchor:number;penalty:number}
export interface NegativePass {round:number;serial:number;actorId:string}
export interface NegativeReceipt {round:number;card:number;takerId:string;pot:number;forced:boolean;beforeChips:Record<string,number>;chips:Record<string,number>;beforeScores:Record<string,number>;scores:Record<string,number>;passCounts:Record<string,number>;runSavings:number}
export type NegativeCommand={kind:'PASS'|'TAKE'|'PLAN';actorId:string}|{kind:'PEEK';actorId:string;offset:-1|1}|{kind:'ADVANCE'};
export interface NegativeState extends MainMatchInitContext,WithLoopholes {
 gameId:'negativeAuction';rulesVersion:1;rngSeed:number;round:number;status:'PLAYING'|'ROUND_RESULT'|'FINISHED';
 /** Private checkpoint fields. Only explicit fair projections may cross the rendering/AI boundary. */
 removed:number[];deck:number[];currentCard:number;pot:number;turn:string;serial:number;
 chips:Record<string,number>;cards:Record<string,number[]>;roundStartChips:Record<string,number>;
 passes:NegativePass[];history:NegativeReceipt[];commands:NegativeCommand[];
 peeks:Record<string,{round:number;card:number;neighbor:number;removed:boolean}>;burnRounds:Record<string,number[]>;
}
const copy=<T,>(v:T):T=>structuredClone(v);
const integer=(n:unknown,min:number,max:number):n is number=>Number.isInteger(n)&&Number(n)>=min&&Number(n)<=max;
const person=(s:NegativeState,id:string)=>{const p=s.players.find(p=>p.id===id);if(!p)throw Error('本场没有这个编号。');return p;};
export function negativeRuns(cards:readonly number[]):NegativeRun[]{
 if(cards.some(n=>!integer(n,-35,-3))||new Set(cards).size!==cards.length)throw Error('负数牌记录无效。');
 const values=[...cards].map(Math.abs).sort((a,b)=>a-b),runs:NegativeRun[]=[];
 for(const n of values){const last=runs.at(-1);if(last&&Math.abs(last.cards.at(-1)!)+1===n)last.cards.push(-n);else runs.push({cards:[-n],anchor:-n,penalty:n});}
 return runs;
}
export const negativeScore=(cards:readonly number[],chips:number)=>chips-negativeRuns(cards).reduce((n,r)=>n+r.penalty,0);
export const negativeCardGain=(cards:readonly number[],card:number)=>negativeScore([...cards,card],0)-negativeScore(cards,0);
export function createNegativeDeck(seed:number){const all=shuffle(Array.from({length:33},(_,i)=>-3-i),createSeededRng(`${seed}:negative-deck`));return {removed:all.slice(0,2).sort((a,b)=>a-b),deck:all.slice(2)};}
export function createNegativeAuction(ctx:MainMatchInitContext):NegativeState {
 if(!validM3Players(ctx.players,[4,8])||ctx.players.filter(p=>p.isHuman).length>1)throw Error('负数拍卖需要4至8个不同编号。');
 const rngSeed=ctx.rngSeed??0;if(!integer(rngSeed,0,0xffffffff))throw Error('本局编号无效。');
 const players=copy(ctx.players).map(p=>({...p,tempChips:0})),ids=players.map(p=>p.id),{removed,deck}=createNegativeDeck(rngSeed),chips=chefResourceMap(players,9,2);
 return {players,relationships:copy(ctx.relationships),contracts:copy(ctx.contracts),socialSignals:copy(ctx.socialSignals),day:ctx.day,matchId:ctx.matchId,difficulty:ctx.difficulty??'pro',profileSnapshot:copy(ctx.profileSnapshot??{}),m2Enabled:ctx.m2Enabled??false,...(ctx.modifier?{modifier:copy(ctx.modifier)}:{}),gameId:'negativeAuction',rulesVersion:1,rngSeed,round:1,status:'PLAYING',removed,deck,currentCard:deck[0]!,pot:0,turn:ids[0]!,serial:0,chips,cards:Object.fromEntries(ids.map(id=>[id,[]])),roundStartChips:{...chips},passes:[],history:[],commands:[],peeks:{},burnRounds:{}};
}
function demand(s:NegativeState,id:string){if(s.status!=='PLAYING'||s.turn!==id||!s.players.some(p=>p.id===id))throw Error('尚未轮到此席处理当前牌。');}
export function passNegativeCard(s:NegativeState,id:string):NegativeState {
 demand(s,id);if(s.chips[id]!<1)throw Error('筹码归零，必须收下当前牌。');
 const n=copy(s);n.chips[id]!--;n.pot++;n.serial++;n.passes.push({round:s.round,serial:n.serial,actorId:id});n.turn=s.players[(s.players.findIndex(p=>p.id===id)+1)%s.players.length]!.id;n.commands.push({kind:'PASS',actorId:id});return n;
}
export function takeNegativeCard(s:NegativeState,id:string):NegativeState {
 demand(s,id);const n=copy(s),beforeScores=Object.fromEntries(s.players.map(p=>[p.id,negativeScore(s.cards[p.id]!,s.roundStartChips[p.id]!)])),priorPenalty=negativeScore(s.cards[id]!,0),forced=s.chips[id]===0;
 n.cards[id]!.push(s.currentCard);n.cards[id]!.sort((a,b)=>b-a);n.chips[id]!+=s.pot;
 const scores=Object.fromEntries(s.players.map(p=>[p.id,negativeScore(n.cards[p.id]!,n.chips[p.id]!)])),passCounts=Object.fromEntries(s.players.map(p=>[p.id,s.passes.filter(a=>a.round===s.round&&a.actorId===p.id).length])),runSavings=Math.abs(s.currentCard)+negativeScore(n.cards[id]!,0)-priorPenalty;
 n.history.push({round:s.round,card:s.currentCard,takerId:id,pot:s.pot,forced,beforeChips:{...s.roundStartChips},chips:{...n.chips},beforeScores,scores,passCounts,runSavings});
 n.loopholes=n.loopholes?{...n.loopholes,uses:n.loopholes.uses.map(u=>u.round===s.round?{...u,fulfilled:u.humanId===id,benefit:u.humanId===id&&passCounts[id]!>0&&s.pot>passCounts[id]!}:u)}:undefined;
 n.pot=0;n.serial++;n.status=s.round===31?'FINISHED':'ROUND_RESULT';n.commands.push({kind:'TAKE',actorId:id});return n;
}
export function advanceNegativeRound(s:NegativeState):NegativeState {
 if(s.status!=='ROUND_RESULT'||s.round>=31)throw Error('当前结算尚未完成。');
 const n=copy(s);n.round++;n.currentCard=n.deck[n.round-1]!;n.roundStartChips={...n.chips};n.status='PLAYING';n.commands.push({kind:'ADVANCE'});return n;
}
export function canPeekNegative(s:NegativeState,id:string,offset:-1|1=-1):boolean {
 return (offset===-1||offset===1)&&s.status==='PLAYING'&&s.turn===id&&!!s.players.find(p=>p.id===id)?.pieces.length&&!s.modifier?.disablePieceBurn&&!s.burnRounds[id]?.includes(s.round)&&integer(s.currentCard+offset,-35,-3);
}
export function burnNegativeGap(s:NegativeState,id:string,offset:-1|1):NegativeState {
 if(!canPeekNegative(s,id,offset))throw Error('相邻牌核验不可用；匹斯不足、重复或超出牌号范围。');
 const n=copy(s),neighbor=s.currentCard+offset;n.peeks[id]={round:s.round,card:s.currentCard,neighbor,removed:s.removed.includes(neighbor)};n.burnRounds[id]=[...(n.burnRounds[id]??[]),s.round];n.players=n.players.map(p=>p.id===id?{...p,pieces:p.pieces.slice(1)}:p);n.commands.push({kind:'PEEK',actorId:id,offset});return n;
}
export function canPlanNegativeSqueeze(s:NegativeState,id:string):boolean{return s.status==='PLAYING'&&s.turn===id&&!!s.players.find(p=>p.id===id)?.isHuman&&s.chips[id]!>0&&s.cards[id]!.some(c=>Math.abs(c-s.currentCard)===1)&&!s.loopholes?.uses.some(u=>u.round===s.round);}
export function planNegativeSqueeze(s:NegativeState,id:string):NegativeState {
 if(!canPlanNegativeSqueeze(s,id))throw Error('仅当前牌能接上本人连号且尚有筹码时可登记。');
 const n=copy(s);n.loopholes={version:1,uses:[...(n.loopholes?.uses??[]),{gameId:'negativeAuction',round:s.round,humanId:id,accepted:true}]};n.commands.push({kind:'PLAN',actorId:id});return n;
}
/** No future deck, removed set, opponent private query or hidden context enters this DTO. */
export function buildNegativeObservation(s:NegativeState,id:string){
 const actor=person(s,id),peek=s.peeks[id];return {actor:copy(actor),actorId:id,difficulty:s.difficulty??'pro',round:s.round,currentCard:s.currentCard,pot:s.pot,turn:s.turn,
 actors:s.players.map(p=>({id:p.id,name:p.name,codename:p.codename,chips:s.chips[p.id]!,cards:[...s.cards[p.id]!],score:negativeScore(s.cards[p.id]!,s.chips[p.id]!)})),history:copy(s.history),passes:copy(s.passes),
 peek:peek&&peek.round===s.round?{neighbor:peek.neighbor,removed:peek.removed}:null};
}
export type NegativeObservation=ReturnType<typeof buildNegativeObservation>;
export type NegativeAction={kind:'PASS'|'TAKE'};
export function chooseNegativeActionLegacyV40(o:NegativeObservation,rng:RandomSource):NegativeAction {
 const self=o.actors.find(p=>p.id===o.actorId)!;if(!self.chips)return {kind:'TAKE'};
 const gain=negativeCardGain(self.cards,o.currentCard)+o.pot,policy=mentalPolicy(o.actor,{gameId:'negativeAuction',round:o.round});
 if(o.difficulty==='rookie')return {kind:gain>=-3+(rng()-.5)*8||self.chips<2?'TAKE':'PASS'};
 const successors=o.actors.slice(o.actors.findIndex(p=>p.id===o.actorId)+1).concat(o.actors.slice(0,o.actors.findIndex(p=>p.id===o.actorId))),rivals=successors.map(p=>({chips:p.chips,need:negativeCardGain(p.cards,o.currentCard)+o.pot})),scarcity=Math.max(0,4-self.chips)*2;
 let threshold=-2-scarcity+(1-o.actor.personality.risk)*2;
 if(o.difficulty==='god'){
  // Delaying a desirable card extracts public payments, but the next seat may collect first.
  const ready=rivals.findIndex(p=>p.chips===0||p.need>=0);if(gain>=0&&ready<0&&o.pot<Math.min(5,self.chips-1))return {kind:'PASS'};
  const ownRun=negativeRuns(self.cards);if(o.peek?.removed&&ownRun.some(r=>Math.abs(r.anchor-o.currentCard)===2))threshold+=2;
  if(o.round>26)threshold-=Math.max(0,self.chips-2)*.3;
 }
 if(policy?.collapse==='ALL_IN')threshold-=7;if(policy?.collapse==='FOLLOW')threshold+=4;
 return {kind:gain>=threshold+(rng()-.5)*(o.difficulty==='god'?1:3)?'TAKE':'PASS'};
}
export function applyNegativeAction(s:NegativeState,id:string,a:NegativeAction){return a.kind==='PASS'?passNegativeCard(s,id):a.kind==='TAKE'?takeNegativeCard(s,id):(()=>{throw Error('未知报价动作。');})();}
export function getNegativePublicView(s:NegativeState,id='human'){
 const o=buildNegativeObservation(s,id);return {gameId:s.gameId,round:s.round,status:s.status,turn:s.turn,currentCard:s.currentCard,pot:s.pot,actors:o.actors,peek:o.peek,history:o.history,remaining:31-s.round,planned:!!s.loopholes?.uses.some(u=>u.round===s.round&&u.humanId===id)};
}
export function getNegativeLedger(s:NegativeState,_id='human'):LedgerFrame {
 return {gameId:s.gameId,matchId:s.matchId,round:s.round,actors:s.players.map(p=>({id:p.id,name:p.name})),events:[...s.passes.map(p=>({id:`pass:${p.serial}`,actorId:p.actorId,round:p.round,kind:'bet' as const,value:1,label:'支付1筹码拒收'})),...s.history.flatMap(h=>s.players.map(p=>({id:`receipt:${h.round}:${p.id}`,actorId:p.id,round:h.round,kind:'chips' as const,value:h.chips[p.id]!,label:p.id===h.takerId?`收下${h.card}与${h.pot}筹码`:'公开筹码余额'})))]};
}
export function getNegativeResult(s:NegativeState):MainMatchResult {
 if(s.status!=='FINISHED')throw Error('31张牌尚未全部收取。');
 const rankingIds=[...s.players].sort((a,b)=>negativeScore(s.cards[b.id]!,s.chips[b.id]!)-negativeScore(s.cards[a.id]!,s.chips[a.id]!)||s.chips[b.id]!-s.chips[a.id]!||a.codename.localeCompare(b.codename)||a.id.localeCompare(b.id)).map(p=>p.id),human=s.players.find(p=>p.isHuman)?.id??'',own=s.history.filter(h=>h.takerId===human);
 return {gameId:s.gameId,matchId:s.matchId,rankingIds,winnerIds:[rankingIds[0]!],loserId:rankingIds.at(-1)!,detainedPlayerId:rankingIds.at(-2),pieceRewards:{},breaches:[],playerStatsDelta:{bluffsAttempted:0,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:s.burnRounds[human]?.length??0},profileDelta:{negativeRounds:s.history.length,negativePasses:s.passes.filter(p=>p.actorId===human).length,negativeCards:own.length,negativeRunSavings:own.reduce((n,h)=>n+h.runSavings,0),negativeGapPeeks:s.burnRounds[human]?.length??0},summaryLog:s.history.map(h=>`第${h.round}张：${person(s,h.takerId).name}收下${h.card}与${h.pot}筹码，当前${h.scores[h.takerId]}分。`)};
}
export function getNegativeRecap(runtime:PluginRuntimeSnapshot,_players:readonly Player[],viewer='human'):RoundRecap|null {
 const s=runtime.state as NegativeState,h=s.history.at(-1);if(!h)return null;
 const rows=s.players.map(p=>highlight(p.id,p.name,h.scores[p.id]!-h.beforeScores[p.id]!,h.scores[p.id]!,'分',p.id===h.takerId)),own=rows.find(p=>p.actorId===viewer),ownChips=h.chips[viewer],oldChips=h.beforeChips[viewer];
 return {id:recapId(runtime,h.round),gameId:s.gameId,round:h.round,roundLabel:`第 ${h.round} 张牌结算`,winnerTitle:`${person(s,h.takerId).name} ${h.forced?'零筹码强制收牌':'收牌入账'}`,reasonSummary:`收下 ${h.card} 与 ${h.pot} 筹码${h.runSavings?`，连号抵减 ${h.runSavings} 负分`:''}；只计各段最小绝对值`,playerDelta:`${own?.text??'本轮未入席'}${ownChips!==undefined?`；${deltaText(ownChips-oldChips!,ownChips,'筹码')}`:''}`,highlights:prioritizeHighlights(rows,viewer,rows.length),mode:'popup',details:s.players.map(p=>`${p.name}：${deltaText(h.chips[p.id]!-h.beforeChips[p.id]!,h.chips[p.id]!,'筹码')}；${deltaText(h.scores[p.id]!-h.beforeScores[p.id]!,h.scores[p.id]!,'分')}`)};
}
function replayNegative(s:NegativeState):boolean {
 let r=createNegativeAuction({...s,players:s.players.map(p=>({...p,pieces:[{id:'audit',source:'TRADE',glyphId:'NONE',isFlipped:false,rotation:0}]}))});if(s.commands.length>10000)return false;
 for(const c of s.commands){if(c.kind==='PASS')r=passNegativeCard(r,c.actorId);else if(c.kind==='TAKE')r=takeNegativeCard(r,c.actorId);else if(c.kind==='PLAN')r=planNegativeSqueeze(r,c.actorId);else if(c.kind==='ADVANCE')r=advanceNegativeRound(r);else if(c.kind==='PEEK'){r.players=r.players.map(p=>({...p,pieces:[{id:'audit',source:'TRADE',glyphId:'NONE',isFlipped:false,rotation:0}]}));r=burnNegativeGap(r,c.actorId,c.offset);}else return false;}
 const fields=['round','status','removed','deck','currentCard','pot','turn','serial','chips','cards','roundStartChips','passes','history','peeks','burnRounds'] as const,plans=(v:NegativeState)=>(v.loopholes?.uses??[]).map(u=>({gameId:u.gameId,round:u.round,humanId:u.humanId,accepted:u.accepted,fulfilled:u.fulfilled,benefit:u.benefit}));
 return fields.every(k=>JSON.stringify(r[k])===JSON.stringify(s[k]))&&JSON.stringify(plans(r))===JSON.stringify(plans(s));
}
export function validateNegativeRuntime(value:unknown,players?:readonly Player[],matchId?:string):value is NegativeState {
 try{if(!record(value))return false;const s=value as unknown as NegativeState;if(s.gameId!=='negativeAuction'||s.rulesVersion!==1||!validM3Players(s.players,[4,8],players)||s.players.filter(p=>p.isHuman).length>1||typeof s.matchId!=='string'||matchId&&s.matchId!==matchId||!integer(s.day,1,100)||!integer(s.rngSeed,0,0xffffffff)||!integer(s.round,1,31)||!Array.isArray(s.commands)||!Array.isArray(s.contracts)||!record(s.relationships)||!Array.isArray(s.socialSignals)||!['rookie','pro','god'].includes(s.difficulty??'pro'))return false;return replayNegative(s);}catch{return false;}
}

export function chooseNegativeAction(o:NegativeObservation,rng:RandomSource):NegativeAction{return selectLegacyUtility("negativeAuction",o,rng,brainRng=>chooseNegativeActionLegacyV40(o,brainRng));}
