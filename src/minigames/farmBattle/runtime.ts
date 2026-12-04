import {createElement} from 'react';
import type {MainMatchPlugin,PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import type {Player} from '../../types/game';
import type {PublicPsychFact} from '../../v3/psychology/runtime';
import {createSeededRng} from '../../utils/rng';
import View,{FarmBoard} from './View';
import {FARM_META} from './data';
import {createFarmBattle,buildFarmObservation,chooseFarmCard,getFarmResult,validateFarmRuntime,getFarmLedger,getFarmPublicView,canPeekFarm,type FarmState} from './engine';
export const plugin:MainMatchPlugin<FarmState>={id:'farmBattle',name:'决战农场',title:'决战农场',subtitle:'三人屋与六间清算',kind:'MAIN_MATCH',archetype:'social',minPlayers:4,maxPlayers:8,View,metadata:FARM_META,ruleSummary:FARM_META.ruleSummary!,proposalTemplates:[],supportedProposals:[],createInitialState:createFarmBattle,getAiDecision:(s,id,difficulty,rng=createSeededRng(`${s.rngSeed}:${s.round}:${id}`))=>chooseFarmCard({...buildFarmObservation(s,id),difficulty},rng),getResult:getFarmResult,validateRuntime:(s,c)=>validateFarmRuntime(s,c.players,c.matchId),getPublicLedger:getFarmLedger,Replay:({runtime,viewerId})=>createElement(FarmBoard,{view:getFarmPublicView(runtime.state as FarmState,viewerId)})};
export {getFarmRecap as getRecap,getFarmPublicView as getPublicView,getFarmLedger as getPublicLedger} from './engine';
export {FARM_QUICK as quickLook,FARM_BOOK as rulebook,FARM_LOOPHOLE as loophole} from './data';
export function publicSeatResources(s:FarmState){return s.players.map(p=>({id:p.id,name:p.name,resource:`已出战 ${s.played[p.id]}/6 间`,score:`${s.scores[p.id]} 分`}));}
export function publicPsychFacts(runtime:PluginRuntimeSnapshot,_players:readonly Player[]):PublicPsychFact[]{const s=runtime.state as FarmState;return s.history.map(h=>({round:h.round,wins:h.room.members.filter(id=>h.room.delta[id]===Math.max(...Object.values(h.room.delta))&&h.room.delta[id]!>0),losses:h.room.members.filter(id=>h.room.delta[id]===0),profit:{...h.delta},heavy:h.room.members.filter((_,i)=>h.room.cards[i]==='FOX'),cooperative:h.room.rule===1?[...h.room.members]:[]}));}
export function validateBurn(value:unknown,_id:string,reason:string){const s=value as FarmState;return s?.gameId==='farmBattle'&&s.players.find(p=>p.isHuman)?.id===_id&&reason===`FARM_FOX:${s.round}`&&currentTargets(s).some(id=>canPeekFarm(s,id));}
const currentTargets=(s:FarmState)=>s.schedule.find(r=>r.batch===s.round&&r.primary)?.members??[];
export default plugin;


