import {createElement} from 'react';
import type {MainMatchPlugin,PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import type {Player} from '../../types/game';
import type {PublicPsychFact} from '../../v3/psychology/runtime';
import {createSeededRng} from '../../utils/rng';
import View,{StockBoard} from './View';
import {STOCK_META} from './data';
import {createMysteryStock,buildStockObservation,chooseStockPlan,getStockResult,validateStockRuntime,getStockLedger,getStockPublicView,canBurnStock,type StockState} from './engine';
export const plugin:MainMatchPlugin<StockState>={id:'mysteryStock',name:'神秘股市',title:'神秘股市',subtitle:'七股独立公式与隐匿交易',kind:'MAIN_MATCH',archetype:'math',minPlayers:4,maxPlayers:8,View,metadata:STOCK_META,ruleSummary:STOCK_META.ruleSummary!,proposalTemplates:[],supportedProposals:[],createInitialState:createMysteryStock,getAiDecision:(s,id,difficulty,rng=createSeededRng(`${s.rngSeed}:${s.round}:${id}`))=>chooseStockPlan({...buildStockObservation(s,id),difficulty},rng),getResult:getStockResult,validateRuntime:(s,c)=>validateStockRuntime(s,c.players,c.matchId),getPublicLedger:getStockLedger,Replay:({runtime,viewerId})=>createElement(StockBoard,{view:getStockPublicView(runtime.state as StockState,viewerId)})};
export {getStockRecap as getRecap,getStockPublicView as getPublicView,getStockLedger as getPublicLedger} from './engine';
export {STOCK_QUICK as quickLook,STOCK_BOOK as rulebook,STOCK_LOOPHOLE as loophole} from './data';
export function publicSeatResources(s:StockState){const view=getStockPublicView(s,s.players.find(p=>p.isHuman)!.id);return view.actors.map(p=>({id:p.id,name:p.name,resource:p.assets===null?'资产金额封存':`${p.assets} 资产`,score:`第${p.rank}名`}));}
export function publicPsychFacts(runtime:PluginRuntimeSnapshot,_players:readonly Player[]):PublicPsychFact[]{const s=runtime.state as StockState;return s.history.map(h=>({round:h.round,wins:h.ranks.slice(0,1),losses:h.ranks.slice(-1),profit:{},heavy:[],cooperative:[]}));}
export function validateBurn(value:unknown,id:string,reason:string){const s=value as StockState;return s?.gameId==='mysteryStock'&&[`STOCK_FORMULA:${s.round}`,`STOCK_CASH:${s.round}`].includes(reason)&&canBurnStock(s,id);}
export default plugin;
