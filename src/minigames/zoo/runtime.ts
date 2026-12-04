import {createElement} from 'react';
import type {MainMatchPlugin,PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import type {Player} from '../../types/game';
import type {PublicPsychFact} from '../../v3/psychology/runtime';
import {createSeededRng} from '../../utils/rng';
import View,{ZooBoard} from './View';
import {ZOO_META} from './data';
import {createZoo,buildZooObservation,chooseZooBid,chooseZooColumn,getZooResult,validateZooRuntime,getZooLedger,getZooPublicView,canPeekZoo,ZOO_NAMES,type ZooState} from './engine';
export const plugin:MainMatchPlugin<ZooState>={id:'zoo',name:'动物园',title:'动物园',subtitle:'低价组入场，有序重力陈列',kind:'MAIN_MATCH',archetype:'math',minPlayers:4,maxPlayers:6,View,metadata:ZOO_META,ruleSummary:ZOO_META.ruleSummary!,proposalTemplates:[],supportedProposals:[],createInitialState:createZoo,getAiDecision:(s,id,difficulty,rng=createSeededRng(`${s.rngSeed}:${s.round}:${s.placements.length}:${id}`))=>{const o={...buildZooObservation(s,id),difficulty};return s.status==='BIDDING'?chooseZooBid(o,rng):chooseZooColumn(o,rng);},getResult:getZooResult,validateRuntime:(s,c)=>validateZooRuntime(s,c.players,c.matchId),getPublicLedger:getZooLedger,Replay:({runtime,viewerId})=>createElement(ZooBoard,{view:getZooPublicView(runtime.state as ZooState,viewerId)})};
export {getZooRecap as getRecap,getZooPublicView as getPublicView,getZooLedger as getPublicLedger} from './engine';
export {ZOO_QUICK as quickLook,ZOO_BOOK as rulebook,ZOO_LOOPHOLE as loophole} from './data';
export function publicSeatResources(s:ZooState){return s.players.map(p=>({id:p.id,name:p.name,resource:`目标首只 ${ZOO_NAMES[s.sequences[p.id]![0]]}`,score:`已摆${s.history.filter(h=>h.placerId===p.id).length*4}块`}));}
export function publicPsychFacts(runtime:PluginRuntimeSnapshot,_players:readonly Player[]):PublicPsychFact[]{const s=runtime.state as ZooState;return s.history.map(h=>({round:h.round,wins:[h.placerId],losses:s.players.filter(p=>p.id!==h.placerId).map(p=>p.id),profit:{[h.placerId]:4},heavy:[],cooperative:[]}));}
export function validateBurn(value:unknown,id:string,reason:string){const s=value as ZooState;return s?.gameId==='zoo'&&reason===`ZOO_PEEK:${s.round}`&&s.players.some(p=>p.id!==id&&canPeekZoo(s,id,p.id));}
export default plugin;
