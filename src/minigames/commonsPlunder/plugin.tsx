import type {MainMatchPlugin} from '../../v2/pluginTypes';
import MainGameView from '../../m3/MainGameView';
import {COMMONS_META} from '../../m3/metadata';
import {createNewMain,chooseNewMain,buildNewMainObservation,getNewMainResult,validateNewMainRuntime,type NewMainState} from '../../m3/mainEngine';
export const commonsPlunderPlugin:MainMatchPlugin<NewMainState>={...COMMONS_META,subtitle:'共筑、诱骗与公共池',archetype:'social',supportedProposals:['commons_pact','commons_trap'],proposalTemplates:COMMONS_META.proposalTemplates!,ruleSummary:COMMONS_META.ruleSummary!,metadata:COMMONS_META,
  View:p=><MainGameView {...p} gameId="commonsPlunder"/>,createInitialState:ctx=>createNewMain('commonsPlunder',ctx),getAiDecision:(s,id,difficulty,rng)=>chooseNewMain({...buildNewMainObservation(s,id),difficulty},rng??(()=>.5)),getResult:getNewMainResult,
  validateRuntime:(v,ctx)=>validateNewMainRuntime(v,ctx.players,ctx.matchId),onModifierMount:(ctx,modifier)=>({...ctx,modifier})};
