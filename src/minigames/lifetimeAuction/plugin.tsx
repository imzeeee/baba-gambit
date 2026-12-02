import type {MainMatchPlugin} from '../../v2/pluginTypes';
import {createLifetimeAuction,buildLifetimeObservation,chooseLifetimeBid,getLifetimeResult,validateLifetimeRuntime,buildLifetimeLedgerFrame,type LifetimeState} from './engine';
import LifetimeAuctionView,{LifetimeSnapshot} from './View';
import {LIFETIME_META} from './data';
export {LIFETIME_META};
export const lifetimeAuctionPlugin:MainMatchPlugin<LifetimeState>={...LIFETIME_META,subtitle:'六百秒，十轮清算',archetype:'bluff',supportedProposals:['time_yield','time_pressure'],proposalTemplates:LIFETIME_META.proposalTemplates!,ruleSummary:LIFETIME_META.ruleSummary!,metadata:LIFETIME_META,View:LifetimeAuctionView,
  Replay:({runtime,viewerId})=><LifetimeSnapshot state={runtime.state as LifetimeState} viewerId={viewerId}/>,getPublicLedger:buildLifetimeLedgerFrame,
  createInitialState:createLifetimeAuction,getAiDecision:(s,id,difficulty,rng)=>chooseLifetimeBid({...buildLifetimeObservation(s,id),difficulty},rng??(()=>.5)),getResult:getLifetimeResult,
  validateRuntime:(s,ctx)=>validateLifetimeRuntime(s,ctx.players,ctx.matchId)};
