import {createElement} from 'react';
import type {MainMatchPlugin,PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import type {Player} from '../../types/game';
import type {PublicPsychFact} from '../../v3/psychology/runtime';
import {createSeededRng} from '../../utils/rng';
import View,{LiarBoard} from './View';
import {LIAR_META} from './data';
import {createLiarsDeck,buildLiarObservation,chooseLiarAction,getLiarResult,validateLiarRuntime,getLiarLedger,getLiarPublicView,canPeekLiar,type LiarState} from './engine';
export const plugin:MainMatchPlugin<LiarState>={id:'liarsDeck',name:'骗子牌',title:'骗子牌',subtitle:'主牌、恶魔与六孔弹巢',kind:'MAIN_MATCH',archetype:'bluff',minPlayers:4,maxPlayers:6,View,metadata:LIAR_META,ruleSummary:LIAR_META.ruleSummary!,proposalTemplates:[],supportedProposals:[],createInitialState:createLiarsDeck,getAiDecision:(s,id,difficulty,rng=createSeededRng(`${s.rngSeed}:${s.round}:${s.serial}:${id}`))=>chooseLiarAction({...buildLiarObservation(s,id),difficulty},rng),getResult:getLiarResult,validateRuntime:(s,c)=>validateLiarRuntime(s,c.players,c.matchId),getPublicLedger:getLiarLedger,Replay:({runtime,viewerId})=>createElement(LiarBoard,{view:getLiarPublicView(runtime.state as LiarState,viewerId)})};
export {getLiarRecap as getRecap,getLiarPublicView as getPublicView,getLiarLedger as getPublicLedger} from './engine';
export {LIAR_QUICK as quickLook,LIAR_BOOK as rulebook,LIAR_LOOPHOLE as loophole} from './data';
export function publicSeatResources(s:LiarState){return s.players.map(p=>({id:p.id,name:p.name,resource:s.activeIds.includes(p.id)?`${s.hands[p.id]!.length} 张 · 死率 1/${6-s.pulls[p.id]!}`:'本场退席',score:`${s.scores[p.id]} 核验分`}));}
export function publicPsychFacts(runtime:PluginRuntimeSnapshot,_players:readonly Player[]):PublicPsychFact[]{const s=runtime.state as LiarState;return s.history.map(h=>({round:h.round,wins:[h.winnerId],losses:h.shots.map(t=>t.actorId),profit:Object.fromEntries(h.shots.map(t=>[t.actorId,t.died?-3:-1])),heavy:h.devil?[h.authorId]:[],cooperative:[]}));}
export function validateBurn(value:unknown,id:string,reason:string){const s=value as LiarState;return s?.gameId==='liarsDeck'&&reason===`LIAR_CHECK:${s.round}`&&canPeekLiar(s,id);}
export default plugin;
