import {observableChoiceEquity} from '../../../src/ai/cfr/games/choiceEquity';
import {choiceTexture} from '../../../src/ai/cfr/games/bFeatures';
import {evaluateChoiceHand,compareChoiceHands} from '../../../src/v40/publicHelpers/choiceEvaluation';
export interface EquityDeal {ours:number;enemy:number;probability:number;win:number;tie:number}
const cache=new Map<string,EquityDeal[]>();
/** Enumerate the actual twenty-card multiset, not hand-written independent priors.
 * Draw order is board[3], two initial private cards, two future/assigned cards.
 * Private future cards never enter a street-one information-set bucket. */
export function choiceEquityPrior(texture:number,street:number):EquityDeal[]{
 const key=`${texture}:${street}`,previous=cache.get(key);if(previous)return previous;
 const counts=[0,4,4,4,4,4],cards:number[]=[],mass=Array<number>(25).fill(0),wins=Array<number>(25).fill(0),ties=Array<number>(25).fill(0);let total=0;
 function visit(depth:number,weight:number){
  if(depth===3&&choiceTexture(cards)!==texture)return;
  if(depth===7){const board=cards.slice(0,3),ours=[cards[3]!,...(street?[cards[5]!]:[])],enemy=[cards[4]!,...(street?[cards[6]!]:[])],q0=Math.min(4,Math.floor(observableChoiceEquity({ownCards:ours,publicCards:board,opponentKnownSecond:null,peek:null})*5)),q1=Math.min(4,Math.floor(observableChoiceEquity({ownCards:enemy,publicCards:board,opponentKnownSecond:null,peek:null})*5)),index=q0*5+q1,comparison=compareChoiceHands(evaluateChoiceHand([cards[3]!,cards[5]!,...board]),evaluateChoiceHand([cards[4]!,cards[6]!,...board]));mass[index]!+=weight;wins[index]!+=weight*Number(comparison>0);ties[index]!+=weight*Number(comparison===0);total+=weight;return;}
  for(let rank=1;rank<=5;rank++){const n=counts[rank]!;if(n===0)continue;counts[rank]!--;cards.push(rank);visit(depth+1,weight*n);cards.pop();counts[rank]!++;}
 }
 visit(0,1);const outcomes=mass.flatMap((m,index)=>m>0?[{ours:Math.floor(index/5),enemy:index%5,probability:m/total,win:wins[index]!/m,tie:ties[index]!/m}]:[]);cache.set(key,outcomes);return outcomes;
}
