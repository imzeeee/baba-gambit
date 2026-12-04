import {createElement} from 'react';
import type {DeathMatchPlugin,PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import type {Player} from '../../types/game';
import type {PublicPsychFact} from '../../v3/psychology/runtime';
import View,{Roulette24Board} from './View';
import {R24_META} from './data';
import {createRoulette24,plantRoulette24,seededRoulette24Plants,actRoulette24,chooseRoulette24Action,buildRoulette24Observation,getRoulette24Result,validateRoulette24Runtime,getRoulette24Ledger,getRoulette24PublicView,canScanRoulette24,type Roulette24State} from './engine';
export const plugin:DeathMatchPlugin<Roulette24State>={...R24_META,metadata:R24_META,subtitle:'二十四孔与五跳杠杆',archetype:'bluff',View,createInitialState:createRoulette24,getAiDecision:(s,id,difficulty,rng=()=>.5)=>chooseRoulette24Action({...buildRoulette24Observation(s,id),difficulty},rng),getResult:getRoulette24Result,validateRuntime:(s,c)=>validateRoulette24Runtime(s,c.players,c.matchId),getPublicLedger:getRoulette24Ledger,Replay:({runtime,viewerId})=>createElement(Roulette24Board,{view:getRoulette24PublicView(runtime.state as Roulette24State,viewerId)}),simulate:(ctx,rng)=>{let s=createRoulette24(ctx);if(s.status==='PLANTING')s=plantRoulette24(s,s.turn,seededRoulette24Plants(s.rngSeed,s.turn));for(let i=0;i<160&&s.status!=='FINISHED';i++)s=actRoulette24(s,s.turn,chooseRoulette24Action(buildRoulette24Observation(s,s.turn),rng));return getRoulette24Result(s);}};
export {getRoulette24Recap as getRecap,getRoulette24PublicView as getPublicView} from './engine';
export {R24_QUICK as quickLook,R24_BOOK as rulebook,R24_LOOPHOLE as loophole} from './data';
export const publicSeatResources=(s:Roulette24State)=>s.players.map(p=>({id:p.id,name:p.name,resource:`${s.chips[p.id]} 筹码`,score:`${s.hits[p.id]} 次响枪`}));
export const publicPsychFacts=(runtime:PluginRuntimeSnapshot,_players:readonly Player[]):PublicPsychFact[]=>{const s=runtime.state as Roulette24State;return s.history.map(h=>({round:h.serial,wins:h.winnerId?[h.winnerId]:[],losses:s.players.filter(p=>h.delta[p.id]!<0).map(p=>p.id),profit:{...h.delta},heavy:[],cooperative:[]}));};
export const validateBurn=(value:unknown,id:string,reason:string)=>{const s=value as Roulette24State;return s?.gameId==='roulette24'&&reason===`R24_SCAN:${s.step+1}`&&canScanRoulette24(s,id);};

