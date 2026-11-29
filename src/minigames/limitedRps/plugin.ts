import type {DeathMatchPlugin} from '../../v2/pluginTypes';
import LimitedRpsView from './View';
import {createLimitedRps,buildRpsObservation,chooseRpsCard,chooseRpsBet,sealRpsCard,applyRpsBet,advanceRpsRound,resolveRpsTiebreak,getRpsResult,validateLimitedRpsRuntime,type LimitedRpsState} from './engine';
export const limitedRpsPlugin:DeathMatchPlugin<LimitedRpsState>={
  id:'limitedRps',name:'限定卡片猜拳',title:'限定卡片猜拳',kind:'DEATH_MATCH',subtitle:'记牌、暗扣与筹码施压',archetype:'bluff',minPlayers:2,maxPlayers:2,
  metadata:{id:'limitedRps',name:'限定卡片猜拳',title:'限定卡片猜拳',kind:'DEATH_MATCH',minPlayers:2,maxPlayers:2,maxRounds:9,privileges:{RPS_LOCK:{limit:9,description:'每轮一次，在对手扣牌前禁用一种仍有替代的花色'}}},
  View:LimitedRpsView,createInitialState:createLimitedRps,getAiDecision:(s,id,difficulty,rng)=>s.status==='SELECT'?chooseRpsCard({...buildRpsObservation(s,id),difficulty},rng??(()=>.5)):chooseRpsBet({...buildRpsObservation(s,id),difficulty},rng??(()=>.5)),getResult:getRpsResult,
  validateRuntime:(v,ctx)=>validateLimitedRpsRuntime(v,ctx.players,ctx.matchId),
  simulate:(ctx,rng)=>{if(ctx.players.some(p=>p.isHuman))throw new Error('玩家参赛不可模拟。');let s=createLimitedRps(ctx);for(let i=0;i<150&&s.status!=='FINISHED';i++){
    if(s.status==='SELECT')for(const player of s.players)s=sealRpsCard(s,player.id,chooseRpsCard(buildRpsObservation(s,player.id),rng));
    else if(s.status==='BETTING')s=applyRpsBet(s,s.turn,chooseRpsBet(buildRpsObservation(s,s.turn),rng));
    else if(s.status==='ROUND_RESULT')s=advanceRpsRound(s);else s=resolveRpsTiebreak(s,rng);
  }return getRpsResult(s);}
};
