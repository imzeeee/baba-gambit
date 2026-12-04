import type {DeathMatchPlugin} from '../../v2/pluginTypes';
import type {PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import type {Player} from '../../types/game';
import type {PublicPsychFact} from '../../v3/psychology/runtime';
import View,{ChoiceReplay} from './View';
import {CHOICE_META} from './data';
import {createChoiceHoldem,applyChoiceBet,arrangeChoiceCards,chooseChoiceCard,advanceChoiceRound,buildChoiceObservation,chooseChoiceAction,getChoiceResult,validateChoiceRuntime,getPublicLedger,canPeekChoice,type ChoiceState} from './engine';
export {getRecap,getPublicView,getPublicLedger} from './engine';
export {CHOICE_QUICK_LOOK,CHOICE_RULES,CHOICE_QUICK_LOOK as quickLook,CHOICE_RULEBOOK as rulebook} from './data';
export const choiceHoldemPlugin:DeathMatchPlugin<ChoiceState>={...CHOICE_META,subtitle:'一明一暗，分牌与下注',archetype:'bluff',metadata:CHOICE_META,View,Replay:ChoiceReplay,createInitialState:createChoiceHoldem,getAiDecision:(s,id,difficulty,rng=()=>.5)=>chooseChoiceAction({...buildChoiceObservation(s,id),difficulty},rng),getResult:getChoiceResult,validateRuntime:(s,c)=>validateChoiceRuntime(s,c.players,c.matchId),getPublicLedger,
 simulate:(ctx,rng)=>{if(ctx.players.some(p=>p.isHuman))throw Error('真人参赛不能代打。');let s=createChoiceHoldem(ctx);for(let i=0;i<300&&s.status!=='FINISHED';i++){if(s.status==='ROUND_RESULT'){s=advanceChoiceRound(s);continue;}const a=chooseChoiceAction(buildChoiceObservation(s,s.turn),rng);s=a.kind==='ARRANGE'?arrangeChoiceCards(s,s.turn,a.openIndex):a.kind==='PICK'?chooseChoiceCard(s,s.turn,a.selection):applyChoiceBet(s,s.turn,a);}return getChoiceResult(s);}
};
export const plugin=choiceHoldemPlugin;
export default choiceHoldemPlugin;
export function publicSeatResources(s:ChoiceState,_viewerId='human',_players:readonly Player[]=s.players){return s.players.map(p=>({id:p.id,name:p.name,resource:`${s.chips[p.id]} 筹码`,score:`◇${_players.find(current=>current.id===p.id)?.pieces.length??0}`}));}
export function publicPsychFacts(runtime:PluginRuntimeSnapshot,players:readonly Player[]):PublicPsychFact[]{const s=runtime.state as ChoiceState;return s.history.map(h=>({round:h.round,wins:h.winnerId?[h.winnerId]:[],losses:players.filter(p=>h.delta[p.id]!<0).map(p=>p.id),profit:{...h.delta},heavy:h.actions.filter(a=>a.kind==='RAISE'&&a.amount>=3).map(a=>a.actorId),cooperative:[]}));}
export function validateBurn(value:unknown,id:string,reason:string):boolean {const s=value as ChoiceState;return s?.gameId==='choiceHoldem'&&reason===`CHOICE_PEEK:${s.round}`&&canPeekChoice(s,id);}
