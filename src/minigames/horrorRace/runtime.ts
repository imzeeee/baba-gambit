import {createElement}from 'react';
import type {MainMatchPlugin,PluginRuntimeSnapshot}from '../../v2/pluginTypes';
import type {Player}from '../../types/game';
import type {PublicPsychFact}from '../../v3/psychology/runtime';
import {createSeededRng}from '../../utils/rng';
import View,{HorrorBoard}from './View';
import {HORROR_META}from './data';
import {createHorrorRace,buildHorrorObservation,chooseHorrorAction,getHorrorResult,validateHorrorRuntime,getHorrorLedger,getHorrorPublicView,canPeekHorror,type HorrorState}from './engine';
export const plugin:MainMatchPlugin<HorrorState>={id:'horrorRace',name:'恐怖竞速',title:'恐怖竞速',subtitle:'高票作废，搭乘堆顶',kind:'MAIN_MATCH',archetype:'bluff',minPlayers:4,maxPlayers:8,View,metadata:HORROR_META,ruleSummary:HORROR_META.ruleSummary!,proposalTemplates:[],supportedProposals:[],createInitialState:createHorrorRace,getAiDecision:(s,id,difficulty,rng=createSeededRng(`${s.rngSeed}:horror:${s.round}:${id}`))=>chooseHorrorAction({...buildHorrorObservation(s,id),difficulty},rng),getResult:getHorrorResult,validateRuntime:(s,c)=>validateHorrorRuntime(s,c.players,c.matchId),getPublicLedger:getHorrorLedger,Replay:({runtime,viewerId})=>createElement(HorrorBoard,{view:getHorrorPublicView(runtime.state as HorrorState,viewerId)})};
export {getHorrorRecap as getRecap,getHorrorPublicView as getPublicView,getHorrorLedger as getPublicLedger}from './engine';
export {HORROR_QUICK as quickLook,HORROR_BOOK as rulebook,HORROR_LOOPHOLE as loophole}from './data';
export const publicSeatResources=(s:HorrorState,viewerId=s.humanId)=>getHorrorPublicView(s,viewerId).actors.map(p=>({id:p.id,name:p.name,resource:p.score===null?'应援积分封存':`应援 ${p.score} 分`,score:p.score===null?'两只应援封存':`${p.score} 分`}));
/** Observable coin influence, never secret-support gain, drives shared psychological updates. */
export function publicPsychFacts(runtime:PluginRuntimeSnapshot,_players:readonly Player[]):PublicPsychFact[]{const s=runtime.state as HorrorState;return s.history.map(h=>{const influence=Object.fromEntries(s.seatOrder.map(id=>[id,h.coins[id]!.filter((m,i)=>h.zones.some(z=>z.zone===h.allocations[id]![i]&&z.winner===m&&z.move!==null)).length]));return {round:h.round,wins:s.seatOrder.filter(id=>influence[id]!>0),losses:[],profit:influence,heavy:s.seatOrder.filter(id=>h.allocations[id]!.every(z=>z===3)),cooperative:[]};});}
export const validateBurn=(v:unknown,id:string,reason:string)=>{const s=v as HorrorState;return s?.gameId==='horrorRace'&&reason===`HORROR_SUPPORT:${s.round}`&&canPeekHorror(s,id);};
export default plugin;
