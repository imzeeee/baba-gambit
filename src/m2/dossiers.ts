import { V2_CONTESTANT_PRESETS } from '../data/npcs';
import {FOOD_NPC_PRESETS,getFoodPreset} from '../story/foodRoster';
import type { SeasonState } from '../types/season';
import type { M2State } from './types';

export type DossierStage = 'surface' | 'weakness' | 'relic';
export type DossierUnlockReason = 'TRUST' | 'TRADE' | 'ENCOUNTER' | 'DEFEATED' | 'FINALISTS';
export interface DossierUnlock { characterId: string; stage: 'weakness' | 'relic'; eventId: string; reason: DossierUnlockReason }
export interface DossierProgress { entries: Record<string, {weakness: boolean; relic: boolean}>; processedEventIds: string[] }
export interface VisibleDossierStage { stage: DossierStage; title: string; unlocked: boolean; condition: string; text?: string }
export const DOSSIER_CHARACTER_IDS = [...new Set([...V2_CONTESTANT_PRESETS.map((player) => player.id),...FOOD_NPC_PRESETS.map(p=>p.id)])];
export const DOSSIER_TRUST_THRESHOLD = 60;
const REASONS: readonly DossierUnlockReason[] = ['TRUST', 'TRADE', 'ENCOUNTER', 'DEFEATED', 'FINALISTS'];

export function emptyDossierProgress(): DossierProgress {
  return {entries: Object.fromEntries(DOSSIER_CHARACTER_IDS.map((id) => [id, {weakness: false, relic: false}])), processedEventIds: []};
}

const record = (value: unknown): Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
export function sanitizeDossierProgress(value: unknown): DossierProgress {
  const saved = record(value), entries = record(saved.entries), clean = emptyDossierProgress();
  for (const id of DOSSIER_CHARACTER_IDS) {
    const entry = record(entries[id]);
    clean.entries[id] = {weakness: entry.weakness === true, relic: entry.relic === true};
  }
  clean.processedEventIds = Array.isArray(saved.processedEventIds) ? [...new Set(saved.processedEventIds.filter((id): id is string =>
    typeof id === 'string' && id.length > 0 && id.length <= 400))].slice(-2048) : [];
  return clean;
}

export function applyDossierUnlocks(current: DossierProgress, events: readonly DossierUnlock[]): DossierProgress {
  const next = sanitizeDossierProgress(current);
  for (const event of events) {
    if (!DOSSIER_CHARACTER_IDS.includes(event.characterId) || !['weakness', 'relic'].includes(event.stage)
      || !REASONS.includes(event.reason) || typeof event.eventId !== 'string' || !event.eventId.length || event.eventId.length > 400
      || next.processedEventIds.includes(event.eventId)) continue;
    next.entries[event.characterId]![event.stage] = true;
    next.processedEventIds.push(event.eventId);
  }
  next.processedEventIds = next.processedEventIds.slice(-2048);
  return next;
}

/** Return locked cards without their text: hidden paragraphs never enter the rendered tree. */
export function getVisibleDossierStages(characterId: string, progress: DossierProgress): VisibleDossierStage[] {
  const food=getFoodPreset(characterId);
  // Existing identities retain their archived paragraphs; newly added ingredient IDs
  // gain safe, complete dossier stages without deleting any historical unlock keys.
  const character = V2_CONTESTANT_PRESETS.find((entry) => entry.id === characterId)??(food?{isHuman:false,profileStages:{surface:food.description,weakness:`${food.archetype}：留意加注、守约与恐慌后的动作变化。`,relic:food.lastWords[0]}}:undefined);
  if (!character?.profileStages) return [];
  const entry = progress.entries[characterId];
  return ([
    {stage: 'surface', title: '表层身份', unlocked: true, condition: '公开报名记录。'},
    {stage: 'weakness', title: '隐藏软肋', unlocked: entry?.weakness === true,
      condition: character.isHuman ? '完成真实交易、高信任互动或一次异常线索；进入决赛也会补全本人记录。' : '对方信任达到 60、完成真实匹斯交易，或旁听异常房间／成功策反。'},
    {stage: 'relic', title: '退场遗物', unlocked: entry?.relic === true,
      condition: character.isHuman ? '活着进入最后常规日的决赛签。' : '亲自在淘汰赛击败此人，或与其共同进入最后常规日的决赛签。'},
  ] satisfies Omit<VisibleDossierStage, 'text'>[]).map((stage) => ({...stage, ...(stage.unlocked ? {text: character.profileStages![stage.stage]} : {})}));
}

/** Observe facts, never infer a human victory from an NPC-versus-NPC currency transfer. */
export function processDossierTransition(previous: SeasonState | null, next: SeasonState): DossierUnlock[] {
  const human = next.players.find((player) => player.isHuman);
  if (!human) return [];
  const prior = previous?.sessionId === next.sessionId ? previous : null;
  const events: DossierUnlock[] = [];
  const add = (id: string, stage: DossierUnlock['stage'], reason: DossierUnlockReason, fact: string) => {
    if (DOSSIER_CHARACTER_IDS.includes(id)) events.push({characterId: id, stage, reason, eventId: `${next.sessionId}:dossier:${id}:${stage}:${fact}`});
  };
  const m2 = (next as SeasonState & {m2?: M2State}).m2;
  const priorM2 = prior?.m2;
  const humanPrior = prior?.players.find((player) => player.id === human.id);
  for (const player of next.players.filter((entry) => !entry.isHuman)) {
    if (human.isAlive && player.isAlive && (next.relationships[player.id]?.[human.id]?.trust ?? -100) >= DOSSIER_TRUST_THRESHOLD) {
      add(player.id, 'weakness', 'TRUST', `trust-${next.day}`);
      add(human.id, 'weakness', 'TRUST', `trust-${next.day}-${player.id}`);
    }
    const playerPrior = prior?.players.find((entry) => entry.id === player.id);
    const traded = prior?.phase === 'PRE_MATCH_SOCIAL' && next.phase === 'PRE_MATCH_SOCIAL' && prior.day === next.day
      && humanPrior?.isAlive && playerPrior?.isAlive && human.isAlive && player.isAlive
      && (human.pieces.some((piece) => playerPrior.pieces.some((old) => old.id === piece.id))
        || player.pieces.some((piece) => humanPrior.pieces.some((old) => old.id === piece.id)));
    if (traded) {
      add(player.id, 'weakness', 'TRADE', `trade-${next.day}-${next.actionPoints}`);
      add(human.id, 'weakness', 'TRADE', `trade-${next.day}-${next.actionPoints}-${player.id}`);
    }
    const room = m2?.locations[player.id];
    const poachedSuccessfully = m2?.poachedIds.includes(player.id) && next.contracts.some((contract) =>
      contract.dayCreated === next.day && contract.members.includes(human.id) && contract.members.includes(player.id)
      && contract.tactical?.proposalId === `poach-${next.day}-${player.id}`);
    const heardAnomaly = room && m2?.listenedRoomIds.includes(room) && m2.anomalies[player.id]
      && (!priorM2 || !priorM2.listenedRoomIds.includes(room));
    if (human.isAlive && player.isAlive && (poachedSuccessfully || heardAnomaly)) {
      add(player.id, 'weakness', 'ENCOUNTER', `encounter-${next.day}`);
      add(human.id, 'weakness', 'ENCOUNTER', `encounter-${next.day}-${player.id}`);
    }
  }
  const result = next.lastDuelResult;
  if (result?.winnerIds.length === 1 && result.winnerIds[0] === human.id && next.settledDuelIds.includes(next.duelId)
    && next.players.some((player) => player.id === result.loserId && !player.isHuman && !player.isAlive)) {
    add(result.loserId, 'relic', 'DEFEATED', `duel-${next.duelId}`);
  }
  const finalDay = next.config?.days ?? 3;
  if (next.day >= finalDay && next.finalStage !== 'NONE' && (human.isAlive || next.eliminationPair?.includes(human.id))) {
    for (const player of next.players.filter((entry) => entry.isAlive || entry.isHuman
      || (result?.loserId === entry.id && next.eliminationPair?.includes(human.id)))) {
      add(player.id, 'relic', 'FINALISTS', `final-${finalDay}`);
    }
    add(human.id, 'weakness', 'FINALISTS', `final-${finalDay}`);
  }
  return events;
}
