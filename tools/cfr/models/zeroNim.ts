import {zeroKey} from '../../../src/ai/cfr/games/bFeatures';
import {privateMatrix,outcome,type PrivateRow} from './groupBModel';
export const actionIds=['ZERO','LOW','MID','HIGH','FOLD','CHECK','CALL','RAISE'];
export const abstraction='Bayesian zero-sum Nim subgames. Public total is exact 0..9; private zero count is 0/1/2+, maximum is exact 0..3 and hand length is <=2/>2. Playing values 0/1/2/3 reproduce burst>=10; a safe-response/zero-reserve continuation value approximates later plies. Betting is a hidden-hand capped bluff/call matrix; no opponent hand is in the key. Not a solved full multi-hand bankroll game.';
export const batches=[];
for(const play of [true,false])for(let sum=0;sum<(play?10:1);sum++)for(let short=0;short<2;short++)for(let price=0;price<(play?1:3);price++)for(let raises=0;raises<(play?1:3);raises++){
 const group=`nim:${Number(play)}${sum}${short}${price}${raises}`,rows:PrivateRow[]=[],opponentActions=play?['ZERO','LOW','MID','HIGH']:price===0?['FOLD','CHECK','RAISE']:['FOLD','CALL','RAISE'];
 for(let zeros=0;zeros<3;zeros++)for(let range=0;range<4;range++){
  const actions=play?[...(zeros?['ZERO']:[]),...(range>=1?['LOW']:[]),...(range>=2?['MID']:[]),...(range>=3?['HIGH']:[])]:opponentActions;
  const safeActions=actions.length?actions:['ZERO'];
  rows.push({key:zeroKey({play,sum,zeros,range,short,price,raises}),actions:safeActions,payoff(a,b,type){
   const n=(id:string)=>['ZERO','LOW','MID','HIGH'].indexOf(id);
   if(play){const own=n(a),enemy=n(b),next=sum+own;
    if(next>=10)return -1;if(next+enemy>=10)return 1;
    // Zero availability and smallest safe reply govern the continuation, not secret deck state.
    const ours=(9-next-enemy)+(zeros?2:0)-(short?1:0),theirs=type+1;
    return outcome(ours,theirs)*.5+(next===9&&zeros? .5:0);
   }
   const confidence=zeros*.35+(3-range)*.1,enemyConfidence=type*.3,value=outcome(confidence,enemyConfidence),stake=price===0?1:price===1?2:4;
   if(a==='FOLD')return -1;if(b==='FOLD')return 1;if(a==='RAISE'&&b==='CHECK')return 1.5;
   return value*(stake+Number(a==='RAISE'||b==='RAISE')*2);
  }});
 }
 batches.push({id:group,game:privateMatrix(group,rows,opponentActions),iterations:2000,seed:414001+batches.length,exportKeys:rows.map(r=>r.key)});
}
