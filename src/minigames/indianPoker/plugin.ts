import type {DeathMatchPlugin} from '../../v2/pluginTypes';
import {createTrackedRng} from '../../v2/random';
import {POKER_META} from '../../m3/metadata';
import IndianPokerView from './View';
import {createIndianPoker,getIndianPokerObservation,choosePokerAction,applyPokerAction,advancePokerRound,resolvePokerTiebreak,getIndianPokerResult,validateIndianPokerRuntime,type IndianPokerState} from './engine';
export const indianPokerPlugin:DeathMatchPlugin<IndianPokerState>={...POKER_META,subtitle:'见人不见己的盲牌压力',archetype:'bluff',metadata:POKER_META,View:IndianPokerView,
  createInitialState:ctx=>createIndianPoker(ctx,createTrackedRng(ctx.rngSeed??1).next),getAiDecision:(s,id,difficulty,rng)=>choosePokerAction({...getIndianPokerObservation(s,id),difficulty},s.players.find(p=>p.id===id)!,rng??(()=>.5)),getResult:getIndianPokerResult,
  validateRuntime:(v,ctx)=>validateIndianPokerRuntime(v,ctx.players,ctx.matchId),onModifierMount:(ctx,modifier)=>({...ctx,modifier}),
  simulate:(ctx,rng)=>{if(ctx.players.some(p=>p.isHuman))throw new Error('玩家参赛不能模拟。');let s=createIndianPoker(ctx,rng);for(let i=0;i<300&&s.status!=='FINISHED';i++)s=s.status==='PLAYING'?applyPokerAction(s,s.turn,choosePokerAction(getIndianPokerObservation(s,s.turn),s.players.find(p=>p.id===s.turn)!,rng)):s.status==='TIEBREAK'?resolvePokerTiebreak(s,rng):advancePokerRound(s);return getIndianPokerResult(s);}};
