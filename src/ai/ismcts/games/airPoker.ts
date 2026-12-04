import type {AirDecision,buildAirObservation} from '../../../minigames/airPoker/engine';
import {airSearchCombinations,rankAirHand} from '../../../minigames/airPoker/geometry';
import type {IsmctsAdapter} from '../types';
import {rolloutAction} from '../policy';
type Observation=ReturnType<typeof buildAirObservation>;
interface Plans {id:number;sum:number;cards:number[][]}
interface World {root:string;enemy:string;turn:string;first:string;phase:string;round:number;bios:Record<string,number>;bets:Record<string,number>;contributions:Record<string,number>;pot:number;checks:number;plans:Record<string,Plans[]>;selected:Record<string,number>;hands:Record<string,number[]|null>;planned:number[];done:boolean;difficulty:Observation['difficulty']}
const cache=new Map<string,{own:Plans[];enemy:Plans[]}>();
/** The expensive, future-solvable shortlist is prepared once, outside all 320 rollouts. */
function plans(o:Observation){const key=JSON.stringify([o.pool,o.metals,o.enemyPool,o.enemyMetals]),old=cache.get(key);if(old)return old;
 const make=(pool:number[],metals:{id:number;sum:number}[]):Plans[]=>metals.map(m=>({id:m.id,sum:m.sum,cards:airSearchCombinations(pool,m.sum,metals.filter(n=>n.id!==m.id).map(n=>n.sum))})).filter(m=>m.cards.length>0);
 const value={own:make(o.pool,o.metals),enemy:make(o.enemyPool,o.enemyMetals)};if(cache.size>32)cache.clear();cache.set(key,value);return value;}
const other=(s:World,id:string)=>id===s.root?s.enemy:s.root;
const choice=(s:World,id:string)=>s.plans[id]!.find(p=>p.id===s.selected[id])!;
const tags=(a:AirDecision)=>[a.kind==='BET'?(a.action==='RAISE'?'offense':a.action==='FOLD'?'defense':'callBluff'):'control'] as const;
function settle(s:World,winner:string|null,revealed=false){if(winner===null){s.bios[s.root]!+=s.pot/2;s.bios[s.enemy]!+=s.pot/2;}else{s.bios[winner]!+=s.pot;if(revealed){const loser=other(s,winner),collision=s.hands[s.root]!.some(c=>s.hands[s.enemy]!.includes(c));if(collision){const penalty=Math.min(s.bios[loser]!,s.contributions[loser]!);s.bios[loser]!-=penalty;s.bios[winner]!+=penalty;}}}s.pot=0;s.done=true;}
export const airPokerIsmcts:IsmctsAdapter<Observation,World,AirDecision>={
 determinize(o,rng){const options=plans(o),enemyChoices=o.enemyTarget===null?options.enemy:options.enemy.filter(p=>p.sum===o.enemyTarget),sample=enemyChoices[Math.floor(rng()*enemyChoices.length)];if(!sample)throw Error('No future-solvable enemy hand in the public pool.');const selected:Record<string,number>={[o.enemyId]:sample.id};if(o.ownTarget!==null)selected[o.actorId]=o.ownMetalId??options.own.find(p=>p.sum===o.ownTarget)!.id;return {root:o.actorId,enemy:o.enemyId,turn:o.turn,first:o.firstId,phase:o.status,round:o.round,bios:{...o.bios},bets:{...o.bets},contributions:{...o.contributions},pot:o.pot,checks:o.checks,plans:{[o.actorId]:options.own,[o.enemyId]:options.enemy},selected,hands:{[o.actorId]:null,[o.enemyId]:null},planned:sample.cards[Math.floor(rng()*sample.cards.length)]!,done:false,difficulty:o.difficulty};},
 currentActor:s=>s.turn,
 getLegalActions(s,id){if(s.done||s.turn!==id)return [];if(s.phase==='METAL')return s.plans[id]!.map(p=>({kind:'METAL',metal:p.id}));if(s.phase==='ASSEMBLE')return choice(s,id).cards.map(cards=>({kind:'HAND',cards:[...cards]}));if(s.phase!=='BETTING')return [];const owed=Math.max(...Object.values(s.bets))-s.bets[id]!,balance=s.bios[id]!,actions:AirDecision[]=[{kind:'BET',action:'FOLD'}];if(owed===0)actions.push({kind:'BET',action:'CHECK'});else if(owed<=balance)actions.push({kind:'BET',action:'CALL'});const cap=Math.min(Math.max(1,Math.ceil(s.pot/2)),balance-owed);for(const raise of [...new Set([1,Math.max(1,Math.floor(cap/2)),cap])].filter(n=>n>0&&n<=cap))actions.push({kind:'BET',action:'RAISE',raise});return actions;},
 step(state,a){const s={...state,bios:{...state.bios},bets:{...state.bets},contributions:{...state.contributions},selected:{...state.selected},hands:{...state.hands}},id=s.turn,enemy=other(s,id);
  if(a.kind==='METAL'){s.selected[id]=a.metal;s.phase='BETTING';s.turn=s.round%2?s.first:other(s,s.first);return s;}
  if(a.kind==='HAND'){s.hands[id]=a.cards;if(!s.hands[enemy]&&id===s.root)s.hands[enemy]=s.planned;if(s.hands[enemy]){const own=rankAirHand(a.cards).score,opposing=rankAirHand(s.hands[enemy]!).score;settle(s,own===opposing?null:own>opposing?id:enemy,true);}else s.turn=enemy;return s;}
  if(a.action==='FOLD'){settle(s,enemy);return s;}const owed=Math.max(...Object.values(s.bets))-s.bets[id]!,paid=a.action==='RAISE'?owed+a.raise!:a.action==='CALL'?owed:0;s.bios[id]!-=paid;s.bets[id]!+=paid;s.contributions[id]!+=paid;s.pot+=paid;
  if(s.bios[id]===0){settle(s,enemy);return s;}if(a.action==='RAISE')s.checks=0;else s.checks++;if(a.action==='CALL'&&owed>0||s.checks>=2){s.phase='ASSEMBLE';s.turn=id;s.hands[enemy]=enemy===s.enemy?s.planned:choice(s,enemy).cards[0]!;}else s.turn=enemy;return s;},
 evaluate(s,id){const foe=other(s,id);let own=s.bios[id]!,enemy=s.bios[foe]!;if(!s.done){const a=s.selected[id]===undefined?Math.max(...s.plans[id]!.map(p=>rankAirHand(p.cards[0]!).score)):rankAirHand((s.hands[id]??(id===s.enemy?s.planned:choice(s,id).cards[0]))!).score,b=s.selected[foe]===undefined?Math.max(...s.plans[foe]!.map(p=>rankAirHand(p.cards[0]!).score)):rankAirHand((s.hands[foe]??(foe===s.enemy?s.planned:choice(s,foe).cards[0]))!).score;own+=a>b?s.pot:a===b?s.pot/2:0;enemy+=a<b?s.pot:a===b?s.pot/2:0;}return own/Math.max(1,own+enemy);},
 opponentPolicy(s,actions,rng,_root,profile){if(s.phase==='ASSEMBLE'){const options=choice(s,s.turn).cards;return {kind:'HAND',cards:options[Math.floor(rng()*Math.min(3,options.length))]!};}return rolloutAction(actions,rng,s.difficulty,tags,profile);},
 informationKey:(s,root)=>JSON.stringify([s.turn,s.phase,s.round,s.bios,s.bets,s.contributions,s.pot,s.checks,s.selected[root],s.phase==='METAL'?null:s.selected[other(s,root)],s.hands[root]]),
 actionKey:a=>JSON.stringify(a),actionTags:tags,isTerminal:s=>s.done,worldKey:s=>s.selected[s.enemy]+':'+s.planned.join(',')
};
