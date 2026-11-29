import type {MainMatchPlugin} from '../../v2/pluginTypes';
import MainGameView from '../../m3/MainGameView';
import {MEAN_META} from '../../m3/metadata';
import {createNewMain,chooseNewMain,buildNewMainObservation,getNewMainResult,validateNewMainRuntime,type NewMainState} from '../../m3/mainEngine';
export const goldenMeanPlugin:MainMatchPlugin<NewMainState>={...MEAN_META,subtitle:'迭代推理与高位锚定',archetype:'math',supportedProposals:['mean_anchor','mean_split'],proposalTemplates:MEAN_META.proposalTemplates!,ruleSummary:MEAN_META.ruleSummary!,metadata:MEAN_META,
  View:p=><MainGameView {...p} gameId="goldenMean"/>,createInitialState:ctx=>createNewMain('goldenMean',ctx),getAiDecision:(s,id,difficulty,rng)=>chooseNewMain({...buildNewMainObservation(s,id),difficulty},rng??(()=>.5)),getResult:getNewMainResult,
  validateRuntime:(v,ctx)=>validateNewMainRuntime(v,ctx.players,ctx.matchId),onModifierMount:(ctx,modifier)=>({...ctx,modifier})};
