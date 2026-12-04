import {createElement} from 'react';
import type {MainMatchPlugin,PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import type {Player} from '../../types/game';
import type {PublicPsychFact} from '../../v3/psychology/runtime';
import {createSeededRng} from '../../utils/rng';
import View,{EdenBoard} from './View';
import {EDEN_META} from './data';
import {createEden,buildEdenObservation,chooseEdenApple,getEdenResult,validateEdenRuntime,getEdenLedger,getEdenPublicView,canPeekEden,type EdenState} from './engine';
export const plugin:MainMatchPlugin<EdenState>={id:'eden',name:'伊甸园游戏',title:'伊甸园游戏',subtitle:'密室苹果与失乐园账户',kind:'MAIN_MATCH',archetype:'social',minPlayers:4,maxPlayers:8,View,metadata:EDEN_META,ruleSummary:EDEN_META.ruleSummary!,proposalTemplates:[],supportedProposals:[],createInitialState:createEden,getAiDecision:(s,id,difficulty,rng=createSeededRng(`${s.rngSeed}:eden:${s.round}:${id}`))=>chooseEdenApple({...buildEdenObservation(s,id),difficulty},rng),getResult:getEdenResult,validateRuntime:(s,c)=>validateEdenRuntime(s,c.players,c.matchId),getPublicLedger:getEdenLedger,Replay:({runtime,viewerId})=>createElement(EdenBoard,{view:getEdenPublicView(runtime.state as EdenState,viewerId)})};
export {getEdenRecap as getRecap,getEdenPublicView as getPublicView,getEdenLedger as getPublicLedger} from './engine';
export {EDEN_QUICK as quickLook,EDEN_BOOK as rulebook,EDEN_LOOPHOLE as loophole} from './data';
export function publicSeatResources(s:EdenState){return s.players.map(p=>({id:p.id,name:p.name,resource:s.activeIds.includes(p.id)?'密室在席':'失乐园退席',score:`${s.balances[p.id]} 亿`}));}
export function publicPsychFacts(runtime:PluginRuntimeSnapshot,_players:readonly Player[]):PublicPsychFact[]{const s=runtime.state as EdenState;return s.history.map(h=>({round:h.round,wins:h.participants.filter(id=>h.delta[id]!>0),losses:h.participants.filter(id=>h.delta[id]!<0),profit:{...h.delta},heavy:h.soloRedId?[h.soloRedId]:[],cooperative:h.outcome==='ALL_RED'?[...h.participants]:[]}));}
export function validateBurn(value:unknown,id:string,reason:string){const s=value as EdenState;return s?.gameId==='eden'&&reason===`EDEN_RED:${s.round}`&&s.players.some(p=>p.id!==id&&canPeekEden(s,id,p.id));}
export default plugin;
