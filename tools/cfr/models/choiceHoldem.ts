import {choiceKey} from '../../../src/ai/cfr/games/bFeatures';
import {privateMatrix,outcome,type PrivateRow} from './groupBModel';
import type {CfrGame,CfrNode} from '../solver';
import {choiceEquityPrior} from './choiceEquityPrior';
export const actionIds=['OPEN_WEAK','OPEN_STRONG','PICK_OPEN','PICK_HIDDEN','FOLD','CHECK','CALL','RAISE'];
export const abstraction='Bayesian one-street poker with public sequential check/bet/call/fold and one raise, correct zero-sum contribution accounting and five exact-observation equity buckets. Public-board-conditioned joint chance probabilities and terminal win/tie rates are exhaustively enumerated from the actual 1–5 x4 multiset; street-one buckets do not see future private cards. Shared board texture, price and street condition betting. Separate offer arrangement/selection abstractions remain lossy. Buckets and continuation abstraction do not prove full eight-hand-game Nash.';
export const batches=[];
interface WagerState {strength?:number;enemyType?:number;win?:number;tie?:number;history?:string;paid?:[number,number];turn?:0|1;terminal?:boolean;folded?:0|1}
function wagerGame(texture:number,price:number,street:number):CfrGame<WagerState>{
 const prior=choiceEquityPrior(texture,street),base=street?4:2,call=[0,2,5][price]!,step=street?3:2,group=`${texture}${price}${street}`;
 return {initial:{},node(s):CfrNode<WagerState>{
  if(s.strength===undefined)return {kind:'chance',outcomes:prior.map(p=>({probability:p.probability,state:{strength:p.ours,enemyType:p.enemy,win:p.win,tie:p.tie,history:'',paid:[base,base+call] as [number,number],turn:0 as const}}))};
  const paid=s.paid!,history=s.history!,strength=s.strength,enemy=s.enemyType!;
  if(s.terminal)return {kind:'terminal',utility:s.folded===0?-paid[0]:s.folded===1?paid[1]:s.win!*paid[1]-(1-s.win!-s.tie!)*paid[0]};
  const turn=s.turn!,facing=paid[1-turn]!-paid[turn]!,key=history===''?choiceKey({stage:'B',strength,texture,open:0,price,street}):`opponent:holdem:${group}:${turn}:${turn===0?strength:enemy}:${history}`;
  const actions=facing>0?['FOLD','CALL',...(!history.includes('r')?['RAISE']:[])]:['CHECK','RAISE'];
  return {kind:'decision',player:turn,infoSet:key,actions:actions.map(id=>{
   const next:WagerState={...s,history:history+`${turn}${id==='RAISE'?'r':id==='CHECK'?'x':id==='CALL'?'c':'f'}`,turn:(1-turn) as 0|1};
   if(id==='FOLD')return {id,state:{...next,terminal:true,folded:turn}};
   if(id==='CALL'){const updated:[number,number]=[...paid];updated[turn]=paid[1-turn]!;return {id,state:{...next,paid:updated,terminal:true}};}
   if(id==='CHECK')return {id,state:{...next,terminal:history.endsWith('x')}};
   const updated:[number,number]=[...paid];updated[turn]=paid[1-turn]!+step;
   return {id,state:{...next,paid:updated}};
  })};
 }};
}
for(const stage of ['A','C','B'])for(let texture=0;texture<3;texture++)for(let open=0;open<3;open++)for(let price=0;price<(stage==='B'?3:1);price++)for(let street=0;street<(stage==='B'?2:1);street++){
 const group=`holdem:${stage}${texture}${open}${price}${street}`,rows:PrivateRow[]=[],actions=stage==='A'?['OPEN_WEAK','OPEN_STRONG']:stage==='C'?['PICK_OPEN','PICK_HIDDEN']:price===0?['CHECK','RAISE']:['FOLD','CALL','RAISE'];
 if(stage==='B'){if(open!==0)continue;const exportKeys=[0,1,2,3,4].map(strength=>choiceKey({stage,strength,texture,open,price,street}));batches.push({id:group,game:wagerGame(texture,price,street),iterations:4000,seed:413001+batches.length,exportKeys});continue;}
 for(let strength=0;strength<3;strength++){
  rows.push({key:choiceKey({stage,strength,texture,open,price,street}),actions,payoff(a,b,type){
   if(stage==='A'){const weak=Math.max(0,strength-1),strong=Math.min(2,strength+1),ourRetained=b==='OPEN_WEAK'?(a==='OPEN_WEAK'?strong:weak):(a==='OPEN_WEAK'?weak:strong),enemyTaken=b==='OPEN_WEAK'?(a==='OPEN_WEAK'?weak:strong):(a==='OPEN_WEAK'?strong:weak);return outcome(strength+ourRetained,type+enemyTaken)*2;}
   if(stage==='C'){const ownFinal=strength+(a==='PICK_OPEN'?open:type),enemyFinal=type+(a==='PICK_OPEN'?type:open);return outcome(ownFinal,enemyFinal)*(b==='PICK_OPEN'?1:1.5);}
   throw Error('Unknown offer stage');
  }});
 }
 batches.push({id:group,game:privateMatrix(group,rows,actions),iterations:2000,seed:413001+batches.length,exportKeys:rows.map(r=>r.key)});
}
