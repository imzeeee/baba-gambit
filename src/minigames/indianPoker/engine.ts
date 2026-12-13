import {chefInitialResource,chefResourceMap} from '../../season/chefModifiers';
import {registerEngineRuntime} from '../../v2/engineRuntimeRegistry';
import type {DeathMatchInitContext} from '../../v2/pluginTypes';
import type {Player} from '../../types/game';
import type {MinigameResult} from '../../types/minigame';
import {shuffle,type RandomSource} from '../../utils/rng';
import {validM3Players} from '../../m3/validation';
import type {PlayerProfile} from '../../types/meta';
import {modifierInitialResource} from '../../m6/modifiers';
import {mentalPolicy,mentalPersonality,forcedHeavy,type MentalActor} from '../../v3/psychology/decision';
import {type AiCandidate} from '../../ai/kernel';
import {chooseCfrIndian} from '../../ai/cfr/games/indianPoker';
export type PokerAction={kind:'CHECK'|'CALL'|'FOLD'}|{kind:'RAISE';amount:number};
export interface PokerRound {round:number;cards:Record<string,number>;winnerId:string|null;foldedId?:string;penalty:number;pot:number;actions:{actorId:string;kind:PokerAction['kind'];amount:number}[]}
export interface IndianPokerState {
  matchId:string;players:Player[];round:number;status:'PLAYING'|'ROUND_RESULT'|'TIEBREAK'|'FINISHED';turn:string;leaderId:string;
  chips:Record<string,number>;decks:Record<string,number[]>;cards:Record<string,number>;contributions:Record<string,number>;pot:number;currentBet:number;raises:number;checks:number;
  actions:PokerRound['actions'];history:PokerRound[];winnerId:string|null;probeRounds:Record<string,number[]>;hints:Record<string,{kind:'PARITY'|'BAND';value:string}>;
  difficulty:'rookie'|'pro'|'god';modifier?:DeathMatchInitContext['modifier'];profileSnapshot?:Partial<PlayerProfile>;tiebreakDraws?:Record<string,number>;
}
const clone=<T,>(v:T):T=>structuredClone(v);
export function createIndianPoker(ctx:DeathMatchInitContext,rng:RandomSource):IndianPokerState {
  if(ctx.players.length!==2||new Set(ctx.players.map(p=>p.id)).size!==2)throw new Error('印第安扑克需要两名参赛者。');
  const players=clone(ctx.players).sort((a,b)=>Number(b.isHuman)-Number(a.isHuman)),ids=players.map(p=>p.id);
  const decks=Object.fromEntries(ids.map(id=>[id,shuffle([1,2,3,4,5,6,7,8,9,10],rng)]));
  return {matchId:ctx.matchId,players,round:1,status:'PLAYING',turn:ids[0]!,leaderId:ids[0]!,chips:chefResourceMap(players,modifierInitialResource(20,ctx.modifier),2,1),decks,cards:Object.fromEntries(ids.map(id=>[id,decks[id]![0]!])),contributions:Object.fromEntries(ids.map(id=>[id,1])),pot:2,currentBet:1,raises:0,checks:0,actions:[],history:[],winnerId:null,probeRounds:{},hints:{},difficulty:ctx.difficulty??'pro',modifier:ctx.modifier,profileSnapshot:clone(ctx.profileSnapshot??{})};
}
const opponent=(s:IndianPokerState,id:string)=>s.players.find(p=>p.id!==id)!.id;
export function pokerLimits(s:IndianPokerState,id:string) {
  const other=opponent(s,id),toCall=s.currentBet-s.contributions[id]!;
  return {toCall,maxRaise:Math.max(0,Math.min(5,s.chips[id]!-toCall,s.chips[other]!+s.contributions[other]!-s.currentBet))};
}
/** Only the other card, past public cards, wagers and legally purchased hint can cross this boundary. */
export function getIndianPokerObservation(s:IndianPokerState,actorId:string) {
  if(!s.players.some(p=>p.id===actorId))throw new Error('观察者无效。');
  const other=opponent(s,actorId);
  return {actorId,opponentId:other,opponentCard:s.cards[other]!,round:s.round,turn:s.turn,status:s.status,chips:{...s.chips},pot:s.pot,currentBet:s.currentBet,
    contributions:{...s.contributions},raises:s.raises,checks:s.checks,history:s.history.map(h=>({round:h.round,winnerId:h.winnerId,...(h.foldedId?{foldedId:h.foldedId}:{}),penalty:h.penalty,pot:h.pot,actions:clone(h.actions),cards:h.foldedId?(h.foldedId===actorId&&h.penalty>0?{[actorId]:10}:{}):{...h.cards}})),actions:clone(s.actions),hint:s.hints[actorId]?{...s.hints[actorId]}:null,limits:pokerLimits(s,actorId),difficulty:s.difficulty,profile:clone(s.profileSnapshot??{})};
}
export type PokerObservation=ReturnType<typeof getIndianPokerObservation>;
export function choosePokerAction(o:PokerObservation,actor:MentalActor&Partial<Pick<Player,'aiBrain'|'name'>>,rng:RandomSource):PokerAction {
  const policy=mentalPolicy(actor,{gameId:'indianPoker',round:o.round,opponentId:o.opponentId,leading:o.chips[o.actorId]!>o.chips[o.opponentId]!});
  if(forcedHeavy(policy))return o.raises<4&&o.limits.maxRaise>0?{kind:'RAISE',amount:o.limits.maxRaise}:{kind:o.limits.toCall?'CALL':'CHECK'};
  if(policy?.collapse==='FOLLOW')return {kind:o.limits.toCall?'FOLD':'CHECK'};
  const used=new Set(o.history.flatMap(h=>h.cards[o.actorId]===undefined?[]:[h.cards[o.actorId]]));
  const candidates=[1,2,3,4,5,6,7,8,9,10].filter(n=>!used.has(n)&&(!o.hint||(o.hint.kind==='PARITY'?(n%2?'奇数':'偶数')===o.hint.value:o.hint.value===(n<=5?'1–5':'6–10'))));
  const win=candidates.filter(n=>n>o.opponentCard).length/Math.max(1,candidates.length),risk=mentalPersonality(actor,{gameId:'indianPoker',round:o.round,leading:o.chips[o.actorId]!>o.chips[o.opponentId]!}).risk;
  const aggression=o.difficulty==='rookie'?rng()*.35:o.difficulty==='god'?.05:.14;
  const pressure=o.limits.toCall/(o.pot+o.limits.toCall+1);
  if(actor.aiBrain?.enabled){
    const options:AiCandidate<PokerAction>[]=[],foldCost=candidates.includes(10)?3/Math.max(1,candidates.length):0;
    options.push({action:{kind:'FOLD'},baseScore:Math.max(1,45-foldCost*8),tags:['defense','abstain'],label:'弃牌止损'});
    if(o.limits.toCall===0)options.push({action:{kind:'CHECK'},baseScore:55+win*20,tags:['defense','control'],label:'过牌留筹'});
    else if(o.limits.toCall<=o.chips[o.actorId]!)options.push({action:{kind:'CALL'},baseScore:Math.max(1,55+(win*o.pot-(1-win)*o.limits.toCall)*6),tags:['callBluff','control'],label:'跟注核验'});
    if(o.raises<4&&!(win<.5&&policy&&policy.bluffBias<=-.5))for(let amount=1;amount<=o.limits.maxRaise;amount++){const ev=win*(o.pot+amount)-(1-win)*(o.limits.toCall+amount);options.push({action:{kind:'RAISE',amount},baseScore:Math.max(1,55+ev*5+amount*.8),tags:[win<.5?'bluff':'offense'],label:win<.5?'借明牌施压':'价值加注'});}
    const largest=Math.max(1,...options.flatMap(c=>c.action.kind==='RAISE'?[c.action.amount]:[]));
    return chooseCfrIndian(o,{...actor,id:o.actorId,name:actor.name??'对局席'},options.map(c=>({...c,cfrAction:c.action.kind==='RAISE'?(c.action.amount>=largest&&largest>1?'RAISE_HIGH':'RAISE_LOW'):c.action.kind})),rng);
  }
  if(o.limits.toCall>0&&win+aggression+risk*.12<pressure+.10) return {kind:'FOLD'};
  const learnedBluff=o.difficulty==='god'&&(o.profile.pokerHands??0)>=4?Math.min(.25,(o.profile.pokerFolds??0)/o.profile.pokerHands!*.3):0;
  if(o.raises<4&&o.limits.maxRaise>=1&&(win>.62||(!policy||policy.bluffBias>-.5)&&rng()<risk*(o.difficulty==='rookie'?.25:.12)+learnedBluff)) return {kind:'RAISE',amount:Math.min(o.limits.maxRaise,Math.max(1,Math.round(win*4+rng())))};
  return {kind:o.limits.toCall?'CALL':'CHECK'};
}
function settle(s:IndianPokerState,foldedId?:string):IndianPokerState {
  const [a,b]=s.players.map(p=>p.id) as [string,string];
  const winnerId=foldedId?opponent(s,foldedId):s.cards[a]===s.cards[b]?null:s.cards[a]!>s.cards[b]!?a:b;
  const chips={...s.chips};if(winnerId)chips[winnerId]!+=s.pot;else{chips[a]!+=s.contributions[a]!;chips[b]!+=s.contributions[b]!;}
  const penalty=foldedId&&s.cards[foldedId]===10?Math.min(3,chips[foldedId]!):0;
  if(penalty){chips[foldedId!]!-=penalty;chips[winnerId!]!+=penalty;}
  const end=s.round===8||Object.values(chips).some(n=>n===0);
  const champion=end&&chips[a]!==chips[b]?(chips[a]!>chips[b]!?a:b):null;
  return {...s,chips,pot:0,status:end?(champion?'FINISHED':'TIEBREAK'):'ROUND_RESULT',winnerId:champion,
    history:[...s.history,{round:s.round,cards:{...s.cards},winnerId,...(foldedId?{foldedId}:{}),penalty,pot:s.pot,actions:clone(s.actions)}]};
}
export function applyPokerAction(s:IndianPokerState,id:string,action:PokerAction):IndianPokerState {
  if(s.status!=='PLAYING'||s.turn!==id)throw new Error('当前不能行动。');
  const limits=pokerLimits(s,id),other=opponent(s,id);
  if(action.kind==='FOLD')return settle({...s,actions:[...s.actions,{actorId:id,kind:'FOLD',amount:0}]},id);
  if(action.kind==='CHECK') {
    if(limits.toCall)throw new Error('尚有下注需要跟进，不能过牌。');
    const next={...s,turn:other,checks:s.checks+1,actions:[...s.actions,{actorId:id,kind:'CHECK' as const,amount:0}]};return next.checks>=2?settle(next):next;
  }
  if(action.kind==='CALL') {
    if(limits.toCall<=0||limits.toCall>s.chips[id]!)throw new Error('跟注额度无效。');
    return settle({...s,chips:{...s.chips,[id]:s.chips[id]!-limits.toCall},contributions:{...s.contributions,[id]:s.currentBet},pot:s.pot+limits.toCall,actions:[...s.actions,{actorId:id,kind:'CALL',amount:limits.toCall}]});
  }
  if(action.kind!=='RAISE'||!Number.isInteger(action.amount)||action.amount<1||action.amount>limits.maxRaise||s.raises>=4)throw new Error('加注需为合法1–5整数，每轮最多四次。');
  const paid=limits.toCall+action.amount;
  return {...s,chips:{...s.chips,[id]:s.chips[id]!-paid},contributions:{...s.contributions,[id]:s.currentBet+action.amount},pot:s.pot+paid,currentBet:s.currentBet+action.amount,raises:s.raises+1,checks:0,turn:other,actions:[...s.actions,{actorId:id,kind:'RAISE',amount:paid}]};
}
export function advancePokerRound(s:IndianPokerState):IndianPokerState {
  if(s.status!=='ROUND_RESULT')throw new Error('当前不能发下一局。');
  const round=s.round+1,leaderId=s.players[(round-1)%2]!.id;
  return {...s,round,status:'PLAYING',leaderId,turn:leaderId,chips:Object.fromEntries(s.players.map(p=>[p.id,s.chips[p.id]!-1])),
    cards:Object.fromEntries(s.players.map(p=>[p.id,s.decks[p.id]![round-1]!])),contributions:Object.fromEntries(s.players.map(p=>[p.id,1])),pot:2,currentBet:1,raises:0,checks:0,actions:[],hints:{}};
}
export function resolvePokerTiebreak(s:IndianPokerState,rng:RandomSource):IndianPokerState {
  if(s.status!=='TIEBREAK')throw new Error('当前不是加赛。');
  const draw=shuffle([1,2,3,4,5,6,7,8,9,10],rng).slice(0,2);
  return {...s,status:'FINISHED',winnerId:s.players[draw[0]!>draw[1]!?0:1]!.id,tiebreakDraws:Object.fromEntries(s.players.map((p,i)=>[p.id,draw[i]!]))};
}
export function canProbePoker(s:IndianPokerState,id:string):boolean{return s.status==='PLAYING'&&s.turn===id&&!s.modifier?.disablePieceBurn&&!s.probeRounds[id]?.includes(s.round)&&!!s.players.find(p=>p.id===id)?.pieces.length;}
export function probeIndianPoker(s:IndianPokerState,id:string,kind:'PARITY'|'BAND'):IndianPokerState {
  if(!canProbePoker(s,id)||!['PARITY','BAND'].includes(kind))throw new Error('本轮已探测或匹斯不足。');
  const n=s.cards[id]!;
  return {...s,players:s.players.map(p=>p.id===id?{...p,pieces:p.pieces.slice(1)}:p),probeRounds:{...s.probeRounds,[id]:[...(s.probeRounds[id]??[]),s.round]},hints:{...s.hints,[id]:{kind,value:kind==='PARITY'?(n%2?'奇数':'偶数'):n<=5?'1–5':'6–10'}}};
}
export function getIndianPokerResult(s:IndianPokerState):MinigameResult {
  if(s.status!=='FINISHED'||!s.winnerId)throw new Error('尚未分出胜负。');
  const human=s.players.find(p=>p.isHuman),hands=s.history.length,folds=human?s.history.filter(h=>h.foldedId===human.id).length:0;
  const raises=human?s.history.flatMap(h=>h.actions).filter(a=>a.actorId===human.id&&a.kind==='RAISE').length:0;
  const bluffs=human?s.history.filter(h=>h.cards[human.id]!<=4&&h.actions.some(a=>a.actorId===human.id&&a.kind==='RAISE')).length:0;
  return {winnerIds:[s.winnerId],loserId:opponent(s,s.winnerId),pieceRewards:{},playerStatsDelta:{bluffsAttempted:bluffs,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:human?s.probeRounds[human.id]?.length??0:0},
    profileDelta:human?{pokerHands:hands,pokerFolds:folds,pokerRaises:raises,pokerBluffs:bluffs,bluffsAttempted:bluffs,bluffOpportunities:hands}:{},
    summaryLog:[...s.history.map(h=>`扑克第${h.round}局：${h.foldedId?'弃牌':'摊牌'}，${h.winnerId?s.players.find(p=>p.id===h.winnerId)!.name+'收池':'平点退还各自下注'}${h.penalty?`；10号弃牌重罚${h.penalty}`:''}。`),`终场临时筹码 ${s.players.map(p=>`${p.name} ${s.chips[p.id]}`).join(' / ')}。`]};
}
export function validateIndianPokerRuntime(v:unknown,players?:readonly Player[],matchId?:string):v is IndianPokerState {
  if(!v||typeof v!=='object')return false;const s=v as IndianPokerState;const obj=(x:unknown)=>!!x&&typeof x==='object'&&!Array.isArray(x);const total=s.players.reduce((n,p)=>n+chefInitialResource(p,modifierInitialResource(20,s.modifier)),0);
  if(!validM3Players(s.players,2,players)||matchId&&s.matchId!==matchId
    ||!Number.isInteger(s.round)||s.round<1||s.round>8||!['PLAYING','ROUND_RESULT','TIEBREAK','FINISHED'].includes(s.status)||!s.players.some(p=>p.id===s.turn)
    ||![s.chips,s.decks,s.cards,s.contributions,s.probeRounds,s.hints].every(obj)||!['rookie','pro','god'].includes(s.difficulty)||!Array.isArray(s.history)||s.history.length>8||!Array.isArray(s.actions)||!Number.isInteger(s.pot)||s.pot<0||s.pot>total
    ||!Number.isInteger(s.currentBet)||s.currentBet<1||!Number.isInteger(s.raises)||s.raises<0||s.raises>4||!Number.isInteger(s.checks)||s.checks<0||s.checks>2)return false;
  return s.players.every(p=>Array.isArray(p.pieces)&&Number.isInteger(s.chips[p.id])&&s.chips[p.id]!>=0&&Array.isArray(s.decks[p.id])&&s.decks[p.id]!.length===10&&new Set(s.decks[p.id]).size===10&&s.decks[p.id]!.every(n=>Number.isInteger(n)&&n>=1&&n<=10)&&s.cards[p.id]===s.decks[p.id]![s.round-1])
    &&Object.values(s.chips).reduce((a,b)=>a+b,0)+s.pot===total&&Object.values(s.probeRounds).every(a=>Array.isArray(a)&&new Set(a).size===a.length&&a.every(r=>Number.isInteger(r)&&r>=1&&r<=8))
    &&s.history.every(h=>!!h&&obj(h.cards)&&s.players.every(p=>Number.isInteger(h.cards[p.id])&&h.cards[p.id]!>=1&&h.cards[p.id]!<=10)&&Array.isArray(h.actions)&&Number.isInteger(h.penalty)&&h.penalty>=0&&h.penalty<=3)
    &&(s.winnerId===null||s.players.some(p=>p.id===s.winnerId));
}

registerEngineRuntime('indianPoker', {validate: (state, matchId) => validateIndianPokerRuntime(state, undefined, matchId)});
