import { isRoomId } from './rooms';
import { sanitizeStoryEvent } from './story';
import type { M2State } from './types';

const record = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);
const integer = (value: unknown, max = 10000): value is number => Number.isSafeInteger(value) && Number(value) >= 0 && Number(value) <= max;
const text = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length < 1200;
const types = ['auction_yield','auction_pressure','vote_sync','vote_split','target_focus','commons_pact','commons_trap','mean_anchor','mean_split','horse_intel','horse_pool','contact_guard','contact_isolate','formula_share','formula_block','unique_escort','unique_collision','time_yield','time_pressure','audit_verify','audit_mislead','smuggle_cover','smuggle_tip','heavy_safe','heavy_delay'];
const expressions = ['calm','smirk','sweat','tilt'];
const signals = ['hold','switch','warn','name'];

export function validateTacticalTerms(value: unknown): boolean {
  return value === undefined || record(value) && text(value.proposalId) && types.includes(String(value.type))
    && integer(value.roundsCovered, 100) && value.roundsCovered >= 1
    && (value.trackIndex === undefined || integer(value.trackIndex,3))
    && (value.operator === undefined || ['+','-','×','÷'].includes(String(value.operator)))
    && (value.assignedSide === undefined || ['A','B'].includes(String(value.assignedSide)))
    && (value.targetId === undefined || text(value.targetId)) && (value.squadId === undefined || text(value.squadId))
    && (value.signal === undefined || signals.includes(String(value.signal)));
}

export function validateM2State(value: unknown, playerIds: readonly string[], day: number): value is M2State {
  const ids = (item: unknown): item is string[] => Array.isArray(item) && new Set(item).size === item.length && item.every((id) => playerIds.includes(id));
  const textList = (item: unknown) => Array.isArray(item) && item.every(text) && new Set(item).size === item.length;
  const proposal = (item: unknown): boolean => record(item) && text(item.id) && text(item.matchId) && types.includes(String(item.type))
    && playerIds.includes(String(item.proposerId)) && ids(item.targetIds) && item.targetIds.length >= 1 && item.targetIds.length <= 2
    && integer(item.depositPieces, 2) && integer(item.roundsCovered, 100) && item.roundsCovered >= 1
    && (item.trackIndex === undefined || integer(item.trackIndex,3))
    && (item.operator === undefined || ['+','-','×','÷'].includes(String(item.operator)))
    && (item.targetId === undefined || playerIds.includes(String(item.targetId)))
    && (item.assignedSide === undefined || ['A','B'].includes(String(item.assignedSide)));
  const squad = (item: unknown): boolean => record(item) && text(item.id) && item.day === day && ids(item.members)
    && item.members.length >= 2 && item.members.length <= 3 && item.members.includes(item.leaderId as string)
    && isRoomId(item.roomId) && types.includes(String(item.goal)) && typeof item.discovered === 'boolean'
    && (item.operator === undefined || ['+','-','×','÷'].includes(String(item.operator)))
    && (item.trackIndex === undefined || integer(item.trackIndex,3))
    && (item.targetId === undefined || playerIds.includes(String(item.targetId)));
  if (!record(value) || value.version !== 1 || value.day !== day || !integer(value.rngSeed, 0xffffffff) || !integer(value.rngStep, 1_000_000)
    || !(value.currentRoomId === null || isRoomId(value.currentRoomId)) || !record(value.locations) || !record(value.anomalies)
    || !record(value.incomeSeenById) || !Array.isArray(value.npcSquads) || value.npcSquads.length > 2 || !value.npcSquads.every(squad)
    || !(value.playerSquad === null || squad(value.playerSquad)) || !Array.isArray(value.negotiations) || value.negotiations.length > 100
    || !(value.pendingNegotiationId === null || text(value.pendingNegotiationId)) || !textList(value.discoveredSquadIds)
    || !Array.isArray(value.listenedRoomIds) || !value.listenedRoomIds.every(isRoomId) || new Set(value.listenedRoomIds).size !== value.listenedRoomIds.length
    || !ids(value.poachedIds) || !Array.isArray(value.signalFeedback) || value.signalFeedback.length > 2 || !integer(value.signalsUsed, 2)
    || !integer(value.interactionCount)) return false;
  if (!Object.entries(value.locations).every(([id, room]) => playerIds.includes(id) && isRoomId(room))
    || !Object.entries(value.incomeSeenById).every(([id, seen]) => playerIds.includes(id) && typeof seen === 'boolean')
    || !Object.entries(value.anomalies).every(([id, anomaly]) => playerIds.includes(id) && record(anomaly)
      && ['ZERO_PIECES','GRUDGE','ALLIANCE'].includes(String(anomaly.kind)) && (anomaly.targetId === undefined || playerIds.includes(String(anomaly.targetId))))) return false;
  for (const item of value.negotiations) {
    if (!record(item) || !text(item.id) || !proposal(item.proposal) || !playerIds.includes(String(item.targetId)) || !record(item.outcome)
      || !['pending','signed','rejected','walked'].includes(String(item.state)) || !integer(item.attempts, 2)) return false;
    if (item.privateIntentsById !== undefined && (!record(item.privateIntentsById)
      || !Object.entries(item.privateIntentsById).every(([id, intention]) => playerIds.includes(id) && typeof intention === 'boolean'))) return false;
    const outcome = item.outcome;
    if (!['accepted','countered','rejected'].includes(String(outcome.status)) || !text(outcome.dialogueLine) || !expressions.includes(String(outcome.expression))
      || !(outcome.secretWillBetray === undefined || typeof outcome.secretWillBetray === 'boolean')
      || !(outcome.counterCondition === undefined || ['deposit','third_member','shorter'].includes(String(outcome.counterCondition)))
      || !(outcome.counterProposal === undefined || proposal(outcome.counterProposal))
      || item.state === 'pending' && (outcome.status !== 'countered' || !outcome.counterProposal)) return false;
  }
  const pending = value.negotiations.filter((item) => record(item) && item.state === 'pending');
  if (pending.length > 1 || (value.pendingNegotiationId === null ? pending.length > 0 : !pending.some((item) => record(item) && item.id === value.pendingNegotiationId))) return false;
  if (!value.signalFeedback.every((item) => record(item) && text(item.id) && playerIds.includes(String(item.targetId))
    && signals.includes(String(item.kind)) && integer(item.round, 100) && item.round >= 1 && expressions.includes(String(item.expression))
    && text(item.dialogueLine) && (item.suspicion === undefined || integer(item.suspicion, 100)))) return false;
  if (value.storyQueue !== undefined && (!Array.isArray(value.storyQueue) || value.storyQueue.length > 100
    || !value.storyQueue.every((event) => sanitizeStoryEvent(event) !== null))) return false;
  return value.seenStoryIds === undefined || textList(value.seenStoryIds);
}
