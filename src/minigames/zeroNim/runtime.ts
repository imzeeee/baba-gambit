import type {DeathMatchPlugin,PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import type {Player} from '../../types/game';
import type {PublicPsychFact} from '../../v3/psychology/runtime';
import View,{ZeroReplay} from './View';
import {ZERO_META} from './data';
import {createZeroNim,applyZeroBet,playZeroCard,advanceZeroRound,buildZeroObservation,chooseZeroAction,getZeroResult,getZeroLedger,validateZeroRuntime,canPeekZero,type ZeroState} from './engine';
export {getZeroRecap as getRecap,getZeroPublicView as getPublicView,getZeroLedger as getPublicLedger} from './engine';
export {ZERO_QUICK_LOOK as quickLook,ZERO_RULEBOOK as rulebook,ZERO_LOOPHOLE as loophole} from './data';
export const zeroNimPlugin:DeathMatchPlugin<ZeroState>={...ZERO_META,metadata:ZERO_META,subtitle:'留住零，把第十格交给对手',archetype:'bluff',View,Replay:ZeroReplay,createInitialState:createZeroNim,getAiDecision:(s,id,difficulty,rng=()=>.5)=>chooseZeroAction({...buildZeroObservation(s,id),difficulty},rng),getResult:getZeroResult,validateRuntime:(value,ctx)=>validateZeroRuntime(value,ctx.players,ctx.matchId),getPublicLedger:getZeroLedger,
 simulate:(ctx,rng)=>{if(ctx.players.some(p=>p.isHuman))throw Error('真人参赛不能代打。');let s=createZeroNim(ctx);for(let i=0;i<400&&s.status!=='FINISHED';i++){if(s.status==='ROUND_RESULT'){s=advanceZeroRound(s);continue;}const a=chooseZeroAction(buildZeroObservation(s,s.turn),rng);s=a.kind==='PLAY'?playZeroCard(s,s.turn,a.index):applyZeroBet(s,s.turn,a);}return getZeroResult(s);}};
export const plugin=zeroNimPlugin;
export default plugin;
export function publicSeatResources(s:ZeroState,_viewerId='human',players:readonly Player[]=s.players){return s.players.map(p=>({id:p.id,name:p.name,resource:`${s.chips[p.id]} 筹码`,score:`◇${players.find(a=>a.id===p.id)?.pieces.length??0}`}));}
export function publicPsychFacts(runtime:PluginRuntimeSnapshot,players:readonly Player[]):PublicPsychFact[]{const s=runtime.state as ZeroState;return s.history.map(h=>({round:h.round,wins:h.winnerId?[h.winnerId]:[],losses:players.filter(p=>h.delta[p.id]!<0).map(p=>p.id),profit:{...h.delta},heavy:h.actions.filter(a=>a.kind==='RAISE'&&a.amount>=3).map(a=>a.actorId),cooperative:[]}));}
export function validateBurn(value:unknown,id:string,reason:string){const s=value as ZeroState;return s?.gameId==='zeroNim'&&reason===`ZERO_PEEK:${s.round}`&&canPeekZero(s,id);}
