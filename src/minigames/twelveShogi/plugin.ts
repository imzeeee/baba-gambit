import type {DeathMatchPlugin} from '../../v2/pluginTypes';
import TwelveShogiView from './View';
import {createTwelveShogi,buildShogiObservation,chooseShogiAction,applyShogiAction,getShogiResult,validateTwelveShogiRuntime,type TwelveShogiState} from './engine';

export const twelveShogiPlugin:DeathMatchPlugin<TwelveShogiState>={
  id:'twelveShogi',name:'十二将棋',title:'十二将棋',kind:'DEATH_MATCH',subtitle:'升变、俘虏打入与安全突入',archetype:'board',minPlayers:2,maxPlayers:2,
  metadata:{id:'twelveShogi',name:'十二将棋',title:'十二将棋',kind:'DEATH_MATCH',minPlayers:2,maxPlayers:2,maxRounds:81,privileges:{SHOGI_UNDO:{limit:1,description:'己方回合重演上一次落子，每局一次'}}},
  View:TwelveShogiView,createInitialState:createTwelveShogi,getAiDecision:(s,id,difficulty,rng)=>chooseShogiAction({...buildShogiObservation(s,id),difficulty},rng??(()=>.5)),getResult:getShogiResult,
  validateRuntime:(v,ctx)=>validateTwelveShogiRuntime(v,ctx.players,ctx.matchId),
  simulate:(ctx,rng)=>{if(ctx.players.some(p=>p.isHuman))throw new Error('玩家参赛不能模拟。');let s=createTwelveShogi(ctx);for(let i=0;i<80&&s.status==='PLAYING';i++){const actor=s.players[s.turn]!;s=applyShogiAction(s,actor.id,chooseShogiAction(buildShogiObservation(s,actor.id),rng));}return getShogiResult(s);}
};
