import {createElement} from 'react';
import type {MainMatchPlugin,PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import type {Player} from '../../types/game';
import type {PublicPsychFact} from '../../v3/psychology/runtime';
import {createSeededRng} from '../../utils/rng';
import View,{ZombieBoard} from './View';
import {ZOMBIE_META} from './data';
import {createZombieHunt,chooseZombieAction,buildZombieObservation,getZombiePublicView,getZombieLedger,getZombieResult,validateZombieRuntime,canScanZombie,type ZombieState} from './engine';
export const plugin:MainMatchPlugin<ZombieState>={id:'zombieHunt',name:'僵尸狩猎',title:'僵尸狩猎',subtitle:'七牌感染与最后一发',kind:'MAIN_MATCH',archetype:'social',minPlayers:4,maxPlayers:8,metadata:ZOMBIE_META,View,ruleSummary:ZOMBIE_META.ruleSummary!,proposalTemplates:[],supportedProposals:[],createInitialState:createZombieHunt,getAiDecision:(s,id,difficulty,rng=createSeededRng(`${s.rngSeed}:zombie:${s.round}:${id}`))=>chooseZombieAction({...buildZombieObservation(s,id),difficulty},rng),getResult:getZombieResult,validateRuntime:(s,c)=>validateZombieRuntime(s,c.players,c.matchId),getPublicLedger:getZombieLedger,Replay:({runtime,viewerId})=>createElement(ZombieBoard,{view:getZombiePublicView(runtime.state as ZombieState,viewerId)})};
export {getZombieRecap as getRecap,getZombiePublicView as getPublicView} from './engine';
export {ZOMBIE_QUICK as quickLook,ZOMBIE_BOOK as rulebook,ZOMBIE_LOOPHOLE as loophole} from './data';
export const publicSeatResources=(s:ZombieState,viewerId=s.humanId)=>getZombiePublicView(s,viewerId).actors.map(p=>({id:p.id,name:p.name,resource:p.alive?'在场 · 阵营封存':'局内退场',...(p.faction?{resource:p.faction==='ZOMBIE'?'僵尸':'人类',score:`${p.cards}张 · 第${p.rank}`}:{})}));
/** Other rooms reveal casualties only; no infection, card balance or minority count enters shared cognition. */
export const publicPsychFacts=(runtime:PluginRuntimeSnapshot,_players:readonly Player[]):PublicPsychFact[]=>{const s=runtime.state as ZombieState;return s.history.map(h=>({round:h.round,wins:[],losses:h.publicDeaths.map(d=>d.id),profit:{},heavy:[],cooperative:[],scoringHidden:true}));};
export const validateBurn=(value:unknown,id:string,reason:string)=>{const s=value as ZombieState;return s?.gameId==='zombieHunt'&&reason===`ZOMBIE_SCAN:${s.round}`&&canScanZombie(s,id);};
