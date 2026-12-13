import {chefInitialResource} from '../../season/chefModifiers';
import {selectLegacyUtility} from '../../ai/kernel/legacy';
import {registerEngineRuntime} from '../../v2/engineRuntimeRegistry';
import {formulaHand} from '../../v40/publicHelpers/cardFacts';
export {formulaHand} from '../../v40/publicHelpers/cardFacts';
import {backgroundInitialResource} from '../../v32/backgrounds';
import {resolveIntelDirective,getIntelTarget} from '../../v3/intrigue/intel';
import {changeLoophole,type WithLoopholes} from '../../v3/intrigue/loopholeTypes';
import type {Player} from '../../types/game';
import type {SecretContract} from '../../types/social';
import type {PlayerProfile} from '../../types/meta';
import type {MainMatchInitContext} from '../../v2/pluginTypes';
import {mentalPolicy} from '../../v3/psychology/decision';
import type {MainMatchResult,ContractBreach} from '../../types/mainMatch';
import {createSeededRng,type RandomSource} from '../../utils/rng';
import {validM3Players,record} from '../../m3/validation';
import {validateTacticalTerms} from '../../m2/persistence';
import {evaluateFormula} from './parser';
import {modifierInitialResource} from '../../m6/modifiers';
import {publicLeaderThreat} from '../../v2/difficulty';

export const FORMULA_OPERATORS=['+','-','×','÷'] as const;
export type FormulaOperator=typeof FORMULA_OPERATORS[number];
export type FormulaCard={id:string;kind:'NUMBER';value:number}|{id:string;kind:'OPERATOR';value:FormulaOperator};
/** Kept as a serialization adapter. Draft choices never debit temporary cash. */
export interface FormulaBid {cardId:string|null;amount:number}
export interface FormulaPick {playerId:string;cardId:string|null;priority?:boolean}
export interface FormulaRound {round:number;target:number;bids:Record<string,FormulaBid>;awards:Record<string,string>;expressions:Record<string,{text:string;value:number;distance:number;gain:number}>;picks?:FormulaPick[];ultimates?:Record<string,FormulaCard>}
export interface FormulaRushState extends WithLoopholes {
  gameId:'formulaRush';modifier?:MainMatchInitContext['modifier'];mode:'PUBLIC_DRAFT';rulesVersion:2;matchId:string;day:number;round:number;maxRounds:5;
  status:'DECLARE'|'CHOOSING'|'AWAITING_REVEAL'|'COMPOSING'|'ROUND_RESULT'|'FINISHED';auctionResolved:boolean;
  players:Player[];contracts:SecretContract[];hands:Record<string,FormulaCard[]>;ultimates:Record<string,FormulaCard>;pool:FormulaCard[];target:number;
  draftOrder:string[];draftCursor:number;pickHistory:FormulaPick[];rngSeed:number;
  cash:Record<string,number>;scores:Record<string,number>;bids:Record<string,FormulaBid>;awards:Record<string,string>;expressions:Record<string,string[]>;
  history:FormulaRound[];burnRounds:Record<string,number[]>;breaches:ContractBreach[];keptPacts:{contractId:string;round:number}[];
  difficulty:'rookie'|'pro'|'god';profileSnapshot:Partial<PlayerProfile>;m2Enabled:boolean;migratedFromAuction?:boolean;
}
const clone=<T,>(value:T):T=>structuredClone(value);
const op=(v:unknown):v is FormulaOperator=>FORMULA_OPERATORS.includes(v as FormulaOperator);
export const complementOperator=(value:FormulaOperator):FormulaOperator=>({'+':'-','-':'+','×':'÷','÷':'×'} as const)[value];
const active=(s:FormulaRushState)=>s.contracts.filter(c=>s.m2Enabled&&!c.isBroken&&c.dayCreated===s.day&&c.tactical&&s.round<=c.tactical.roundsCovered&&c.members.every(id=>s.players.some(p=>p.id===id)));

export const availableFormulaPool=(s:FormulaRushState):FormulaCard[]=>s.pool.filter(c=>!s.pickHistory.some(p=>p.cardId===c.id));
export const formulaCurrentPicker=(s:FormulaRushState):string|undefined=>s.status==='CHOOSING'?s.draftOrder[s.draftCursor]:undefined;
function deal(s:FormulaRushState,rng:RandomSource):FormulaRushState {
  const prefix=`${s.matchId}-r${s.round}`,ids=s.players.map(p=>p.id),start=(s.round-1)%ids.length,priority=[...ids.slice(start),...ids.slice(0,start)];
  const hands=Object.fromEntries(ids.map(id=>[id,[{id:`${prefix}-${id}-n0`,kind:'NUMBER',value:1+Math.floor(rng()*9)},{id:`${prefix}-${id}-n1`,kind:'NUMBER',value:1+Math.floor(rng()*9)},{id:`${prefix}-${id}-o0`,kind:'OPERATOR',value:'+'}] as FormulaCard[]]));
  const ultimates=Object.fromEntries(ids.map(id=>[id,rng()<.7?{id:`${prefix}-${id}-ultimate`,kind:'NUMBER',value:1+Math.floor(rng()*9)}:{id:`${prefix}-${id}-ultimate`,kind:'OPERATOR',value:FORMULA_OPERATORS[Math.floor(rng()*4)]!}])) as Record<string,FormulaCard>;
  const pool=Array.from({length:ids.length*3+4},(_,i):FormulaCard=>i<4?{id:`${prefix}-pool-${i}`,kind:'OPERATOR',value:FORMULA_OPERATORS[i]!}:i<ids.length+4?{id:`${prefix}-pool-${i}`,kind:'OPERATOR',value:FORMULA_OPERATORS[Math.floor(rng()*4)]!}:{id:`${prefix}-pool-${i}`,kind:'NUMBER',value:Math.floor(rng()*10)});
  let next:FormulaRushState={...s,target:5+Math.floor(rng()*46),hands,ultimates,pool,bids:{},awards:{},expressions:{},auctionResolved:false,draftOrder:[...priority,...[...priority].reverse(),...priority],draftCursor:0,pickHistory:[]};
  for(const use of s.loopholes?.uses.filter(u=>u.gameId==='formulaRush'&&u.round===s.round-1&&!u.fulfilled)??[]){
    const symbols=availableFormulaPool(next).filter(c=>c.kind==='OPERATOR').sort((a,b)=>Number(b.value==='×'||b.value==='÷')-Number(a.value==='×'||a.value==='÷')||a.id.localeCompare(b.id)).slice(0,2);
    if(!hands[use.humanId])continue;
    hands[use.humanId]!.push(...clone(symbols));next.pickHistory.push(...symbols.map(c=>({playerId:use.humanId,cardId:c.id,priority:true})));
    next=changeLoophole(next,'formulaRush',use.round,{reservedIds:symbols.map(c=>c.id),fulfilled:true,benefit:symbols.length===2});
  }
  return next;
}
export function createFormulaRush(ctx:MainMatchInitContext,rng:RandomSource):FormulaRushState {
  if(!validM3Players(ctx.players,[3,8]))throw new Error('公式竞逐需要3–8名不同参赛者。');
  const players=clone(ctx.players),cash=modifierInitialResource(ctx.initialChips??(ctx.difficulty==='rookie'?35:ctx.difficulty==='god'?27:30),ctx.modifier);
  return deal({gameId:'formulaRush',mode:'PUBLIC_DRAFT',rulesVersion:2,rngSeed:ctx.rngSeed??1,matchId:ctx.matchId,day:ctx.day,round:1,maxRounds:5,status:'DECLARE',auctionResolved:false,players,contracts:clone(ctx.contracts),hands:{},ultimates:{},pool:[],draftOrder:[],draftCursor:0,pickHistory:[],target:0,cash:Object.fromEntries(players.map(p=>[p.id,chefInitialResource(p,backgroundInitialResource(p,cash,ctx.day))])),scores:Object.fromEntries(players.map(p=>[p.id,0])),bids:{},awards:{},expressions:{},history:[],burnRounds:{},breaches:[],keptPacts:[],difficulty:ctx.difficulty??'pro',profileSnapshot:clone(ctx.profileSnapshot??{}),m2Enabled:ctx.m2Enabled??false,...(ctx.modifier?{modifier:clone(ctx.modifier)}:{})},rng);
}
export function formulaExpression(hand:readonly FormulaCard[],cardIds:readonly string[]):{text:string;value:number} {
  if(!Array.isArray(cardIds)||!cardIds.length||cardIds.length>7||new Set(cardIds).size!==cardIds.length)throw new Error('须使用1–7张不同的自有牌。');
  const cards=cardIds.map(id=>hand.find(c=>c.id===id));if(cards.some(c=>!c))throw new Error('不能使用未持有的牌。');
  if(cards.some((c,i)=>c!.kind!==(i%2?'OPERATOR':'NUMBER'))||cards.at(-1)!.kind!=='NUMBER')throw new Error('数字和符号必须交替，以数字结束。');
  const text=cards.map(c=>c!.value).join(' ');return {text,value:evaluateFormula(text)};
}
export function formulaGain(value:number,target:number):number {const distance=Math.abs(value-target);return distance<1e-8?15:Math.max(0,10-Math.ceil(distance-1e-8));}
/** Deterministic bounded search. Equal-valued cards are interchangeable within a branch. */
export function searchFormula(hand:readonly FormulaCard[],target:number,difficulty:'rookie'|'pro'|'god'='pro'):string[] {
  let best:string[]=[],distance=Infinity,visited=0;
  const maxNumbers=difficulty==='rookie'?2:4,budget=difficulty==='rookie'?70:difficulty==='pro'?10000:50000;
  // Incremental precedence evaluation avoids parsing every search prefix. The submitted
  // winner still goes through formulaExpression and the safe recursive-descent parser.
  function visit(path:string[],used:Set<string>,numbers:number,sum:number,term:number,pending:FormulaOperator|undefined):void {
    if(++visited>budget)return;
    if(path.length%2===1){const current=Math.abs(sum+term-target);if(current<distance-1e-8||Math.abs(current-distance)<1e-8&&(path.length<best.length||path.length===best.length&&path.join('|')<best.join('|'))){best=[...path];distance=current;}}
    if(path.length>=7||path.length%2===1&&numbers>=maxNumbers)return;
    const kind=path.length%2?'OPERATOR':'NUMBER',seen=new Set<string>();
    for(const card of hand)if(card.kind===kind&&!used.has(card.id)&&!seen.has(String(card.value))){
      seen.add(String(card.value));let nextSum=sum,nextTerm=term,nextPending=pending;
      if(card.kind==='OPERATOR')nextPending=card.value;
      else if(!path.length)nextTerm=card.value;
      else if(pending==='+'||pending==='-'){nextSum+=term;nextTerm=card.value*(pending==='-'?-1:1);}
      else if(pending==='×')nextTerm*=card.value;
      else if(pending==='÷'){if(card.value===0)continue;nextTerm/=card.value;}
      if(!Number.isFinite(nextSum+nextTerm))continue;
      used.add(card.id);path.push(card.id);visit(path,used,numbers+Number(kind==='NUMBER'),nextSum,nextTerm,nextPending);path.pop();used.delete(card.id);
    }
  }
  visit([],new Set(),0,0,0,undefined);if(!best.length)throw new Error('没有合法数字牌。');return best;
}
/** No other player's ultimate, sealed expression or betrayal intent enters this boundary. */
export function buildFormulaObservation(s:FormulaRushState,actorId:string){
  const actor=s.players.find(p=>p.id===actorId);if(!actor)throw new Error('决策者不存在。');const threat=publicLeaderThreat(s.players,actorId,s.scores);
  return {actor:clone(actor),...(threat?{leaderThreat:threat}:{}),matchId:s.matchId,round:s.round,target:s.target,hand:clone(formulaHand(s,actorId)),publicHands:clone(s.hands),pool:clone(availableFormulaPool(s)),cash:s.cash[actorId]!,scores:{...s.scores},participants:s.players.map(p=>({id:p.id,codename:p.codename})),history:clone(s.history),contracts:clone(active(s).filter(c=>c.members.includes(actorId))).map(c=>({...c,plannedBetrayerIds:c.plannedBetrayerIds.filter(id=>id===actorId)})),difficulty:s.difficulty,profile:clone(s.profileSnapshot)};
}
export type FormulaObservation=ReturnType<typeof buildFormulaObservation>;
/** Safe public projection: only the viewer's dark slot is visible before all formulas seal. */
export function buildFormulaPublicState(s:FormulaRushState,viewerId?:string){
  const revealed=s.status==='ROUND_RESULT'||s.status==='FINISHED';
  return {round:s.round,target:s.target,status:s.status,pool:clone(availableFormulaPool(s)),currentPicker:formulaCurrentPicker(s),picks:clone(s.pickHistory),players:s.players.map(p=>({id:p.id,name:p.name,codename:p.codename,score:s.scores[p.id]!,hand:clone(s.hands[p.id]!),ultimate:revealed||p.id===viewerId?clone(s.ultimates[p.id]!):null,sealed:Boolean(s.expressions[p.id])})),history:clone(s.history)};
}
function reserved(c:SecretContract,id:string):FormulaOperator {const requested=c.tactical?.operator??'+';return c.members[0]===id?requested:complementOperator(requested);}
/** Shared pool denial uses public holdings only. Compatibility name; amount is always zero. */
export function scoreFormulaPicks(o:FormulaObservation,rng:RandomSource):{card:FormulaCard;utility:number}[] {
  const command=resolveIntelDirective(o.actor,'formulaRush',o.matchId)?.command;
  if(command?.kind==='YIELD_SYMBOL')o={...o,pool:o.pool.filter(c=>c.kind!=='OPERATOR'||c.value!==command.symbol)};
  if(!o.pool.length)return [];
  const policy=mentalPolicy(o.actor,{gameId:'formulaRush',round:o.round,alliedWithPlayer:o.contracts.some(c=>c.members.includes('human')),leading:o.scores[o.actor.id]===Math.max(...Object.values(o.scores))});
  if(policy?.collapse==='FOLLOW')return [];
  const gains=new Map<string,number>();
  const gain=(hand:FormulaCard[]):number=>{const key=hand.map(c=>`${c.kind}:${c.value}`).sort().join('|'),cached=gains.get(key);if(cached!==undefined)return cached;const value=formulaGain(formulaExpression(hand,searchFormula(hand,o.target,o.difficulty)).value,o.target);gains.set(key,value);return value;};
  const ownBase=gain(o.hand),target=getIntelTarget(o.actor,'formulaRush',o.matchId);
  const ranked=o.pool.map(card=>{
    let utility=gain([...o.hand,card])-ownBase+(card.kind==='OPERATOR'&&(card.value==='×'||card.value==='÷')?1:.25)+rng()*(o.difficulty==='rookie'?4:.15);
    if(o.difficulty!=='rookie'||o.leaderThreat)for(const p of o.participants.filter(p=>p.id!==o.actor.id&&(o.difficulty!=='rookie'||p.id===o.leaderThreat?.targetId))){
      const publicHand=o.publicHands[p.id]??[],base=gain(publicHand),need=Math.max(0,gain([...publicHand,card])-base);
      utility+=need*(o.difficulty==='god'?.65:o.difficulty==='rookie'?.2:.25)*(p.id===target?1.8:p.id===o.leaderThreat?.targetId?1+o.leaderThreat.weight:1);
    }
    for(const c of o.contracts){const betrays=policy?.noFirstBetrayal?false:c.plannedBetrayerIds.includes(o.actor.id)&&!(c.tactical?.signal==='warn'&&rng()<.3);
      if(c.tactical?.type==='formula_share'&&card.kind==='OPERATOR'&&card.value===complementOperator(reserved(c,o.actor.id)))utility+=betrays?40:-100;
      if(c.tactical?.type==='formula_block'&&card.kind==='OPERATOR'&&card.value===(c.tactical.operator??'×'))utility+=betrays?-40:35;
      if(c.tactical?.signal==='switch')utility+=card.kind==='NUMBER'?.6:0;
    }
    return {card,utility};
  }).sort((a,b)=>b.utility-a.utility||a.card.id.localeCompare(b.card.id));
  return ranked;
}
export function chooseFormulaBidLegacyV40(o:FormulaObservation,rng:RandomSource):FormulaBid {const ranked=scoreFormulaPicks(o,rng);return !ranked.length||ranked[0]!.utility<0?{cardId:null,amount:0}:{cardId:ranked[0]!.card.id,amount:0};}

export const chooseFormulaPick=(o:FormulaObservation,rng:RandomSource):string|null=>chooseFormulaBid(o,rng).cardId;
export function chooseFormulaExpressionLegacyV40(o:FormulaObservation):string[]{const policy=mentalPolicy(o.actor,{gameId:'formulaRush',round:o.round});return searchFormula(o.hand,o.target,policy&&(policy.collapse!=='NONE'||policy.signatureIds.includes('k-logic-leak'))?'rookie':policy?.signatureIds.includes('gu-level')&&policy.reasoningLevel===3?'god':o.difficulty);}
function checkPacts(s:FormulaRushState):Pick<FormulaRushState,'contracts'|'breaches'|'keptPacts'> {
  const contracts=clone(s.contracts),breaches=[...s.breaches],keptPacts=[...s.keptPacts];
  for(const c of contracts.filter(c=>active(s).some(a=>a.id===c.id))){let offender:string|undefined;
    if(c.tactical?.type==='formula_share')offender=c.members.find(id=>s.pickHistory.some(p=>p.playerId===id&&s.pool.some(card=>card.id===p.cardId&&card.kind==='OPERATOR'&&card.value===complementOperator(reserved(c,id)))));
    // A member must take the symbol only while it is actually available on their turn.
    if(c.tactical?.type==='formula_block'){
      const available=new Set(s.pool.map(card=>card.id));
      for(const pick of s.pickHistory){const options=s.pool.filter(card=>available.has(card.id)&&card.kind==='OPERATOR'&&card.value===(c.tactical!.operator??'×'));
        if(c.members.includes(pick.playerId)&&!pick.priority&&options.length&&!options.some(card=>card.id===pick.cardId)){offender=pick.playerId;break;}
        if(pick.cardId)available.delete(pick.cardId);
      }
    }
    if(offender){c.isBroken=true;breaches.push({contractId:c.id,betrayerId:offender,round:s.round});}else if(c.tactical?.type==='formula_share'||c.tactical?.type==='formula_block')keptPacts.push({contractId:c.id,round:s.round});
  }
  return {contracts,breaches,keptPacts};
}
function completeDraft(s:FormulaRushState):FormulaRushState {
  let next:FormulaRushState={...s,...checkPacts(s),auctionResolved:true,status:'COMPOSING'};
  const expressions:Record<string,string[]>={};for(const p of s.players.filter(p=>!p.isHuman))expressions[p.id]=chooseFormulaExpression(buildFormulaObservation(next,p.id));
  next={...next,expressions,status:s.players.some(p=>p.isHuman)?'COMPOSING':'AWAITING_REVEAL'};return next;
}
function takePick(s:FormulaRushState,id:string,cardId:string|null):FormulaRushState {
  if(s.status!=='CHOOSING'||s.draftOrder[s.draftCursor]!==id)throw new Error('还没轮到你选牌。');
  const skip=s.loopholes?.uses.some(u=>u.gameId==='formulaRush'&&u.humanId===id&&u.round===s.round)&&!s.pickHistory.some(p=>p.playerId===id&&!p.priority);
  if(skip)cardId=null;
  const card=availableFormulaPool(s).find(c=>c.id===cardId);if(cardId!==null&&!card)throw new Error('这张牌已经被取走或不在公共池。');
  const next:FormulaRushState={...s,draftCursor:s.draftCursor+1,pickHistory:[...s.pickHistory,{playerId:id,cardId}],hands:card?{...s.hands,[id]:[...s.hands[id]!,clone(card)]}:s.hands,bids:{...s.bids,[id]:{cardId,amount:0}},awards:card?{...s.awards,[id]:card.id}:s.awards};
  return next.draftCursor===next.draftOrder.length?completeDraft(next):next;
}
export function runFormulaDraftAi(s:FormulaRushState,rng:RandomSource):FormulaRushState {
  let next=s;while(next.status==='CHOOSING'){
    const id=next.draftOrder[next.draftCursor]!,player=next.players.find(p=>p.id===id)!;if(player.isHuman)break;
    next=takePick(next,id,chooseFormulaPick(buildFormulaObservation(next,id),rng));
  }
  return next;
}
export function prepareFormulaDraft(s:FormulaRushState,rng:RandomSource):FormulaRushState {if(s.status!=='DECLARE')throw new Error('本轮已经开始。');return runFormulaDraftAi({...s,status:'CHOOSING'},rng);}
export function lockFormulaPick(s:FormulaRushState,id:string,cardId:string|null,rng:RandomSource):FormulaRushState {return runFormulaDraftAi(takePick(s,id,cardId),rng);}
/** Old host adapters can finish a draft in one call; normal UI uses one explicit pick per turn. */
export const prepareFormulaBids=prepareFormulaDraft;
export function lockFormulaBid(s:FormulaRushState,id:string,bid:FormulaBid):FormulaRushState {
  if(!bid||!Number.isInteger(bid.amount)||bid.amount<0||bid.amount>s.cash[id]!)throw new Error('无效选牌。');
  let next=takePick(s,id,bid.cardId),rng=createSeededRng(`${s.rngSeed}:${s.round}:${s.draftCursor}:compat`);
  while(next.status==='CHOOSING'){const actor=next.draftOrder[next.draftCursor]!;next=takePick(next,actor,chooseFormulaPick(buildFormulaObservation(next,actor),rng));}
  return next;
}
export function resolveFormulaAuction(s:FormulaRushState):FormulaRushState {if(s.auctionResolved&&['COMPOSING','AWAITING_REVEAL'].includes(s.status))return s;throw new Error('公共池选牌尚未完成。');}
export function lockFormulaExpression(s:FormulaRushState,id:string,cardIds:string[]):FormulaRushState {
  if(s.status!=='COMPOSING'||!s.players.some(p=>p.id===id)||s.expressions[id])throw new Error('算式已经封存。');formulaExpression(formulaHand(s,id),cardIds);const expressions={...s.expressions,[id]:[...cardIds]};return {...s,expressions,status:s.players.every(p=>expressions[p.id])?'AWAITING_REVEAL':'COMPOSING'};
}
export function resolveFormulaRound(s:FormulaRushState):FormulaRushState {
  if(s.status!=='AWAITING_REVEAL'||!s.auctionResolved||s.players.some(p=>!s.expressions[p.id]))throw new Error('仍有算式未封存。');
  const expressions=Object.fromEntries(s.players.map(p=>{const e=formulaExpression(formulaHand(s,p.id),s.expressions[p.id]!);return [p.id,{...e,distance:Math.abs(e.value-s.target),gain:formulaGain(e.value,s.target)}];}));
  return {...s,status:s.round===5?'FINISHED':'ROUND_RESULT',scores:Object.fromEntries(s.players.map(p=>[p.id,s.scores[p.id]!+expressions[p.id]!.gain])),history:[...s.history,{round:s.round,target:s.target,bids:clone(s.bids),awards:{...s.awards},picks:clone(s.pickHistory),ultimates:clone(s.ultimates),expressions}],players:s.players.map(p=>({...p,emotion:expressions[p.id]!.gain===15?'smirk':'calm'}))};
}
export function advanceFormulaRound(s:FormulaRushState,rng:RandomSource):FormulaRushState {if(s.status!=='ROUND_RESULT')throw new Error('本轮尚未结算。');return deal({...s,round:s.round+1,status:'DECLARE'},rng);}
export function canBurnFormula(s:FormulaRushState,id:string):boolean{return s.status==='COMPOSING'&&!s.modifier?.disablePieceBurn&&!s.expressions[id]&&!s.burnRounds[id]?.includes(s.round)&&!!s.players.find(p=>p.id===id)?.pieces.length;}
export function burnFormulaSymbol(s:FormulaRushState,id:string,cardId:string,mode:'FLIP'|'REROLL',rng:RandomSource):FormulaRushState {
  if(!canBurnFormula(s,id)||!['FLIP','REROLL'].includes(mode)||!formulaHand(s,id).some(c=>c.id===cardId&&c.kind==='OPERATOR'))throw new Error('本轮已使用、匹斯不足或符号无效。');
  const hands=clone(s.hands),ultimates=clone(s.ultimates),card=hands[id]!.find(c=>c.id===cardId)??ultimates[id]!;if(card.kind!=='OPERATOR')throw new Error('仅能改变符号牌。');card.value=mode==='FLIP'?complementOperator(card.value):FORMULA_OPERATORS[Math.floor(rng()*4)]!;
  return {...s,hands,ultimates,players:s.players.map(p=>p.id===id?{...p,pieces:p.pieces.slice(1)}:p),burnRounds:{...s.burnRounds,[id]:[...(s.burnRounds[id]??[]),s.round]}};
}
export function getFormulaRushResult(s:FormulaRushState):MainMatchResult {
  if(s.status!=='FINISHED')throw new Error('公式竞逐尚未结束。');const rankingIds=[...s.players].sort((a,b)=>s.scores[b.id]!-s.scores[a.id]!||a.codename.localeCompare(b.codename)).map(p=>p.id),human=s.players.find(p=>p.isHuman);
  return {gameId:'formulaRush',matchId:s.matchId,rankingIds,winnerIds:[rankingIds[0]!],loserId:rankingIds.at(-1)!,pieceRewards:{},breaches:s.breaches,keptPacts:s.keptPacts,playerStatsDelta:{bluffsAttempted:0,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:human?s.burnRounds[human.id]?.length??0:0},profileDelta:human?{formulaRounds:s.history.length,formulaExactHits:s.history.filter(h=>h.expressions[human.id]!.distance<1e-8).length,formulaBids:s.history.reduce((n,h)=>n+(h.picks?.filter(p=>p.playerId===human.id&&p.cardId).length??0),0),formulaBidSpent:0,formulaPacts:s.contracts.filter(c=>c.dayCreated===s.day&&c.members.includes(human.id)&&c.tactical?.type.startsWith('formula_')).length,formulaBetrayals:s.breaches.filter(b=>b.betrayerId===human.id).length,formulaBurns:s.burnRounds[human.id]?.length??0}:{},summaryLog:[...s.history.map(h=>`公式第${h.round}轮，目标${h.target}：${s.players.map(p=>`${p.name} ${h.expressions[p.id]!.text}=${h.expressions[p.id]!.value.toFixed(2)} / ${h.expressions[p.id]!.gain}分`).join('；')}。`),`公式竞逐排名：${rankingIds.map(id=>`${s.players.find(p=>p.id===id)!.name} ${s.scores[id]}分`).join(' / ')}。`]};
}
export function validateLegacyFormulaRuntime(value:unknown,players?:readonly Player[],matchId?:string):value is FormulaRushState {
  if(!record(value)||value.mode!==undefined||value.rulesVersion!==undefined)return false;const s=value as unknown as FormulaRushState;
  if(s.gameId!=='formulaRush'||!validM3Players(s.players,[3,8],players)||typeof s.matchId!=='string'||matchId&&s.matchId!==matchId||!Number.isInteger(s.day)||s.day<1||!Number.isInteger(s.round)||s.round<1||s.round>5||s.maxRounds!==5||!['DECLARE','CHOOSING','AWAITING_REVEAL','COMPOSING','ROUND_RESULT','FINISHED'].includes(s.status)||typeof s.auctionResolved!=='boolean'||!['rookie','pro','god'].includes(s.difficulty)||typeof s.m2Enabled!=='boolean'||!Number.isInteger(s.target)||s.target<5||s.target>50)return false;
  if(![s.hands,s.cash,s.scores,s.bids,s.awards,s.expressions,s.burnRounds,s.profileSnapshot].every(record)||![s.pool,s.contracts,s.history,s.breaches,s.keptPacts].every(Array.isArray)||s.history.length>5)return false;
  const ids=s.players.map(p=>p.id),integer=(n:unknown)=>Number.isInteger(n)&&Number(n)>=0;
  const validCard=(c:unknown):c is FormulaCard=>record(c)&&typeof c.id==='string'&&(c.kind==='NUMBER'?integer(c.value)&&Number(c.value)<=9:c.kind==='OPERATOR'&&op(c.value));
  if(!s.pool.every(validCard)||s.pool.length!==s.players.length+2||new Set(s.pool.map(c=>c.id)).size!==s.pool.length)return false;
  if(!ids.every(id=>Array.isArray(s.hands[id])&&s.hands[id]!.length>=6&&s.hands[id]!.length<=(s.loopholes?.uses.some(u=>u.gameId==='formulaRush'&&u.humanId===id&&u.round===s.round-1&&u.fulfilled)?8:7)&&s.hands[id]!.every(validCard)&&new Set(s.hands[id]!.map(c=>c.id)).size===s.hands[id]!.length&&integer(s.cash[id])&&integer(s.scores[id])&&(!s.burnRounds[id]||Array.isArray(s.burnRounds[id])&&new Set(s.burnRounds[id]).size===s.burnRounds[id]!.length&&s.burnRounds[id]!.every(r=>integer(r)&&r>=1&&r<=s.round))))return false;
  if(!Object.entries(s.bids).every(([id,b])=>ids.includes(id)&&record(b)&&integer(b.amount)&&(b.amount===0?b.cardId===null:s.pool.some(c=>c.id===b.cardId))))return false;
  if(!Object.entries(s.expressions).every(([id,expression])=>{if(!ids.includes(id)||!Array.isArray(expression))return false;try{formulaExpression(s.hands[id]!,expression);return true;}catch{return false;}}))return false;
  const owned=s.players.flatMap(p=>s.hands[p.id]!.map(card=>card.id));if(new Set(owned).size!==owned.length)return false;
  if(!Object.entries(s.awards).every(([id,cardId])=>ids.includes(id)&&typeof cardId==='string'&&s.pool.some(c=>c.id===cardId)&&s.hands[id]!.some(c=>c.id===cardId)&&s.bids[id]?.cardId===cardId&&s.bids[id]!.amount>0))return false;
  if(new Set(Object.values(s.awards)).size!==Object.keys(s.awards).length)return false;
  const settled=s.status==='ROUND_RESULT'||s.status==='FINISHED';
  if(s.history.length!==(settled?s.round:s.round-1)||settled&&!s.auctionResolved||s.status==='FINISHED'&&s.round!==5||s.status==='ROUND_RESULT'&&s.round===5)return false;
  if(s.auctionResolved?!ids.every(id=>s.bids[id]):Object.keys(s.awards).length>0||Object.keys(s.expressions).length>0||['COMPOSING','ROUND_RESULT','FINISHED'].includes(s.status))return false;
  if(s.status==='AWAITING_REVEAL'&&!ids.every(id=>s.auctionResolved?s.expressions[id]:s.bids[id]))return false;
  return s.contracts.every(c=>record(c)&&typeof c.id==='string'&&Array.isArray(c.members)&&c.members.length===2&&new Set(c.members).size===2&&c.members.every(id=>typeof id==='string'&&id.length>0)&&integer(c.dayCreated)&&c.dayCreated>=1&&typeof c.isBroken==='boolean'&&Array.isArray(c.plannedBetrayerIds)&&c.plannedBetrayerIds.every(id=>c.members.includes(id))&&validateTacticalTerms(c.tactical))
    &&s.breaches.every(b=>record(b)&&s.contracts.some(c=>c.id===b.contractId&&c.members.includes(String(b.betrayerId)))&&integer(b.round)&&b.round>=1&&b.round<=s.round)
    &&s.keptPacts.every(k=>record(k)&&s.contracts.some(c=>c.id===k.contractId)&&integer(k.round)&&k.round>=1&&k.round<=s.round)
    &&s.history.every(h=>record(h)&&integer(h.round)&&h.round>=1&&h.round<=5&&integer(h.target)&&record(h.bids)&&record(h.awards)&&record(h.expressions)&&ids.every(id=>{const e=h.expressions[id];return record(e)&&typeof e.text==='string'&&typeof e.value==='number'&&Number.isFinite(e.value)&&typeof e.distance==='number'&&e.distance>=0&&integer(e.gain)&&e.gain<=15;}));
}

/** Rebuild only the current legacy round. Resources, prior results and host RNG cursor survive. */
export function upgradeFormulaRuntime(value:unknown):unknown {
  if(!record(value)||value.gameId!=='formulaRush'||value.mode==='PUBLIC_DRAFT'||!validateLegacyFormulaRuntime(value))return value;
  const old=value as unknown as FormulaRushState;if(!validM3Players(old.players,[3,8])||typeof old.matchId!=='string'||!Number.isInteger(old.round)||old.round<1||old.round>5||!record(old.cash)||!record(old.scores)||!Array.isArray(old.history)||!Array.isArray(old.contracts))return value;
  const seed=typeof old.rngSeed==='number'?old.rngSeed:1,settled=['ROUND_RESULT','FINISHED'].includes(old.status);
  const base={...clone(old),mode:'PUBLIC_DRAFT' as const,rulesVersion:2 as const,rngSeed:seed,migratedFromAuction:true,status:'DECLARE' as const,burnRounds:old.burnRounds??{},breaches:old.breaches??[],keptPacts:old.keptPacts??[],profileSnapshot:old.profileSnapshot??{},difficulty:old.difficulty??'pro',m2Enabled:old.m2Enabled??false};
  let next=deal(base,createSeededRng(`${seed}:${old.matchId}:${old.round}:public-draft-upgrade`));
  if(settled){next={...next,status:old.status,auctionResolved:true,draftCursor:next.draftOrder.length,pickHistory:next.draftOrder.map(playerId=>({playerId,cardId:null})),bids:Object.fromEntries(next.players.map(p=>[p.id,{cardId:null,amount:0}])),expressions:Object.fromEntries(next.players.map(p=>[p.id,[next.hands[p.id]![0]!.id]]))};}
  return next;
}
export function validateFormulaRushRuntime(value:unknown,players?:readonly Player[],matchId?:string):value is FormulaRushState {
  if(!record(value))return false;const s=value as unknown as FormulaRushState;
  if(s.mode!=='PUBLIC_DRAFT'||s.rulesVersion!==2||s.gameId!=='formulaRush'||!validM3Players(s.players,[3,8],players)||typeof s.matchId!=='string'||matchId&&s.matchId!==matchId||!Number.isInteger(s.day)||s.day<1||!Number.isInteger(s.round)||s.round<1||s.round>5||s.maxRounds!==5||!['DECLARE','CHOOSING','AWAITING_REVEAL','COMPOSING','ROUND_RESULT','FINISHED'].includes(s.status)||typeof s.auctionResolved!=='boolean'||!['rookie','pro','god'].includes(s.difficulty)||typeof s.m2Enabled!=='boolean'||!Number.isInteger(s.target)||s.target<5||s.target>50||!Number.isFinite(s.rngSeed))return false;
  if(![s.hands,s.ultimates,s.cash,s.scores,s.bids,s.awards,s.expressions,s.burnRounds,s.profileSnapshot].every(record)||![s.pool,s.contracts,s.history,s.breaches,s.keptPacts,s.draftOrder,s.pickHistory].every(Array.isArray)||s.history.length>5)return false;
  const ids=s.players.map(p=>p.id),integer=(n:unknown)=>Number.isInteger(n)&&Number(n)>=0;
  const validCard=(c:unknown):c is FormulaCard=>record(c)&&typeof c.id==='string'&&c.id.length>0&&(c.kind==='NUMBER'?integer(c.value)&&Number(c.value)<=9:c.kind==='OPERATOR'&&op(c.value));
  if(!s.pool.every(validCard)||s.pool.length!==ids.length*3+4||new Set(s.pool.map(c=>c.id)).size!==s.pool.length||s.draftOrder.length!==ids.length*3||s.draftOrder.some(id=>!ids.includes(id))||!ids.every(id=>s.draftOrder.filter(p=>p===id).length===3)||!integer(s.draftCursor)||s.draftCursor>s.draftOrder.length)return false;
  if(!ids.every(id=>Array.isArray(s.hands[id])&&s.hands[id]!.length>=3&&s.hands[id]!.length<=8&&s.hands[id]!.every(validCard)&&validCard(s.ultimates[id])&&integer(s.cash[id])&&integer(s.scores[id])&&(!s.burnRounds[id]||Array.isArray(s.burnRounds[id])&&new Set(s.burnRounds[id]).size===s.burnRounds[id]!.length&&s.burnRounds[id]!.every(r=>integer(r)&&r>=1&&r<=s.round))))return false;
  const owned=ids.flatMap(id=>formulaHand(s,id).map(c=>c.id));if(new Set(owned).size!==owned.length)return false;
  if(!s.pickHistory.every(p=>record(p)&&ids.includes(p.playerId)&&(p.cardId===null||typeof p.cardId==='string'&&s.pool.some(c=>c.id===p.cardId)&&s.hands[p.playerId]!.some(c=>c.id===p.cardId))&&(!p.priority||p.priority===true)))return false;
  const picks=s.pickHistory.filter(p=>!p.priority);if(picks.length!==s.draftCursor||picks.some((p,i)=>s.draftOrder[i]!==p.playerId))return false;
  const taken=s.pickHistory.filter(p=>p.cardId).map(p=>p.cardId);if(new Set(taken).size!==taken.length)return false;
  const poolIds=new Set(s.pool.map(c=>c.id));
  if(ids.some(id=>s.hands[id]!.filter(c=>!poolIds.has(c.id)).length!==3||s.hands[id]!.some(c=>poolIds.has(c.id)&&!s.pickHistory.some(p=>p.playerId===id&&p.cardId===c.id))||poolIds.has(s.ultimates[id]!.id)))return false;
  if(s.pickHistory.some(p=>p.priority&&!s.loopholes?.uses.some(u=>u.gameId==='formulaRush'&&u.humanId===p.playerId&&u.round===s.round-1&&u.fulfilled&&u.reservedIds?.includes(p.cardId??''))))return false;
  if(!Object.entries(s.bids).every(([id,b])=>ids.includes(id)&&record(b)&&b.amount===0&&(b.cardId===null||s.pool.some(c=>c.id===b.cardId))))return false;
  if(!Object.entries(s.awards).every(([id,cardId])=>ids.includes(id)&&typeof cardId==='string'&&s.pool.some(c=>c.id===cardId)&&s.hands[id]!.some(c=>c.id===cardId)))return false;
  if(!Object.entries(s.expressions).every(([id,e])=>{if(!ids.includes(id)||!Array.isArray(e))return false;try{formulaExpression(formulaHand(s,id),e);return true;}catch{return false;}}))return false;
  const settled=s.status==='ROUND_RESULT'||s.status==='FINISHED';
  if(s.history.length!==(settled?s.round:s.round-1)||settled&&!s.auctionResolved||s.status==='FINISHED'&&s.round!==5||s.status==='ROUND_RESULT'&&s.round===5)return false;
  if(s.auctionResolved?s.draftCursor!==s.draftOrder.length:!!Object.keys(s.expressions).length||['COMPOSING','ROUND_RESULT','FINISHED','AWAITING_REVEAL'].includes(s.status))return false;
  if(s.status==='DECLARE'&&s.draftCursor!==0||s.status==='CHOOSING'&&s.draftCursor>=s.draftOrder.length||s.status==='AWAITING_REVEAL'&&!ids.every(id=>s.expressions[id]))return false;
  return s.contracts.every(c=>record(c)&&typeof c.id==='string'&&Array.isArray(c.members)&&c.members.length===2&&new Set(c.members).size===2&&c.members.every(id=>typeof id==='string'&&id.length>0)&&integer(c.dayCreated)&&c.dayCreated>=1&&typeof c.isBroken==='boolean'&&Array.isArray(c.plannedBetrayerIds)&&c.plannedBetrayerIds.every(id=>c.members.includes(id))&&validateTacticalTerms(c.tactical))
    &&s.breaches.every(b=>record(b)&&s.contracts.some(c=>c.id===b.contractId&&c.members.includes(String(b.betrayerId)))&&integer(b.round)&&b.round>=1&&b.round<=s.round)
    &&s.keptPacts.every(k=>record(k)&&s.contracts.some(c=>c.id===k.contractId)&&integer(k.round)&&k.round>=1&&k.round<=s.round)
    &&s.history.every(h=>record(h)&&integer(h.round)&&h.round>=1&&h.round<=5&&integer(h.target)&&record(h.bids)&&record(h.awards)&&record(h.expressions)&&ids.every(id=>{const e=h.expressions[id];return record(e)&&typeof e.text==='string'&&typeof e.value==='number'&&Number.isFinite(e.value)&&typeof e.distance==='number'&&Number.isFinite(e.distance)&&e.distance>=0&&integer(e.gain)&&e.gain<=15;}));
}

registerEngineRuntime('formulaRush', {
  validate: (state, matchId) => validateFormulaRushRuntime(state, undefined, matchId) || validateLegacyFormulaRuntime(state, undefined, matchId),
  validateCurrent: (state, matchId) => validateFormulaRushRuntime(state, undefined, matchId),
  validateLegacy: (state, matchId, players) => validateLegacyFormulaRuntime(state, players, matchId),
  upgrade: upgradeFormulaRuntime,
});

export function chooseFormulaBid(o:FormulaObservation,rng:RandomSource):FormulaBid{return selectLegacyUtility("formulaRush",o,rng,brainRng=>chooseFormulaBidLegacyV40(o,brainRng));}

export function chooseFormulaExpression(o:FormulaObservation):string[]{return selectLegacyUtility("formulaRush",o,undefined,()=>chooseFormulaExpressionLegacyV40(o));}
