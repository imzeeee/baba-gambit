import type {DeathMatchPlugin,PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import type {Player} from '../../types/game';
import type {PublicPsychFact} from '../../v3/psychology/runtime';
import View,{DoubleReplay} from './View';
import {DOUBLE_META} from './data';
import {createDoubleSidedPoker,selectDoubleFace,applyDoubleBet,advanceDoubleRound,buildDoubleObservation,chooseDoubleAction,getDoubleResult,validateDoubleRuntime,getDoubleLedger,canPeekDouble,type DoubleState} from './engine';
export {getDoubleRecap as getRecap,getDoublePublicView as getPublicView,getDoubleLedger as getPublicLedger} from './engine';
export {DOUBLE_QUICK_LOOK as quickLook,DOUBLE_RULEBOOK as rulebook,DOUBLE_LOOPHOLE as loophole} from './data';
export const doubleSidedPokerPlugin:DeathMatchPlugin<DoubleState>={...DOUBLE_META,metadata:DOUBLE_META,subtitle:'一面公开，一面只由自己保管',archetype:'bluff',View,Replay:DoubleReplay,createInitialState:createDoubleSidedPoker,getAiDecision:(s,id,difficulty,rng=()=>.5)=>chooseDoubleAction({...buildDoubleObservation(s,id),difficulty},rng),getResult:getDoubleResult,validateRuntime:(s,c)=>validateDoubleRuntime(s,c.players,c.matchId),getPublicLedger:getDoubleLedger,
 simulate:(ctx,rng)=>{if(ctx.players.some(p=>p.isHuman))throw Error('真人参赛不能代打。');let state=createDoubleSidedPoker(ctx);for(let i=0;i<150&&state.status!=='FINISHED';i++){if(state.status==='ROUND_RESULT'){state=advanceDoubleRound(state);continue;}const a=chooseDoubleAction(buildDoubleObservation(state,state.turn),rng);state=a.kind==='FACE'?selectDoubleFace(state,state.turn,a.face):applyDoubleBet(state,state.turn,a);}return getDoubleResult(state);}};
export const plugin=doubleSidedPokerPlugin;
export default plugin;
export function validateBurn(value:unknown,id:string,reason:string):boolean {const s=value as DoubleState;return s?.gameId==='doubleSidedPoker'&&reason===`DOUBLE_PEEK:${s.round}`&&canPeekDouble(s,id);}
export function publicSeatResources(s:DoubleState,_viewerId='human',players:readonly Player[]=s.players){return s.players.map(p=>({id:p.id,name:p.name,resource:`${s.chips[p.id]} 筹码`,score:`◇${players.find(a=>a.id===p.id)?.pieces.length??0}`}));}
export function publicPsychFacts(runtime:PluginRuntimeSnapshot,players:readonly Player[]):PublicPsychFact[]{const s=runtime.state as DoubleState;return s.history.map(h=>({round:h.round,wins:h.winnerId?[h.winnerId]:[],losses:players.filter(p=>h.delta[p.id]!<0).map(p=>p.id),profit:{...h.delta},heavy:h.actions.filter(a=>a.kind==='DOUBLE'||a.kind==='RAISE'&&a.amount>=3).map(a=>a.actorId),cooperative:[]}));}
