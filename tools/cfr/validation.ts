import {matrixGame,type CfrGame} from './solver';

export const rockPaperScissors=()=>matrixGame([[0,-1,1],[1,0,-1],[-1,1,0]],{rowActions:['ROCK','PAPER','SCISSORS'],columnActions:['ROCK','PAPER','SCISSORS']});

/** Three-card, one-bet Kuhn poker. Neither infoset contains the opponent's rank. */
export function kuhnPoker():CfrGame<{deal?:readonly [number,number];history:string}>{
 return {initial:{history:''},node:state=>{
  if(!state.deal){const deals:readonly [number,number][]=[[0,1],[0,2],[1,0],[1,2],[2,0],[2,1]];return {kind:'chance',outcomes:deals.map(deal=>({probability:1/6,state:{deal,history:''}}))};}
  const h=state.history,winner=state.deal[0]>state.deal[1]?1:-1;
  if(h==='pp')return {kind:'terminal',utility:winner};
  if(h==='bp')return {kind:'terminal',utility:1};
  if(h==='pbp')return {kind:'terminal',utility:-1};
  if(h==='bb'||h==='pbb')return {kind:'terminal',utility:2*winner};
  const player=(h.length%2) as 0|1;
  return {kind:'decision',player,infoSet:`kuhn:${player}:${state.deal[player]}:${h||'start'}`,actions:[{id:'PASS',state:{...state,history:h+'p'}},{id:'BET',state:{...state,history:h+'b'}}]};
 }};
}

/** Immediate E-card royal/citizen matching with a four-unit losing royal penalty. */
export const royalShowdown=()=>matrixGame([[-4,1],[1,0]],{rowKey:'emperor',columnKey:'slave',rowActions:['ROYAL','CITIZEN'],columnActions:['ROYAL','CITIZEN']});
