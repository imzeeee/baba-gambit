import {createSeededRng as deterministicFallback} from '../utils/rng';
import {nominationAdjustment} from '../narrative/judasAi';
import {getGameExtension} from '../v40/extensions';
import type {PluginRuntimeSnapshot} from '../v2/pluginTypes';
import { createSeasonPlayers, createV2SeasonPlayers } from '../data/npcs';
import { createRelationshipMatrix, breakContract, adjustRelationship, syncPlayerMemories } from '../ai/relationships';
import { executeSocialAction } from '../ai/socialEngine';
import { sampleSoftmax } from '../ai/utilityCore';
import { chooseCard } from '../minigames/blackAndWhite/ai';
import { getMainGameId } from '../minigames/schedule';
import { getMainMetadata, getDeathMetadata, listDeathMetadata, listMainMetadata } from '../minigames/catalog';
import { createSeasonConfig, type SeasonConfig } from '../v2/types';
import { getDifficultyConfig, difficultyPersonality, leaderPressure } from '../v2/difficulty';
import { drawMainSchedule, drawDeathCandidates, getSeasonActionPoints, getSeasonDays, fitMainSchedule } from '../v2/season';
import { createTrackedRng } from '../v2/random';
import {
  advanceRound, buildAiObservation, createMatch, lockCard, resolveRound, resolveTiebreak,
} from '../minigames/blackAndWhite/engine';
import type { Player, PieceItem } from '../types/game';
import type { MinigameResult } from '../types/minigame';
import type { MainMatchResult } from '../types/mainMatch';
import type { SeasonState } from '../types/season';
import type { SocialAction } from '../types/social';
import { createSeededRng, shuffle, type RandomSource } from '../utils/rng';
import {modifierRewardMultiplier,modifierWinnerBonus} from '../m6/modifiers';
import {mountCampaignModifier} from '../m6/seasonModifiers';
import {createSeasonTelemetry} from '../story/seasonEndings';
import {chefAiDifficulty,chefChallengeSession,chefInitialResource,chefStakeAmount} from './chefModifiers';

export { getSeasonDays, getSeasonActionPoints } from '../v2/season';

export function getSeasonMainGameId(state: SeasonState) {
  const id = state.mainSchedule?.[state.day - 1] ?? getMainGameId(state.day);
  const metadata=getMainMetadata(id),count=state.players.filter(p=>p.isAlive).length;
  if(count>metadata.maxPlayers){const pool=listMainMetadata().filter(g=>count>=g.minPlayers&&count<=g.maxPlayers),unused=pool.filter(g=>!state.mainSchedule?.slice(0,state.day-1).includes(g.id)),options=unused.length?unused:pool;if(!options.length)throw Error('当前人数没有可入席主赛。');return options[Math.floor(createSeededRng(`${state.rngSeed??0}:seat-fit:${state.day}`)()*options.length)]!.id;}
  return id;
}
export function getSeasonMainGameTitle(state: SeasonState): string { return getMainMetadata(getSeasonMainGameId(state)).title; }

function initialMainChips(state: SeasonState): number {
  const metadata = getMainMetadata(getSeasonMainGameId(state));
  return metadata.initialTempChips === 0 ? 0 : state.config ? getDifficultyConfig(state.config.difficulty).initialChips : metadata.initialTempChips;
}

function difficultyActors(state: SeasonState): Player[] {
  if (!state.config) return state.players;
  return state.players.map((player) => player.isHuman ? player : {...player,
    personality: difficultyPersonality(player.personality, chefAiDifficulty(state.config), state.profileSnapshot)});
}
function restorePersonalities(state: SeasonState, players: Player[]): Player[] {
  return players.map((player) => ({...player, personality: state.players.find((source) => source.id === player.id)!.personality}));
}

function assertPhase(state: SeasonState, phase: SeasonState['phase']): void {
  if (state.phase !== phase) throw new Error(`当前阶段不能执行此操作（需要 ${phase}）。`);
}

function alivePlayer(state: SeasonState, id: string): Player {
  const player = state.players.find((entry) => entry.id === id && entry.isAlive);
  if (!player) throw new Error('参赛者不存在或已被淘汰。');
  return player;
}

export function createSeason(sessionId = 'season'): SeasonState {
  const players = createSeasonPlayers();
  return {
    sessionId, day: 1, phase: 'PRE_MATCH_SOCIAL', players,
    seasonTelemetry:createSeasonTelemetry(),seasonTelemetryComplete:true,seasonTelemetryEventIds:[],finalDeathMatchCount:0,
    ingredientBanter:{seenIds:[],lastTriggeredRound:null},
    relationships: createRelationshipMatrix(players), contracts: [], actionPoints: 3,
    socialSignals: [], developerSkipMain: false, mainMatchId: '', settledMainMatchIds: [], mainBurnCounts: {},
    mainResult: null, eliminationPair: null, duelId: 0, settledDuelIds: [],
    burnedPlayerIds: [], log: ['第 1 天。六名参赛者已入场，全员 0 匹斯。'],
    championId: null, endReason: null, finalStage: 'NONE', finalByeId: null, lastDuelResult: null,
  };
}

export function createConfiguredSeason(sessionId: string, input: SeasonConfig): SeasonState {
  const config = createSeasonConfig(input);
  const stream = createTrackedRng(config.rngSeed);
  const players = createV2SeasonPlayers(config.initialPlayerCount as 6 | 8, stream.next).map(player=>config.chefModifiers?.length?{...player,chefModifiers:[...config.chefModifiers]}:player);
  const mainSchedule = fitMainSchedule(drawMainSchedule(config.days, stream.next),Array.from({length:config.days},(_,i)=>config.initialPlayerCount-i));
  return mountCampaignModifier({...createSeason(chefChallengeSession(config,sessionId)),...(config.seedCodeImported?{runInstanceId:sessionId}:{}), config, rngSeed: config.rngSeed, rngStep: stream.getStep(), players, mainSchedule,
    relationships: createRelationshipMatrix(players), actionPoints: config.mode === 'grand_5d' ? 4 : 3,
    log: [`第 1 天。${players.length} 名债务参赛者已签署黑箱豁免协议，全员 0 匹斯。`],
  });
}

export function social(state: SeasonState, action: SocialAction, rng: RandomSource = deterministicFallback('src/season/engine.ts')): SeasonState {
  assertPhase(state, 'PRE_MATCH_SOCIAL');
  if (action.actorId && action.actorId !== 'human') throw new Error('玩家只能发起自己的密谋行动。');
  const outcome = executeSocialAction({...state, players: difficultyActors(state)}, action, rng);
  // The private AI decision (especially DECEIVE) never enters the public log/state.
  return {
    ...state, players: state.config ? restorePersonalities(state, outcome.players) : outcome.players, relationships: outcome.relationships,
    contracts: outcome.contracts, actionPoints: outcome.actionPoints,
    socialSignals: outcome.socialSignals ?? state.socialSignals,
    log: [...state.log, outcome.publicLog],
  };
}

/** The old ranking fixture stays available for development, but normal play always mounts a plugin. */
export function setDeveloperSkipMain(state: SeasonState, enabled: boolean): SeasonState {
  assertPhase(state, 'PRE_MATCH_SOCIAL');
  if (typeof enabled !== 'boolean') throw new Error('开发者跳过开关无效。');
  return { ...state, developerSkipMain: enabled,...(enabled?{seasonTelemetryComplete:false}:{}) };
}

export function buyImmunity(state: SeasonState, playerId = 'human'): SeasonState {
  assertPhase(state, 'PRE_MATCH_SOCIAL');
  const player = alivePlayer(state, playerId);
  if (player.hasImmunity) throw new Error('本轮已有豁免权，不能重复购买。');
  if (player.pieces.length < 2) throw new Error('购买本轮豁免权需要 2 枚匹斯。');
  const unprotected = state.players.filter((entry) => entry.isAlive && !entry.hasImmunity);
  if (unprotected.length <= 2) throw new Error('必须保留至少两名无豁免参赛者进行淘汰赛。');
  return {
    ...state,
    players: state.players.map((entry) => entry.id === playerId
      ? { ...entry, hasImmunity: true, pieces: entry.pieces.slice(2) } : entry),
    log: [...state.log, `${player.name}支付 2 枚匹斯，获得本轮淘汰赛豁免权。`],
  };
}

/** NPCs make one private proposal each, using their own relations and personality. */
export function enterMainMatch(state: SeasonState, rng: RandomSource = deterministicFallback('src/season/engine.ts')): SeasonState {
  assertPhase(state, 'PRE_MATCH_SOCIAL');
  let next = state;
  const npcs = difficultyActors(state).filter((player) => player.isAlive && !player.isHuman);
  let privateConversations = 0;
  for (const actor of state.m2 ? [] : npcs) {
    const targets = npcs.filter((target) => target.id !== actor.id && !next.contracts.some((contract) =>
      contract.dayCreated === state.day && !contract.isBroken && contract.scope === 'NO_ATTACK'
      && contract.members.includes(actor.id) && contract.members.includes(target.id)));
    if (targets.length === 0) continue;
    const targetId = sampleSoftmax(targets.map((target) => ({
      action: target.id,
      utility: 40 + next.relationships[actor.id]![target.id]!.trust * 0.35
        - next.relationships[actor.id]![target.id]!.grudge * 0.4
        + target.pieces.length * 2 + actor.personality.loyalty * 15,
    })), actor.personality.logic, rng);
    const outcome = executeSocialAction({ ...next, players: difficultyActors(next), actionPoints: 1 }, {
      kind: 'ALLIANCE', actorId: actor.id, targetId, scope: 'NO_ATTACK',
    }, rng);
    next = { ...next, players: state.config ? restorePersonalities(next, outcome.players) : outcome.players, relationships: outcome.relationships, contracts: outcome.contracts };
    privateConversations++;
  }
  return {
    ...next, phase: 'MAIN_MATCH', actionPoints: 0,
    mainMatchId: `${state.sessionId}-main-${state.day}`, mainBurnCounts: {},
    players: next.players.map((player) => ({ ...player, tempChips: player.isAlive ? chefInitialResource(player,initialMainChips(state)) : 0 })),
    log: [...next.log, ...(privateConversations ? ['休息室传来私语，其他参赛者结束了各自的秘密交涉。'] : []),
      state.developerSkipMain ? '密谋期结束。开发者跳过已开启，进入主赛调试面板。' : `密谋期结束。进入正式主赛《${getSeasonMainGameTitle(state)}》。`],
  };
}

function prize(state: SeasonState, playerId: string, index: number): PieceItem {
  return { id: `${state.sessionId}-day${state.day}-${playerId}-prize${index}`, source: 'MAIN_MATCH', glyphId: 'NONE', isFlipped: false, rotation: 0 };
}

/** Currency is authorized here; the plugin applies its corresponding local temporary benefit. */
export function burnMainPiece(state: SeasonState, playerId: string, reason: string, matchId: string, runtime?:PluginRuntimeSnapshot): SeasonState {
  assertPhase(state, 'MAIN_MATCH');
  if (!matchId || matchId !== state.mainMatchId || state.settledMainMatchIds.includes(matchId)) {
    throw new Error('这场主赛已失效，不能继续烧匹斯。');
  }
  if (state.developerSkipMain) throw new Error('开发者跳过模式不开放主赛特权。');
  if (state.activeModifier?.disablePieceBurn) throw new Error('本轮规则词条禁止烧匹斯。');
  const authorizer=getGameExtension(getSeasonMainGameId(state))?.validateBurn;
  if(authorizer&&(!runtime||runtime.pluginId!==getSeasonMainGameId(state)||runtime.matchId!==matchId||!authorizer(runtime.state,playerId,reason)))throw new Error('当前特权窗口或用途凭据无效。');
  const privileges = getMainMetadata(getSeasonMainGameId(state)).privileges;
  const [kind,roundText]=reason.split(':');
  const privilege = Object.hasOwn(privileges, kind!) ? privileges[kind!] : undefined;
  const round=Number(roundText);
  if(privilege?.perRound && (!Number.isInteger(round)||round<1||round>getMainMetadata(getSeasonMainGameId(state)).maxRounds||reason!==`${kind}:${round}`)) throw new Error('本轮特权编号无效。');
  if(!privilege?.perRound && reason!==kind) throw new Error('本轮主赛不支持此匹斯特权。');
  const limit = privilege?.limit;
  if (!limit) throw new Error('本轮主赛不支持此匹斯特权。');
  const player = alivePlayer(state, playerId);
  if (player.pieces.length === 0) throw new Error('匹斯不足，无法支付主赛特权。');
  const paid=state.mainBurnCounts[playerId]??{};
  if(privilege.perRound && paid[reason]) throw new Error('本回合已支付此特权。');
  const used = privilege.perRound ? Object.entries(paid).filter(([id])=>id.startsWith(`${kind}:`)).reduce((sum,[,n])=>sum+n,0) : paid[reason]??0;
  if (used >= limit) throw new Error('本场主赛的该特权次数已用完。');
  return {
    ...state,
    players: state.players.map((entry) => entry.id === playerId ? { ...entry, pieces: entry.pieces.slice(1) } : entry),
    mainBurnCounts: { ...state.mainBurnCounts, [playerId]: { ...state.mainBurnCounts[playerId], [reason]: privilege.perRound?1:used + 1 } },
    // Ghost ownership and its selected side must remain secret even in the season's public log.
    log: reason === 'MINORITY_GHOST' ? state.log
      : [...state.log, `${player.name}烧毁 1 枚匹斯，${privilege!.description}。`],
  };
}

function validateMainResult(state: SeasonState, result: MainMatchResult): void {
  const gameId = getSeasonMainGameId(state);
  const metadata = getMainMetadata(gameId);
  const survivorIds = state.players.filter((player) => player.isAlive).map((player) => player.id);
  if (result.gameId !== gameId || result.matchId !== state.mainMatchId) throw new Error('主赛插件或会话不匹配。');
  if (!Array.isArray(result.rankingIds) || result.rankingIds.length !== survivorIds.length
    || new Set(result.rankingIds).size !== survivorIds.length
    || result.rankingIds.some((id) => !survivorIds.includes(id))) throw new Error('主赛排名必须恰好包含全部存活参赛者。');
  if (!Array.isArray(result.winnerIds) || result.winnerIds.length < 1 || result.winnerIds.length > metadata.maxWinners
    || new Set(result.winnerIds).size !== result.winnerIds.length
    || result.winnerIds.some((id) => !result.rankingIds.slice(0, result.winnerIds.length).includes(id))) {
    throw new Error('主赛胜者名单与原始排名不一致。');
  }
  if (result.loserId !== result.rankingIds.at(-1)
    || result.detainedPlayerId !== undefined && result.detainedPlayerId !== result.rankingIds.at(-2)) {
    throw new Error('垫底与隔离候选必须来自原始排名末位。');
  }
  if (!Array.isArray(result.summaryLog) || result.summaryLog.some((line) => typeof line !== 'string')
    || !result.playerStatsDelta || Object.values(result.playerStatsDelta).some((value) => !Number.isInteger(value) || value < 0)) {
    throw new Error('主赛记录或玩家统计无效。');
  }
  if (!Array.isArray(result.breaches)) throw new Error('主赛违约事件无效。');
  const recorded = new Map<string, string>();
  for (const breach of result.breaches) {
    const contract = state.contracts.find((entry) => entry.id === breach.contractId);
    if (!contract || contract.isBroken || contract.dayCreated !== state.day || contract.scope !== metadata.breachScope
      || !contract.members.includes(breach.betrayerId) || contract.members.some((id) => !survivorIds.includes(id))
      || !Number.isInteger(breach.round) || breach.round < 1 || breach.round > metadata.maxRounds
      || breach.severity!==undefined&&(breach.severity!=='severe'||!metadata.severeBreach)) {
      throw new Error('主赛违约事件不属于当前有效契约。');
    }
    if (recorded.has(contract.id) && recorded.get(contract.id) !== breach.betrayerId) throw new Error('同一契约存在冲突的违约记录。');
    recorded.set(contract.id, breach.betrayerId);
  }
  if (result.keptPacts !== undefined) {
    if (!Array.isArray(result.keptPacts)) throw new Error('主赛履约事件无效。');
    for (const kept of result.keptPacts) {
      const contract = state.contracts.find((entry) => entry.id === kept.contractId);
      if (!contract || !contract.tactical || contract.isBroken || contract.dayCreated !== state.day || contract.scope !== metadata.breachScope
        || contract.members.some((id) => !survivorIds.includes(id)) || !Number.isInteger(kept.round) || kept.round < 1
        || kept.round > Math.min(metadata.maxRounds, contract.tactical.roundsCovered)
        || result.breaches.some((event) => event.contractId === contract.id && event.round <= kept.round)) {
        throw new Error('履约事件不属于当前有效战术契约。');
      }
    }
  }
}

/** Converts the formal plugin's facts into authoritative season rewards, relations and nomination. */
export function completeMainMatch(state: SeasonState, result: MainMatchResult, matchId: string): SeasonState {
  if (matchId !== state.mainMatchId || state.settledMainMatchIds.includes(matchId)) return state;
  assertPhase(state, 'MAIN_MATCH');
  if (!matchId || state.developerSkipMain) throw new Error('本轮尚未开放正式主赛结算。');
  validateMainResult(state, result);
  let next = state;
  const keptFacts = new Set<string>();
  for (const event of result.keptPacts ?? []) {
    const key = `${event.contractId}:${event.round}`;
    if (keptFacts.has(key)) continue;
    keptFacts.add(key);
    const pact = state.contracts.find((contract) => contract.id === event.contractId)!;
    let relationships = adjustRelationship(next.relationships, pact.members[0], pact.members[1], {trust: 3, grudge: 0});
    relationships = adjustRelationship(relationships, pact.members[1], pact.members[0], {trust: 3, grudge: 0});
    next = {...next, relationships, players: syncPlayerMemories(next.players, relationships)};
  }
  const breached = new Set<string>();
  for (const event of result.breaches) {
    if (breached.has(event.contractId)) continue;
    breached.add(event.contractId);
    next = breakContract(next, event.contractId, event.betrayerId);
    if(event.severity==='severe') {
      const pact=state.contracts.find(c=>c.id===event.contractId)!;
      let relationships=next.relationships;
      for(const victimId of pact.members.filter(id=>id!==event.betrayerId))relationships=adjustRelationship(relationships,victimId,event.betrayerId,{trust:-30,grudge:45});
      next={...next,relationships,players:syncPlayerMemories(next.players,relationships)};
    }
  }

  const immunityWinnerIds: string[] = [];
  let unprotectedCount = next.players.filter((player) => player.isAlive && !player.hasImmunity).length;
  // Purchased immunity is never revoked. Excess shared winner immunity must not strand nomination.
  for (const id of result.rankingIds.filter((entry) => result.winnerIds.includes(entry))) {
    if (next.players.find((player) => player.id === id)!.hasImmunity || unprotectedCount > 2) {
      immunityWinnerIds.push(id);
      if (!next.players.find((player) => player.id === id)!.hasImmunity) unprotectedCount--;
    }
  }
  const protectedIds = new Set([...next.players.filter((player) => player.hasImmunity).map((player) => player.id), ...immunityWinnerIds]);
  const unprotectedFromBottom = [...result.rankingIds].reverse().filter((id) => !protectedIds.has(id));
  if (unprotectedFromBottom.length < 2) throw new Error('主赛结算后没有足够的无豁免参赛者。');
  const loserId = unprotectedFromBottom.find((id) => !result.winnerIds.includes(id)) ?? unprotectedFromBottom[0]!;
  const detainedId = [...result.rankingIds].reverse().find((id) => id !== loserId)!;
  const winnerId = result.rankingIds[0]!;
  const winners = result.winnerIds.map((id) => next.players.find((player) => player.id === id)!);
  const actualLoser = next.players.find((player) => player.id === loserId)!;
  const adjusted = result.winnerIds.some((id) => !immunityWinnerIds.includes(id));
  const players = next.players.map((player): Player => {
    const baseReward = getMainMetadata(result.gameId).reward === 'PODIUM'
      ? player.id === winnerId ? 2 : player.id === result.rankingIds[1] ? 1 : 0
      : result.winnerIds.includes(player.id) ? 2 : 0;
    const reward=chefStakeAmount(Math.floor(baseReward*modifierRewardMultiplier(state.activeModifier))+(result.winnerIds.includes(player.id)?modifierWinnerBonus(state.activeModifier):0),state.config);
    return {
      ...player, hasImmunity: protectedIds.has(player.id), isDetained: player.id === detainedId,
      tempChips: 0,
      pieces: [...player.pieces, ...Array.from({ length: reward }, (_, index) => prize(state, player.id, index + 1))],
      emotion: player.isTilted ? 'tilt' : result.winnerIds.includes(player.id) ? 'smirk' : player.id === loserId ? 'sweat' : player.emotion,
    };
  });
  // Time-auction participation remains sealed even when private pact accounting changes relations.
  const timeSealed = result.gameId === 'lifetimeAuction';
  const breachLog = (timeSealed ? [] : [...breached]).map((id) => {
    const event = result.breaches.find((entry) => entry.contractId === id)!;
    const contract = state.contracts.find((entry) => entry.id === id)!;
    const victimId = contract.members.find((member) => member !== event.betrayerId)!;
    return `${state.players.find((player) => player.id === event.betrayerId)!.name}在主赛违背了与${state.players.find((player) => player.id === victimId)!.name}的${contract.scope === 'NO_ATTACK' ? '互不攻击' : '联合投票'}契约，信任与仇恨已更新。`;
  });
  return {
    ...next, phase: 'ELIMINATION_PICK', players,
    settledMainMatchIds: [...state.settledMainMatchIds, matchId],
    mainResult: {
      rankingIds: [...result.rankingIds], winnerId, winnerIds: [...result.winnerIds], gameId: result.gameId,
      loserId, originalLoserId: result.loserId, detainedPlayerId: detainedId, immunityWinnerIds,
      ...(result.metaFacts?.lowResourceComeback === true ? { lowResourceComeback: true } : {}),
    },
    log: [...state.log, ...result.summaryLog, ...(!timeSealed && keptFacts.size ? [`本轮 ${keptFacts.size} 次战术履约已核实，对应双方信任上升。`] : []), ...breachLog,
      `正式主赛《${getSeasonMainGameTitle(state)}》结算：${winners.map((player) => player.name).join('、')}获胜，匹斯奖励已发放；${actualLoser.name}须指定淘汰赛对手。`,
      ...(adjusted ? ['候选保护规则生效：保留已购买豁免，按原始排名依次发放有限主赛豁免，所有胜者匹斯奖励照常发放。'] : []),
      ...(loserId !== result.loserId ? [`${state.players.find((player) => player.id === result.loserId)!.name}受豁免保护，淘汰赛垫底顺延至${actualLoser.name}。`] : [])],
  };
}

/** Only creates a ranking/reward fixture. Real auction/voting rules belong to P1-B. */
export function debugMainMatch(
  state: SeasonState,
  options: { loserId?: string } = {},
  rng: RandomSource = deterministicFallback('src/season/engine.ts'),
): SeasonState {
  assertPhase(state, 'MAIN_MATCH');
  const survivors = state.players.filter((player) => player.isAlive);
  if (survivors.length < 4) throw new Error('常规主赛至少需要四名存活参赛者。');
  const unprotected = survivors.filter((player) => !player.hasImmunity);
  if (unprotected.length < 2) throw new Error('无豁免参赛者不足两人。');
  if (options.loserId && !unprotected.some((player) => player.id === options.loserId)) {
    throw new Error('垫底者必须是存活且无豁免的参赛者。');
  }
  const loser = options.loserId ? alivePlayer(state, options.loserId) : shuffle(unprotected, rng)[0]!;
  const others = shuffle(survivors.filter((player) => player.id !== loser.id), rng);
  // With just two unprotected entrants, crown an already protected entrant so a pair remains.
  const winner = unprotected.length === 2 ? others.find((player) => player.hasImmunity)! : others[0]!;
  const ranking = [winner, ...others.filter((player) => player.id !== winner.id), loser];
  const runnerUp = ranking[1]!;
  const detained = ranking[ranking.length - 2]!;
  return {
    ...state, phase: 'ELIMINATION_PICK',
    settledMainMatchIds: state.mainMatchId ? [...state.settledMainMatchIds, state.mainMatchId] : state.settledMainMatchIds,
    players: state.players.map((player) => ({
      ...player,
      hasImmunity: player.hasImmunity || player.id === winner.id,
      isDetained: player.id === detained.id,
      tempChips: 0,
      pieces: player.id === winner.id ? [...player.pieces, prize(state, player.id, 1), prize(state, player.id, 2)]
        : player.id === runnerUp.id ? [...player.pieces, prize(state, player.id, 1)] : player.pieces,
    })),
    mainResult: { rankingIds: ranking.map((player) => player.id), winnerId: winner.id, loserId: loser.id, detainedPlayerId: detained.id },
    log: [...state.log, `[主赛调试] ${winner.name}获 2 匹斯与豁免，${runnerUp.name}获 1 匹斯；${loser.name}垫底，须指定淘汰赛对手。`],
  };
}

export function getEligibleOpponents(state: SeasonState): Player[] {
  if (state.phase !== 'ELIMINATION_PICK' || !state.mainResult) return [];
  return state.players.filter((player) => player.isAlive && !player.hasImmunity && player.id !== state.mainResult!.loserId);
}

function nomination(state: SeasonState, rng: RandomSource, debug: boolean): string {
  const loser = alivePlayer(state, state.mainResult!.loserId);
  const candidates = getEligibleOpponents(state);
  if (candidates.length === 0) throw new Error('没有合法的淘汰赛对手。');
  const protects = (targetId: string) => state.contracts.filter((contract) =>
    contract.dayCreated === state.day && !contract.isBroken && contract.scope === 'NO_ATTACK'
    && contract.members.includes(loser.id) && contract.members.includes(targetId));
  const honestAllies = (targetId: string) => protects(targetId).some((contract) => !contract.plannedBetrayerIds.includes(loser.id));
  const alternatives = candidates.filter((target) => !honestAllies(target.id));
  // A contract-minded actor cannot voluntarily attack an honest ally when an alternative exists.
  const pool = loser.personality.loyalty >= 0.9 && alternatives.length ? alternatives : candidates;
  return sampleSoftmax(pool.map((target) => {
    const relationship = state.relationships[loser.id]![target.id]!;
    const promised = protects(target.id);
    const plannedBetrayal = promised.some((contract) => contract.plannedBetrayerIds.includes(loser.id));
    return {
      action: target.id,
      utility: 45 + relationship.grudge * loser.personality.vengeance * 0.6 - relationship.trust * 0.3
        + target.pieces.length * 3 + loser.personality.risk * 12
        + nominationAdjustment(state, target.id, debug)
        + (state.config ? leaderPressure(state.players, target.id, chefAiDifficulty(state.config)) * 12 : 0)
        + (plannedBetrayal ? 25 : promised.length ? -65 * loser.personality.loyalty : 0),
    };
  }), loser.personality.logic, rng);
}

export function pickEliminationOpponent(
  state: SeasonState,
  targetId?: string,
  rng: RandomSource = deterministicFallback('src/season/engine.ts'),
  debug = false,
): SeasonState {
  assertPhase(state, 'ELIMINATION_PICK');
  if (!state.mainResult) throw new Error('主赛尚未结算。');
  const loser = alivePlayer(state, state.mainResult.loserId);
  if (loser.isHuman && !targetId) throw new Error('请选择一名无豁免对手。');
  if (!loser.isHuman && targetId) throw new Error('NPC 垫底者将自行决定提名。');
  const selectedId = targetId ?? nomination(state, rng, debug);
  if (!getEligibleOpponents(state).some((player) => player.id === selectedId)) throw new Error('不能指定自己、淘汰者或有豁免的参赛者。');
  let next = state;
  const broken = state.contracts.filter((contract) => contract.dayCreated === state.day && !contract.isBroken
    && contract.scope === 'NO_ATTACK' && contract.members.includes(loser.id) && contract.members.includes(selectedId));
  for (const contract of broken) {
    const context = breakContract(next, contract.id, loser.id);
    next = { ...next, players: context.players, relationships: context.relationships, contracts: context.contracts };
  }
  const selected = alivePlayer(next, selectedId);
  const prepared: SeasonState = {
    ...next, phase: 'DEATH_MATCH', eliminationPair: [loser.id, selectedId],
    duelId: state.duelId + 1, burnedPlayerIds: [], lastDuelResult: null,
    players: next.players.map((player) => ({ ...player, isDetained: player.isDetained && player.id !== loser.id && player.id !== selectedId })),
    log: [...next.log, `${loser.name}指定 ${selected.name}进入${state.config ? '淘汰赛' : '《黑与白》'}。`, ...(broken.length ? [`${loser.name}违背了互不攻击契约，信任破裂。`] : [])],
  };
  return state.config ? prepareDeathChoice(prepared, selectedId, listDeathMetadata().map((game) => game.id), rng) : prepared;
}

/** Candidate selection is a separate phase only when there is an actual choice. */
export function prepareDeathChoice(state: SeasonState, chooserId: string, poolIds: readonly string[], rng: RandomSource): SeasonState {
  if (state.phase !== 'DEATH_MATCH' || !state.eliminationPair?.includes(chooserId)) throw new Error('缺少合法的淘汰赛被提名者。');
  const candidates = drawDeathCandidates(poolIds, rng,state.config?.chefModifiers);
  if (candidates.length === 1) return {...state, deathGameId: candidates[0], deathCandidates: candidates, deathChooserId: chooserId,
    log: [...state.log, `淘汰赛池仅有一项，本轮直接进入《${getDeathMetadata(candidates[0]!).title}》。`]};
  const human=state.players.find(player=>player.isHuman&&state.eliminationPair!.includes(player.id));
  return {...state, phase: 'DEATH_MATCH_SELECT', deathGameId: undefined, deathCandidates: candidates, deathChooserId: chooserId,
    log: [...state.log, human?`${human.name}参战，可从 ${candidates.length} 个候选项目中自行钦点。`:`${alivePlayer(state, chooserId).name}获得淘汰赛钦点权，请从 ${candidates.length} 个候选项目中选择。`]};
}

export function chooseDeathGame(state: SeasonState, gameId: string, selectionActorId?: string): SeasonState {
  assertPhase(state, 'DEATH_MATCH_SELECT');
  if (!state.deathChooserId || !state.eliminationPair?.includes(state.deathChooserId)
    || !state.deathCandidates?.includes(gameId)) throw new Error('淘汰赛项目不在本轮候选中。');
  const actor=alivePlayer(state,selectionActorId??state.deathChooserId);
  if(selectionActorId&&(!actor.isHuman||!state.eliminationPair.includes(actor.id)))throw new Error('只有参战的 NO.09 可以手动钦点本轮项目。');
  const game = getDeathMetadata(gameId);
  return mountCampaignModifier({...state, phase: 'DEATH_MATCH', deathGameId: gameId,
    log: [...state.log, `${actor.name}钦点《${game.title}》作为本轮淘汰赛。`]});
}

export function burnSeasonPiece(state: SeasonState, playerId: string, reason: string, runtime?:PluginRuntimeSnapshot): SeasonState {
  assertPhase(state, 'DEATH_MATCH');
  if (state.activeModifier?.disablePieceBurn) throw new Error('本轮规则词条禁止烧匹斯。');
  const player = alivePlayer(state, playerId);
  if(state.deathGameId&&getDeathMetadata(state.deathGameId).privileges) {
    const [kind,roundText]=reason.split(':'),round=Number(roundText),privileges=getDeathMetadata(state.deathGameId).privileges!;
    const privilege=Object.hasOwn(privileges,kind!)?privileges[kind!]:undefined;
    const scoped=!!runtime&&runtime.pluginId===state.deathGameId&&runtime.matchId===`${state.sessionId}-duel-${state.duelId}`&&getGameExtension(runtime.pluginId)?.validateBurn?.(runtime.state,playerId,reason)===true;
    if(getGameExtension(state.deathGameId)?.validateBurn&&!scoped)throw new Error('当前特权窗口或膛位凭据无效。');
    const key=`${state.duelId}:${playerId}`,counts=state.deathBurnCounts?.[key]??{};
    if(!state.eliminationPair?.includes(playerId)||!privilege||!Number.isInteger(round)||(reason!==`${kind}:${round}`&&!scoped)||round<1||round>(getDeathMetadata(state.deathGameId).maxRounds??8)||!player.pieces.length||counts[reason]
      ||Object.entries(counts).filter(([id])=>id.startsWith(`${kind}:`)).reduce((sum,[,n])=>sum+n,0)>=privilege.limit)throw new Error('本轮已支付、次数用尽或匹斯不足。');
    return {...state,deathBurnCounts:{...state.deathBurnCounts,[key]:{...counts,[reason]:1}},players:state.players.map(p=>p.id===playerId?{...p,pieces:p.pieces.slice(1)}:p),log:[...state.log,`${player.name}烧毁1枚匹斯，使用${privilege.description}（第${round}轮）。`]};
  }
  if (!state.eliminationPair?.includes(playerId) || state.burnedPlayerIds.includes(playerId)) throw new Error('本局不允许再次烧匹斯。');
  if (!reason.trim() || player.pieces.length === 0) throw new Error('匹斯不足或用途无效。');
  return {
    ...state, burnedPlayerIds: [...state.burnedPlayerIds, playerId],
    players: state.players.map((entry) => entry.id === playerId ? { ...entry, pieces: entry.pieces.slice(1) } : entry),
    log: [...state.log, `${player.name}烧毁 1 枚匹斯，启用本局透视。`],
  };
}

/** duelId is an explicit stale-callback token, not merely a reward idempotency hint. */
export function completeSeasonDuel(state: SeasonState, result: MinigameResult, duelId: number): SeasonState {
  if (duelId !== state.duelId || state.settledDuelIds.includes(duelId)) return state;
  assertPhase(state, 'DEATH_MATCH');
  if (!state.eliminationPair || result.winnerIds.length !== 1) throw new Error('淘汰赛结果不合法。');
  const winnerId = result.winnerIds[0]!;
  const [first, second] = state.eliminationPair;
  if (![first, second].includes(winnerId) || ![first, second].includes(result.loserId) || winnerId === result.loserId) {
    throw new Error('结果必须来自本场两名参赛者。');
  }
  const winner = alivePlayer(state, winnerId);
  const loser = alivePlayer(state, result.loserId);
  const bounty=modifierWinnerBonus(state.activeModifier),bonus=chefStakeAmount(loser.pieces.length+bounty,state.config)-loser.pieces.length;
  const players = state.players.map((player): Player => {
    if (player.id === loser.id) return { ...player, isAlive: false, hasImmunity: false, isDetained: false, pieces: [], tempChips: 0, emotion: 'tilt' };
    if (player.id === winner.id) return { ...player, pieces: [...player.pieces, ...loser.pieces,...Array.from({length:Math.max(0,bonus)},(_,i):PieceItem=>({id:`${state.sessionId}-duel${duelId}-bounty${i}`,source:'DEATH_MATCH',glyphId:'NONE',rotation:0,isFlipped:false}))], tempChips: 0, emotion: 'smirk' };
    return player;
  });
  const humanEliminated = players.some((player) => player.isHuman && !player.isAlive);
  const championship = state.finalStage === 'FINAL' || players.filter((player) => player.isAlive).length === 1;
  return {
    ...state, players, phase: humanEliminated || championship ? 'SEASON_END' : 'NIGHT_SHIFT',
    settledDuelIds: [...state.settledDuelIds, duelId],
    championId: championship ? winner.id : null,
    endReason: championship ? 'CHAMPION' : humanEliminated ? 'HUMAN_ELIMINATED' : null,
    lastDuelResult: result,
    log: [...state.log, `${loser.name}被淘汰，${winner.name}收缴其全部剩余 ${loser.pieces.length} 枚匹斯。`,...(bonus?[`赛季奖池：${winner.name}额外获得${bonus}枚匹斯。`]:[]),
      ...(championship ? [`${winner.name}赢得本届赛季冠军。`] : humanEliminated ? ['你被淘汰，本次赛季结束。'] : ['夜间休整。存活状态与战报已更新。'])],
  };
}

function startFinals(state: SeasonState): SeasonState {
  const survivors = state.players.filter((player) => player.isAlive);
  if (survivors.length !== 3 && survivors.length !== 2) throw new Error('决赛签需要两名或三名存活者。');
  const ranked = [...survivors].sort((a, b) => b.pieces.length - a.pieces.length || a.codename.localeCompare(b.codename));
  const semifinal = survivors.length === 3;
  const bye = semifinal ? ranked[0]! : null;
  const pair = semifinal ? ranked.slice(1) : ranked;
  return {
    ...state, phase: 'DEATH_MATCH', finalStage: semifinal ? 'SEMIFINAL' : 'FINAL',
    finalByeId: bye?.id ?? state.finalByeId, eliminationPair: [pair[0]!.id, pair[1]!.id],
    duelId: state.duelId + 1, burnedPlayerIds: [], lastDuelResult: null,
    actionPoints: 0,
    players: state.players.map((player) => ({ ...player, hasImmunity: false, isDetained: false, tempChips: 0 })),
    log: [...state.log, semifinal
      ? `第 ${getSeasonDays(state)} 天决赛签：${bye!.name}凭匹斯数轮空（同分按参赛编号）；${pair[0]!.name}与 ${pair[1]!.name}进行半决赛。`
      : `最终决赛：${pair[0]!.name}对阵 ${pair[1]!.name}，胜者成为唯一冠军。`],
  };
}

export function nextDay(state: SeasonState): SeasonState {
  assertPhase(state, 'NIGHT_SHIFT');
  if (state.day >= getSeasonDays(state)) {
    const finals = startFinals(state);
    return state.config ? prepareDeathChoice(finals, finals.eliminationPair![1], listDeathMetadata().map((game) => game.id), createSeededRng(`${state.rngSeed}-final-${finals.duelId}`)) : finals;
  }
  const human = state.players.find((player) => player.isHuman)!;
  const day = state.day + 1;
  const actionPoints = getSeasonActionPoints(state) - Number(human.isDetained);
  return {
    ...state, day, phase: 'PRE_MATCH_SOCIAL', actionPoints,
    wasDetainedToday: human.isDetained,
    players: state.players.map((player) => ({ ...player, hasImmunity: false, isDetained: false, tempChips: 0, emotion: 'calm', isTilted: false })),
    mainResult: null, eliminationPair: null, burnedPlayerIds: [], lastDuelResult: null,
    mainMatchId: '', mainBurnCounts: {}, socialSignals: [], deathCandidates: undefined, deathChooserId: undefined, deathGameId: undefined,
    log: [...state.log, `第 ${day} 天。豁免权重置，${human.isDetained ? `昨日隔离惩罚生效：你本轮有 ${actionPoints} AP。` : `你本轮有 ${actionPoints} AP。`}`],
  };
}

/** Both NPC seats use exactly the P0 rule engine and sanitized observations. */
export function simulateSeasonDuel(state: SeasonState, rng: RandomSource = deterministicFallback('src/season/engine.ts')): MinigameResult {
  assertPhase(state, 'DEATH_MATCH');
  if (!state.eliminationPair) throw new Error('缺少淘汰赛参赛名单。');
  const actors = { human: alivePlayer(state, state.eliminationPair[0]), ai: alivePlayer(state, state.eliminationPair[1]) };
  if (actors.human.isHuman || actors.ai.isHuman) throw new Error('人类参赛时须实际游玩《黑与白》。');
  let duel = createMatch('human');
  for (let step = 0; step < 10000 && duel.status !== 'FINISHED'; step++) {
    if (duel.status === 'PLAYING') {
      const seat = duel.turn!;
      const decision = chooseCard(buildAiObservation(duel, seat), actors[seat], state.day, rng, chefAiDifficulty(state.config), state.profileSnapshot);
      duel = lockCard(duel, seat, decision.card);
    } else if (duel.status === 'AWAITING_REVEAL') duel = resolveRound(duel);
    else if (duel.status === 'ROUND_RESULT') duel = advanceRound(duel);
    else duel = resolveTiebreak(duel, rng);
  }
  if (!duel.winner) throw new Error('抽牌加赛未能结束，请使用有效的随机数源重试。');
  const winner = actors[duel.winner];
  const loser = actors[duel.winner === 'human' ? 'ai' : 'human'];
  return {
    winnerIds: [winner.id], loserId: loser.id, pieceRewards: {},
    playerStatsDelta: { bluffsAttempted: 0, bluffsCaught: 0, betrayalsCommitted: 0, piecesBurned: 0 },
    summaryLog: [
      ...duel.history.map((record) => `R${record.round}：${actors.human.name}·${record.colors.human === 'black' ? '黑' : '白'} / ${actors.ai.name}·${record.colors.ai === 'black' ? '黑' : '白'}，${record.winner ? `${actors[record.winner].name}得分` : '平局'}。`),
      ...(duel.tiebreakCount ? [`抽牌加赛 ${duel.tiebreakCount} 次。`] : []),
      `${winner.name}以 ${duel.scores[duel.winner]}:${duel.scores[duel.winner === 'human' ? 'ai' : 'human']} 赢下《黑与白》。`,
    ],
  };
}
