import type {DeathMatchPlugin} from '../../v2/pluginTypes';
import {createTrackedRng} from '../../v2/random';
import LiarsDiceView from './View';
import {createLiarsDice,buildDiceObservation,chooseDiceAction,applyDiceDecision,advanceDiceRound,getDiceResult,validateLiarsDiceRuntime,type LiarsDiceState} from './engine';
export const liarsDicePlugin:DeathMatchPlugin<LiarsDiceState>={
  id:'liarsDice',name:'吹牛骰盅',title:'吹牛骰盅',kind:'DEATH_MATCH',subtitle:'纯点数概率与激进诈唬',archetype:'bluff',minPlayers:2,maxPlayers:2,
  metadata:{id:'liarsDice',name:'吹牛骰盅',title:'吹牛骰盅',kind:'DEATH_MATCH',minPlayers:2,maxPlayers:2,maxRounds:9,privileges:{DICE_PEEK:{limit:9,description:'每盅一次，秘密偷看对手一颗尚未看过的骰子'}}},
  View:LiarsDiceView,createInitialState:ctx=>createLiarsDice(ctx,createTrackedRng(ctx.rngSeed??1).next),getAiDecision:(s,id,difficulty,rng)=>chooseDiceAction({...buildDiceObservation(s,id),difficulty},rng??(()=>.5)),getResult:getDiceResult,
  validateRuntime:(v,ctx)=>validateLiarsDiceRuntime(v,ctx.players,ctx.matchId),
  simulate:(ctx,rng)=>{if(ctx.players.some(p=>p.isHuman))throw new Error('玩家参赛不可模拟。');let s=createLiarsDice(ctx,rng);for(let i=0;i<600&&s.status!=='FINISHED';i++)s=s.status==='ROUND_RESULT'?advanceDiceRound(s,rng):applyDiceDecision(s,s.turn,chooseDiceAction(buildDiceObservation(s,s.turn),rng));return getDiceResult(s);}
};
