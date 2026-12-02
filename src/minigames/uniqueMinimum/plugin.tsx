import type {MainMatchPlugin} from '../../v2/pluginTypes';
import {UNIQUE_META} from './data';
export {UNIQUE_META,UNIQUE_QUICK_LOOK} from './data';
import UniqueMinimumView,{UniqueBoard} from './View';
import {createUniqueMinimum,chooseUniqueOffer,chooseUniqueChoice,buildUniqueObservation,buildUniquePublicView,getUniqueResult,getUniqueLedger,validateUniqueRuntime,upgradeUniqueRuntime,type UniqueState} from './engine';

export const uniqueMinimumPlugin:MainMatchPlugin<UniqueState>={id:UNIQUE_META.id,name:UNIQUE_META.name,title:UNIQUE_META.title,subtitle:'亮二锁一 · 撞号清算',kind:'MAIN_MATCH',archetype:'math',minPlayers:4,maxPlayers:8,
  supportedProposals:['unique_escort','unique_collision'],proposalTemplates:UNIQUE_META.proposalTemplates!,ruleSummary:UNIQUE_META.ruleSummary!,metadata:UNIQUE_META,View:UniqueMinimumView,
  createInitialState:createUniqueMinimum,getAiDecision:(s,id,difficulty,rng=()=>.5)=>s.status==='OFFER'?chooseUniqueOffer({...buildUniqueObservation(s,id),difficulty},rng):chooseUniqueChoice({...buildUniqueObservation(s,id),difficulty},rng),
  getResult:getUniqueResult,validateRuntime:(v,ctx)=>validateUniqueRuntime(v,ctx.players,ctx.matchId),upgradeRuntime:upgradeUniqueRuntime,getPublicLedger:getUniqueLedger,
  Replay:({runtime,viewerId})=><UniqueBoard data={buildUniquePublicView(runtime.state as UniqueState,viewerId)}/>};
