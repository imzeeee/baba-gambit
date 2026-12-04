import {cipherFeedbackHidden,RPS_SUITS,CIPHER_SYMBOLS,flipScores} from '../v40/publicHelpers/cardFacts';
import {SHOGI_LABELS,CAPTIVE_KINDS,shogiDestinations,isSafeShogiTry} from '../v40/publicHelpers/shogiGeometry';
/** Public-view boundary for the seven death matches. No raw state escapes here. */
import type {Player} from '../types/game';
import type {LedgerActor,LedgerEvent,LedgerFrame} from './ledger';
import type {IndianPokerState} from '../minigames/indianPoker/engine';
import type {LimitedRpsState} from '../minigames/limitedRps/engine';
import type {LiarsDiceState} from '../minigames/liarsDice/engine';
import {getPublicView,type BlackAndWhiteState} from '../minigames/blackAndWhite/engine';
import type {DualCipherState} from '../minigames/dualCipher/engine';
import type {TwelveShogiState,ShogiSeat} from '../minigames/twelveShogi/engine';
import type {NineGridFlipState} from '../minigames/nineGridFlip/engine';
import {modifierInitialResource} from '../m6/modifiers';

const actors=(players:readonly Player[]):LedgerActor[]=>players.map(p=>({id:p.id,name:p.name,codename:p.codename}));
const seats=(players:readonly Player[])=>({human:players.find(p=>p.isHuman)!.id,opponent:players.find(p=>!p.isHuman)!.id});
function withPublicPieces(frame:LedgerFrame,players:readonly Player[]):LedgerFrame{
  return {...frame,events:[...frame.events,...players.map<LedgerEvent>(p=>({id:`${frame.round}:${p.id}:pieces`,actorId:p.id,round:frame.round,kind:'pieces',value:p.pieces.length,label:'当前公开匹斯数量'}))]};
}

export function buildPokerDashboard(s:IndianPokerState){
  const ids=seats(s.players),hint=s.hints[ids.human],settled=s.history.find(h=>h.round===s.round);
  return {round:s.round,pot:s.pot,currentBet:s.currentBet,actors:actors(s.players),
    // A folded hand has no public showdown. In particular, the winner's own
    // blind card must not become readable through the dashboard or discard wall.
    cards:[{actorId:ids.human,value:settled&&!settled.foldedId?settled.cards[ids.human]??null:null,own:true,hint:hint?{kind:hint.kind,value:hint.value}:null},
      {actorId:ids.opponent,value:settled?.foldedId?null:s.cards[ids.opponent]??null,own:false,hint:null}],
    chips:s.players.map(p=>({actorId:p.id,value:s.chips[p.id]??0})),
    wall:Array.from({length:10},(_,i)=>({value:i+1,counts:s.players.map(p=>({actorId:p.id,count:s.history.filter(h=>!h.foldedId&&h.cards[p.id]===i+1).length}))}))};
}

export function buildRpsDashboard(s:LimitedRpsState){
  const ids=seats(s.players),last=s.history.find(h=>h.round===s.round);
  return {round:s.round,pot:s.pot,actors:actors(s.players),
    rows:s.players.map(p=>({actorId:p.id,own:p.id===ids.human,chips:s.chips[p.id]??0,
      // A sealed enemy card still belongs to the unknown pool until the public reveal.
      remaining:RPS_SUITS.map(suit=>({suit,count:Math.max(0,3-s.history.filter(h=>h.cards[p.id]===suit).length)})),
      current:p.id===ids.human?(s.sealed[p.id]??null):(last?.cards[p.id]??null),
      history:s.history.map(h=>({round:h.round,suit:h.cards[p.id]!,folded:h.foldedId===p.id}))}))};
}

export function buildDiceDashboard(s:LiarsDiceState){
  const ids=seats(s.players),last=s.status!=='BIDDING'?s.history.find(h=>h.round===s.round):undefined;
  return {round:s.round,revealed:Boolean(last),actors:actors(s.players),bid:s.bid?{quantity:s.bid.quantity,face:s.bid.face,actorId:s.bid.actorId}:null,
    calls:s.calls.map(c=>({quantity:c.quantity,face:c.face,actorId:c.actorId})),
    rows:s.players.map(p=>{const own=p.id===ids.human;
      const dice:(number|null)[]=own?[...(s.dice[p.id]??[])]:last?[...(last.dice[p.id]??[])]:Array.from({length:s.counts[p.id]??0},()=>null);
      if(!own&&!last)for(const peek of s.peeks[ids.human]??[])if(peek.index>=0&&peek.index<dice.length)dice[peek.index]=peek.value;
      return {actorId:p.id,own,count:s.counts[p.id]??0,dice,knownIndices:own?dice.map((_,i)=>i):last?dice.map((_,i)=>i):(s.peeks[ids.human]??[]).map(p=>p.index)};
    })};
}

export function buildBlackWhiteDashboard(s:BlackAndWhiteState){
  const v=getPublicView(s,'human'),remaining={black:4,white:5};
  for(const record of v.history)remaining[record.colors.ai]--;
  const currentAccounted=v.history.some(h=>h.round===v.round);
  if(!currentAccounted&&v.opponentCommittedColor)remaining[v.opponentCommittedColor]--;
  const peek=v.peekInfo?.round===v.round?v.peekInfo:null;
  return {round:v.round,scores:{human:v.scores.human,ai:v.scores.ai},
    ownInventory:Array.from({length:9},(_,value)=>({value,color:value%2?'black':'white',available:v.ownHand.includes(value as 0|1|2|3|4|5|6|7|8)})),
    enemyColors:[{color:'black',count:Math.max(0,remaining.black)},{color:'white',count:Math.max(0,remaining.white)}],
    ownCommitted:v.ownCommitted,enemyCommitted:{color:v.opponentCommittedColor,value:peek?.kind==='committed'?peek.value:null},
    peek:peek?{kind:peek.kind,value:peek.value}:null,
    history:v.history.map(h=>({round:h.round,ownColor:h.colors.human,enemyColor:h.colors.ai,winner:h.winner})),
    tiebreaks:v.tiebreakHistory.map(h=>({attempt:h.attempt,ownColor:h.colors.human,enemyColor:h.colors.ai,winner:h.winner}))};
}

export function buildCipherDashboard(s:DualCipherState){
  const ids=seats(s.players);
  return {round:s.round,rows:s.players.map(p=>({actorId:p.id,name:p.name,
    attempts:(s.attempts[p.id]??[]).map(a=>({round:a.round,symbols:a.guess.map(n=>CIPHER_SYMBOLS[n]??'?'),bulls:cipherFeedbackHidden(s,p.id,a)?0:a.bulls,cows:cipherFeedbackHidden(s,p.id,a)?0:a.cows,hidden:cipherFeedbackHidden(s,p.id,a)}))})),
    legalHints:(s.revealed[ids.human]??[]).map(n=>CIPHER_SYMBOLS[n]??'?'),symbols:[...CIPHER_SYMBOLS]};
}

export function buildShogiDashboard(s:TwelveShogiState){
  const last=s.history.at(-1);
  const tryTargets=([0,1] as const).flatMap(side=>{const from=s.board.findIndex(p=>p?.owner===side&&p.kind==='KING');
    return from<0?[]:shogiDestinations(s.board,from).filter(to=>Math.floor(to/3)===(side===0?0:3)).map(to=>{
      const board=s.board.map(p=>p?{owner:p.owner,kind:p.kind}:null);board[to]=board[from]!;board[from]=null;
      return {side,to,safe:isSafeShogiTry(board,side)};
    });
  });
  return {round:s.round,lastMove:last?{from:last.action.kind==='MOVE'?last.action.from:null,to:last.action.to}:null,tryTargets,
    captives:s.players.map((p,i)=>({actorId:p.id,name:p.name,pieces:CAPTIVE_KINDS.map(kind=>({kind,label:SHOGI_LABELS[kind],count:s.hands[i as ShogiSeat][kind]}))}))};
}

export function buildFlipDashboard(s:NineGridFlipState){
  const ids=seats(s.players),score=flipScores(s.board,s.players.map(p=>p.id)),played=new Set(s.history.map(h=>h.card.id));
  const known=(s.revealed[ids.human]??[]).filter(card=>!played.has(card.id));
  const count=Math.max(0,5-s.history.filter(h=>h.actorId===ids.opponent).length),last=s.history.at(-1);
  return {round:s.round,scores:s.players.map(p=>({actorId:p.id,name:p.name,own:p.isHuman,value:score[p.id]??0})),
    lastPlaced:last?.cell??null,lastFlipped:last?[...last.flippedCells]:[],
    enemySlots:[...known.map(c=>({id:c.id,edges:[c.edges[0],c.edges[1],c.edges[2],c.edges[3]]})),...Array.from({length:Math.max(0,count-known.length)},()=>null)]};
}

type PublicBet={actorId:string;kind:string;amount:number};
function bettingLedger(s:IndianPokerState|LimitedRpsState,gameId:string):LedgerFrame{
  const events:LedgerEvent[]=[],rows=[...s.history.map(h=>({round:h.round,actions:h.actions})),...(!s.history.some(h=>h.round===s.round)?[{round:s.round,actions:s.actions}]:[])];
  for(const h of rows)h.actions.forEach((a:PublicBet,i)=>events.push({id:`${h.round}:${a.actorId}:action:${i}`,actorId:a.actorId,round:h.round,
    kind:a.kind==='FOLD'?'fold':a.kind==='RAISE'?'raise':'bet',value:a.amount,label:a.kind==='FOLD'?'弃牌止损':a.kind==='RAISE'?'公开加注':'公开下注'}));
  // Reconstruct only public chip transfers; no private cards enter the ledger.
  const balances=Object.fromEntries(s.players.map(p=>[p.id,modifierInitialResource(20,s.modifier)]));
  for(const h of s.history){const paid=Object.fromEntries(s.players.map(p=>[p.id,1]));for(const a of h.actions)paid[a.actorId]=(paid[a.actorId]??0)+a.amount;
    for(const p of s.players)balances[p.id]-=paid[p.id]!;
    if(h.winnerId){balances[h.winnerId]+=h.pot;const penalty='penalty'in h?h.penalty:0;if(penalty&&h.foldedId){balances[h.foldedId]-=penalty;balances[h.winnerId]+=penalty;}}
    else for(const p of s.players)balances[p.id]+=paid[p.id]!;
    for(const p of s.players)events.push({id:`${h.round}:${p.id}:chips-settled`,actorId:p.id,round:h.round,kind:'chips',value:balances[p.id],label:'公开结算筹码'});
  }
  for(const p of s.players)events.push({id:`${s.round}:${p.id}:chips`,actorId:p.id,round:s.round,kind:'chips',value:s.chips[p.id],label:'当前公开筹码'});
  return withPublicPieces({gameId,matchId:s.matchId,round:s.round,actors:actors(s.players),events},s.players);
}
export const buildPokerLedgerFrame=(s:IndianPokerState)=>{
 const frame=bettingLedger(s,'indianPoker'),human=s.players.find(p=>p.isHuman);
 if(human)for(const h of s.history){if(h.foldedId||!h.actions.some(a=>a.actorId===human.id&&['RAISE','CALL'].includes(a.kind)))continue;
  frame.events.push({id:`${h.round}:${human.id}:public-showdown`,actorId:human.id,round:h.round,kind:'play',label:'已公开摊牌核验',profileProof:{bluff:h.cards[human.id]!<=3}});
 }return frame;
};
export const buildRpsLedgerFrame=(s:LimitedRpsState)=>bettingLedger(s,'limitedRps');
export function buildDiceLedgerFrame(s:LiarsDiceState):LedgerFrame{
  const rows=[...s.history.map(h=>({round:h.round,calls:h.calls})),...(!s.history.some(h=>h.round===s.round)?[{round:s.round,calls:s.calls}]:[])];
  return withPublicPieces({gameId:'liarsDice',matchId:s.matchId,round:s.round,actors:actors(s.players),events:rows.flatMap(h=>h.calls.map((c,i)=>({id:`${h.round}:${c.actorId}:bid:${i}`,actorId:c.actorId,round:h.round,kind:'bid',value:c.quantity,max:10,label:`公开叫价 ${c.quantity} 个 ${c.face} 点`})))} ,s.players);
}
export function buildBlackWhiteLedgerFrame(s:BlackAndWhiteState,players:readonly Player[],matchId='blackAndWhite'):LedgerFrame{
  const ids=seats(players),seatId={human:ids.human,ai:ids.opponent};
  return withPublicPieces({gameId:'blackAndWhite',matchId,round:s.round,actors:actors(players),events:s.history.flatMap(h=>(['human','ai'] as const).map(seat=>({id:`${h.round}:${seat}:play`,actorId:seatId[seat],round:h.round,kind:'play',label:`公开${h.colors[seat]==='black'?'黑':'白'}牌 · ${h.winner===seat?'得分':h.winner?'未得分':'平局'}`})))} ,players);
}
export function buildCipherLedgerFrame(s:DualCipherState):LedgerFrame{
  return withPublicPieces({gameId:'dualCipher',matchId:s.matchId,round:s.round,actors:actors(s.players),events:s.players.flatMap(p=>(s.attempts[p.id]??[]).map((a,i)=>({id:`${a.round}:${p.id}:guess:${i}`,actorId:p.id,round:a.round,kind:'guess',...(cipherFeedbackHidden(s,p.id,a)?{label:'信号受扰 · 反馈暂封'}:{value:a.bulls,max:4,label:`公开反馈 ${a.bulls} 全对 / ${a.cows} 仅符号对`})})))} ,s.players);
}
export function buildShogiLedgerFrame(s:TwelveShogiState):LedgerFrame{
  return withPublicPieces({gameId:'twelveShogi',matchId:s.matchId,round:s.round,actors:actors(s.players),events:s.history.map((h,i)=>({id:`${h.round}:${h.actorId}:move:${i}`,actorId:h.actorId,round:h.round,kind:h.captured?'capture':'play',value:h.captured?1:0,label:h.line}))},s.players);
}
export function buildFlipLedgerFrame(s:NineGridFlipState):LedgerFrame{
  return withPublicPieces({gameId:'nineGridFlip',matchId:s.matchId,round:s.round,actors:actors(s.players),events:s.history.map((h,i)=>({id:`${h.round}:${h.actorId}:flip:${i}`,actorId:h.actorId,round:h.round,kind:'capture',value:h.flippedCells.length,label:`公开落子 ${h.cell+1} 号格，翻色 ${h.flippedCells.length} 格`}))},s.players);
}
