import {selectLegacyUtility} from '../../ai/kernel/legacy';
import {registerEngineRuntime} from '../../v2/engineRuntimeRegistry';
import {flipScores} from '../../v40/publicHelpers/cardFacts';
export {flipScores} from '../../v40/publicHelpers/cardFacts';
import type {Player} from '../../types/game';
import type {MinigameResult} from '../../types/minigame';
import type {DeathMatchInitContext} from '../../v2/pluginTypes';
import {mentalPolicy} from '../../v3/psychology/decision';
import type {DifficultyLevel} from '../../v2/types';
import type {RandomSource} from '../../utils/rng';
import {shuffle} from '../../utils/rng';
import {record,validM3Players} from '../../m3/validation';

export type FlipEdges=[number,number,number,number]; // up, right, down, left
export interface FlipCard {id:string;edges:FlipEdges}
export interface FlipCell {card:FlipCard;ownerId:string;placedById:string}
export interface FlipMove {cardId:string;cell:number}
export interface FlipHistory {round:number;actorId:string;card:FlipCard;cell:number;flippedCells:number[]}
export interface NineGridFlipState {
  matchId:string;players:Player[];status:'PLAYING'|'FINISHED';round:number;turn:string;
  hands:Record<string,FlipCard[]>;board:(FlipCell|null)[];history:FlipHistory[];
  revealed:Record<string,FlipCard[]>;peekRounds:Record<string,number[]>;
  winnerId:string|null;difficulty:DifficultyLevel;
}
export const FLIP_HAND_BUDGET=100;
const copy=<T,>(value:T):T=>structuredClone(value);
export const flipCardTotal=(card:FlipCard)=>card.edges.reduce((a,b)=>a+b,0);
const other=(s:Pick<NineGridFlipState,'players'>,id:string)=>s.players.find(p=>p.id!==id)!.id;
const validCard=(value:unknown):value is FlipCard=>record(value)&&typeof value.id==='string'&&value.id.length>0&&Array.isArray(value.edges)&&value.edges.length===4&&value.edges.every(n=>Number.isInteger(n)&&n>=1&&n<=9);
/** Both independent hands have exactly 100 points, without making the other hand a permutation of your own. */
function dealHand(id:string,rng:RandomSource):FlipCard[] {
  const edges=Array<number>(20).fill(1);
  for(let remaining=FLIP_HAND_BUDGET-20;remaining>0;remaining--){const available=edges.map((n,i)=>({n,i})).filter(item=>item.n<9);const chosen=available[Math.min(available.length-1,Math.floor(rng()*available.length))]!;edges[chosen.i]!++;}
  return shuffle(Array.from({length:5},(_,i)=>({id:`${id}-flip-${i}`,edges:edges.slice(i*4,i*4+4) as FlipEdges})),rng);
}
export function createNineGridFlip(ctx:DeathMatchInitContext,rng:RandomSource):NineGridFlipState {
  if(!validM3Players(ctx.players,2))throw new Error('九宫翻色棋需要两名不同参赛者。');
  const players=copy(ctx.players).sort((a,b)=>Number(b.isHuman)-Number(a.isHuman));
  return {matchId:ctx.matchId,players,status:'PLAYING',round:1,turn:players[0]!.id,hands:Object.fromEntries(players.map(p=>[p.id,dealHand(p.id,rng)])),board:Array(9).fill(null),history:[],revealed:{},peekRounds:{},winnerId:null,difficulty:ctx.difficulty??'pro'};
}

export function neighbouringFlipCells(cell:number):{cell:number;edge:number;opposite:number}[] {
  if(!Number.isInteger(cell)||cell<0||cell>8)return [];
  const row=Math.floor(cell/3),column=cell%3,result:{cell:number;edge:number;opposite:number}[]=[];
  if(row>0)result.push({cell:cell-3,edge:0,opposite:2});
  if(column<2)result.push({cell:cell+1,edge:1,opposite:3});
  if(row<2)result.push({cell:cell+3,edge:2,opposite:0});
  if(column>0)result.push({cell:cell-1,edge:3,opposite:1});
  return result;
}
/** Strict inequalities and only the new card's four neighbours: captures never chain. */
export function previewFlipPlacement(board:readonly (FlipCell|null)[],actorId:string,card:FlipCard,cell:number):{board:(FlipCell|null)[];flippedCells:number[]} {
  if(!Number.isInteger(cell)||cell<0||cell>8||board.length!==9||board[cell]||!validCard(card))throw new Error('只能把合法手牌放入空格。');
  const next=copy([...board]),flippedCells:number[]=[];next[cell]={card:copy(card),ownerId:actorId,placedById:actorId};
  for(const n of neighbouringFlipCells(cell)){const adjacent=next[n.cell];if(adjacent&&adjacent.ownerId!==actorId&&card.edges[n.edge]!>adjacent.card.edges[n.opposite]!){next[n.cell]={...adjacent,ownerId:actorId};flippedCells.push(n.cell);}}
  return {board:next,flippedCells};
}
export function placeFlipCard(s:NineGridFlipState,actorId:string,cardId:string,cell:number):NineGridFlipState {
  if(s.status!=='PLAYING'||s.turn!==actorId)throw new Error('当前不是你的落子回合。');
  const card=s.hands[actorId]?.find(c=>c.id===cardId);if(!card)throw new Error('这张牌不在你的剩余手牌中。');
  const placement=previewFlipPlacement(s.board,actorId,card,cell),history=[...s.history,{round:s.round,actorId,card:copy(card),cell,flippedCells:placement.flippedCells}];
  const finished=history.length===9,foe=other(s,actorId),scores=flipScores(placement.board,s.players.map(p=>p.id));
  const winnerId=finished?(scores[actorId]!>scores[foe]!?actorId:foe):null;
  return {...s,board:placement.board,hands:{...s.hands,[actorId]:s.hands[actorId]!.filter(c=>c.id!==cardId)},history,round:Math.min(9,history.length+1),turn:finished?actorId:foe,status:finished?'FINISHED':'PLAYING',winnerId,
    players:s.players.map(p=>({...p,emotion:finished?(p.id===winnerId?'smirk':'tilt'):placement.flippedCells.length>0?(p.id===actorId?'smirk':'sweat'):p.emotion}))};
}
/** No opponent card IDs or hidden edge arrays are present unless purchased by this observer. */
export function buildFlipObservation(s:NineGridFlipState,actorId:string) {
  const actor=s.players.find(p=>p.id===actorId);if(!actor)throw new Error('观察者不在场。');
  const opponentId=other(s,actorId),played=s.history.filter(h=>h.actorId===opponentId);
  return {actorId,opponentId,round:s.round,turn:s.turn,status:s.status,ownHand:copy(s.hands[actorId]!),board:copy(s.board),history:copy(s.history),
    opponentRemaining:5-played.length,opponentBudgetRemaining:FLIP_HAND_BUDGET-played.reduce((sum,h)=>sum+flipCardTotal(h.card),0),
    knownOpponentCards:copy((s.revealed[actorId]??[]).filter(card=>!played.some(h=>h.card.id===card.id))),aiBrain:actor.aiBrain,personality:{...actor.personality},...(actor.psyche?{mentalActor:{id:actor.id,aiBrain:actor.aiBrain,personality:{...actor.personality},psyche:copy(actor.psyche)}}:{}),difficulty:s.difficulty};
}
export type FlipObservation=ReturnType<typeof buildFlipObservation>;
function evaluateBoard(board:readonly (FlipCell|null)[],id:string,foe:string):number {
  let score=0;
  for(let cell=0;cell<9;cell++){const placed=board[cell];if(!placed)continue;const sign=placed.ownerId===id?1:placed.ownerId===foe?-1:0;score+=sign*100;
    // Exposed weak edges are vulnerable; corners protect two directions automatically.
    for(const n of neighbouringFlipCells(cell))if(!board[n.cell])score+=sign*(placed.card.edges[n.edge]!-5)*2;
    if([0,2,6,8].includes(cell))score+=sign*7;
  }
  return score;
}
/** Hypothetical hidden cards are derived exclusively from public remaining budget, never actual opponent state. */
function opponentPriors(o:FlipObservation):FlipCard[] {
  const unknownCount=o.opponentRemaining-o.knownOpponentCards.length;
  const unknownBudget=o.opponentBudgetRemaining-o.knownOpponentCards.reduce((sum,c)=>sum+flipCardTotal(c),0);
  const mean=Math.max(1,Math.min(9,Math.round(unknownBudget/Math.max(1,unknownCount*4))));
  const prior=unknownCount>0?Array.from({length:2},(_,i)=>({id:`prior-${i}`,edges:Array.from({length:4},(_,d)=>Math.max(1,Math.min(9,mean+((d+i)%2?1:-1)))) as FlipEdges})):[];
  return [...copy(o.knownOpponentCards),...prior];
}
export function chooseFlipMoveLegacyV40(o:FlipObservation,rng:RandomSource):FlipMove {
  if(o.status!=='PLAYING'||o.turn!==o.actorId||!o.ownHand.length)throw new Error('当前没有合法落子。');
  const policy=o.mentalActor?mentalPolicy(o.mentalActor,{gameId:'nineGridFlip',round:o.round,opponentId:o.opponentId}):null;
  if(policy&&(policy.collapse!=='NONE'||policy.signatureIds.includes('gu-level')))o={...o,difficulty:policy.collapse!=='NONE'||policy.reasoningLevel===1?'rookie':policy.reasoningLevel===3?'god':o.difficulty};
  const candidates=o.ownHand.flatMap(card=>o.board.flatMap((value,cell)=>value?[]:[{card,cell,...previewFlipPlacement(o.board,o.actorId,card,cell)}]));
  if(!candidates.length)throw new Error('棋盘已满。');
  const immediate=(move:typeof candidates[number])=>move.flippedCells.length*100+(o.difficulty==='rookie'?0:evaluateBoard(move.board,o.actorId,o.opponentId));
  candidates.sort((a,b)=>immediate(b)-immediate(a)||a.cell-b.cell||a.card.id.localeCompare(b.card.id));
  let bestScore=-Infinity,best:FlipMove[]=[];
  const roots=o.difficulty==='god'?candidates.slice(0,20):candidates;
  for(const move of roots){let score=immediate(move);
    if(o.difficulty!=='rookie'){
      const foeCards=opponentPriors(o),foeMoves=foeCards.flatMap(card=>move.board.flatMap((value,cell)=>value?[]:[previewFlipPlacement(move.board,o.opponentId,card,cell)]));
      if(foeMoves.length){let worst=Infinity,budget=o.difficulty==='god'?300:0;
        for(const response of foeMoves){let value=evaluateBoard(response.board,o.actorId,o.opponentId);
          if(o.difficulty==='god'&&budget>0){let replyBest=-Infinity;
            for(const card of o.ownHand.filter(c=>c.id!==move.card.id))for(let cell=0;cell<9;cell++)if(!response.board[cell]&&budget-->0){const reply=previewFlipPlacement(response.board,o.actorId,card,cell);replyBest=Math.max(replyBest,evaluateBoard(reply.board,o.actorId,o.opponentId));}
            if(replyBest!==-Infinity)value=replyBest;
          }
          worst=Math.min(worst,value);
        }
        score=o.difficulty==='god'?worst+score*.025:score*.7+worst*.3;
      }
    }
    if(score>bestScore+1e-9){bestScore=score;best=[{cardId:move.card.id,cell:move.cell}];}else if(Math.abs(score-bestScore)<1e-9)best.push({cardId:move.card.id,cell:move.cell});
  }
  return best[Math.min(best.length-1,Math.floor(rng()*best.length))]!;
}
export function canPeekFlip(s:NineGridFlipState,id:string):boolean {
  if(s.status!=='PLAYING'||s.turn!==id||!s.players.some(p=>p.id===id)||!s.players.find(p=>p.id===id)!.pieces.length||(s.peekRounds[id]?.length??0)>=2||s.peekRounds[id]?.includes(s.round))return false;
  return s.hands[other(s,id)]!.some(card=>!s.revealed[id]?.some(known=>known.id===card.id));
}
export function peekFlip(s:NineGridFlipState,id:string):NineGridFlipState {
  if(!canPeekFlip(s,id))throw new Error('只能在己方回合透视，每局两次、每回合一次；须有匹斯且对手仍有未揭暗牌。');
  const card=[...s.hands[other(s,id)]!].filter(c=>!s.revealed[id]?.some(known=>known.id===c.id)).sort((a,b)=>flipCardTotal(b)-flipCardTotal(a)||a.id.localeCompare(b.id))[0]!;
  return {...s,players:s.players.map(p=>p.id===id?{...p,pieces:p.pieces.slice(1)}:p),peekRounds:{...s.peekRounds,[id]:[...(s.peekRounds[id]??[]),s.round]},revealed:{...s.revealed,[id]:[...(s.revealed[id]??[]),copy(card)]}};
}
export function getFlipResult(s:NineGridFlipState):MinigameResult {
  if(s.status!=='FINISHED'||!s.winnerId)throw new Error('九宫翻色棋尚未结束。');
  const scores=flipScores(s.board,s.players.map(p=>p.id)),human=s.players.find(p=>p.isHuman),moves=human?s.history.filter(h=>h.actorId===human.id):[];
  return {winnerIds:[s.winnerId],loserId:other(s,s.winnerId),pieceRewards:{},playerStatsDelta:{bluffsAttempted:0,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:human?s.peekRounds[human.id]?.length??0:0},
    profileDelta:human?{flipMoves:moves.length,flipCaptured:moves.reduce((sum,h)=>sum+h.flippedCells.length,0),flipCornerMoves:moves.filter(h=>[0,2,6,8].includes(h.cell)).length,flipPeeks:s.peekRounds[human.id]?.length??0}:{},
    summaryLog:[...s.history.map(h=>`翻色第${h.round}手：${s.players.find(p=>p.id===h.actorId)!.name}落在${h.cell+1}号格，翻转${h.flippedCells.length}格。`),`九宫终场归属：${s.players.map(p=>`${p.name} ${scores[p.id]}格`).join(' / ')}。`]};
}
export function validateNineGridFlipRuntime(value:unknown,players?:readonly Player[],matchId?:string):value is NineGridFlipState {
  if(!record(value))return false;const s=value as unknown as NineGridFlipState;
  if(!validM3Players(s.players,2,players)||typeof s.matchId!=='string'||matchId&&s.matchId!==matchId||!['PLAYING','FINISHED'].includes(s.status)||!['rookie','pro','god'].includes(s.difficulty)||!Array.isArray(s.board)||s.board.length!==9||!Array.isArray(s.history)||s.history.length>9||!record(s.hands)||!record(s.revealed)||!record(s.peekRounds))return false;
  const ids=s.players.map(p=>p.id),nextRound=Math.min(9,s.history.length+1);
  if(!ids.every(id=>Array.isArray(s.hands[id])&&s.hands[id]!.every(validCard)))return false;
  if(s.round!==nextRound||!ids.includes(s.turn)||s.history.some((h,i)=>!record(h)||h.round!==i+1||h.actorId!==ids[i%2]||!validCard(h.card)||!Number.isInteger(h.cell)||h.cell<0||h.cell>8||!Array.isArray(h.flippedCells)||h.flippedCells.some(n=>!Number.isInteger(n)||n<0||n>8)))return false;
  const allCards:FlipCard[]=[];
  for(const id of ids){const hand=s.hands[id];if(!Array.isArray(hand)||!hand.every(validCard))return false;const played=s.history.filter(h=>h.actorId===id).map(h=>h.card);if(hand.length+played.length!==5||[...hand,...played].reduce((sum,c)=>sum+flipCardTotal(c),0)!==FLIP_HAND_BUDGET)return false;allCards.push(...hand,...played);
    const peeks=s.peekRounds[id]??[],known=s.revealed[id]??[];
    if(!Array.isArray(peeks)||peeks.length>2||new Set(peeks).size!==peeks.length||peeks.some(n=>!Number.isInteger(n)||n<1||n>s.round||ids[(n-1)%2]!==id)||!Array.isArray(known)||known.length!==peeks.length||!known.every(validCard)||new Set(known.map(c=>c.id)).size!==known.length)return false;
    const foeCards=[...(s.hands[other(s,id)]??[]),...s.history.filter(h=>h.actorId!==id).map(h=>h.card)];
    if(known.some(c=>!foeCards.some(actual=>actual.id===c.id&&actual.edges.every((n,i)=>n===c.edges[i]))))return false;
  }
  if(new Set(allCards.map(c=>c.id)).size!==10)return false;
  let board:(FlipCell|null)[]=Array(9).fill(null);
  for(const h of s.history){if(board[h.cell])return false;const next=previewFlipPlacement(board,h.actorId,h.card,h.cell);if(next.flippedCells.join(',')!==h.flippedCells.join(','))return false;board=next.board;}
  if(s.board.some((cell,index)=>{const expected=board[index];return cell===null?expected!==null:!record(cell)||!expected||cell.ownerId!==expected.ownerId||cell.placedById!==expected.placedById||!validCard(cell.card)||cell.card.id!==expected.card.id||cell.card.edges.some((n,i)=>n!==expected.card.edges[i]);}))return false;
  if(s.status==='PLAYING')return s.history.length<9&&s.winnerId===null&&s.turn===ids[s.history.length%2];
  const scores=flipScores(s.board,ids);return s.history.length===9&&s.turn===ids[0]&&s.winnerId===(scores[ids[0]!]!>scores[ids[1]!]!?ids[0]:ids[1]);
}

registerEngineRuntime('nineGridFlip', {validate: (state, matchId) => validateNineGridFlipRuntime(state, undefined, matchId)});

export function chooseFlipMove(o:FlipObservation,rng:RandomSource):FlipMove{return selectLegacyUtility("nineGridFlip",o,rng,brainRng=>chooseFlipMoveLegacyV40(o,brainRng));}
