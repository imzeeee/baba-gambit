import {chefResourceMap} from '../../season/chefModifiers';
import {selectLegacyUtility} from '../../ai/kernel/legacy';
import {chooseZeroCfr} from '../../ai/cfr/games/zeroNim';
import type {DeathMatchInitContext,PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import type {Player} from '../../types/game';
import type {MinigameResult} from '../../types/minigame';
import type {LedgerFrame} from '../../v3/ledger';
import type {LoopholeRuntime} from '../../v3/intrigue/loopholeTypes';
import {createSeededRng,shuffle,type RandomSource} from '../../utils/rng';
import {validM3Players,record} from '../../m3/validation';
import {mentalPolicy,mentalPersonality} from '../../v3/psychology/decision';
import {highlight,prioritizeHighlights,recapId,type RoundRecap} from '../../v341/recapTypes';

export interface ZeroCard {id:string;value:number;color:number}
export type ZeroBet={kind:'CHECK'|'CALL'|'FOLD'}|{kind:'RAISE';amount:number};
export type ZeroCommand={kind:'BET';actorId:string;action:ZeroBet}|{kind:'PLAY';actorId:string;index:number}|{kind:'PEEK'|'PLAN';actorId:string}|{kind:'NEXT'};
export interface ZeroWager {actorId:string;kind:ZeroBet['kind'];amount:number;step:number}
export interface ZeroPlay {actorId:string;card:ZeroCard;before:number;after:number;step:number}
export interface ZeroRound {round:number;winnerId:string|null;foldedId?:string;burstId?:string;total:number;pot:number;delta:Record<string,number>;balances:Record<string,number>;plays:ZeroPlay[];actions:ZeroWager[];lockActors:string[]}
export interface ZeroState {
 gameId:'zeroNim';rulesVersion:1;players:Player[];contracts:DeathMatchInitContext['contracts'];matchId:string;day:number;rngSeed:number;difficulty:'rookie'|'pro'|'god';modifier?:DeathMatchInitContext['modifier'];
 round:number;maxRounds:6;status:'BETTING'|'RESPONSE'|'PLAY'|'ROUND_RESULT'|'FINISHED';turn:string;playActor:string;firstId:string;tiePriorityId:string;winnerId:string|null;
 hands:Record<string,ZeroCard[]>;deck:ZeroCard[];remaining:Record<string,number>;total:number;chips:Record<string,number>;roundStart:Record<string,number>;pot:number;paid:Record<string,number>;currentBet:number;raises:number;
 plays:ZeroPlay[];actions:ZeroWager[];peekInfo:Record<string,{round:number;zeros:number}>;peekRounds:Record<string,number[]>;history:ZeroRound[];commands:ZeroCommand[];loopholes?:LoopholeRuntime;
}
const clone=<T,>(v:T):T=>structuredClone(v);
const ints=(n:unknown,a=0,b=1000):n is number=>Number.isSafeInteger(n)&&Number(n)>=a&&Number(n)<=b;
const table=(ids:string[],n:number)=>Object.fromEntries(ids.map(id=>[id,n]));
const foe=(s:Pick<ZeroState,'players'>,id:string)=>{if(!s.players.some(p=>p.id===id))throw Error('本桌没有该席位。');return s.players.find(p=>p.id!==id)!.id;};
export const createZeroDeck=():ZeroCard[]=>Array.from({length:4},(_,color)=>Array.from({length:4},(_,value)=>({id:`${color}:${value}`,color,value}))).flat();
function deal(seed:number,round:number,ids:string[]){const deck=shuffle(createZeroDeck(),createSeededRng(`${seed}:zero:deal:${round}`));return {hands:Object.fromEntries(ids.map(id=>[id,deck.splice(0,4)])),deck};}
/** Only context data is copied: React callbacks must never enter a serializable runtime. */
export function createZeroNim(ctx:DeathMatchInitContext):ZeroState {
 if(!validM3Players(ctx.players,2)||ctx.players.filter(p=>p.isHuman).length>1)throw Error('零式尼姆需要两名不同参赛者。');
 const players=clone(ctx.players).sort((a,b)=>Number(b.isHuman)-Number(a.isHuman)),ids=players.map(p=>p.id),seed=ctx.rngSeed??1,first=ids[createSeededRng(`${seed}:zero:first`)()<.5?0:1]!;
 return {gameId:'zeroNim',rulesVersion:1,players,contracts:clone(ctx.contracts),matchId:ctx.matchId,day:ctx.day,rngSeed:seed,difficulty:ctx.difficulty??'pro',...(ctx.modifier?{modifier:clone(ctx.modifier)}:{}),round:1,maxRounds:6,status:'BETTING',turn:first,playActor:first,firstId:first,tiePriorityId:ids[createSeededRng(`${seed}:zero:priority`)()<.5?0:1]!,winnerId:null,...deal(seed,1,ids),remaining:table(ids,4),total:0,chips:chefResourceMap(players,20,2,1),roundStart:chefResourceMap(players,20),pot:2,paid:table(ids,0),currentBet:0,raises:0,plays:[],actions:[],peekInfo:{},peekRounds:{},history:[],commands:[]};
}
export function zeroLimits(s:ZeroState,id:string){const enemy=foe(s,id),toCall=s.currentBet-s.paid[id]!;return {toCall,maxRaise:Math.max(0,Math.min(3,s.chips[id]!-toCall,s.chips[enemy]!+s.paid[enemy]!-s.currentBet))};}
function settleZero(s:ZeroState,reason:{foldedId?:string;burstId?:string}={}):ZeroState {
 const ids=s.players.map(p=>p.id),loser=reason.foldedId??reason.burstId,winner=loser?foe(s,loser):null,chips={...s.chips};
 if(winner)chips[winner]!+=s.pot;else for(const id of ids)chips[id]!+=s.pot/2;
 const terminal=s.round===6||ids.some(id=>chips[id]===0),champion=terminal?(chips[ids[0]!]===chips[ids[1]!] ? s.tiePriorityId:ids[chips[ids[0]!]!>chips[ids[1]!]!?0:1]!):null;
 const locks=[...new Set(s.plays.filter(p=>p.before===9&&p.card.value===0).map(p=>p.actorId))];
 const row:ZeroRound={round:s.round,winnerId:winner,...reason,total:s.total,pot:s.pot,delta:Object.fromEntries(ids.map(id=>[id,chips[id]!-s.roundStart[id]!])),balances:{...chips},plays:clone(s.plays),actions:clone(s.actions),lockActors:locks};
 const uses=s.loopholes?.uses.map(u=>u.round!==s.round?u:{...u,fulfilled:true,benefit:winner===u.humanId&&locks.includes(u.humanId)&&row.delta[u.humanId]!>0});
 return {...s,chips,pot:0,status:terminal?'FINISHED':'ROUND_RESULT',winnerId:champion,history:[...s.history,row],...(uses?{loopholes:{version:1,uses}}:{})};
}
/** Every card gets a separate matched wager. Raising never skips the responding seat. */
export function applyZeroBet(s:ZeroState,id:string,action:ZeroBet):ZeroState {
 if(!['BETTING','RESPONSE'].includes(s.status)||s.turn!==id)throw Error('请在自己的下注窗口行动。');
 const limits=zeroLimits(s,id),command:ZeroCommand={kind:'BET',actorId:id,action:clone(action)},base={...s,commands:[...s.commands,command]},actions=(amount=0)=>[...s.actions,{actorId:id,kind:action.kind,amount,step:s.plays.length+1}];
 if(action.kind==='FOLD')return settleZero({...base,actions:actions()},{foldedId:id});
 if(action.kind==='CHECK'){
  if(s.status!=='BETTING'||limits.toCall!==0)throw Error('应价窗口必须跟注或弃牌，不能过牌。');
  return {...base,status:'PLAY',turn:s.playActor,actions:actions()};
 }
 if(action.kind==='CALL'){
  if(s.status!=='RESPONSE'||limits.toCall<=0||limits.toCall>s.chips[id]!)throw Error('当前没有合法跟注。');
  return {...base,status:'PLAY',turn:s.playActor,chips:{...s.chips,[id]:s.chips[id]!-limits.toCall},paid:{...s.paid,[id]:s.currentBet},pot:s.pot+limits.toCall,actions:actions(limits.toCall)};
 }
 if(action.kind!=='RAISE'||!ints(action.amount,1,limits.maxRaise)||s.raises>=2)throw Error('加注须为1至3且双方可匹配；每次出牌前最多两次加注。');
 const debit=limits.toCall+action.amount;
 return {...base,status:'RESPONSE',turn:foe(s,id),chips:{...s.chips,[id]:s.chips[id]!-debit},paid:{...s.paid,[id]:s.currentBet+action.amount},pot:s.pot+debit,currentBet:s.currentBet+action.amount,raises:s.raises+1,actions:actions(debit)};
}
export function playZeroCard(s:ZeroState,id:string,index:number):ZeroState {
 if(s.status!=='PLAY'||s.turn!==id||s.playActor!==id||!ints(index,0,s.hands[id]!.length-1))throw Error('下注匹配后才能从自己剩余手牌中出一张。');
 const card=s.hands[id]![index]!,total=s.total+card.value,plays=[...s.plays,{actorId:id,card:{...card},before:s.total,after:total,step:s.plays.length+1}],base:ZeroState={...s,total,plays,hands:{...s.hands,[id]:s.hands[id]!.filter((_,i)=>i!==index)},remaining:{...s.remaining,[id]:s.remaining[id]!-1},commands:[...s.commands,{kind:'PLAY',actorId:id,index}]};
 if(total>=10)return settleZero(base,{burstId:id});
 if(plays.length===8)return settleZero(base);
 const next=foe(s,id);return {...base,status:'BETTING',turn:next,playActor:next,paid:table(s.players.map(p=>p.id),0),currentBet:0,raises:0};
}
export function advanceZeroRound(s:ZeroState):ZeroState {
 if(s.status!=='ROUND_RESULT'||s.round>=6)throw Error('本手尚未结清或已终裁。');
 const ids=s.players.map(p=>p.id),round=s.round+1,first=foe(s,s.firstId);if(ids.some(id=>s.chips[id]!<1))throw Error('余额不足以交底注。');
 return {...s,round,status:'BETTING',firstId:first,turn:first,playActor:first,...deal(s.rngSeed,round,ids),remaining:table(ids,4),total:0,roundStart:{...s.chips},chips:Object.fromEntries(ids.map(id=>[id,s.chips[id]!-1])),pot:2,paid:table(ids,0),currentBet:0,raises:0,plays:[],actions:[],peekInfo:{},commands:[...s.commands,{kind:'NEXT'}]};
}
export function canPeekZero(s:ZeroState,id:string){return !!s.players.find(p=>p.id===id)?.pieces.length&&!s.modifier?.disablePieceBurn&&!s.peekRounds[id]?.includes(s.round)&&['BETTING','RESPONSE','PLAY'].includes(s.status)&&s.turn===id;}
export function burnZeroPeek(s:ZeroState,id:string):ZeroState {
 if(!canPeekZero(s,id))throw Error('本手已查零、无匹斯或错过窗口，未收费。');
 const zeros=s.hands[foe(s,id)]!.filter(c=>c.value===0).length;
 return {...s,players:s.players.map(p=>p.id===id?{...p,pieces:p.pieces.slice(1)}:p),peekInfo:{...s.peekInfo,[id]:{round:s.round,zeros}},peekRounds:{...s.peekRounds,[id]:[...(s.peekRounds[id]??[]),s.round]},commands:[...s.commands,{kind:'PEEK',actorId:id}]};
}
export function planZeroLock(s:ZeroState,id:string):ZeroState {
 if(!['BETTING','PLAY'].includes(s.status)||s.turn!==id||s.total!==9||!s.hands[id]!.some(c=>c.value===0)||s.loopholes?.uses.some(u=>u.round===s.round))throw Error('总和为9、手持0且轮到本人，才可声明控零；每手一次。');
 return {...s,loopholes:{version:1,uses:[...(s.loopholes?.uses??[]),{gameId:'zeroNim',round:s.round,humanId:id,targetId:foe(s,id),accepted:true}]},commands:[...s.commands,{kind:'PLAN',actorId:id}]};
}
/** Closed projection: enemy cards/deck/peek receipts are never consulted here. */
export function buildZeroObservation(s:ZeroState,id:string){
 const actor=s.players.find(p=>p.id===id);if(!actor)throw Error('观察席位不存在。');const enemy=foe(s,id),peek=s.peekInfo[id];
 return {actorId:id,opponentId:enemy,status:s.status,round:s.round,turn:s.turn,playActor:s.playActor,ownCards:s.hands[id]!.map(c=>({...c})),opponentRemaining:s.remaining[enemy]!,total:s.total,chips:{...s.chips},pot:s.pot,limits:zeroLimits(s,id),raises:s.raises,plays:s.plays.map(p=>({...p,card:{...p.card}})),history:s.history.map(h=>({round:h.round,winnerId:h.winnerId,foldedId:h.foldedId,burstId:h.burstId,total:h.total,pot:h.pot,delta:{...h.delta},balances:{...h.balances},plays:h.plays.map(p=>({...p,card:{...p.card}})),actions:h.actions.map(a=>({...a})),lockActors:[...h.lockActors]})),peek:peek?.round===s.round?{zeros:peek.zeros}:null,difficulty:s.difficulty,aiBrain:actor.aiBrain,personality:{...actor.personality},...(actor.psyche?{psyche:clone(actor.psyche)}:{})};
}
export type ZeroObservation=ReturnType<typeof buildZeroObservation>;
function unseenCounts(o:ZeroObservation){const counts=[4,4,4,4];for(const c of o.ownCards)counts[c.value]!--;for(const p of o.plays)counts[p.card.value]!--;return counts.map(n=>Math.max(0,n));}
/** Probability that the opponent has no card safe at the proposed total. */
export function zeroTrapChance(o:ZeroObservation,total:number){
 const counts=unseenCounts(o),safe=counts.reduce((n,v,i)=>n+(i+total<=9?v:0),0),pool=counts.reduce((a,b)=>a+b,0),take=o.opponentRemaining;
 if(o.peek&&total===9)return o.peek.zeros===0?1:0;
 let probability=1;for(let i=0;i<take;i++)probability*=Math.max(0,pool-safe-i)/Math.max(1,pool-i);return probability;
}
/** Finite public candidate search: undealt cards remain possible, never a hidden-hand lookup. */
function zeroGodValue(o:ZeroObservation,index:number){
 const chosen=o.ownCards[index]!,total=o.total+chosen.value;if(total>9)return -1;
 const own=[0,0,0,0];for(const [i,c]of o.ownCards.entries())if(i!==index)own[c.value]!++;
 const available=unseenCounts(o),candidates:{counts:number[];weight:number}[]=[];
 const combination=(n:number,k:number)=>{let value=1;for(let i=0;i<k;i++)value=value*(n-i)/(i+1);return value;};
 function enumerate(value:number,left:number,counts:number[],weight:number){if(value===4){if(!left)candidates.push({counts,weight});return;}for(let n=0;n<=Math.min(left,available[value]!);n++){if(value===0&&o.peek?.zeros===0&&n>0)continue;enumerate(value+1,left-n,[...counts,n],weight*combination(available[value]!,n));}}
 enumerate(0,o.opponentRemaining,[],1);
 const memo=new Map<string,number>();
 function solve(sum:number,a:number[],b:number[],owner:boolean):number {
  if(!a.some(Boolean)&&!b.some(Boolean))return 0;
  const key=`${sum}:${a.join('')}:${b.join('')}:${Number(owner)}`,cached=memo.get(key);if(cached!==undefined)return cached;
  const hand=owner?a:b,legal=hand.map((n,v)=>({n,v})).filter(c=>c.n&&sum+c.v<=9);if(!legal.length)return owner?-1:1;
  const results=legal.map(({v})=>{const next=[...hand];next[v]!--;return solve(sum+v,owner?next:a,owner?b:next,!owner);});
  const result=owner?Math.max(...results):Math.min(...results);memo.set(key,result);return result;
 }
 let sum=0,weight=0;for(const c of candidates){sum+=c.weight*solve(total,own,c.counts,false);weight+=c.weight;}return weight?sum/weight:0;
}
export type ZeroDecision=ZeroBet|{kind:'PLAY';index:number};
export function chooseZeroActionLegacyV40(o:ZeroObservation,rng:RandomSource=()=>.5):ZeroDecision {
 const model={id:o.actorId,personality:o.personality,psyche:o.psyche},policy=mentalPolicy(model,{gameId:'zeroNim',round:o.round,opponentId:o.opponentId,leading:o.chips[o.actorId]!>o.chips[o.opponentId]!}),risk=mentalPersonality(model,{gameId:'zeroNim',round:o.round}).risk;
 const legal=o.ownCards.map((card,index)=>({card,index})).filter(({card})=>o.total+card.value<=9),rank=(i:number)=>{
  const card=o.ownCards[i]!,next=o.total+card.value,remaining=o.ownCards.filter((_,j)=>j!==i),safeFuture=remaining.filter(c=>next+c.value<=9).length;
  return (o.difficulty==='god'?zeroGodValue(o,i)*14:0)+zeroTrapChance(o,next)*12+(next===9&&remaining.some(c=>c.value===0)?2:0)+safeFuture*.3+(rng()-.5)*(o.difficulty==='rookie'?2:.12);
 };
 let index=legal[0]?.index??o.ownCards.map((c,i)=>({c,i})).sort((a,b)=>a.c.value-b.c.value)[0]!.i;
 if(legal.length){if(o.difficulty==='rookie')index=legal[Math.min(legal.length-1,Math.floor(rng()*legal.length))]!.index;else index=legal.map(v=>({i:v.index,score:rank(v.index)})).sort((a,b)=>b.score-a.score)[0]!.i;}
 if(o.status==='PLAY')return {kind:'PLAY',index};
 if(policy?.collapse==='FOLLOW')return {kind:o.limits.toCall?'FOLD':'CHECK'};
 if(!legal.length)return {kind:o.limits.toCall||o.pot>=4?'FOLD':'CHECK'};
 if(policy?.collapse==='ALL_IN'&&o.raises<2&&o.limits.maxRaise>0)return {kind:'RAISE',amount:o.limits.maxRaise};
 const trap=zeroTrapChance(o,o.total+o.ownCards[index]!.value),ownZeros=o.ownCards.filter(c=>c.value===0).length,confidence=trap+.15*ownZeros+(o.total<6?.15:0),price=o.limits.toCall/Math.max(1,o.pot+o.limits.toCall);
 if(o.limits.toCall&&confidence+risk*.3<price&&rng()>.15)return {kind:'FOLD'};
 if(o.raises<2&&o.limits.maxRaise>0&&(confidence>.65||rng()<risk*(o.difficulty==='god'?.18:.1)))return {kind:'RAISE',amount:Math.min(o.limits.maxRaise,confidence>.8?3:1)};
 return {kind:o.limits.toCall?'CALL':'CHECK'};
}
export function getZeroPublicView(s:ZeroState,id=s.players.find(p=>p.isHuman)?.id??s.players[0]!.id){
 const o=buildZeroObservation(s,id);return {gameId:s.gameId,matchId:s.matchId,round:s.round,status:s.status,turn:s.turn,playActor:s.playActor,total:s.total,pot:s.pot,tiePriorityId:s.tiePriorityId,own:{id,cards:o.ownCards},opponent:{id:o.opponentId,remaining:o.opponentRemaining},actors:s.players.map(p=>({id:p.id,name:p.name,chips:s.chips[p.id]!,remaining:s.remaining[p.id]!})),plays:o.plays,history:o.history,peek:o.peek,lockDeclared:s.loopholes?.uses.some(u=>u.round===s.round)??false};
}
export function getZeroLedger(s:ZeroState,_viewerId?:string):LedgerFrame {
 return {gameId:s.gameId,matchId:s.matchId,round:s.round,actors:s.players.map(p=>({id:p.id,name:p.name})),events:s.history.flatMap(h=>[...h.plays.map((p,i)=>({id:`${h.round}:play:${i}`,actorId:p.actorId,round:h.round,kind:'play' as const,value:p.card.value,label:`公开出${p.card.value}，总和${p.after}`})),...h.actions.map((a,i)=>({id:`${h.round}:bet:${i}`,actorId:a.actorId,round:h.round,kind:a.kind==='FOLD'?'fold' as const:a.kind==='RAISE'?'raise' as const:'bet' as const,value:a.amount,label:a.kind==='FOLD'?'弃牌未亮余牌':'公开下注'})),...s.players.map(p=>({id:`${h.round}:${p.id}:chips`,actorId:p.id,round:h.round,kind:'chips' as const,value:h.balances[p.id]!,label:'结算筹码'}))])};
}
export function getZeroRecap(runtime:PluginRuntimeSnapshot,players:readonly Player[],viewerId='human'):RoundRecap|null {
 if(runtime.pluginId!=='zeroNim')return null;const s=runtime.state as ZeroState,h=s.history?.at(-1);if(!h)return null;const name=(id:string)=>players.find(p=>p.id===id)?.name??'未知席',rows=players.map(p=>highlight(p.id,p.name,h.delta[p.id]??0,h.balances[p.id]??0,'筹码',p.id===h.winnerId));
 const reason=h.foldedId?`${name(h.foldedId)}弃牌，${name(h.winnerId!)}收走底池${h.pot}筹码；未出手牌封存。`:h.burstId?`${name(h.burstId)}出${h.plays.at(-1)!.card.value}将总和推至${h.total}，超过9爆牌；${name(h.winnerId!)}收走${h.pot}筹码。`:`八张已出、总和${h.total}未超过9，双方各分${h.pot/2}筹码。`;
 return {id:recapId(runtime,h.round),gameId:s.gameId,round:h.round,roundLabel:`第 ${h.round} 手牌结算`,winnerTitle:h.winnerId?`${name(h.winnerId)} 赢得底池`:'双方平分底池',reasonSummary:reason,playerDelta:rows.find(r=>r.actorId===viewerId)?.text??'±0 筹码 → 0 筹码',highlights:prioritizeHighlights(rows,viewerId),mode:'popup',details:[`公开轨迹：${h.plays.map(p=>`${name(p.actorId)}出${p.card.value}→${p.after}`).join(' / ')||'本手尚未出牌即弃牌'}。`,...(h.lockActors.length?[`控零记录：${h.lockActors.map(name).join('、')}在总和9时出0。`]:[])]};
}
export function getZeroResult(s:ZeroState):MinigameResult {
 if(s.status!=='FINISHED'||!s.winnerId)throw Error('零式尼姆尚未终裁。');const human=s.players.find(p=>p.isHuman),id=human?.id,actions=s.history.flatMap(h=>h.actions).filter(a=>a.actorId===id),plays=s.history.flatMap(h=>h.plays).filter(p=>p.actorId===id),peeks=id?s.peekRounds[id]?.length??0:0;
 return {winnerIds:[s.winnerId],loserId:foe(s,s.winnerId),pieceRewards:{},playerStatsDelta:{bluffsAttempted:actions.filter(a=>a.kind==='RAISE').length,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:peeks},profileDelta:{zeroNimHands:s.history.length,zeroNimPlays:plays.length,zeroNimZeros:plays.filter(p=>p.card.value===0).length,zeroNimRaises:actions.filter(a=>a.kind==='RAISE').length,zeroNimFolds:actions.filter(a=>a.kind==='FOLD').length,zeroNimPeeks:peeks,zeroNimBursts:s.history.filter(h=>h.burstId===id).length,zeroNimLocks:s.loopholes?.uses.filter(u=>u.humanId===id&&u.benefit).length??0} as MinigameResult['profileDelta'],summaryLog:s.history.map(h=>`零式尼姆第${h.round}手：${h.foldedId?'弃牌':h.burstId?`总和${h.total}爆牌`:'八牌安全平分'}，底池${h.pot}筹码。`)};
}
export function validateZeroRuntime(raw:unknown,players?:readonly Player[],matchId?:string):raw is ZeroState {
 try{
  if(!record(raw))return false;const s=raw as unknown as ZeroState;
  if(s.gameId!=='zeroNim'||s.rulesVersion!==1||!validM3Players(s.players,2,players)||typeof s.matchId!=='string'||matchId&&s.matchId!==matchId||!ints(s.day,1,100)||!ints(s.rngSeed,0,0xffffffff)||!['rookie','pro','god'].includes(s.difficulty)||!Array.isArray(s.contracts)||!Array.isArray(s.commands)||s.commands.length>500)return false;
  let replay=createZeroNim({players:s.players.map(p=>({...p,pieces:Array.from({length:6},(_,i)=>({id:`validate:${p.id}:${i}`,source:'TRADE' as const,glyphId:'NONE' as const,isFlipped:false,rotation:0 as const}))})),contracts:s.contracts,day:s.day,matchId:s.matchId,rngSeed:s.rngSeed,difficulty:s.difficulty,modifier:s.modifier});
  for(const c of s.commands){if(!record(c)||typeof c.kind!=='string')return false;if(c.kind==='NEXT')replay=advanceZeroRound(replay);else if(c.kind==='BET')replay=applyZeroBet(replay,c.actorId,c.action);else if(c.kind==='PLAY')replay=playZeroCard(replay,c.actorId,c.index);else if(c.kind==='PEEK')replay=burnZeroPeek(replay,c.actorId);else if(c.kind==='PLAN')replay=planZeroLock(replay,c.actorId);else return false;}
  for(const field of ['round','maxRounds','status','turn','playActor','firstId','tiePriorityId','winnerId','hands','deck','remaining','total','chips','roundStart','pot','paid','currentBet','raises','plays','actions','peekInfo','peekRounds','history','commands'] as const)if(JSON.stringify(s[field])!==JSON.stringify(replay[field]))return false;
  const uses=(v:LoopholeRuntime|undefined)=>(v?.uses??[]).map(({gameId,round,humanId,targetId,accepted,fulfilled,benefit})=>({gameId,round,humanId,targetId,accepted,fulfilled,benefit}));
  return JSON.stringify(uses(s.loopholes))===JSON.stringify(uses(replay.loopholes));
 }catch{return false;}
}

export function chooseZeroAction(o:ZeroObservation,rng:RandomSource=()=>.5):ZeroDecision{if(o.aiBrain?.enabled)return chooseZeroCfr(o,rng);return selectLegacyUtility("zeroNim",o,rng,brainRng=>chooseZeroActionLegacyV40(o,brainRng));}
