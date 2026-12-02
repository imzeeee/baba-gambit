import type {DeathMatchPlugin} from '../../v2/pluginTypes';
import {SIEGE_META} from './data';
import SiegeBlockadeView,{SiegeBoard} from './View';
import {createSiegeBlockade,putSiegePiece,buildSiegeObservation,chooseSiegeAction,applySiegeAction,getSiegePublicView,getSiegeLedger,getSiegeResult,validateSiegeRuntime,type SiegeState,type SiegeAction} from './engine';
export {SIEGE_META};
export const siegeBlockadePlugin:DeathMatchPlugin<SiegeState>={...SIEGE_META,subtitle:'移子筑墙，连通地块清算',archetype:'board',metadata:SIEGE_META,View:SiegeBlockadeView,
 createInitialState:createSiegeBlockade,getAiDecision:(s,id,difficulty,rng=()=>.5)=>chooseSiegeAction({...buildSiegeObservation(s,id),difficulty},rng),getResult:getSiegeResult,
 validateRuntime:(s,c)=>validateSiegeRuntime(s,c.players,c.matchId),getPublicLedger:getSiegeLedger,
 Replay:({runtime})=><SiegeBoard view={getSiegePublicView(runtime.state as SiegeState)}/>,
 simulate:(ctx,rng)=>{if(ctx.players.some(p=>p.isHuman))throw Error('本人参赛必须实际落子。');let s=createSiegeBlockade(ctx);for(let i=0;i<100&&s.status!=='FINISHED';i++){const id=s.players[s.turn]!.id,action=chooseSiegeAction(buildSiegeObservation(s,id),rng);s=s.status==='SETUP'?putSiegePiece(s,id,action as number):applySiegeAction(s,id,action as SiegeAction);}return getSiegeResult(s);}
};
