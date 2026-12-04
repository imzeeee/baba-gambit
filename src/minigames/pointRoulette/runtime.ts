import {createElement} from 'react';
import type {MainMatchPlugin,PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import type {Player} from '../../types/game';
import type {PublicPsychFact} from '../../v3/psychology/runtime';
import {createSeededRng} from '../../utils/rng';
import View,{PointBoard} from './View';
import {POINT_META} from './data';
import {createPointRoulette,buildPointObservation,choosePointAction,getPointResult,validatePointRuntime,getPointLedger,getPointPublicView,canPeekPoint,type PointState} from './engine';
export const plugin:MainMatchPlugin<PointState>={id:'pointRoulette',name:'点数俄罗斯轮盘',title:'点数俄罗斯轮盘',subtitle:'隐点、相邻线索与终局一枪',kind:'MAIN_MATCH',archetype:'bluff',minPlayers:4,maxPlayers:8,View,metadata:POINT_META,ruleSummary:POINT_META.ruleSummary!,proposalTemplates:[],supportedProposals:[],createInitialState:createPointRoulette,getAiDecision:(s,id,difficulty,rng=createSeededRng(`${s.rngSeed}:${s.serial}:${id}`))=>choosePointAction({...buildPointObservation(s,id),difficulty},rng),getResult:getPointResult,validateRuntime:(s,c)=>validatePointRuntime(s,c.players,c.matchId),getPublicLedger:getPointLedger,Replay:({runtime,viewerId})=>createElement(PointBoard,{view:getPointPublicView(runtime.state as PointState,viewerId)})};
export {getPointRecap as getRecap,getPointPublicView as getPublicView,getPointLedger as getPublicLedger} from './engine';
export {POINT_QUICK as quickLook,POINT_BOOK as rulebook,POINT_LOOPHOLE as loophole} from './data';
export function publicSeatResources(s:PointState){return s.seatOrder.map((id,i)=>({id,name:s.players.find(p=>p.id===id)!.name,resource:`抽签${i+1}号席`,score:s.hits[id]===undefined?'行动点封存':s.hits[id]?'响枪':'生还'}));}
export function publicPsychFacts(runtime:PluginRuntimeSnapshot,_players:readonly Player[]):PublicPsychFact[]{const s=runtime.state as PointState;return s.events.filter(e=>e.kind==='SHOT').map(e=>({round:e.step,wins:e.hit?[]:[e.actorId],losses:e.hit?[e.actorId]:[],profit:{},heavy:[],cooperative:[]}));}
export function validateBurn(value:unknown,id:string,reason:string){const s=value as PointState;return s?.gameId==='pointRoulette'&&reason===`POINT_CREDIT:${s.round}`&&s.players.some(p=>canPeekPoint(s,id,p.id));}
export default plugin;
