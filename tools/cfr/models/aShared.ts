import type {CfrGame} from '../solver';
export interface WagerDeal {weight:number; firstKey:string; secondKey:string; strength:number; doubleStrength?:number;foldPenalty?:number;responseFoldPenalty?:number;showdownUtility?:number;foldUtility?:number}
type WagerState={phase:'chance'}|{phase:'open';deal:WagerDeal}|{phase:'response';deal:WagerDeal;action:string}|{phase:'end';value:number};
/** A finite private-type, single raise response subgame. P1 observes the wager, never P0's type. */
export function wagerGame(deals:WagerDeal[],options:{pot:number;call:number;raise:number;double?:boolean;allowRaise?:boolean}):CfrGame<WagerState>{
 const total=deals.reduce((n,d)=>n+d.weight,0),pass=options.call?'CALL':'CHECK',opening=[pass,'FOLD',...(options.allowRaise===false?[]:['RAISE_LOW','RAISE_HIGH']),...(options.double?['DOUBLE']:[])];
 return {initial:{phase:'chance'},node(s){
  if(s.phase==='end')return {kind:'terminal',utility:s.value};
  if(s.phase==='chance')return {kind:'chance',outcomes:deals.map(deal=>({probability:deal.weight/total,state:{phase:'open',deal} as WagerState}))};
  const d=s.deal,stake=options.pot/2,raise=(action:string)=>options.raise*(action==='RAISE_HIGH'?2:1);
  if(s.phase==='open')return {kind:'decision',player:0,infoSet:d.firstKey,actions:opening.map(id=>({id,state:id==='FOLD'?{phase:'end',value:d.foldUtility??-stake-(d.foldPenalty??0)}:id===pass?{phase:'end',value:d.showdownUtility??d.strength*(stake+options.call)}:{phase:'response',deal:d,action:id}} as {id:string;state:WagerState}))};
  const doubleWin=d.doubleStrength??d.strength,amount=stake+options.call+raise(s.action),doubleValue=doubleWin>0?amount+10:-amount-(options.pot+2*options.call+2*raise(s.action));
  return {kind:'decision',player:1,infoSet:`reply:${d.secondKey}:${s.action}`,actions:[{id:'FOLD',state:{phase:'end',value:stake+(d.responseFoldPenalty??0)+(s.action==='DOUBLE'?10:0)}},{id:'CALL',state:{phase:'end',value:s.action==='DOUBLE'?doubleValue:d.strength*amount}}]};
 }};
}
export const sign=(a:number,b:number)=>a===b?0:a>b?1:-1;
