import type {MainMatchPlugin,PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import type {Player} from '../../types/game';
import type {PublicPsychFact} from '../../v3/psychology/runtime';
import View from './View';
import {HEAVY_META} from './data';
import {createHeavyThirteen,buildHeavyObservation,chooseHeavyChoice,chooseHeavyPass,getHeavyResult,validateHeavyRuntime,getHeavyLedger,getHeavyRecap,canPeekHeavy,type HeavyState} from './engine';
import {createSeededRng} from '../../utils/rng';
import {createElement} from 'react';
import {HeavyBoard} from './View';
import {getHeavyPublicView} from './engine';
export const heavyThirteenPlugin:MainMatchPlugin<HeavyState>={id:'heavyThirteen',name:'沉重 13',title:'沉重 13',subtitle:'三色托盘与逆序落石',kind:'MAIN_MATCH',archetype:'math',minPlayers:4,maxPlayers:8,View,metadata:HEAVY_META,ruleSummary:HEAVY_META.ruleSummary!,proposalTemplates:HEAVY_META.proposalTemplates!,supportedProposals:['heavy_safe','heavy_delay'],createInitialState:createHeavyThirteen,getAiDecision:(s,id,difficulty,rng=createSeededRng(`${s.rngSeed}:${s.round}:${id}`))=>{const o={...buildHeavyObservation(s,id),difficulty};return s.status==='SUBMIT'?chooseHeavyChoice(o,rng):chooseHeavyPass(o,rng);},getResult:getHeavyResult,validateRuntime:(s,c)=>validateHeavyRuntime(s,c.players,c.matchId),getPublicLedger:getHeavyLedger,onModifierMount:(ctx,modifier)=>({...ctx,modifier})};
heavyThirteenPlugin.Replay=({runtime,viewerId})=>createElement(HeavyBoard,{view:getHeavyPublicView(runtime.state as HeavyState,viewerId)});
export const plugin=heavyThirteenPlugin;
export const getRecap=getHeavyRecap;
export {getHeavyPublicView as getPublicView,getHeavyLedger as getPublicLedger} from './engine';
export {HEAVY_QUICK_LOOK as quickLook,HEAVY_RULEBOOK as rulebook,HEAVY_LOOPHOLE as loophole} from './data';
export default heavyThirteenPlugin;
export function publicSeatResources(s:HeavyState,_viewerId='human',_players:readonly Player[]=s.players){return s.players.map(p=>({id:p.id,name:p.name,resource:`${s.penalties[p.id]} 罚分`,score:`◇${_players.find(current=>current.id===p.id)?.pieces.length??0}`}));}
export function publicPsychFacts(runtime:PluginRuntimeSnapshot,players:readonly Player[]):PublicPsychFact[]{const s=runtime.state as HeavyState;return s.history.map(h=>({round:h.round,wins:Object.values(h.penalties).some(n=>n>0)?players.filter(p=>h.penalties[p.id]===0).map(p=>p.id):[],losses:players.filter(p=>h.penalties[p.id]!>0).map(p=>p.id),profit:Object.fromEntries(players.map(p=>[p.id,-h.penalties[p.id]!])),heavy:players.filter(p=>h.choices[p.id]!.rock>=5).map(p=>p.id),cooperative:h.passOrder.filter(id=>s.keptPacts.some(p=>p.round===h.round&&s.contracts.some(c=>c.id===p.contractId&&c.members.includes(id))))}));}
export function validateBurn(value:unknown,id:string,reason:string):boolean{const s=value as HeavyState;return s?.gameId==='heavyThirteen'&&reason===`HEAVY_PEEK:${s.round}`&&s.players.some(p=>p.id===id)&&s.players.some(p=>canPeekHeavy(s,id,p.id));}
