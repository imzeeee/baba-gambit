import type {DeathMatchPlugin} from '../../v2/pluginTypes';
import {createTrackedRng} from '../../v2/random';
import NineGridFlipView from './View';
import {createNineGridFlip,buildFlipObservation,chooseFlipMove,placeFlipCard,getFlipResult,validateNineGridFlipRuntime,type NineGridFlipState} from './engine';

export const nineGridFlipPlugin:DeathMatchPlugin<NineGridFlipState>={
  id:'nineGridFlip',name:'九宫翻色棋',title:'九宫翻色棋',kind:'DEATH_MATCH',subtitle:'四向数值、弱边与终局占位',archetype:'board',minPlayers:2,maxPlayers:2,
  metadata:{id:'nineGridFlip',name:'九宫翻色棋',title:'九宫翻色棋',kind:'DEATH_MATCH',minPlayers:2,maxPlayers:2,maxRounds:9,privileges:{FLIP_PEEK:{limit:2,description:'每局两次、每己方回合一次，透视对手剩余暗牌中总值最高的一张'}}},
  View:NineGridFlipView,createInitialState:ctx=>createNineGridFlip(ctx,createTrackedRng(ctx.rngSeed??1).next),
  getAiDecision:(s,id,difficulty,rng)=>chooseFlipMove({...buildFlipObservation(s,id),difficulty},rng??(()=>.5)),getResult:getFlipResult,
  validateRuntime:(value,ctx)=>validateNineGridFlipRuntime(value,ctx.players,ctx.matchId),
  simulate:(ctx,rng)=>{if(ctx.players.some(p=>p.isHuman))throw new Error('玩家参赛不能模拟。');let state=createNineGridFlip(ctx,rng);while(state.status==='PLAYING'){const move=chooseFlipMove(buildFlipObservation(state,state.turn),rng);state=placeFlipCard(state,state.turn,move.cardId,move.cell);}return getFlipResult(state);},
};
