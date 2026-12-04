import type {CfrGame} from '../solver';
import {A_ACTIONS,eSelectKey,eStakeBand,eStakeKey} from '../../../src/ai/cfr/keys/aFeatures';
type State={phase:'slave';n:number;stake:number}|{phase:'emperor';n:number;stake:number;slave:'ACE'|'CIVILIAN'}|{phase:'end';value:number};
function selection(stake:number):CfrGame<State>{return {initial:{phase:'slave',n:5,stake},node(s){
 if(s.phase==='end')return {kind:'terminal',utility:s.value};
 const actions=['ACE',...(s.n>1?['CIVILIAN']:[])];
 if(s.phase==='slave')return {kind:'decision',player:0,infoSet:eSelectKey('SLAVE',s.n,eStakeBand(s.stake)),actions:actions.map(id=>({id,state:{phase:'emperor',n:s.n,stake:s.stake,slave:id as 'ACE'|'CIVILIAN'}}))};
 return {kind:'decision',player:1,infoSet:eSelectKey('EMPEROR',s.n,eStakeBand(s.stake)),actions:actions.map(id=>({id,state:id==='CIVILIAN'&&s.slave==='CIVILIAN'?{phase:'slave',n:s.n-1,stake:s.stake}:{phase:'end',value:s.slave==='ACE'&&id==='ACE'?Math.min(20,5*s.stake):-s.stake}}))};
}};}
type Stake={phase:'stake'}|{phase:'end';value:number};
/** The independent selection subgame has minimax matching probability1/5.
 * Its exact continuation value conditions on the public payment cap.
 * CFR+ learns legal stake distributions; no hand-written argmax weights are exported. */
function stakeGame(limit:number,enemyChips:number):CfrGame<Stake>{return {initial:{phase:'stake'},node(s){
 if(s.phase==='end')return {kind:'terminal',utility:s.value};
 return {kind:'decision',player:0,infoSet:eStakeKey(limit,enemyChips),actions:Array.from({length:limit},(_,i)=>{const amount=i+1;return {id:`STAKE_${amount}`,state:{phase:'end',value:Math.min(enemyChips,5*amount)/5-4*amount/5} as Stake};})};
}};}
export const actions=[...A_ACTIONS.eCard];
export const abstraction='Exact5-card ace/civilian tie-consumption subgames, independently trained by stake band. Public enemy bankroll1..24/25+ and all legal stakes1..limit use strategically equivalent minimax continuation value (matching1/5), avoiding canonical20 cap errors and unreachable root branches. Full6-round bankroll risk preferences are outside this round equilibrium.';
export const models=[...Array.from({length:5},(_,i)=>Array.from({length:25},(_,j)=>({id:`e-stake-${i+1}-cap-${j+1}`,game:stakeGame(i+1,j+1),iterations:2000,exportKeys:[eStakeKey(i+1,j+1)]}))).flat(),...[1,3,5].map((stake,band)=>({id:`e-fixed-selection-${stake}`,game:selection(stake),iterations:15000,exportKeys:Array.from({length:5},(_,n)=>[eSelectKey('SLAVE',n+1,band),eSelectKey('EMPEROR',n+1,band)]).flat()}))];
