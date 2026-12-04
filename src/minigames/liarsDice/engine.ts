import {registerEngineRuntime} from '../../v2/engineRuntimeRegistry';
import type {DeathMatchInitContext} from '../../v2/pluginTypes';
import type {Player} from '../../types/game';
import type {MinigameResult} from '../../types/minigame';
import type {RandomSource} from '../../utils/rng';
import {validM3Players,record} from '../../m3/validation';
import {mentalPolicy,mentalPersonality,forcedHeavy} from '../../v3/psychology/decision';
import {chooseUtilityAction,type AiCandidate} from '../../ai/kernel';

export interface DiceBid {quantity:number;face:number;actorId:string}
export interface DiceRound {round:number;dice:Record<string,number[]>;bid:DiceBid;challengerId:string;loserId:string;matches:number;calls:DiceBid[]}
export interface LiarsDiceState {
  matchId:string;players:Player[];round:number;status:'BIDDING'|'ROUND_RESULT'|'FINISHED';turn:string;counts:Record<string,number>;dice:Record<string,number[]>;
  bid:DiceBid|null;calls:DiceBid[];history:DiceRound[];winnerId:string|null;peekRounds:Record<string,number[]>;peeks:Record<string,{index:number;value:number}[]>;
  difficulty:'rookie'|'pro'|'god';profile:NonNullable<DeathMatchInitContext['profileSnapshot']>;
}
const other=(s:LiarsDiceState,id:string)=>s.players.find(p=>p.id!==id)!.id;
const roll=(count:number,rng:RandomSource)=>Array.from({length:count},()=>1+Math.floor(rng()*6));
export function createLiarsDice(ctx:DeathMatchInitContext,rng:RandomSource):LiarsDiceState {
  if(!validM3Players(ctx.players,2))throw new Error('吹牛骰盅需要两名参赛者。');const players=structuredClone(ctx.players).sort((a,b)=>Number(b.isHuman)-Number(a.isHuman)),ids=players.map(p=>p.id);
  return {matchId:ctx.matchId,players,round:1,status:'BIDDING',turn:ids[0]!,counts:Object.fromEntries(ids.map(id=>[id,5])),dice:Object.fromEntries(ids.map(id=>[id,roll(5,rng)])),bid:null,calls:[],history:[],winnerId:null,peekRounds:{},peeks:{},difficulty:ctx.difficulty??'pro',profile:structuredClone(ctx.profileSnapshot??{})};
}
export function legalDiceBid(bid:Pick<DiceBid,'quantity'|'face'>,previous:DiceBid|null,totalDice:number):boolean {
  return Number.isInteger(bid.quantity)&&bid.quantity>=1&&bid.quantity<=totalDice&&Number.isInteger(bid.face)&&bid.face>=1&&bid.face<=6&&(!previous||bid.quantity>previous.quantity||bid.quantity===previous.quantity&&bid.face>previous.face);
}
export function countDiceMatches(dice:Readonly<Record<string,readonly number[]>>,face:number):number {return Object.values(dice).flat().filter(n=>n===face).length;}
/** Exact pure-face binomial tail, with no wildcard and stable last-die boundaries. */
export function binomialTail(n:number,need:number,p=1/6):number {
  if(!Number.isInteger(n)||n<0||!Number.isInteger(need)||!Number.isFinite(p)||p<0||p>1)throw new Error('概率参数无效。');
  if(need<=0)return 1;if(need>n)return 0;if(p===0)return 0;if(p===1)return 1;
  let sum=0,term=Math.pow(1-p,n);for(let k=0;k<=n;k++){if(k>=need)sum+=term;if(k<n)term*=((n-k)/(k+1))*p/(1-p);}return Math.max(0,Math.min(1,sum));
}
/** Opponent hidden dice are absent; purchased one-die peeks are the only current exception. */
export function buildDiceObservation(s:LiarsDiceState,id:string) {
  const actor=s.players.find(p=>p.id===id);if(!actor)throw new Error('观察者无效。');const foe=other(s,id);
  return {actorId:id,opponentId:foe,round:s.round,status:s.status,turn:s.turn,ownDice:[...s.dice[id]!],counts:{...s.counts},bid:s.bid?{...s.bid}:null,calls:structuredClone(s.calls),history:structuredClone(s.history),knownOpponentDice:structuredClone(s.peeks[id]??[]),personality:{...actor.personality},...(actor.psyche?{psyche:structuredClone(actor.psyche)}:{}),...(actor.aiBrain?{aiBrain:structuredClone(actor.aiBrain)}:{}),difficulty:s.difficulty,profile:structuredClone(s.profile)};
}
export type DiceObservation=ReturnType<typeof buildDiceObservation>;
export function diceBidProbability(o:DiceObservation,bid:Pick<DiceBid,'face'|'quantity'>):number {
  const own=o.ownDice.filter(n=>n===bid.face).length,known=o.knownOpponentDice.filter(d=>d.value===bid.face).length;
  return binomialTail(o.counts[o.opponentId]!-o.knownOpponentDice.length,bid.quantity-own-known);
}
export type DiceDecision={kind:'CHALLENGE'}|{kind:'BID';quantity:number;face:number};
export function chooseDiceAction(o:DiceObservation,rng:RandomSource):DiceDecision {
  const actor={id:o.actorId,name:'对局席',personality:o.personality,psyche:o.psyche,aiBrain:o.aiBrain},policy=mentalPolicy(actor,{gameId:'liarsDice',round:o.round,opponentId:o.opponentId});
  const total=Object.values(o.counts).reduce((a,b)=>a+b,0),risk=mentalPersonality(actor,{gameId:'liarsDice',round:o.round}).risk;
  if(forcedHeavy(policy)&&legalDiceBid({quantity:total,face:6},o.bid,total))return {kind:'BID',quantity:total,face:6};
  if(policy?.collapse==='FOLLOW'&&o.bid)return {kind:'CHALLENGE'};
  let probability=o.bid?diceBidProbability(o,o.bid):1;
  if(o.difficulty==='rookie')probability=Math.max(0,Math.min(1,Math.round(probability*4)/4+(rng()-.5)*.22));
  if(o.difficulty==='god'&&o.bid){
    const past=o.history.flatMap(h=>h.calls.filter(c=>c.actorId===o.opponentId).map(c=>Number(countDiceMatches(h.dice,c.face)>=c.quantity)));
    let honesty=(2+past.reduce<number>((a,b)=>a+b,0))/(4+past.length);
    if((o.profile.diceCalls??0)>=5)honesty=(honesty+1-(o.profile.diceBluffs??0)/o.profile.diceCalls!)/2;
    // Posterior odds use observed revealed bids and the uniform hidden-die prior only.
    probability=probability*honesty/Math.max(1e-9,probability*honesty+(1-probability)*(1-honesty));
  }
  if(actor.aiBrain?.enabled){const options:AiCandidate<DiceDecision>[]=[];
    if(o.bid)options.push({action:{kind:'CHALLENGE'},baseScore:Math.max(1,30+(1-probability)*70),tags:['callBluff','defense'],label:'开盅质疑'});
    for(let quantity=1;quantity<=total;quantity++)for(let face=1;face<=6;face++)if(legalDiceBid({quantity,face},o.bid,total)){const p=diceBidProbability(o,{quantity,face});if(policy&&policy.bluffBias<=-.5&&p<.65)continue;options.push({action:{kind:'BID',quantity,face},baseScore:Math.max(1,42+p*40-(quantity-(o.bid?.quantity??0))*2+(p<.4?risk*5:0)),tags:[p<.4?'bluff':'offense',quantity>=(o.bid?.quantity??0)+2?'offense':'control'],label:p<.4?'虚报抬价':'概率叫价'});}
    return chooseUtilityAction({gameId:'liarsDice',actor,difficulty:o.difficulty,round:o.round},options,rng);
  }
  if(o.bid&&probability<(o.difficulty==='rookie'?.27:.43)-risk*.13)return {kind:'CHALLENGE'};
  const candidates:({kind:'BID';quantity:number;face:number}&{utility:number})[]=[];
  for(let q=1;q<=total;q++)for(let face=1;face<=6;face++)if(legalDiceBid({quantity:q,face},o.bid,total)){
    const p=diceBidProbability(o,{quantity:q,face}),noise=(rng()-.5)*(o.difficulty==='rookie'?.7:o.difficulty==='pro'?.14:.045);
    candidates.push({kind:'BID',quantity:q,face,utility:-Math.abs(p-(.72-risk*.22))+noise-.008*(q-(o.bid?.quantity??0))+(policy&&policy.bluffBias<=-.5?(p>=.65?1:-2):0)});
  }
  if(!candidates.length)return {kind:'CHALLENGE'};const pick=candidates.sort((a,b)=>b.utility-a.utility)[0]!;return {kind:'BID',quantity:pick.quantity,face:pick.face};
}
export function submitDiceBid(s:LiarsDiceState,id:string,quantity:number,face:number):LiarsDiceState {
  if(s.status!=='BIDDING'||s.turn!==id||!s.players.some(p=>p.id===id)||!legalDiceBid({quantity,face},s.bid,Object.values(s.counts).reduce((a,b)=>a+b,0)))throw new Error('叫价须严格提高数量，或同数量提高点数，且不能超过现有骰子总数。');
  const bid={actorId:id,quantity,face};return {...s,bid,calls:[...s.calls,bid],turn:other(s,id)};
}
export function challengeDice(s:LiarsDiceState,id:string):LiarsDiceState {
  if(s.status!=='BIDDING'||s.turn!==id||!s.bid||s.bid.actorId===id)throw new Error('当前没有对手叫价可供质疑。');
  const matches=countDiceMatches(s.dice,s.bid.face),loserId=matches>=s.bid.quantity?id:s.bid.actorId,counts={...s.counts,[loserId]:s.counts[loserId]!-1},winnerId=counts[loserId]===0?other(s,loserId):null;
  return {...s,counts,winnerId,status:winnerId?'FINISHED':'ROUND_RESULT',turn:loserId,history:[...s.history,{round:s.round,dice:structuredClone(s.dice),bid:{...s.bid},challengerId:id,loserId,matches,calls:structuredClone(s.calls)}]};
}
export function advanceDiceRound(s:LiarsDiceState,rng:RandomSource):LiarsDiceState {
  if(s.status!=='ROUND_RESULT')throw new Error('当前不能重新摇骰。');return {...s,round:s.round+1,status:'BIDDING',dice:Object.fromEntries(s.players.map(p=>[p.id,roll(s.counts[p.id]!,rng)])),bid:null,calls:[],peeks:{}};
}
export function canPeekDice(s:LiarsDiceState,id:string):boolean {
  return s.status==='BIDDING'&&s.turn===id&&s.players.some(p=>p.id===id)&&!!s.players.find(p=>p.id===id)?.pieces.length&&!s.peekRounds[id]?.includes(s.round)&&(s.peeks[id]?.length??0)<(s.dice[other(s,id)]?.length??0);
}
export function peekDice(s:LiarsDiceState,id:string,rng:RandomSource):LiarsDiceState {
  if(!canPeekDice(s,id))throw new Error('本盅已看过、无未看骰子或匹斯不足；未扣费。');
  const foe=other(s,id),used=new Set((s.peeks[id]??[]).map(d=>d.index)),pool=s.dice[foe]!.map((_,i)=>i).filter(i=>!used.has(i)),index=pool[Math.floor(rng()*pool.length)]!;
  return {...s,players:s.players.map(p=>p.id===id?{...p,pieces:p.pieces.slice(1)}:p),peekRounds:{...s.peekRounds,[id]:[...(s.peekRounds[id]??[]),s.round]},peeks:{...s.peeks,[id]:[...(s.peeks[id]??[]),{index,value:s.dice[foe]![index]!}]}};
}
export function applyDiceDecision(s:LiarsDiceState,id:string,decision:DiceDecision):LiarsDiceState{return decision.kind==='CHALLENGE'?challengeDice(s,id):submitDiceBid(s,id,decision.quantity,decision.face);}
export function getDiceResult(s:LiarsDiceState):MinigameResult {
  if(s.status!=='FINISHED'||!s.winnerId)throw new Error('骰盅对决未结束。');const human=s.players.find(p=>p.isHuman),calls=human?s.history.flatMap(h=>h.calls.filter(c=>c.actorId===human.id)):[],challenges=human?s.history.filter(h=>h.challengerId===human.id):[],bluffs=human?s.history.reduce((sum,h)=>sum+h.calls.filter(c=>c.actorId===human.id&&countDiceMatches(h.dice,c.face)<c.quantity).length,0):0,peeks=human?s.peekRounds[human.id]?.length??0:0;
  return {winnerIds:[s.winnerId],loserId:other(s,s.winnerId),pieceRewards:{},playerStatsDelta:{bluffsAttempted:bluffs,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:peeks},profileDelta:human?{diceCalls:calls.length,diceChallenges:challenges.length,diceChallengeWins:challenges.filter(h=>h.loserId!==human.id).length,diceBluffs:bluffs,dicePeeks:peeks,diceRounds:s.history.length,bluffsAttempted:bluffs,bluffOpportunities:calls.length}:{},summaryLog:[...s.history.map(h=>`骰盅第${h.round}盅：叫${h.bid.quantity}个${h.bid.face}点，实际${h.matches}个；${s.players.find(p=>p.id===h.loserId)!.name}失去1颗骰子。`),`${s.players.find(p=>p.id===s.winnerId)!.name}赢得吹牛骰盅，剩余骰子${s.counts[s.winnerId]}颗。`]};
}
export function validateLiarsDiceRuntime(v:unknown,players?:readonly Player[],matchId?:string):v is LiarsDiceState {
  if(!record(v))return false;const s=v as unknown as LiarsDiceState;
  if(!validM3Players(s.players,2,players)||typeof s.matchId!=='string'||matchId&&s.matchId!==matchId||!Number.isInteger(s.round)||s.round<1||s.round>9||!['BIDDING','ROUND_RESULT','FINISHED'].includes(s.status)||!['rookie','pro','god'].includes(s.difficulty)||![s.counts,s.dice,s.peeks,s.peekRounds,s.profile].every(record)||!Array.isArray(s.calls)||s.calls.length>60||!Array.isArray(s.history)||s.history.length>9||!s.players.some(p=>p.id===s.turn))return false;
  const ids=s.players.map(p=>p.id),die=(n:unknown)=>Number.isInteger(n)&&Number(n)>=1&&Number(n)<=6,bid=(b:unknown)=>record(b)&&ids.includes(String(b.actorId))&&Number.isInteger(b.quantity)&&Number(b.quantity)>=1&&Number(b.quantity)<=10&&die(b.face);
  if(s.history.length!==s.round-(s.status==='BIDDING'?1:0)||s.status==='FINISHED'&&!s.winnerId||s.status!=='FINISHED'&&s.winnerId!==null||!Object.values(s.profile).every(n=>typeof n==='number'&&Number.isFinite(n)&&n>=0))return false;
  const sameBid=(a:DiceBid|null,b:DiceBid|null)=>a===null?b===null:!!b&&a.actorId===b.actorId&&a.quantity===b.quantity&&a.face===b.face;
  const exactIds=(map:Record<string,unknown>)=>Object.keys(map).length===2&&Object.keys(map).every(id=>ids.includes(id));
  if(!exactIds(s.counts)||!exactIds(s.dice)||!ids.every(id=>Number.isInteger(s.counts[id])&&s.counts[id]!>=0&&s.counts[id]!<=5&&Array.isArray(s.dice[id])&&s.dice[id]!.every(die)))return false;
  const callsValid=(calls:DiceBid[],firstId:string,totalDice:number)=>{
    if(!Array.isArray(calls)||calls.length>60)return false;let previous:DiceBid|null=null,expected=firstId;
    for(const call of calls){if(!bid(call)||call.actorId!==expected||!legalDiceBid(call,previous,totalDice))return false;previous=call;expected=ids.find(id=>id!==expected)!;}
    return true;
  };
  const expectedCounts:Record<string,number>=Object.fromEntries(ids.map(id=>[id,5]));let firstId=ids[0]!;
  for(const [index,h]of s.history.entries()){
    if(!record(h)||h.round!==index+1||!record(h.dice)||!exactIds(h.dice)||!ids.every(id=>Array.isArray(h.dice[id])&&h.dice[id]!.every(die)&&h.dice[id]!.length===expectedCounts[id]&&expectedCounts[id]!>0)||!bid(h.bid)||!ids.includes(h.loserId)||!ids.includes(h.challengerId)||h.challengerId===h.bid.actorId||!Number.isInteger(h.matches)||h.matches!==countDiceMatches(h.dice,h.bid.face)||!Array.isArray(h.calls)||h.calls.length===0||!callsValid(h.calls,firstId,Object.values(expectedCounts).reduce((a,b)=>a+b,0))||!sameBid(h.bid,h.calls.at(-1)!))return false;
    if(h.loserId!==(h.matches>=h.bid.quantity?h.challengerId:h.bid.actorId))return false;
    expectedCounts[h.loserId]!--;firstId=h.loserId;
  }
  if(!ids.every(id=>s.counts[id]===expectedCounts[id]))return false;
  const currentFirst=s.round===1?ids[0]!:s.history[s.round-2]!.loserId,currentTotal=ids.reduce((sum,id)=>sum+s.dice[id]!.length,0);
  if(s.bid!==null&&!bid(s.bid)||!callsValid(s.calls,currentFirst,currentTotal)||!sameBid(s.bid,s.calls.at(-1)??null))return false;
  if(s.status==='BIDDING'){
    if(!ids.every(id=>s.counts[id]!>0)||s.turn!==(s.bid?ids.find(id=>id!==s.bid!.actorId):currentFirst))return false;
  }else{
    const last=s.history.at(-1);if(!last||s.turn!==last.loserId||!sameBid(s.bid,last.bid)||s.calls.length!==last.calls.length||!s.calls.every((call,index)=>sameBid(call,last.calls[index]!))||!ids.every(id=>s.dice[id]!.join(',')===last.dice[id]!.join(',')))return false;
    if(s.status==='ROUND_RESULT'&&!ids.every(id=>s.counts[id]!>0))return false;
  }
  return ids.every(id=>Number.isInteger(s.counts[id])&&s.counts[id]!>=0&&s.counts[id]!<=5&&Array.isArray(s.dice[id])&&s.dice[id]!.every(die)&&s.dice[id]!.length===s.counts[id]!+(s.status==='BIDDING'?0:Number(s.history.at(-1)?.loserId===id))
    &&(s.peeks[id]===undefined||Array.isArray(s.peeks[id])&&s.peeks[id]!.length<=1&&s.peeks[id]!.every(d=>record(d)&&Number.isInteger(d.index)&&d.index>=0&&s.dice[other(s,id)]![d.index]===d.value))
    &&(s.peekRounds[id]===undefined||Array.isArray(s.peekRounds[id])&&new Set(s.peekRounds[id]).size===s.peekRounds[id]!.length&&s.peekRounds[id]!.every(r=>Number.isInteger(r)&&r>=1&&r<=s.round)))
    &&Object.values(s.counts).reduce((a,b)=>a+b,0)===10-s.history.length&&(s.winnerId===null||ids.includes(s.winnerId)&&s.counts[other(s,s.winnerId)]===0);
}

registerEngineRuntime('liarsDice', {validate: (state, matchId) => validateLiarsDiceRuntime(state, undefined, matchId)});
