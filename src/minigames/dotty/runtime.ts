import type {DeathMatchPlugin,PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import type {Player} from '../../types/game';
import type {PublicPsychFact} from '../../v3/psychology/runtime';
import View,{DottyReplay} from './View';
import {DOTTY_META} from './data';
import {createDotty,guessDotty,advanceDotty,buildDottyObservation,chooseDottyGuess,getDottyResult,getDottyLedger,validateDottyRuntime,canPeekDotty,type DottyState} from './engine';
export {getDottyPublicView as getPublicView,getDottyLedger as getPublicLedger,getDottyRecap as getRecap} from './engine';
export {DOTTY_QUICK as quickLook,DOTTY_BOOK as rulebook,DOTTY_LOOPHOLE as loophole} from './data';
export const plugin:DeathMatchPlugin<DottyState>={...DOTTY_META,metadata:DOTTY_META,subtitle:'从室内看珠界，从塔顶看人心',archetype:'math',View,Replay:DottyReplay,createInitialState:createDotty,getAiDecision:(s,id,difficulty,rng=()=>.5)=>chooseDottyGuess({...buildDottyObservation(s,id),difficulty},rng),getResult:getDottyResult,getPublicLedger:getDottyLedger,validateRuntime:(s,ctx)=>validateDottyRuntime(s,ctx.players,ctx.matchId),simulate:(ctx,rng)=>{if(ctx.players.some(p=>p.isHuman))throw Error('真人参赛不能代打。');let s=createDotty(ctx);for(let i=0;i<70&&s.status!=='FINISHED';i++){if(s.status==='ROUND_RESULT')s=advanceDotty(s);else{const a=chooseDottyGuess(buildDottyObservation(s,s.turn),rng);s=guessDotty(s,s.turn,a.sum,a.source);}}return getDottyResult(s);}};
export default plugin;
export function publicSeatResources(s:DottyState,_viewer='human',players:readonly Player[]=s.players){return s.players.map(p=>({id:p.id,name:p.name,resource:`${s.wins[p.id]} / 2胜`,score:`塔顶${s.towerUsed[p.id]?'已用':'可用'} · ◇${players.find(a=>a.id===p.id)?.pieces.length??0}`}));}
export function publicPsychFacts(runtime:PluginRuntimeSnapshot,players:readonly Player[]):PublicPsychFact[]{const s=runtime.state as DottyState;return s.hands.map(h=>({round:h.round,wins:[h.winnerId],losses:players.filter(p=>p.id!==h.winnerId).map(p=>p.id),profit:Object.fromEntries(players.map(p=>[p.id,Number(p.id===h.winnerId)])),heavy:[],cooperative:[]}));}
export function validateBurn(value:unknown,id:string,reason:string){const s=value as DottyState;return s?.gameId==='dotty'&&reason===`DOTTY_BAND:${s.round}`&&canPeekDotty(s,id);}
