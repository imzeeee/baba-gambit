import type {DeathMatchPlugin,PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import type {Player} from '../../types/game';
import type {PublicPsychFact} from '../../v3/psychology/runtime';
import View,{GradationReplay} from './View';
import {GRADATION_META} from './data';
import {createGradation,selectGradation,advanceGradation,buildGradationObservation,chooseGradationJar,getGradationResult,getGradationLedger,validateGradationRuntime,canPeekGradation,type GradationState} from './engine';
export {getGradationPublicView as getPublicView,getGradationLedger as getPublicLedger,getGradationRecap as getRecap} from './engine';
export {GRADATION_QUICK as quickLook,GRADATION_BOOK as rulebook,GRADATION_LOOPHOLE as loophole} from './data';
export const plugin:DeathMatchPlugin<GradationState>={...GRADATION_META,metadata:GRADATION_META,subtitle:'七罐递增，公开数字就是底稿',archetype:'math',View,Replay:GradationReplay,createInitialState:createGradation,getAiDecision:(s,id,difficulty,rng=()=>.5)=>chooseGradationJar({...buildGradationObservation(s,id),difficulty},rng),getResult:getGradationResult,getPublicLedger:getGradationLedger,validateRuntime:(s,ctx)=>validateGradationRuntime(s,ctx.players,ctx.matchId),simulate:(ctx,rng)=>{if(ctx.players.some(p=>p.isHuman))throw Error('真人参赛不能代打。');let s=createGradation(ctx);for(let i=0;i<30&&s.status!=='FINISHED';i++)s=s.status==='ROUND_RESULT'?advanceGradation(s):selectGradation(s,s.turn,chooseGradationJar(buildGradationObservation(s,s.turn),rng));return getGradationResult(s);}};
export default plugin;
export function publicSeatResources(s:GradationState,_viewer='human',players:readonly Player[]=s.players){return s.players.map(p=>({id:p.id,name:p.name,resource:`${s.wins[p.id]} 胜 · 已开和 ${s.openedSums[p.id]}`,score:`余${7-s.used[p.id]!.length}罐 · ◇${players.find(a=>a.id===p.id)?.pieces.length??0}`}));}
export function publicPsychFacts(runtime:PluginRuntimeSnapshot,players:readonly Player[]):PublicPsychFact[]{const s=runtime.state as GradationState;return s.history.map(h=>({round:h.round,wins:h.winnerId?[h.winnerId]:[],losses:h.winnerId?players.filter(p=>p.id!==h.winnerId).map(p=>p.id):[],profit:{...h.gains},heavy:[],cooperative:[]}));}
export function validateBurn(value:unknown,id:string,reason:string){const s=value as GradationState,match=/^GRADATION_PEEK:(\d+):([0-6])$/.exec(reason);return s?.gameId==='gradation'&&!!match&&Number(match[1])===s.round&&canPeekGradation(s,id,Number(match[2]));}
