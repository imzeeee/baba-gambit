import type {DeathMatchPlugin} from '../../v2/pluginTypes';
import {UNKNOWN_META} from './data';
import UnknownLawView,{UnknownBoard} from './View';
import {createUnknownLaw,buildUnknownObservation,chooseUnknownMove,applyUnknownMove,getUnknownPublicView,getUnknownLedger,getUnknownResult,validateUnknownRuntime,type UnknownState} from './engine';
export {UNKNOWN_META,UNKNOWN_RULES} from './data';
export const unknownLawPlugin:DeathMatchPlugin<UnknownState>={...UNKNOWN_META,subtitle:'翻滚、推子、反推四条隐规',archetype:'board',metadata:UNKNOWN_META,View:UnknownLawView,
 createInitialState:createUnknownLaw,getAiDecision:(s,id,difficulty,rng=()=>.5)=>chooseUnknownMove({...buildUnknownObservation(s,id),difficulty},rng),getResult:getUnknownResult,
 validateRuntime:(s,c)=>validateUnknownRuntime(s,c.players,c.matchId),getPublicLedger:getUnknownLedger,
 Replay:({runtime,viewerId})=><UnknownBoard view={getUnknownPublicView(runtime.state as UnknownState,viewerId)}/>,
 simulate:(ctx,rng)=>{let s=createUnknownLaw(ctx);while(s.status==='PLAYING'){const m=chooseUnknownMove(buildUnknownObservation(s,s.turn),rng);s=applyUnknownMove(s,s.turn,m.direction,m.distance);}return getUnknownResult(s);}};
