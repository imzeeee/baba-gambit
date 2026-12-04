import {createElement} from 'react';
import type {DeathMatchPlugin} from '../../v2/pluginTypes';
import type {PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import type {Player} from '../../types/game';
import type {PublicPsychFact} from '../../v3/psychology/runtime';
import View,{BuckshotBoard} from './View';
import {BUCKSHOT_META} from './data';
import {createBuckshot,buildBuckshotObservation,chooseBuckshotAction,applyBuckshotAction,advanceBuckshot,canPeekBuckshot,getBuckshotPublicView,getBuckshotLedger,getBuckshotRecap,getBuckshotResult,validateBuckshotRuntime,type BuckshotState} from './engine';
export {quickLook,rulebook} from './data';
export {getBuckshotRecap as getRecap,getBuckshotLedger as getPublicLedger,getBuckshotPublicView as getPublicView};
export const buckshotRoulettePlugin:DeathMatchPlugin<BuckshotState>={...BUCKSHOT_META,metadata:BUCKSHOT_META,subtitle:'实空概率与九件桌面道具',archetype:'bluff',View,createInitialState:createBuckshot,getAiDecision:(s,id,difficulty,rng)=>chooseBuckshotAction({...buildBuckshotObservation(s,id),difficulty},rng),validateRuntime:(s,c)=>validateBuckshotRuntime(s,c.players,c.matchId),getResult:getBuckshotResult,getPublicLedger:getBuckshotLedger,Replay:({runtime,viewerId})=>createElement(BuckshotBoard,{view:getBuckshotPublicView(runtime.state as BuckshotState,viewerId)}),
 simulate:ctx=>{if(ctx.players.some(p=>p.isHuman))throw Error('玩家参与时不能代打。');let s=createBuckshot(ctx);for(let i=0;i<5000&&s.status!=='FINISHED';i++)s=s.status==='PLAYING'?applyBuckshotAction(s,s.turn,chooseBuckshotAction(buildBuckshotObservation(s,s.turn))):advanceBuckshot(s);return getBuckshotResult(s);}};
export const plugin=buckshotRoulettePlugin;
export default plugin;
export function publicSeatResources(s:BuckshotState,_viewerId='human',_players:readonly Player[]=s.players){return s.players.map(p=>({id:p.id,name:p.name,resource:`${s.hp[p.id]} 电`,score:`${s.wins[p.id]} 胜`}));}
export function publicPsychFacts(runtime:PluginRuntimeSnapshot,players:readonly Player[]):PublicPsychFact[]{const s=runtime.state as BuckshotState;return s.history.map(h=>{const profit=Object.fromEntries(players.map(p=>[p.id,h.hpAfter[p.id]!-h.hpBefore[p.id]!]));return {round:h.event,wins:h.winnerId?[h.winnerId]:players.filter(p=>profit[p.id]!>0).map(p=>p.id),losses:players.filter(p=>profit[p.id]!<0).map(p=>p.id),profit,heavy:h.kind==='SHOT'&&h.damage===2?[h.actorId]:[],cooperative:[]};});}
export function validateBurn(value:unknown,id:string,reason:string):boolean {const s=value as BuckshotState;return s?.gameId==='buckshotRoulette'&&s.players.some(p=>p.id===id)&&reason===`BR_PEEK:${s.round}:${s.load}:${s.cursor}`&&canPeekBuckshot(s,id);}
