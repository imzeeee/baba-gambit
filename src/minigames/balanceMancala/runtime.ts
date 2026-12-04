import {createElement}from 'react';
import type {MainMatchPlugin,PluginRuntimeSnapshot}from '../../v2/pluginTypes';
import type {Player}from '../../types/game';
import type {PublicPsychFact}from '../../v3/psychology/runtime';
import {createSeededRng}from '../../utils/rng';
import View,{MancalaBoard}from './View';
import {MANCALA_META}from './data';
import {createBalanceMancala,buildMancalaObservation,chooseMancalaAction,getMancalaResult,validateMancalaRuntime,getMancalaLedger,getMancalaPublicView,canPreviewMancala,type MancalaState}from './engine';
export const plugin:MainMatchPlugin<MancalaState>={id:'balanceMancala',name:'平衡播棋',title:'平衡播棋',subtitle:'补短板，或捧杀领先者',kind:'MAIN_MATCH',archetype:'math',minPlayers:4,maxPlayers:8,View,metadata:MANCALA_META,ruleSummary:MANCALA_META.ruleSummary!,proposalTemplates:[],supportedProposals:[],createInitialState:createBalanceMancala,getAiDecision:(s,id,difficulty,rng=createSeededRng(`${s.rngSeed}:mancala:${s.round}:${id}`))=>chooseMancalaAction({...buildMancalaObservation(s,id),difficulty},rng),getResult:getMancalaResult,validateRuntime:(s,c)=>validateMancalaRuntime(s,c.players,c.matchId),getPublicLedger:getMancalaLedger,Replay:({runtime,viewerId})=>createElement(MancalaBoard,{view:getMancalaPublicView(runtime.state as MancalaState,viewerId)})};
export {getMancalaRecap as getRecap,getMancalaPublicView as getPublicView,getMancalaLedger as getPublicLedger}from './engine';
export {MANCALA_QUICK as quickLook,MANCALA_BOOK as rulebook,MANCALA_LOOPHOLE as loophole}from './data';
export const publicSeatResources=(s:MancalaState)=>s.players.map(p=>({id:p.id,name:p.name,resource:`极差积分 ${2*Math.min(...s.scores[p.id]!)-Math.max(...s.scores[p.id]!)}`,score:`红${s.scores[p.id]![0]}／蓝${s.scores[p.id]![1]}／绿${s.scores[p.id]![2]}`}));
export function publicPsychFacts(runtime:PluginRuntimeSnapshot,_players:readonly Player[]):PublicPsychFact[]{const s=runtime.state as MancalaState;return s.events.filter(h=>h.kind==='MOVE').map(h=>({round:h.step,wins:s.seatOrder.filter(id=>h.after[id]!>h.before[id]!),losses:s.seatOrder.filter(id=>h.after[id]!<h.before[id]!),profit:Object.fromEntries(s.seatOrder.map(id=>[id,h.after[id]!-h.before[id]!])),heavy:h.slotColor==='DEMON'?[h.actorId]:[],cooperative:[]}));}
export const validateBurn=(v:unknown,id:string,reason:string)=>{const s=v as MancalaState;return s?.gameId==='balanceMancala'&&reason===`MANCALA_PREVIEW:${s.round}`&&canPreviewMancala(s,id);};
export default plugin;
