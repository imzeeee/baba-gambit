import type {MainMatchPlugin} from '../../v2/pluginTypes';
import {SMUGGLING_META} from './data';
import SmugglingView,{SmugglingBoard} from './View';
import {createSmuggling,buildSmugglingObservation,chooseSmugglingLoad,chooseSmugglingInspection,buildSmugglingPublicView,getSmugglingLedger,getSmugglingResult,validateSmugglingRuntime,type SmugglingState} from './engine';
export {SMUGGLING_META};
export const smugglingPlugin:MainMatchPlugin<SmugglingState>={...SMUGGLING_META,subtitle:'封箱、查扣、暗线交易',archetype:'bluff',metadata:SMUGGLING_META,View:SmugglingView,supportedProposals:['smuggle_cover','smuggle_tip'],proposalTemplates:SMUGGLING_META.proposalTemplates!,ruleSummary:SMUGGLING_META.ruleSummary!,
  createInitialState:createSmuggling,getAiDecision:(s,id,difficulty,rng=()=>.5)=>{const o={...buildSmugglingObservation(s,id),difficulty};return o.role==='SMUGGLER'?chooseSmugglingLoad(o,rng):chooseSmugglingInspection(o,rng);},getResult:getSmugglingResult,validateRuntime:(s,c)=>validateSmugglingRuntime(s,c.players,c.matchId),getPublicLedger:getSmugglingLedger,
  Replay:({runtime,viewerId})=><SmugglingBoard view={buildSmugglingPublicView(runtime.state as SmugglingState,viewerId)}/>};
