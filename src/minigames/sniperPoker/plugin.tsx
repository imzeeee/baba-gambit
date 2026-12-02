import type {DeathMatchPlugin} from '../../v2/pluginTypes';
import {SNIPER_META} from './data';
import SniperPokerView,{SniperBoard} from './View';
import {createSniperPoker,buildSniperObservation,chooseSniperBet,chooseSniperTarget,applySniperBet,lockSniperTarget,resolveSniperRound,advanceSniperRound,buildSniperPublicView,getSniperLedger,getSniperResult,validateSniperRuntime,type SniperState} from './engine';
export {SNIPER_META};
export const sniperPokerPlugin:DeathMatchPlugin<SniperState>={...SNIPER_META,subtitle:'六选五与精确狙击',archetype:'bluff',metadata:SNIPER_META,View:SniperPokerView,createInitialState:createSniperPoker,getAiDecision:(s,id,difficulty,rng=()=>.5)=>s.status==='SNIPE'?chooseSniperTarget({...buildSniperObservation(s,id),difficulty},rng):chooseSniperBet({...buildSniperObservation(s,id),difficulty},rng),getResult:getSniperResult,validateRuntime:(s,c)=>validateSniperRuntime(s,c.players,c.matchId),getPublicLedger:getSniperLedger,Replay:({runtime,viewerId})=><SniperBoard view={buildSniperPublicView(runtime.state as SniperState,viewerId)}/>,
 simulate:(ctx,rng)=>{if(ctx.players.some(p=>p.isHuman))throw Error('真人参赛不可模拟。');let s=createSniperPoker(ctx);for(let i=0;i<250&&s.status!=='FINISHED';i++){
  if(s.status==='BETTING')s=applySniperBet(s,s.turn,chooseSniperBet(buildSniperObservation(s,s.turn),rng));
  else if(s.status==='SNIPE'){for(const p of s.players)s=lockSniperTarget(s,p.id,chooseSniperTarget(buildSniperObservation(s,p.id),rng));}
  else if(s.status==='AWAITING_REVEAL')s=resolveSniperRound(s);else s=advanceSniperRound(s);
 }return getSniperResult(s);}
};
