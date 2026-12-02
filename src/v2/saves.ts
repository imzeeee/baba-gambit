import {getRuntimeContract} from '../v34/runtimeRegistry';
import type { SeasonState } from '../types/season';
import type { NightAttempt } from '../types/night';
import type { OverrideBattleState } from '../override/engine';
import type { MirrorModel } from '../override/mirror';
import type { PluginRuntimeSnapshot } from './pluginTypes';
import type { Player } from '../types/game';
import { validateAuctionRuntime, validateBlackWhiteRuntime, validateMinorityRuntime } from './pluginRuntime';
import { readNightRuntime } from './nightRuntime';
import { validateM2State, validateTacticalTerms } from '../m2/persistence';
import {validateNewMainRuntime} from '../m3/mainEngine';
import {validateIndianPokerRuntime} from '../minigames/indianPoker/engine';
import {validateDualCipherRuntime} from '../minigames/dualCipher/engine';
import {validateDarkHorseRuntime} from '../minigames/darkHorseRace/engine';
import {validateSilentContactRuntime} from '../minigames/silentContact/engine';
import {validateLimitedRpsRuntime} from '../minigames/limitedRps/engine';
import {validateLiarsDiceRuntime} from '../minigames/liarsDice/engine';
import {validateFormulaRushRuntime} from '../minigames/formulaRush/engine';
import {validateTwelveShogiRuntime} from '../minigames/twelveShogi/engine';
import {validateNineGridFlipRuntime} from '../minigames/nineGridFlip/engine';
import {validateCrossGameCounter} from '../m6/crossGameProfile';
import {getModifier,isCompatibleModifier} from '../m6/modifiers';
import { listDeathMetadata, listMainMetadata } from '../minigames/catalog';
import {upgradeTableRuntime,validateLegacyFormulaRuntime} from '../v31/runtimeUpgrade';

export const SAVE_STORAGE_KEY = 'black-box-protocol-saves-v2';
export const SAVE_SLOT_IDS = ['autosave', 'slot_1', 'slot_2', 'slot_3'] as const;
export type SaveSlotId = typeof SAVE_SLOT_IDS[number];
export type SavedMode = 'grand_5d' | 'compact_3d';
export type SavedDifficulty = 'rookie' | 'pro' | 'god';

/** Private engine checkpoints belong in the save, never in AI observations or public cards. */
export interface RunSnapshot {
  season: SeasonState;
  runtimeSnapshots: Record<string, PluginRuntimeSnapshot>;
  nightAttempts: Record<string, NightAttempt>;
  nightRuntimes: Record<string, unknown>;
  overrideBattle: OverrideBattleState | null;
  mirrorModel: MirrorModel | null;
  mirrorLog: string[];
  saveRevision: number;
}

export interface SaveSlotMeta {
  slotId: SaveSlotId;
  schemaVersion: 2;
  savedAt: string;
  mode: SavedMode;
  difficulty: SavedDifficulty;
  day: number;
  phase: string;
  aliveCount: number;
  playerPieces: number;
  ironmanLocked: boolean;
  runId: string;
  revision: number;
  terminal: boolean;
}
export interface SaveRecord { meta: SaveSlotMeta; snapshot: RunSnapshot }
export type SaveSlots = Record<SaveSlotId, SaveRecord | null>;

const PHASES = ['TITLE', 'PRE_MATCH_SOCIAL', 'MAIN_MATCH', 'ELIMINATION_PICK', 'DEATH_MATCH_SELECT', 'DEATH_MATCH', 'NIGHT_SHIFT', 'OVERRIDE', 'DAY6_OVERRIDE', 'SEASON_END'];
const isRecord = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);
const integer = (value: unknown, max = Number.MAX_SAFE_INTEGER): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= max;
const numberIn = (value: unknown, min: number, max: number): boolean => typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
const string = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= 1000;
const strings = (value: unknown): value is string[] => Array.isArray(value) && value.every((entry) => typeof entry === 'string');

/** Reject cycles, non-finite numbers and executable/non-JSON values before JSON can erase them. */
function jsonSafe(value: unknown): boolean {
  const ancestors = new Set<object>();
  let nodes = 0;
  const visit = (current: unknown, depth: number): boolean => {
    if (++nodes > 250_000 || depth > 60) return false;
    if (current === null || typeof current === 'string' || typeof current === 'boolean' || current === undefined) return true;
    if (typeof current === 'number') return Number.isFinite(current);
    if (typeof current !== 'object' || ancestors.has(current)) return false;
    if (!Array.isArray(current) && Object.getPrototypeOf(current) !== Object.prototype && Object.getPrototypeOf(current) !== null) return false;
    ancestors.add(current);
    const valid = Object.entries(current).every(([key, item]) => key !== '__proto__' && key !== 'constructor' && visit(item, depth + 1));
    ancestors.delete(current);
    return valid;
  };
  return visit(value, 0);
}

function pieceValid(value: unknown): boolean {
  return isRecord(value) && string(value.id) && ['MAIN_MATCH', 'DEATH_MATCH', 'ZERO_BETRAYAL', 'COMEBACK', 'TRADE'].includes(String(value.source))
    && ['NONE', 'A', 'B', 'C', 'D'].includes(String(value.glyphId)) && typeof value.isFlipped === 'boolean'
    && [0, 90, 180, 270].includes(value.rotation as number);
}

function playerValid(value: unknown): boolean {
  if (!isRecord(value) || !string(value.id) || !string(value.name) || !string(value.codename) || !string(value.avatarSeed) || typeof value.roleTitle !== 'string'
    || typeof value.isHuman !== 'boolean' || typeof value.isAlive !== 'boolean' || typeof value.hasImmunity !== 'boolean'
    || typeof value.isDetained !== 'boolean' || !integer(value.tempChips) || !Array.isArray(value.pieces) || !value.pieces.every(pieceValid)
    || typeof value.isTilted !== 'boolean' || value.debtLabel !== undefined && typeof value.debtLabel !== 'string'
    || !['calm', 'smirk', 'sweat', 'tilt'].includes(String(value.emotion)) || !isRecord(value.personality) || !isRecord(value.memory)) return false;
  return ['logic', 'risk', 'loyalty', 'vengeance'].every((key) => numberIn((value.personality as Record<string, unknown>)[key], 0, 1))
    && integer(value.memory.observedPlayerBluffs) && integer(value.memory.observedPlayerBetrayals)
    && numberIn(value.memory.trustTowardPlayer, -100, 100) && isRecord(value.memory.grudgeByTarget)
    && Object.values(value.memory.grudgeByTarget).every((entry) => numberIn(entry, 0, 100));
}

export function getSavedConfiguration(season: SeasonState): { mode: SavedMode; difficulty: SavedDifficulty } {
  const config = (season as unknown as Record<string, unknown>).config;
  return isRecord(config) ? { mode: config.mode as SavedMode, difficulty: config.difficulty as SavedDifficulty }
    : { mode: 'compact_3d', difficulty: 'pro' };
}

function seasonValid(value: unknown): value is SeasonState {
  if (!isRecord(value) || !string(value.sessionId) || !integer(value.day, 6) || value.day < 1 || !PHASES.includes(String(value.phase))
    || !Array.isArray(value.players) || ![6, 8].includes(value.players.length) || !value.players.every(playerValid)
    || !isRecord(value.relationships) || !Array.isArray(value.contracts) || !Array.isArray(value.socialSignals)
    || !integer(value.actionPoints, 100) || typeof value.developerSkipMain !== 'boolean' || typeof value.mainMatchId !== 'string'
    || !strings(value.settledMainMatchIds) || !Array.isArray(value.settledDuelIds) || !value.settledDuelIds.every((id) => integer(id))
    || !integer(value.duelId) || !strings(value.burnedPlayerIds) || !strings(value.log) || !isRecord(value.mainBurnCounts)
    || !['NONE', 'SEMIFINAL', 'FINAL'].includes(String(value.finalStage))) return false;
  const players = value.players as Record<string, unknown>[];
  const ids = players.map((player) => player.id as string);
  if (new Set(ids).size !== ids.length || players.filter((player) => player.isHuman).length !== 1) return false;
  if (value.m2 !== undefined && !validateM2State(value.m2, ids, Number(value.day))) return false;
  const pieces = players.flatMap((player) => player.pieces as Record<string, unknown>[]).map((piece) => piece.id);
  if (new Set(pieces).size !== pieces.length) return false;
  const validIdOrNull = (id: unknown) => id === null || typeof id === 'string' && ids.includes(id);
  if (!validIdOrNull(value.championId) || !validIdOrNull(value.finalByeId)) return false;
  if (value.mainResult !== null && (!isRecord(value.mainResult) || !strings(value.mainResult.rankingIds)
    || value.mainResult.rankingIds.some((id) => !ids.includes(id)) || !ids.includes(String(value.mainResult.winnerId))
    || !ids.includes(String(value.mainResult.loserId)))) return false;
  if (value.lastDuelResult !== null && (!isRecord(value.lastDuelResult) || !strings(value.lastDuelResult.winnerIds)
    || value.lastDuelResult.winnerIds.some((id) => !ids.includes(id)) || !ids.includes(String(value.lastDuelResult.loserId))
    || !strings(value.lastDuelResult.summaryLog) || !isRecord(value.lastDuelResult.playerStatsDelta)
    || !Object.values(value.lastDuelResult.playerStatsDelta).every((entry) => integer(entry)))) return false;
  if (value.eliminationPair !== null && (!Array.isArray(value.eliminationPair) || value.eliminationPair.length !== 2
    || new Set(value.eliminationPair).size !== 2 || !value.eliminationPair.every((id) => ids.includes(id)))) return false;
  if (['DEATH_MATCH', 'DEATH_MATCH_SELECT'].includes(String(value.phase)) && value.eliminationPair === null) return false;
  if (value.config !== undefined) {
    const config = value.config;
    if (!isRecord(config) || !['grand_5d', 'compact_3d'].includes(String(config.mode)) || !['rookie', 'pro', 'god'].includes(String(config.difficulty))
      || !integer(config.rngSeed, 0xffffffff) || config.days !== (config.mode === 'grand_5d' ? 5 : 3)
      || config.initialPlayerCount !== (config.mode === 'grand_5d' ? 8 : 6) || config.initialPlayerCount !== players.length
      || value.day > (config.days as number) + 1 || value.rngSeed !== config.rngSeed || !integer(value.rngStep, 1_000_000)
      || !strings(value.mainSchedule) || value.mainSchedule.length !== config.days
      || value.mainSchedule.some((id) => !listMainMetadata().some((game) => game.id === id))
      || config.ruleModifiers!==undefined&&typeof config.ruleModifiers!=='boolean'
      || config.modifierMode!==undefined&&!['off','random'].includes(String(config.modifierMode))
      || config.skipStory!==undefined&&typeof config.skipStory!=='boolean'
      || config.playMode!==undefined&&!['story','pure'].includes(String(config.playMode))
      || config.playMode==='pure'&&config.skipStory!==true) return false;
  } else if (value.players.length !== 6 || value.day > 4) return false;
  if(isRecord(value.config)&&value.config.modifierMode!==undefined&&value.activeModifier!==undefined){
    if(!isRecord(value.activeModifier)||typeof value.activeModifier.id!=='string')return false;
    const rule=getModifier(value.activeModifier.id);if(!rule)return false;
    const active=value.activeModifier;
    for(const key of ['disablePieceBurn','doubleFinalRound','openFirstRound','resourceMultiplier','roundLimit','hideMidStats','rewardMultiplier','winnerBonus'] as const)if(active[key]!==rule[key])return false;
    const main=['PRE_MATCH_SOCIAL','MAIN_MATCH'].includes(String(value.phase));
    if(main&&!isCompatibleModifier((value.mainSchedule as string[])[Number(value.day)-1]!,'main',rule)||value.phase==='DEATH_MATCH'&&!isCompatibleModifier(String(value.deathGameId),'death',rule))return false;
  }
  if (value.rngSeed !== undefined && !integer(value.rngSeed, 0xffffffff) || value.rngStep !== undefined && !integer(value.rngStep, 1_000_000)) return false;
  if (Object.values(value.mainBurnCounts).some((counts) => !isRecord(counts) || !Object.values(counts).every((count) => integer(count)))) return false;
  if (value.deathBurnCounts !== undefined && (!isRecord(value.deathBurnCounts) || Object.values(value.deathBurnCounts).some(counts => !isRecord(counts) || !Object.values(counts).every(count => count === 1)))) return false;
  if (value.deathGameId !== undefined && !listDeathMetadata().some((game) => game.id === value.deathGameId)) return false;
  if (value.deathCandidates !== undefined && (!strings(value.deathCandidates) || value.deathCandidates.length > 3
    || new Set(value.deathCandidates).size !== value.deathCandidates.length
    || value.deathCandidates.some((id) => !listDeathMetadata().some((game) => game.id === id)))) return false;
  if (value.blackBoxCards !== undefined && (!Array.isArray(value.blackBoxCards) || !value.blackBoxCards.every((card) => isRecord(card)
    && string(card.id) && string(card.claimedNightId) && card.kind === 'RESOURCE_CACHE' && typeof card.isUsed === 'boolean'))) return false;
  if (!value.socialSignals.every((signal) => isRecord(signal) && string(signal.id) && integer(signal.day)
    && ['INTEL', 'RUMOR'].includes(String(signal.kind)) && ids.includes(String(signal.observerId)) && ids.includes(String(signal.subjectId))
    && ['AGGRESSIVE', 'CAUTIOUS', 'COOPERATIVE', 'DECEPTIVE'].includes(String(signal.stance))
    && numberIn(signal.weight, 0, 100) && typeof signal.truthful === 'boolean')) return false;
  if (Object.keys(value.relationships).length !== ids.length) return false;
  for (const from of ids) {
    const row = value.relationships[from];
    if (!isRecord(row) || Object.keys(row).length !== ids.length - 1) return false;
    for (const to of ids.filter((id) => id !== from)) {
      const edge = row[to];
      if (!isRecord(edge) || !numberIn(edge.trust, -100, 100) || !numberIn(edge.grudge, 0, 100) || !strings(edge.contractIds)) return false;
    }
  }
  return value.contracts.every((contract) => isRecord(contract) && string(contract.id) && Array.isArray(contract.members)
    && contract.members.length === 2 && new Set(contract.members).size === 2 && contract.members.every((id) => ids.includes(id))
    && ['NO_ATTACK', 'COOP_VOTE', 'SHARE_INFO'].includes(String(contract.scope)) && typeof contract.isBroken === 'boolean'
    && integer(contract.dayCreated) && strings(contract.plannedBetrayerIds) && contract.plannedBetrayerIds.every((id) => (contract.members as unknown[]).includes(id))
    && validateTacticalTerms(contract.tactical));
}

export function runtimeValid(value: unknown): boolean {
  try {return runtimeShapeValid(value);}catch{return false;}
}

function runtimeShapeValid(value: unknown): boolean {
  if (!(isRecord(value) && string(value.pluginId) && string(value.matchId) && integer(value.rngStep, 1_000_000)
    && isRecord(value.state) && isRecord(value.profileDelta)
    && Object.values(value.profileDelta).every((entry) => typeof entry === 'number' && Number.isFinite(entry) && entry >= 0)
    && (value.ui === undefined || isRecord(value.ui)))) return false;
  if (value.pluginId === 'blackAndWhite') return validateBlackWhiteRuntime(value.state);
  if (value.pluginId === 'indianPoker') return validateIndianPokerRuntime(value.state,undefined,value.matchId);
  if (value.pluginId === 'dualCipher') return validateDualCipherRuntime(value.state,undefined,value.matchId);
  if (value.pluginId === 'darkHorseRace') return validateDarkHorseRuntime(value.state,undefined,value.matchId);
  if (value.pluginId === 'silentContact') return validateSilentContactRuntime(value.state,undefined,value.matchId);
  if (value.pluginId === 'limitedRps') return validateLimitedRpsRuntime(value.state,undefined,value.matchId);
  if (value.pluginId === 'liarsDice') return validateLiarsDiceRuntime(value.state,undefined,value.matchId);
  if (value.pluginId === 'formulaRush') return validateFormulaRushRuntime(value.state,undefined,value.matchId)||validateLegacyFormulaRuntime(value.state,undefined,value.matchId);
  if (value.pluginId === 'twelveShogi') return validateTwelveShogiRuntime(value.state,undefined,value.matchId);
  if (value.pluginId === 'nineGridFlip') return validateNineGridFlipRuntime(value.state,undefined,value.matchId);
  if (['commonsPlunder','goldenMean'].includes(String(value.pluginId))) return validateNewMainRuntime(value.state,undefined,value.matchId)&&value.state.gameId===value.pluginId;
  if (!['blindAuction','minorityGame'].includes(value.pluginId)) return getRuntimeContract(value.pluginId)?.validate(value.state,value.matchId)??false;
  if (!Array.isArray(value.state.players) || !value.state.players.every(playerValid)) return false;
  const players = value.state.players as Player[];
  if (value.pluginId === 'blindAuction') return validateAuctionRuntime(value.state, players, value.matchId);
  if (value.pluginId === 'minorityGame') return validateMinorityRuntime(value.state, players, value.matchId);
  return getRuntimeContract(value.pluginId)?.validate(value.state,value.matchId)??false;
}

function nightAttemptValid(value: unknown, key: string, sessionId: string): boolean {
  return isRecord(value) && value.id === key && value.nightId === key && value.sessionId === sessionId
    && typeof value.detained === 'boolean' && ['ACTIVE', 'FAILED', 'CLAIMED'].includes(String(value.status))
    && (value.deadlineAt === null || typeof value.deadlineAt === 'number' && Number.isFinite(value.deadlineAt) && value.deadlineAt >= 0);
}

/** Shape checks stop malformed saves before they reach React or a pure game engine. */
export function isRunSnapshot(value: unknown): value is RunSnapshot {
  if (!jsonSafe(value) || !isRecord(value) || !seasonValid(value.season) || !integer(value.saveRevision)
    || !isRecord(value.runtimeSnapshots) || !Object.entries(value.runtimeSnapshots).every(([id, runtime]) => runtimeValid(runtime) && (runtime as PluginRuntimeSnapshot).matchId === id)
    || !isRecord(value.nightAttempts) || !Object.entries(value.nightAttempts).every(([key, attempt]) => nightAttemptValid(attempt, key, (value.season as SeasonState).sessionId))
    || !isRecord(value.nightRuntimes) || !strings(value.mirrorLog)) return false;
  const attempts = value.nightAttempts;
  if (!Object.entries(value.nightRuntimes).every(([id, runtime]) => Object.hasOwn(attempts, id) && readNightRuntime(runtime) !== undefined)) return false;
  if (value.overrideBattle !== null) {
    const battle = value.overrideBattle;
    if (!isRecord(battle) || !string(battle.id) || !integer(battle.revision) || !isRecord(battle.match)
      || !Array.isArray(battle.pieces) || !battle.pieces.every(pieceValid) || !Array.isArray(battle.activeRules)
      || !battle.activeRules.every((rule) => ['INVERT', 'INTERFERENCE', 'DOUBLE'].includes(String(rule)))
      || !validateBlackWhiteRuntime(battle.match) || !Array.isArray(battle.purchases) || !isRecord(battle.profileDelta)
      || !Object.values(battle.profileDelta).every((entry) => typeof entry === 'number' && Number.isFinite(entry) && entry >= 0)
      || !battle.purchases.every((purchase) => isRecord(purchase) && integer(purchase.round) && integer(purchase.cost)
        && typeof purchase.overtime === 'boolean' && ['INVERT', 'INTERFERENCE', 'DOUBLE'].includes(String(purchase.kind)))) return false;
  }
  const model = value.mirrorModel;
  if (model === null) return true;
  return isRecord(model) && isRecord(model.personality)
    && ['logic', 'risk', 'loyalty', 'vengeance'].every((key) => numberIn((model.personality as Record<string, unknown>)[key], 0, 1))
    && ['aggression', 'bluffRate', 'betrayalRate', 'highCardRate', 'blackCardRate', 'lateBlackRate'].every((key) => numberIn(model[key], 0, 1))
    && integer(model.sampleCount) && typeof model.fallback === 'boolean' && strings(model.logs)
    && (model.crossGame===undefined||validateCrossGameCounter(model.crossGame));
}

export function emptySaveSlots(): SaveSlots { return { autosave: null, slot_1: null, slot_2: null, slot_3: null }; }
export function cloneRunSnapshot(snapshot: RunSnapshot): RunSnapshot {
  const next=JSON.parse(JSON.stringify(snapshot)) as RunSnapshot;
  next.runtimeSnapshots=Object.fromEntries(Object.entries(next.runtimeSnapshots).map(([id,runtime])=>[id,upgradeTableRuntime(runtime)]));
  return next;
}

export function createSaveRecord(slotId: SaveSlotId, snapshot: RunSnapshot, savedAt = new Date().toISOString()): SaveRecord {
  if (!SAVE_SLOT_IDS.includes(slotId) || !isRunSnapshot(snapshot) || !Number.isFinite(Date.parse(savedAt))) throw new Error('存档数据不完整或包含无效字段。');
  const { mode, difficulty } = getSavedConfiguration(snapshot.season);
  if (difficulty === 'god' && slotId !== 'autosave') throw new Error('赌神级为铁人模式，只能写入自动存档。');
  const human = snapshot.season.players.find((player) => player.isHuman)!;
  return { meta: { slotId, schemaVersion: 2, savedAt, mode, difficulty, day: snapshot.season.day,
    phase: snapshot.season.phase, aliveCount: snapshot.season.players.filter((player) => player.isAlive).length,
    playerPieces: human.pieces.length, ironmanLocked: difficulty === 'god', runId: snapshot.season.sessionId,
    revision: snapshot.saveRevision, terminal: snapshot.season.phase === 'SEASON_END' }, snapshot: cloneRunSnapshot(snapshot) };
}

export function parseSaveSlots(raw: string | null): { slots: SaveSlots; notice: string | null } {
  const slots = emptySaveSlots();
  if (raw === null) return { slots, notice: null };
  try {
    if (raw.length > 5_000_000) throw new Error('size');
    const file: unknown = JSON.parse(raw);
    if (!isRecord(file) || file.schemaVersion !== 2 || !isRecord(file.slots)) throw new Error('version');
    const skipped: string[] = [];
    for (const id of SAVE_SLOT_IDS) {
      const saved = file.slots[id];
      if (saved === null || saved === undefined) continue;
      try {
        if (!isRecord(saved) || !isRecord(saved.meta) || saved.meta.schemaVersion !== 2 || typeof saved.meta.savedAt !== 'string') throw new Error('shape');
        const meta = saved.meta;
        const expected = createSaveRecord(id, saved.snapshot as RunSnapshot, meta.savedAt as string);
        if (Object.entries(expected.meta).some(([key, value]) => meta[key] !== value)) throw new Error('metadata');
        slots[id] = expected;
      } catch { skipped.push(id); }
    }
    return { slots, notice: skipped.length ? `已跳过损坏或不兼容的存档：${skipped.join('、')}。其他存档与旧版档案不受影响。` : null };
  } catch { return { slots, notice: '赛季存档版本不兼容或数据损坏，已安全忽略。原有黑箱档案与设置不受影响。' }; }
}

export function serializeSaveSlots(slots: SaveSlots): string { return JSON.stringify({ schemaVersion: 2, slots }); }
