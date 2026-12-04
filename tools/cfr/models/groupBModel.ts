import type {CfrGame,CfrNode} from '../solver';
export interface PrivateRow {key:string;actions:readonly string[];payoff:(ours:string,theirs:string,enemyType:number)=>number}
interface State {row?:number;enemyType?:number;ours?:string;theirs?:string}
/** A real Bayesian simultaneous subgame. The response infoset cannot observe our type/action. */
export function privateMatrix(group:string,rows:readonly PrivateRow[],enemyActions:readonly string[]):CfrGame<State>{
 return {initial:{},node(s):CfrNode<State>{
  if(s.row===undefined)return {kind:'chance',outcomes:rows.flatMap((_,row)=>[0,1,2].map(enemyType=>({probability:1/(rows.length*3),state:{row,enemyType}})))};
  const row=rows[s.row]!;
  if(s.ours===undefined)return {kind:'decision',player:0,infoSet:row.key,actions:row.actions.map(id=>({id,state:{...s,ours:id}}))};
  if(s.theirs===undefined)return {kind:'decision',player:1,infoSet:`opponent:${group}:${s.enemyType}`,actions:enemyActions.map(id=>({id,state:{...s,theirs:id}}))};
  return {kind:'terminal',utility:row.payoff(s.ours,s.theirs,s.enemyType!)};
 }};
}
export const outcome=(ours:number,theirs:number)=>ours===theirs?0:ours>theirs?1:-1;
export const weighted=(a:readonly number[],b:readonly number[])=>a.reduce((n,v,i)=>n+v*(b[i]??0),0);
