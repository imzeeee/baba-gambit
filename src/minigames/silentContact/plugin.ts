import type {MainMatchPlugin} from '../../v2/pluginTypes';
import type {MainGameMetadata} from '../catalog';
import {createTrackedRng} from '../../v2/random';
import SilentContactView from './View';
import {createSilentContact,getSilentContactObservation,chooseContactInvitation,getSilentContactResult,validateSilentContactRuntime,type SilentContactState} from './engine';

export const SILENT_CONTACT_META:MainGameMetadata={id:'silentContact',name:'潜伏接触',title:'潜伏接触',kind:'MAIN_MATCH',minPlayers:3,maxPlayers:8,initialTempChips:0,maxWinners:1,reward:'PODIUM',breachScope:'NO_ATTACK',maxRounds:5,severeBreach:true,
  ruleSummary:'五轮自愿两两接触，各得3分；3–6人1名初始载体，7–8人2名。感染秘密传播并在下轮通知本人；健康者优先，若全感染则初始载体优先。连续主动独处扣分，真实轮空不罚。',
  proposalTemplates:[{id:'contact_guard',type:'contact_guard',label:'互保接触契约',description:'盟友来邀时健康者不无故拒绝；每人每轮只配对一人，轮空或与另一盟友配对不算背刺。已知带毒仍骗盟友接触属重度违约。',scope:'NO_ATTACK',defaultRounds:2},
    {id:'contact_isolate',type:'contact_isolate',label:'联合孤立高危目标',description:'约定轮次不与指定目标接触；暗中接受其邀约即违约。',scope:'NO_ATTACK',requiresTarget:true,defaultRounds:2}],
  privileges:{CONTACT_TEST:{limit:5,perRound:true,description:'私密检测上轮接触者或本轮拟邀约对象的当前感染状态，每轮一次'}}};
export const silentContactPlugin:MainMatchPlugin<SilentContactState>={...SILENT_CONTACT_META,subtitle:'信任、秘密传播与隔离',archetype:'social',metadata:SILENT_CONTACT_META,
  supportedProposals:['contact_guard','contact_isolate'],proposalTemplates:SILENT_CONTACT_META.proposalTemplates!,ruleSummary:SILENT_CONTACT_META.ruleSummary!,View:SilentContactView,
  createInitialState:ctx=>createSilentContact(ctx,createTrackedRng(ctx.rngSeed??1).next),
  getAiDecision:(s,id,difficulty,rng)=>chooseContactInvitation({...getSilentContactObservation(s,id),difficulty},rng??(()=>.5)),getResult:getSilentContactResult,
  validateRuntime:(value,ctx)=>validateSilentContactRuntime(value,ctx.players,ctx.matchId)};
