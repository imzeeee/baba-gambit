import type {DeathMatchPlugin,PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import type {Player} from '../../types/game';
import type {PublicPsychFact} from '../../v3/psychology/runtime';
import View,{OneReplay} from './View';
import {ONE_META} from './data';
import {createOnePoker,selectOneCard,applyOneBet,advanceOneRound,buildOneObservation,chooseOneAction,getOneResult,getOneLedger,validateOneRuntime,canPeekOne,type OneState} from './engine';
export {getOneRecap as getRecap,getOnePublicView as getPublicView,getOneLedger as getPublicLedger} from './engine';
export {ONE_QUICK_LOOK as quickLook,ONE_RULEBOOK as rulebook,ONE_LOOPHOLE as loophole} from './data';
export const onePokerPlugin:DeathMatchPlugin<OneState>={...ONE_META,metadata:ONE_META,subtitle:'两张暗牌，一次逆转',archetype:'bluff',View,Replay:OneReplay,createInitialState:createOnePoker,getAiDecision:(s,id,difficulty,rng=()=>.5)=>chooseOneAction({...buildOneObservation(s,id),difficulty},rng),getResult:getOneResult,validateRuntime:(value,ctx)=>validateOneRuntime(value,ctx.players,ctx.matchId),getPublicLedger:getOneLedger,
 simulate:(ctx,rng)=>{if(ctx.players.some(p=>p.isHuman))throw Error('真人参赛不能代打。');let s=createOnePoker(ctx);for(let i=0;i<200&&s.status!=='FINISHED';i++){if(s.status==='ROUND_RESULT'){s=advanceOneRound(s);continue;}const a=chooseOneAction(buildOneObservation(s,s.turn),rng);s=a.kind==='SELECT'?selectOneCard(s,s.turn,a.index):applyOneBet(s,s.turn,a);}return getOneResult(s);}};
export const plugin=onePokerPlugin;
export default plugin;
export function publicSeatResources(s:OneState,_viewerId='human',players:readonly Player[]=s.players){return s.players.map(p=>({id:p.id,name:p.name,resource:`${s.chips[p.id]} 筹码`,score:`◇${players.find(a=>a.id===p.id)?.pieces.length??0}`}));}
export function publicPsychFacts(runtime:PluginRuntimeSnapshot,players:readonly Player[]):PublicPsychFact[]{const s=runtime.state as OneState;return s.history.map(h=>({round:h.round,wins:h.winnerId?[h.winnerId]:[],losses:players.filter(p=>h.delta[p.id]!<0).map(p=>p.id),profit:{...h.delta},heavy:h.actions.filter(a=>a.kind==='RAISE'&&a.amount>=3).map(a=>a.actorId),cooperative:[]}));}
export function validateBurn(value:unknown,id:string,reason:string){const s=value as OneState;return s?.gameId==='onePoker'&&reason===`ONE_PEEK:${s.round}`&&canPeekOne(s,id);}
