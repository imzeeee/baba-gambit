import {createElement} from 'react';
import type {MainMatchPlugin,PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import type {Player} from '../../types/game';
import type {PublicPsychFact} from '../../v3/psychology/runtime';
import {createSeededRng} from '../../utils/rng';
import View,{AmbidexBoard} from './View';
import {AB_META} from './data';
import {createAmbidex,buildAmbidexObservation,chooseAmbidexChoice,getAmbidexResult,validateAmbidexRuntime,getAmbidexLedger,getAmbidexPublicView,canScanAmbidex,type AmbidexState} from './engine';
export const plugin:MainMatchPlugin<AmbidexState>={id:'ambidex',name:'AB 博弈',title:'AB 博弈',subtitle:'色门隔离室与九号逃生门',kind:'MAIN_MATCH',archetype:'social',minPlayers:4,maxPlayers:8,View,metadata:AB_META,ruleSummary:AB_META.ruleSummary!,proposalTemplates:[],supportedProposals:[],createInitialState:createAmbidex,getAiDecision:(s,id,difficulty,rng=createSeededRng(`${s.rngSeed}:ab-choice:${s.round}:${id}`))=>chooseAmbidexChoice({...buildAmbidexObservation(s,id),difficulty},rng),getResult:getAmbidexResult,validateRuntime:(s,c)=>validateAmbidexRuntime(s,c.players,c.matchId),getPublicLedger:getAmbidexLedger,Replay:({runtime,viewerId})=>createElement(AmbidexBoard,{view:getAmbidexPublicView(runtime.state as AmbidexState,viewerId)})};
export {getAmbidexRecap as getRecap,getAmbidexPublicView as getPublicView,getAmbidexLedger as getPublicLedger} from './engine';
export {AB_QUICK as quickLook,AB_BOOK as rulebook,AB_LOOPHOLE as loophole} from './data';
export function publicSeatResources(s:AmbidexState){return s.players.map(p=>({id:p.id,name:p.name,resource:s.activeIds.includes(p.id)?`${s.bp[p.id]} BP${s.bp[p.id]!>=6&&s.bp[p.id]!<=8?' · 陷阱警戒':''}`:'本场退席',score:`诚信 ${s.integrity[p.id]}`}));}
export function publicPsychFacts(runtime:PluginRuntimeSnapshot,_players:readonly Player[]):PublicPsychFact[]{const s=runtime.state as AmbidexState;return s.history.map(h=>({round:h.round,wins:s.players.filter(p=>h.gains[p.id]!>0).map(p=>p.id),losses:s.players.filter(p=>h.gains[p.id]!<0).map(p=>p.id),profit:{...h.gains},heavy:h.pairs.flatMap(p=>p.members.filter((_id,i)=>p.choices[i]==='BETRAY')),cooperative:h.pairs.flatMap(p=>p.members.filter((_id,i)=>p.choices[i]==='ALLY'))}));}
export function validateBurn(value:unknown,id:string,reason:string){const s=value as AmbidexState;return s?.gameId==='ambidex'&&reason===`AB_SCAN:${s.round}`&&canScanAmbidex(s,id);}
export default plugin;
