import {createElement} from 'react';
import type {MainMatchPlugin,PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import type {Player} from '../../types/game';
import type {PublicPsychFact} from '../../v3/psychology/runtime';
import {createSeededRng} from '../../utils/rng';
import View,{NegativeBoard} from './View';
import {NEGATIVE_META} from './data';
import {createNegativeAuction,buildNegativeObservation,chooseNegativeAction,getNegativeResult,validateNegativeRuntime,getNegativeLedger,getNegativePublicView,negativeScore,canPeekNegative,type NegativeState} from './engine';
export const plugin:MainMatchPlugin<NegativeState>={id:'negativeAuction',name:'负数拍卖',title:'负数拍卖',subtitle:'拒收、连号与筹码清算',kind:'MAIN_MATCH',archetype:'math',minPlayers:4,maxPlayers:8,View,metadata:NEGATIVE_META,ruleSummary:NEGATIVE_META.ruleSummary!,proposalTemplates:[],supportedProposals:[],createInitialState:createNegativeAuction,getAiDecision:(s,id,difficulty,rng=createSeededRng(`${s.rngSeed}:negative-ai:${s.round}:${s.serial}:${id}`))=>chooseNegativeAction({...buildNegativeObservation(s,id),difficulty},rng),getResult:getNegativeResult,validateRuntime:(s,c)=>validateNegativeRuntime(s,c.players,c.matchId),getPublicLedger:getNegativeLedger,Replay:({runtime,viewerId})=>createElement(NegativeBoard,{view:getNegativePublicView(runtime.state as NegativeState,viewerId)})};
export {getNegativeRecap as getRecap,getNegativePublicView as getPublicView,getNegativeLedger as getPublicLedger} from './engine';
export {NEGATIVE_QUICK as quickLook,NEGATIVE_BOOK as rulebook,NEGATIVE_LOOPHOLE as loophole} from './data';
export function publicSeatResources(s:NegativeState){return s.players.map(p=>({id:p.id,name:p.name,resource:`${s.chips[p.id]} 筹码 · ${s.cards[p.id]!.length} 张`,score:`${negativeScore(s.cards[p.id]!,s.chips[p.id]!)} 分`}));}
export function publicPsychFacts(runtime:PluginRuntimeSnapshot,_players:readonly Player[]):PublicPsychFact[]{const s=runtime.state as NegativeState;return s.history.map(h=>({round:h.round,wins:h.scores[h.takerId]!>h.beforeScores[h.takerId]!?[h.takerId]:[],losses:s.players.filter(p=>h.scores[p.id]!<h.beforeScores[p.id]!).map(p=>p.id),profit:Object.fromEntries(s.players.map(p=>[p.id,h.scores[p.id]!-h.beforeScores[p.id]!])),heavy:[],cooperative:[]}));}
export function validateBurn(value:unknown,id:string,reason:string){const s=value as NegativeState;return s?.gameId==='negativeAuction'&&reason===`NEGATIVE_GAP:${s.round}`&&(canPeekNegative(s,id,-1)||canPeekNegative(s,id,1));}
export default plugin;
