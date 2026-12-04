import type {DeathMatchPlugin,PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import type {Player} from '../../types/game';
import type {PublicPsychFact} from '../../v3/psychology/runtime';
import View,{Bw2Replay} from './View';
import {BW2_META} from './data';
import {createBw2,buildBw2Observation,chooseBw2Bid,sealBw2Bid,revealBw2,advanceBw2,getBw2Result,getBw2Ledger,validateBw2Runtime,canPeekBw2,type Bw2State} from './engine';
export {getBw2PublicView as getPublicView,getBw2Ledger as getPublicLedger,getBw2Recap as getRecap} from './engine';
export {BW2_QUICK as quickLook,BW2_BOOK as rulebook,BW2_LOOPHOLE as loophole} from './data';
export const plugin:DeathMatchPlugin<Bw2State>={...BW2_META,metadata:BW2_META,subtitle:'九十九点，五盏灯，余数不入公账',archetype:'bluff',View,Replay:Bw2Replay,createInitialState:createBw2,getAiDecision:(s,id,difficulty,rng=()=>.5)=>chooseBw2Bid({...buildBw2Observation(s,id),difficulty},rng),getResult:getBw2Result,getPublicLedger:getBw2Ledger,validateRuntime:(s,ctx)=>validateBw2Runtime(s,ctx.players,ctx.matchId),simulate:(ctx,rng)=>{if(ctx.players.some(p=>p.isHuman))throw Error('真人参赛不能代打。');let s=createBw2(ctx);for(let i=0;i<50&&s.status!=='FINISHED';i++)s=s.status==='BIDDING'?sealBw2Bid(s,s.turn,chooseBw2Bid(buildBw2Observation(s,s.turn),rng)):s.status==='REVEAL'?revealBw2(s):advanceBw2(s);return getBw2Result(s);}};
export default plugin;
export function publicSeatResources(s:Bw2State,viewer='human',players:readonly Player[]=s.players){return s.players.map(p=>({id:p.id,name:p.name,resource:`${s.wins[p.id]} 胜 · ${s.lamps[p.id]}灯`,score:`${p.id===viewer?`余${s.balances[viewer]}点`:'余点封存'} · ◇${players.find(v=>v.id===p.id)?.pieces.length??0}`}));}
export function publicPsychFacts(runtime:PluginRuntimeSnapshot,players:readonly Player[]):PublicPsychFact[]{const s=runtime.state as Bw2State;return s.history.map(h=>({round:h.round,wins:h.winnerId?[h.winnerId]:[],losses:h.winnerId?players.filter(p=>p.id!==h.winnerId).map(p=>p.id):[],profit:{},heavy:[],cooperative:[],scoringHidden:true}));}
export function validateBurn(value:unknown,id:string,reason:string){try{const s=value as Bw2State,m=/^BW2_RANGE:(\d+)$/.exec(reason);return s?.gameId==='blackWhite2'&&!!m&&Number(m[1])===s.round&&canPeekBw2(s,id);}catch{return false;}}
