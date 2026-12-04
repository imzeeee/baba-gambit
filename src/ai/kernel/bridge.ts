import type {PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import type {Player} from '../../types/game';
import type {LedgerFrame} from '../../v3/ledger';
import type {RoundRecap} from '../../v341/recapTypes';
import {readProfiler,observeAction,profileMetrics} from './profiler';
import type {ProfilerState,ProfileMetrics,MetricName} from './types';

export function brainProfile(runtime?:PluginRuntimeSnapshot,players:readonly Player[]=[]):ProfilerState {
 const saved=(runtime?.ui?.aiKernel as {profile?:unknown}|undefined)?.profile;
 return readProfiler(saved??players.find(p=>p.isHuman)?.aiBrain?.profile);
}
export function brainPlayers(players:readonly Player[],profile:ProfilerState,round?:number,schedule?:Record<string,ProfilerState|ProfileMetrics>):Player[]{return players.map(p=>{const history={...p.aiBrain?.profilesByRound,...schedule};if(round!==undefined&&!history[String(round)])history[String(round)]=profileMetrics(profile);return {...p,aiBrain:{enabled:true,...(p.aiBrain?.legacyThroughRound?{legacyThroughRound:p.aiBrain.legacyThroughRound}:{}),profile:readProfiler(profile),...(Object.keys(history).length?{profilesByRound:history}:{})}};});}
/** The bridge accepts an already public projection, never an engine checkpoint. */
export function observePublicFrame(profile:ProfilerState,frame:LedgerFrame,recap:RoundRecap|null,humanId='human'):ProfilerState {
 let next=readProfiler(profile);if(!recap)return next;
 for(const e of frame.events){if(e.actorId!==humanId||e.round>recap.round)continue;
  const values:Partial<Record<MetricName,number>>={};
  if(['raise','bet','bid'].includes(e.kind)){values.aggressionRate=e.kind==='raise'?1:e.value===0?0:e.max&&e.value!==undefined?Math.min(1,e.value/e.max):.5;values.conservatismRate=e.value===0?1:0;}
  if(['fold','alone'].includes(e.kind)){values.conservatismRate=1;values.aggressionRate=0;}
  if(['capture','play','guess','contact'].includes(e.kind)){values.aggressionRate=e.kind==='capture'?1:.5;values.conservatismRate=0;}
  if(['pact_broken','plunder','pact_kept','cooperate'].includes(e.kind))values.betrayalRate=['pact_broken','plunder'].includes(e.kind)?1:0;
  if(e.profileProof){if(e.profileProof.bluff!==undefined)values.bluffRate=Number(e.profileProof.bluff);if(e.profileProof.trap!==undefined)values.trapRate=Number(e.profileProof.trap);}
  if(Object.keys(values).length)next=observeAction(next,{id:`${frame.matchId}:${e.id}`,gameId:frame.gameId,round:e.round,visibility:e.profileProof?'revealed':'public',values});
 }
 // A settlement is not itself a player action: spectators and sealed losers add no sample.
 return next;
}
const listeners=new Set<()=>void>();let inspection={gameId:'',profile:readProfiler(undefined)};
export const getBrainInspection=()=>inspection;
export const subscribeBrainInspection=(fn:()=>void)=>{listeners.add(fn);return()=>{listeners.delete(fn);};};
export function publishBrainInspection(gameId:string,profile:ProfilerState){if(inspection.gameId===gameId&&JSON.stringify(inspection.profile)===JSON.stringify(profile))return;inspection={gameId,profile:readProfiler(profile)};listeners.forEach(fn=>fn());}
export function attachBrain(runtime:PluginRuntimeSnapshot,players:readonly Player[],profile=brainProfile(runtime,players)):PluginRuntimeSnapshot {
 let s=runtime.state as {players?:Player[];initialPlayers?:Player[];round?:number};
 // Legacy handkerchief plans were sealed under the old policy; replay those rounds unchanged.
 if(runtime.pluginId==='handkerchief'&&s?.initialPlayers?.some(p=>!p.aiBrain?.enabled)){const legacyThroughRound=s.round??1,mark=(list:Player[])=>list.map(p=>({...p,aiBrain:{enabled:true as const,profile:readProfiler(profile),legacyThroughRound}}));s={...s,players:mark(s.players??[]),initialPlayers:mark(s.initialPlayers)};}
 const schedule=Object.assign({},...players.map(p=>p.aiBrain?.profilesByRound??{}),...(s?.players??[]).map(p=>p.aiBrain?.profilesByRound??{}));if(!schedule[String(s?.round??1)])schedule[String(s?.round??1)]=profileMetrics(profile);
 return {...runtime,state:Array.isArray(s?.players)?{...s,players:brainPlayers(s.players,profile,s.round??1,schedule),...(Array.isArray(s.initialPlayers)?{initialPlayers:brainPlayers(s.initialPlayers,profile,s.round??1,schedule)}:{})}:runtime.state,ui:{...runtime.ui,aiKernel:{version:1,profile:readProfiler(profile)}}};
}
export {profileMetrics};
/** Intersection, never union: human-only peeks/bids/votes cannot train an NPC. */
export function universallyPublicFrame(frames:readonly LedgerFrame[]):LedgerFrame {
 const first=frames[0];if(!first)return {gameId:'unknown',matchId:'unknown',round:0,actors:[],events:[]};
 return {...first,events:first.events.filter(e=>frames.every(f=>f.events.some(other=>JSON.stringify(other)===JSON.stringify(e))))};
}
