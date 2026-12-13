import {chefInitialResource,chefResourceMap} from '../../season/chefModifiers';
import {selectLegacyUtility} from '../../ai/kernel/legacy';
import {registerEngineRuntime} from '../../v2/engineRuntimeRegistry';
import {RPS_SUITS} from '../../v40/publicHelpers/cardFacts';
export {RPS_SUITS} from '../../v40/publicHelpers/cardFacts';
import type {DeathMatchInitContext} from '../../v2/pluginTypes';
import type {Player} from '../../types/game';
import type {MinigameResult} from '../../types/minigame';
import type {RandomSource} from '../../utils/rng';
import {shuffle} from '../../utils/rng';
import {validM3Players,record} from '../../m3/validation';
import {modifierInitialResource} from '../../m6/modifiers';
import {mentalPolicy,mentalPersonality,forcedHeavy} from '../../v3/psychology/decision';


export type RpsSuit=typeof RPS_SUITS[number];
export const RPS_LABELS:Record<RpsSuit,string>={ROCK:'石头',SCISSORS:'剪刀',PAPER:'布'};
export type RpsAction={kind:'CHECK'|'CALL'|'FOLD'}|{kind:'RAISE';amount:number};
export interface RpsRound {round:number;cards:Record<string,RpsSuit>;winnerId:string|null;foldedId?:string;pot:number;actions:{actorId:string;kind:RpsAction['kind'];amount:number}[]}
export interface LimitedRpsState {
  matchId:string;players:Player[];round:number;status:'SELECT'|'BETTING'|'ROUND_RESULT'|'TIEBREAK'|'FINISHED';
  hands:Record<string,RpsSuit[]>;sealed:Record<string,RpsSuit>;locks:Record<string,RpsSuit>;lockRounds:Record<string,number[]>;
  chips:Record<string,number>;contributions:Record<string,number>;pot:number;currentBet:number;raises:number;checks:number;turn:string;
  history:RpsRound[];actions:RpsRound['actions'];winnerId:string|null;difficulty:'rookie'|'pro'|'god';profile:NonNullable<DeathMatchInitContext['profileSnapshot']>;
  tiebreakDraws?:Record<string,number>;
  modifier?:DeathMatchInitContext['modifier'];
}
const other=(s:LimitedRpsState,id:string)=>s.players.find(p=>p.id!==id)!.id;
const validSuit=(v:unknown):v is RpsSuit=>RPS_SUITS.includes(v as RpsSuit);
export function rpsOutcome(a:RpsSuit,b:RpsSuit):number {return a===b?0:((a==='ROCK'&&b==='SCISSORS')||(a==='SCISSORS'&&b==='PAPER')||(a==='PAPER'&&b==='ROCK'))?1:-1;}
export function createLimitedRps(ctx:DeathMatchInitContext):LimitedRpsState {
  if(!validM3Players(ctx.players,2))throw new Error('限定卡片猜拳需要两名参赛者。');
  const players=structuredClone(ctx.players).sort((a,b)=>Number(b.isHuman)-Number(a.isHuman)),ids=players.map(p=>p.id);
  return {matchId:ctx.matchId,players,round:1,status:'SELECT',hands:Object.fromEntries(ids.map(id=>[id,RPS_SUITS.flatMap(suit=>[suit,suit,suit])])),sealed:{},locks:{},lockRounds:{},chips:chefResourceMap(players,modifierInitialResource(20,ctx.modifier),2,1),contributions:Object.fromEntries(ids.map(id=>[id,1])),pot:2,currentBet:1,raises:0,checks:0,turn:ids[0]!,history:[],actions:[],winnerId:null,difficulty:ctx.difficulty??'pro',profile:structuredClone(ctx.profileSnapshot??{}),...(ctx.modifier?{modifier:structuredClone(ctx.modifier)}:{})};
}
export function rpsBetLimits(s:LimitedRpsState,id:string){const foe=other(s,id),toCall=s.currentBet-s.contributions[id]!;return {toCall,maxRaise:Math.max(0,Math.min(5,s.chips[id]!-toCall,s.chips[foe]!+s.contributions[foe]!-s.currentBet))};}
/** The opponent's current card and actual private hand never cross this boundary. */
export function buildRpsObservation(s:LimitedRpsState,id:string) {
  const actor=s.players.find(p=>p.id===id);if(!actor)throw new Error('观察者无效。');const foe=other(s,id);
  const remaining=Object.fromEntries(RPS_SUITS.map(suit=>[suit,3-s.history.filter(h=>h.cards[foe]===suit).length])) as Record<RpsSuit,number>;
  return {actorId:id,opponentId:foe,round:s.round,status:s.status,turn:s.turn,ownHand:[...s.hands[id]!],ownCard:s.sealed[id]??null,ownLocked:s.locks[id]??null,opponentLocked:s.locks[foe]??null,
    opponentRemaining:remaining,history:structuredClone(s.history),actions:structuredClone(s.actions),chips:{...s.chips},pot:s.pot,raises:s.raises,limits:rpsBetLimits(s,id),aiBrain:actor.aiBrain,personality:{...actor.personality},...(actor.psyche?{psyche:structuredClone(actor.psyche)}:{}),difficulty:s.difficulty,profile:structuredClone(s.profile)};
}
export type RpsObservation=ReturnType<typeof buildRpsObservation>;
export function chooseRpsCardLegacyV40(o:RpsObservation,rng:RandomSource):RpsSuit {
  const legal=[...new Set(o.ownHand)].filter(c=>c!==o.ownLocked);if(!legal.length)throw new Error('没有合法花色。');
  const policy=mentalPolicy({id:o.actorId,personality:o.personality,psyche:o.psyche},{gameId:'limitedRps',round:o.round});
  if(policy?.collapse==='FOLLOW')return [...legal].sort((a,b)=>o.ownHand.filter(c=>c===b).length-o.ownHand.filter(c=>c===a).length)[0]!;
  const weights={...o.opponentRemaining};
  if(o.opponentLocked)weights[o.opponentLocked]=0;
  if(o.difficulty==='god') {const total=(o.profile.rpsRock??0)+(o.profile.rpsScissors??0)+(o.profile.rpsPaper??0);if(total>=6){weights.ROCK*=1+(o.profile.rpsRock??0)/total;weights.SCISSORS*=1+(o.profile.rpsScissors??0)/total;weights.PAPER*=1+(o.profile.rpsPaper??0)/total;}}
  const total=Object.values(weights).reduce((a,b)=>a+b,0)||1;
  const utilities=legal.map(card=>({card,value:RPS_SUITS.reduce((sum,suit)=>sum+rpsOutcome(card,suit)*weights[suit]/total,0)+(rng()-.5)*(o.difficulty==='rookie'?1.3:o.difficulty==='pro'?.38:.10)}));
  return utilities.sort((a,b)=>b.value-a.value)[0]!.card;
}
export function chooseRpsBetLegacyV40(o:RpsObservation,rng:RandomSource):RpsAction {
  if(!o.ownCard)throw new Error('先暗扣一张牌。');
  const actor={id:o.actorId,personality:o.personality,psyche:o.psyche},policy=mentalPolicy(actor,{gameId:'limitedRps',round:o.round,opponentId:o.opponentId,leading:o.chips[o.actorId]!>o.chips[o.opponentId]!});
  if(forcedHeavy(policy))return o.raises<4&&o.limits.maxRaise>0?{kind:'RAISE',amount:o.limits.maxRaise}:{kind:o.limits.toCall?'CALL':'CHECK'};
  if(policy?.collapse==='FOLLOW')return {kind:o.limits.toCall?'FOLD':'CHECK'};
  const weights={...o.opponentRemaining};if(o.opponentLocked)weights[o.opponentLocked]=0;
  const total=Object.values(weights).reduce((a,b)=>a+b,0)||1;
  const win=RPS_SUITS.reduce((sum,c)=>sum+(rpsOutcome(o.ownCard!,c)>0?weights[c]:rpsOutcome(o.ownCard!,c)===0?weights[c]*.5:0),0)/total;
  const risk=mentalPersonality(actor,{gameId:'limitedRps',round:o.round,leading:o.chips[o.actorId]!>o.chips[o.opponentId]!}).risk,noise=(rng()-.5)*(o.difficulty==='rookie'?.45:o.difficulty==='pro'?.12:.025),pressure=o.limits.toCall/(o.pot+o.limits.toCall+1);
  if(o.limits.toCall>0&&win+noise+risk*.15<pressure+.07)return {kind:'FOLD'};
  if(o.raises<4&&o.limits.maxRaise>0&&(win+noise>.58||(!policy||policy.bluffBias>-.5)&&rng()<risk*.16))return {kind:'RAISE',amount:Math.min(o.limits.maxRaise,1+Math.floor(rng()*3))};
  return {kind:o.limits.toCall>0?'CALL':'CHECK'};
}
export function sealRpsCard(s:LimitedRpsState,id:string,suit:RpsSuit):LimitedRpsState {
  if(s.status!=='SELECT'||!s.players.some(p=>p.id===id)||s.sealed[id]||!validSuit(suit)||!s.hands[id]?.includes(suit)||s.locks[id]===suit)throw new Error('花色已耗尽、被禁用或已经暗扣。');
  const hand=[...s.hands[id]!];hand.splice(hand.indexOf(suit),1);const sealed={...s.sealed,[id]:suit};
  return {...s,hands:{...s.hands,[id]:hand},sealed,status:Object.keys(sealed).length===2?'BETTING':'SELECT'};
}
function settle(s:LimitedRpsState,foldedId?:string):LimitedRpsState {
  const [a,b]=s.players.map(p=>p.id) as [string,string],outcome=rpsOutcome(s.sealed[a]!,s.sealed[b]!);
  const winner=foldedId?other(s,foldedId):outcome===0?null:outcome>0?a:b,chips={...s.chips};
  if(winner)chips[winner]!+=s.pot;else for(const id of [a,b])chips[id]!+=s.contributions[id]!;
  const end=s.round===9||Object.values(chips).some(n=>n===0),winnerId=end&&chips[a]!==chips[b]?(chips[a]!>chips[b]!?a:b):null;
  return {...s,chips,pot:0,winnerId,status:end?(winnerId?'FINISHED':'TIEBREAK'):'ROUND_RESULT',history:[...s.history,{round:s.round,cards:{...s.sealed},winnerId:winner,...(foldedId?{foldedId}:{}),pot:s.pot,actions:structuredClone(s.actions)}]};
}
export function applyRpsBet(s:LimitedRpsState,id:string,action:RpsAction):LimitedRpsState {
  if(s.status!=='BETTING'||s.turn!==id)throw new Error('当前不能下注。');const foe=other(s,id),limit=rpsBetLimits(s,id);
  const log=(kind:RpsAction['kind'],amount=0)=>[...s.actions,{actorId:id,kind,amount}];
  if(action.kind==='FOLD')return settle({...s,actions:log('FOLD')},id);
  if(action.kind==='CHECK'){if(limit.toCall)throw new Error('尚有筹码待跟注。');const n={...s,turn:foe,checks:s.checks+1,actions:log('CHECK')};return n.checks===2?settle(n):n;}
  if(action.kind==='CALL'){if(limit.toCall<=0||limit.toCall>s.chips[id]!)throw new Error('跟注额度无效。');return settle({...s,chips:{...s.chips,[id]:s.chips[id]!-limit.toCall},contributions:{...s.contributions,[id]:s.currentBet},pot:s.pot+limit.toCall,actions:log('CALL',limit.toCall)});}
  if(action.kind!=='RAISE'||!Number.isInteger(action.amount)||action.amount<1||action.amount>limit.maxRaise||s.raises>=4)throw new Error('加注须为1–5整数，且不超过双方余额或本局4次上限。');const paid=limit.toCall+action.amount;
  return {...s,turn:foe,chips:{...s.chips,[id]:s.chips[id]!-paid},contributions:{...s.contributions,[id]:s.currentBet+action.amount},pot:s.pot+paid,currentBet:s.currentBet+action.amount,raises:s.raises+1,checks:0,actions:log('RAISE',paid)};
}
export function advanceRpsRound(s:LimitedRpsState):LimitedRpsState {
  if(s.status!=='ROUND_RESULT')throw new Error('请先完成本轮结算。');const round=s.round+1;
  return {...s,round,status:'SELECT',sealed:{},locks:{},pot:2,currentBet:1,raises:0,checks:0,actions:[],chips:Object.fromEntries(s.players.map(p=>[p.id,s.chips[p.id]!-1])),contributions:Object.fromEntries(s.players.map(p=>[p.id,1])),turn:s.players[(round-1)%2]!.id};
}
export function canLockRpsSuit(s:LimitedRpsState,id:string,suit:RpsSuit):boolean {
  if(s.modifier?.disablePieceBurn)return false;
  if(s.status!=='SELECT'||!validSuit(suit)||!s.players.some(p=>p.id===id)||s.sealed[id]||s.sealed[other(s,id)]||s.lockRounds[id]?.includes(s.round)||!s.players.find(p=>p.id===id)?.pieces.length)return false;
  const hand=s.hands[other(s,id)]!;return hand.includes(suit)&&hand.some(c=>c!==suit);
}
export function lockRpsSuit(s:LimitedRpsState,id:string,suit:RpsSuit):LimitedRpsState {
  if(!canLockRpsSuit(s,id,suit))throw new Error('对手仅剩该花色、该花色耗尽、本轮已使用或匹斯不足；未扣费。');
  return {...s,players:s.players.map(p=>p.id===id?{...p,pieces:p.pieces.slice(1)}:p),locks:{...s.locks,[other(s,id)]:suit},lockRounds:{...s.lockRounds,[id]:[...(s.lockRounds[id]??[]),s.round]}};
}
export function resolveRpsTiebreak(s:LimitedRpsState,rng:RandomSource):LimitedRpsState {
  if(s.status!=='TIEBREAK')throw new Error('当前不是加赛。');const draw=shuffle([0,1,2,3,4,5,6,7,8],rng).slice(0,2);
  return {...s,status:'FINISHED',winnerId:s.players[draw[0]!>draw[1]!?0:1]!.id,tiebreakDraws:Object.fromEntries(s.players.map((p,i)=>[p.id,draw[i]!]))};
}
export function getRpsResult(s:LimitedRpsState):MinigameResult {
  if(s.status!=='FINISHED'||!s.winnerId)throw new Error('限定猜拳尚未结束。');const human=s.players.find(p=>p.isHuman),acts=human?s.history.flatMap(h=>h.actions).filter(a=>a.actorId===human.id):[],cards=human?s.history.map(h=>h.cards[human.id]):[],locks=human?s.lockRounds[human.id]?.length??0:0;
  return {winnerIds:[s.winnerId],loserId:other(s,s.winnerId),pieceRewards:{},playerStatsDelta:{bluffsAttempted:0,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:locks},profileDelta:human?{rpsRounds:s.history.length,rpsRaises:acts.filter(a=>a.kind==='RAISE').length,rpsFolds:acts.filter(a=>a.kind==='FOLD').length,rpsLocks:locks,rpsRock:cards.filter(c=>c==='ROCK').length,rpsScissors:cards.filter(c=>c==='SCISSORS').length,rpsPaper:cards.filter(c=>c==='PAPER').length}:{},summaryLog:[...s.history.map(h=>`猜拳第${h.round}轮：${s.players.map(p=>`${p.name}${RPS_LABELS[h.cards[p.id]!]}`).join(' / ')}，${h.foldedId?'弃牌结算':h.winnerId?'胜者收池':'平局退注'}。`),...(s.tiebreakDraws?[`公开加赛：${s.players.map(p=>`${p.name} ${s.tiebreakDraws![p.id]}`).join(' / ')}。`]:[]),`限定卡片猜拳终场筹码：${s.players.map(p=>`${p.name} ${s.chips[p.id]}`).join(' / ')}。`]};
}
export function validateLimitedRpsRuntime(v:unknown,players?:readonly Player[],matchId?:string):v is LimitedRpsState {
  if(!record(v))return false;const s=v as unknown as LimitedRpsState;const total=s.players.reduce((n,p)=>n+chefInitialResource(p,modifierInitialResource(20,s.modifier)),0);
  if(!validM3Players(s.players,2,players)||typeof s.matchId!=='string'||matchId&&s.matchId!==matchId||!Number.isInteger(s.round)||s.round<1||s.round>9||!['SELECT','BETTING','ROUND_RESULT','TIEBREAK','FINISHED'].includes(s.status)||!['rookie','pro','god'].includes(s.difficulty)||![s.hands,s.sealed,s.locks,s.lockRounds,s.chips,s.contributions,s.profile].every(record)||!Array.isArray(s.history)||s.history.length>9||!Array.isArray(s.actions)||!s.players.some(p=>p.id===s.turn)||!Number.isInteger(s.pot)||s.pot<0||s.pot>total||!Number.isInteger(s.currentBet)||s.currentBet<1||!Number.isInteger(s.raises)||s.raises<0||s.raises>4||!Number.isInteger(s.checks)||s.checks<0||s.checks>2)return false;
  const ids=s.players.map(p=>p.id),legalActions=(a:unknown)=>record(a)&&ids.includes(String(a.actorId))&&['CHECK','CALL','FOLD','RAISE'].includes(String(a.kind))&&Number.isInteger(a.amount)&&Number(a.amount)>=0;
  if(s.status==='BETTING'&&Object.keys(s.sealed).length!==2||s.status==='SELECT'&&Object.keys(s.sealed).length>1||s.history.length!==s.round-(s.status==='SELECT'||s.status==='BETTING'?1:0)||s.status==='FINISHED'&&!s.winnerId||s.status!=='FINISHED'&&s.winnerId!==null||!Object.values(s.profile).every(n=>typeof n==='number'&&Number.isFinite(n)&&n>=0))return false;
  if(!Object.keys(s.sealed).every(id=>ids.includes(id)&&validSuit(s.sealed[id]))||!s.actions.every(legalActions)||!Object.values(s.locks).every(validSuit)||!s.history.every(h=>record(h)&&record(h.cards)&&ids.every(id=>validSuit(h.cards[id]))&&Number.isInteger(h.round)&&h.round>=1&&h.round<=9&&Array.isArray(h.actions)&&h.actions.every(legalActions)))return false;
  return ids.every(id=>Array.isArray(s.hands[id])&&s.hands[id]!.every(validSuit)&&Number.isInteger(s.chips[id])&&s.chips[id]!>=0&&s.chips[id]!<=total&&Number.isInteger(s.contributions[id])&&s.contributions[id]!>=1
    &&RPS_SUITS.every(c=>s.hands[id]!.filter(x=>x===c).length+s.history.filter(h=>h.cards[id]===c).length+(!['ROUND_RESULT','TIEBREAK','FINISHED'].includes(s.status)&&s.sealed[id]===c?1:0)===3)
    &&(s.lockRounds[id]===undefined||Array.isArray(s.lockRounds[id])&&new Set(s.lockRounds[id]).size===s.lockRounds[id]!.length&&s.lockRounds[id]!.every(r=>Number.isInteger(r)&&r>=1&&r<=s.round)))
    &&Object.values(s.chips).reduce((a,b)=>a+b,0)+s.pot===total&&(s.winnerId===null||ids.includes(s.winnerId));
}

registerEngineRuntime('limitedRps', {validate: (state, matchId) => validateLimitedRpsRuntime(state, undefined, matchId)});

export function chooseRpsCard(o:RpsObservation,rng:RandomSource):RpsSuit{return selectLegacyUtility("limitedRps",o,rng,brainRng=>chooseRpsCardLegacyV40(o,brainRng));}

export function chooseRpsBet(o:RpsObservation,rng:RandomSource):RpsAction{return selectLegacyUtility("limitedRps",o,rng,brainRng=>chooseRpsBetLegacyV40(o,brainRng));}
