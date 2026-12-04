import type {AuctionState} from '../minigames/blindAuction/engine';
import {auctionPublicLots} from '../v40/publicHelpers/auctionLots';
import type {MinorityState,VoteSide} from '../minigames/minorityGame/engine';
import type {NewMainState,CommonsChoice} from '../m3/mainEngine';
import type {FormulaRushState} from '../minigames/formulaRush/engine';
import {formulaHand} from '../v40/publicHelpers/cardFacts';
import type {SecretContract} from '../types/social';
import type {ContractBreach} from '../types/mainMatch';
import type {LedgerEvent,LedgerFrame} from './ledger';

/** Deliberate allowlist: dashboard objects must never retain private players, contracts or input maps. */
export interface MainChartActor {id:string;name:string;pieces:number;score:number|null;chips?:number}
export interface OwnMinorityVote {round:number;side:VoteSide}
export function readOwnMinorityVotes(v:unknown):OwnMinorityVote[]{
  return Array.isArray(v)?v.filter((x):x is OwnMinorityVote=>!!x&&typeof x==='object'&&Number.isSafeInteger(x.round)&&x.round>0&&(x.side==='A'||x.side==='B')).map(x=>({round:x.round,side:x.side})):[];
}
const finite=(n:unknown,fallback=0)=>typeof n==='number'&&Number.isFinite(n)?n:fallback;
const frame=(s:{matchId:string;round:number})=>({matchId:s.matchId,round:s.round});
export function buildAuctionDashboard(s:AuctionState){
  return {...frame(s),gameId:'blindAuction' as const,
    actors:s.players.map(p=>({id:p.id,name:p.name,pieces:p.pieces.length,chips:p.tempChips,score:finite(s.scores[p.id])})),
    lots:auctionPublicLots(s).map(l=>({round:l.round,points:l.trueValue,current:s.round===l.round})),
    history:s.history.map(r=>({round:r.round,points:r.gem,winnerId:r.winnerId,price:r.winnerId?finite(r.bids[r.winnerId]):null,highest:Math.max(0,...Object.values(r.bids).map(n=>finite(n))),bids:s.players.map(p=>({id:p.id,amount:finite(r.bids[p.id]),band:r.bids[p.id]<=4?'LOW':r.bids[p.id]<=10?'MID':'HIGH'}))})),
    clue:s.peekInfo?.round===s.round?{round:s.peekInfo.round,targetId:s.peekInfo.targetId,band:s.peekInfo.band}:null};
}
export function buildMinorityDashboard(s:MinorityState,viewerId:string,ownVotes:readonly OwnMinorityVote[]=[]){
  const own=readOwnMinorityVotes(ownVotes);
  return {...frame(s),gameId:'minorityGame' as const,
    actors:s.players.map(p=>({id:p.id,name:p.name,pieces:p.pieces.length,score:finite(s.scores[p.id]),active:s.activeIds.includes(p.id)})),
    declarations:s.players.map(p=>({id:p.id,side:s.declarations[p.id]??null})),
    history:s.history.map(r=>({round:r.round,a:r.counts.A,b:r.counts.B,outcome:r.outcome,
      minority:r.outcome==='MINORITY'?(r.counts.A<r.counts.B?'A':'B'):null,
      votes:s.players.map(p=>({id:p.id,side:p.id===viewerId?own.find(v=>v.round===r.round)?.side??null:null}))}))};
}
export function buildCommonsDashboard(s:NewMainState){
  const fog=Boolean(s.modifier?.hideMidStats&&s.status!=='FINISHED');
  return {...frame(s),gameId:'commonsPlunder' as const,fog,
    actors:s.players.map(p=>({id:p.id,name:p.name,pieces:p.pieces.length,score:fog?null:finite(s.scores[p.id])})),
    history:s.history.map(r=>{const builders=Object.values(r.choices).filter(v=>v==='BUILD').length,raiders=Object.values(r.choices).filter(v=>v==='RAID').length;
      return {round:r.round,pool:fog?null:builders*4+Math.floor(builders*builders/2),builders,raiders,
        yield:fog?null:Object.values(r.gains).reduce((a,b)=>a+finite(b),0),
        choices:s.players.map(p=>({id:p.id,choice:r.choices[p.id] as CommonsChoice,conflict:r.choices[p.id]==='RAID'&&raiders>=2,gain:fog?null:finite(r.gains[p.id])}))};})};
}
export function buildGoldenDashboard(s:NewMainState){
  const fog=Boolean(s.modifier?.hideMidStats&&s.status!=='FINISHED');
  return {...frame(s),gameId:'goldenMean' as const,fog,
    actors:s.players.map(p=>({id:p.id,name:p.name,pieces:p.pieces.length,score:fog?null:finite(s.scores[p.id])})),
    rules:{collision:s.round>=2,exactDouble:s.round>=3},
    history:s.history.map(r=>({round:r.round,target:finite(r.target),
      choices:s.players.map(p=>({id:p.id,value:finite(r.choices[p.id]),collision:r.invalidIds.includes(p.id),exact:r.round>=3&&!r.invalidIds.includes(p.id)&&Math.abs(finite(r.choices[p.id])-finite(r.target))<1e-8,gain:fog?null:finite(r.gains[p.id])}))})),
    clue:s.peek[s.players.find(p=>p.isHuman)?.id??'']?{targetId:s.peek[s.players.find(p=>p.isHuman)!.id]!.targetId,band:s.peek[s.players.find(p=>p.isHuman)!.id]!.band}:null};
}
export function buildFormulaDashboard(s:FormulaRushState,viewerId:string,preview?:number){
  const hand=formulaHand(s,viewerId);
  return {...frame(s),gameId:'formulaRush' as const,target:s.target,preview:typeof preview==='number'&&Number.isFinite(preview)?preview:null,
    distance:typeof preview==='number'&&Number.isFinite(preview)?Math.abs(preview-s.target):null,
    actors:s.players.map(p=>({id:p.id,name:p.name,pieces:p.pieces.length,chips:finite(s.cash[p.id]),score:finite(s.scores[p.id])})),
    hand:hand.map(c=>({id:c.id,kind:c.kind,value:c.value})),pool:s.pool.map(c=>({id:c.id,kind:c.kind,value:c.value,awardedTo:s.pickHistory?.find(p=>p.cardId===c.id)?.playerId??null})),
    history:s.history.map(r=>({round:r.round,target:r.target,results:s.players.map(p=>({id:p.id,text:r.expressions[p.id]!.text,value:r.expressions[p.id]!.value,gain:r.expressions[p.id]!.gain,bid:r.bids[p.id]!.amount}))}))};
}

function ledgerBase(data:{gameId:string;matchId:string;round:number;actors:MainChartActor[]}):LedgerFrame{
  return {gameId:data.gameId,matchId:data.matchId,round:data.round,actors:data.actors.map(a=>({id:a.id,name:a.name})),events:data.actors.flatMap(a=>[
    {id:`${data.round}:${a.id}:pieces`,actorId:a.id,round:data.round,kind:'pieces' as const,value:a.pieces},
    ...(a.chips===undefined?[]:[{id:`${data.round}:${a.id}:chips`,actorId:a.id,round:data.round,kind:'chips' as const,value:a.chips}]),
  ])};
}
/** Only resolved facts about contracts the viewer actually joined are observable here. */
function ownPactEvents(s:{contracts:SecretContract[];breaches:ContractBreach[];keptPacts?:{contractId:string;round:number}[];history:{round:number}[]},viewerId:string):LedgerEvent[]{
  const settled=new Set(s.history.map(h=>h.round)),own=s.contracts.filter(c=>c.members.includes(viewerId));
  return [...s.breaches.filter(b=>settled.has(b.round)&&own.some(c=>c.id===b.contractId)).map(b=>({id:`${b.round}:${b.betrayerId}:pact_broken:${b.contractId}`,actorId:b.betrayerId,round:b.round,kind:'pact_broken' as const,label:'已结算契约违约'})),
    ...(s.keptPacts??[]).filter(k=>settled.has(k.round)).flatMap(k=>(own.find(c=>c.id===k.contractId)?.members??[]).map(actorId=>({id:`${k.round}:${actorId}:pact_kept:${k.contractId}`,actorId,round:k.round,kind:'pact_kept' as const,label:'已核实履约'})))];
}
export function buildAuctionLedgerFrame(s:AuctionState,viewerId:string):LedgerFrame{
  const data=buildAuctionDashboard(s),result=ledgerBase(data);
  result.events.push(...data.history.flatMap(h=>h.bids.map(b=>({id:`${h.round}:${b.id}:bid`,actorId:b.id,round:h.round,kind:'bid' as const,value:b.amount,max:s.initialChips??30}))),...ownPactEvents(s,viewerId));return result;
}
export function buildMinorityLedgerFrame(s:MinorityState,viewerId:string,ownVotes:readonly OwnMinorityVote[]=[]):LedgerFrame{
  const data=buildMinorityDashboard(s,viewerId,ownVotes),result=ledgerBase(data);
  result.events.push(...data.history.flatMap(h=>h.votes.filter(v=>v.side!==null).map(v=>({id:`${h.round}:${v.id}:vote`,actorId:v.id,round:h.round,kind:'vote' as const,label:`自己投 ${v.side}`}))),...ownPactEvents(s,viewerId));return result;
}
export function buildCommonsLedgerFrame(s:NewMainState,viewerId:string):LedgerFrame{
  const data=buildCommonsDashboard(s),result=ledgerBase(data);
  result.events.push(...data.history.flatMap(h=>h.choices.map(c=>({id:`${h.round}:${c.id}:choice`,actorId:c.id,round:h.round,kind:c.choice==='RAID'?'plunder' as const:c.choice==='BUILD'?'cooperate' as const:'play' as const,label:c.choice==='RAID'?'公开掠夺':c.choice==='BUILD'?'公开共筑':'独耕'}))),...ownPactEvents(s,viewerId));return result;
}
export function buildGoldenLedgerFrame(s:NewMainState,viewerId:string):LedgerFrame{
  const data=buildGoldenDashboard(s),result=ledgerBase(data);
  result.events.push(...data.history.flatMap(h=>h.choices.map(c=>({id:`${h.round}:${c.id}:play`,actorId:c.id,round:h.round,kind:'play' as const,value:c.value,max:100,label:'公开数字'}))),...ownPactEvents(s,viewerId));return result;
}
export function buildFormulaLedgerFrame(s:FormulaRushState,viewerId:string):LedgerFrame{
  const data=buildFormulaDashboard(s,viewerId),result=ledgerBase(data);
  result.events.push(...data.history.flatMap(h=>h.results.flatMap(r=>[
    {id:`${h.round}:${r.id}:bid`,actorId:r.id,round:h.round,kind:'bid' as const,value:r.bid,max:30},
    {id:`${h.round}:${r.id}:play`,actorId:r.id,round:h.round,kind:'play' as const,label:`公开算式 ${r.text}`},
  ])),...ownPactEvents(s,viewerId));return result;
}
