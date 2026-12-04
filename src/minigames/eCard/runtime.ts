import type {DeathMatchPlugin,PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import type {Player} from '../../types/game';
import type {PublicPsychFact} from '../../v3/psychology/runtime';
import View,{ECardReplay} from './View';
import {E_CARD_META} from './data';
import {createECard,buildECardObservation,chooseECardAction,setECardStake,selectECard,revealECard,advanceECard,getECardResult,getECardLedger,validateECardRuntime,canPeekECard,eCardPeekReason,type ECardState} from './engine';
export {E_CARD_RULES,E_CARD_QUICK_LOOK as quickLook,E_CARD_RULEBOOK as rulebook,E_CARD_LOOPHOLE as loophole} from './data';
export {getECardRecap as getRecap,getECardLedger as getPublicLedger,getECardPublicView as getPublicView} from './engine';
export const eCardPlugin:DeathMatchPlugin<ECardState>={...E_CARD_META,subtitle:'六轮换边，五倍压注',archetype:'bluff',metadata:E_CARD_META,View,Replay:ECardReplay,createInitialState:createECard,getAiDecision:(state,id,difficulty,rng=()=>.5)=>chooseECardAction({...buildECardObservation(state,id),difficulty},rng),getResult:getECardResult,validateRuntime:(state,ctx)=>validateECardRuntime(state,ctx.players,ctx.matchId),getPublicLedger:getECardLedger,
 simulate:(ctx,rng)=>{if(ctx.players.some(p=>p.isHuman))throw Error('真人席位不可代打。');let s=createECard(ctx);for(let i=0;i<180&&s.status!=='FINISHED';i++){if(s.status==='REVEAL'){s=revealECard(s);continue;}if(['DUEL_RESULT','ROUND_RESULT'].includes(s.status)){s=advanceECard(s);continue;}const action=chooseECardAction(buildECardObservation(s,s.turn),rng);s=action.kind==='STAKE'?setECardStake(s,s.turn,action.amount):selectECard(s,s.turn,action.index);}return getECardResult(s);}
};
export const plugin=eCardPlugin;
export default plugin;
export function publicSeatResources(s:ECardState,_viewerId='human',players:readonly Player[]=s.players){return s.players.map(p=>({id:p.id,name:p.name,resource:`${s.chips[p.id]} 筹码`,score:`${p.id===s.emperorId?'皇帝':'奴隶'} · ◇${players.find(v=>v.id===p.id)?.pieces.length??0}`}));}
export function publicPsychFacts(runtime:PluginRuntimeSnapshot,players:readonly Player[]):PublicPsychFact[]{const s=runtime.state as ECardState;return s.history.map(h=>({round:h.event,wins:h.winnerId?[h.winnerId]:[],losses:players.filter(p=>h.delta[p.id]!<0).map(p=>p.id),profit:{...h.delta},heavy:h.stake>=4?[h.slaveId]:[],cooperative:[]}));}
export function validateBurn(value:unknown,id:string,reason:string):boolean{const s=value as ECardState;return s?.gameId==='eCard'&&s.players.some(p=>p.id===id)&&reason===eCardPeekReason(s)&&canPeekECard(s,id);}
