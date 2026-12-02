import type {MainMatchPlugin} from '../../v2/pluginTypes';
import {AUDIT_META} from './data';
import AuditLedgerView,{AuditBoard} from './View';
import {createAuditLedger,buildAuditObservation,chooseAuditBet,getAuditPublicView,getAuditLedger,getAuditResult,validateAuditRuntime,type AuditState} from './engine';
export {AUDIT_META};
export const auditLedgerPlugin:MainMatchPlugin<AuditState>={...AUDIT_META,subtitle:'四份流水，一次清算',archetype:'social',supportedProposals:['audit_verify','audit_mislead'],proposalTemplates:AUDIT_META.proposalTemplates!,ruleSummary:AUDIT_META.ruleSummary!,metadata:AUDIT_META,View:AuditLedgerView,
 createInitialState:createAuditLedger,getAiDecision:(s,id,difficulty,rng)=>chooseAuditBet({...buildAuditObservation(s,id),difficulty},rng??(()=>.5)),getResult:getAuditResult,validateRuntime:(s,ctx)=>validateAuditRuntime(s,ctx.players,ctx.matchId),getPublicLedger:getAuditLedger,
 Replay:({runtime,viewerId})=><AuditBoard view={getAuditPublicView(runtime.state as AuditState,viewerId)}/>};
