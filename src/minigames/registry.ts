import '../v3/intrigue/rulebookData';
import '../v31/quicklookData';
import {createElement} from 'react';
import {registerRuntimeContract} from '../v34/runtimeRegistry';
import type { MainGameId, MainMatchPluginProps } from '../types/mainMatch';
import type { MinigameResult } from '../types/minigame';
import type { Player } from '../types/game';
import type { PlayerProfile } from '../types/meta';
import BlindAuctionView from './blindAuction/View';
import MinorityGameView from './minorityGame/View';
import BlackAndWhiteView from './blackAndWhite/View';
import { createAuction, getAuctionResult, upgradeAuctionRuntime } from './blindAuction/engine';
import { buildAuctionObservation, chooseAuctionBid, chooseAuctionDeclaration } from './blindAuction/ai';
import { createMinorityGame, getMinorityResult, buildMinorityObservation, upgradeMinorityRuntime } from './minorityGame/engine';
import { chooseMinorityVote, chooseMinorityDeclaration } from './minorityGame/ai';
import { createMatch, buildAiObservation, lockCard, resolveRound, advanceRound, resolveTiebreak, type BlackAndWhiteState } from './blackAndWhite/engine';
import { chooseCard } from './blackAndWhite/ai';
import { getMainGameId, getMainGameTitle } from './schedule';
import type {MainMatchInitContext,DeathMatchInitContext} from '../v2/pluginTypes';
import { GameRegistry, type MainMatchPlugin, type DeathMatchPlugin } from '../v2/pluginTypes';
import { getMainMetadata, getDeathMetadata, registerMainMetadata, registerDeathMetadata } from './catalog';
import { validateAuctionRuntime, validateMinorityRuntime, validateBlackWhiteRuntime } from '../v2/pluginRuntime';
import { getDifficultyConfig } from '../v2/difficulty';
import {installLegacyRegistry} from '../v40/legacyBridge';

export const gameRegistry = new GameRegistry({
  main: (plugin) => {registerRuntimeContract(plugin.id,{upgrade:plugin.upgradeRuntime,ledger:plugin.getPublicLedger,replay:plugin.Replay?(runtime,viewerId)=>createElement(plugin.Replay!,{runtime,viewerId}):undefined,validate:(state,matchId)=>{const s=state as MainMatchInitContext;return plugin.validateRuntime(state,{...s,matchId});}});registerMainMetadata({...({id: plugin.id as MainGameId, name: plugin.name, title: plugin.title,
    kind: 'MAIN_MATCH', minPlayers: plugin.minPlayers, maxPlayers: plugin.maxPlayers, initialTempChips: 0,
    maxWinners: 1, reward: 'WINNERS', breachScope: 'NO_ATTACK', maxRounds: 100, privileges: {}} as const), ...plugin.metadata,
    id: plugin.id, name: plugin.name, title: plugin.title, ruleSummary: plugin.ruleSummary, proposalTemplates: plugin.proposalTemplates});},
  death: (plugin) => {registerRuntimeContract(plugin.id,{upgrade:plugin.upgradeRuntime,ledger:plugin.getPublicLedger,replay:plugin.Replay?(runtime,viewerId)=>createElement(plugin.Replay!,{runtime,viewerId}):undefined,validate:(state,matchId)=>plugin.validateRuntime(state,{...(state as DeathMatchInitContext),matchId})});registerDeathMetadata(plugin.metadata ?? {id: plugin.id, name: plugin.name, title: plugin.title, kind: 'DEATH_MATCH', minPlayers: 2, maxPlayers: 2});},
});
gameRegistry.registerMain({
  id: 'blindAuction', name: '盲注竞拍', title: '盲注竞拍', subtitle: '暗标与资源定价', kind: 'MAIN_MATCH', archetype: 'bluff',
  minPlayers: 3, maxPlayers: 8, supportedProposals: ['auction_yield', 'auction_pressure'], proposalTemplates: getMainMetadata('blindAuction').proposalTemplates!, ruleSummary: getMainMetadata('blindAuction').ruleSummary!, View: BlindAuctionView, metadata: getMainMetadata('blindAuction'),
  createInitialState: (ctx) => createAuction({...ctx, allowExpandedPlayers: true, initialChips: ctx.initialChips ?? getDifficultyConfig(ctx.difficulty).initialChips}),
  getAiDecision: (state, actorId, difficulty, rng) => {
    const actor = state.players.find((player) => player.id === actorId);
    if (!actor) throw new Error('决策者不在本场主赛。');
    const observation = buildAuctionObservation({...state, difficulty}, actorId);
    return state.status === 'DECLARE' ? chooseAuctionDeclaration(observation, actor, rng) : chooseAuctionBid(observation, actor, rng);
  },
  getResult: getAuctionResult, upgradeRuntime: state=>upgradeAuctionRuntime(state as Parameters<typeof upgradeAuctionRuntime>[0]), validateRuntime: (state, ctx) => validateAuctionRuntime(state, ctx.players, ctx.matchId),
});
gameRegistry.registerMain({
  id: 'minorityGame', name: '少数决', title: '少数决', subtitle: '匿名分流与承诺', kind: 'MAIN_MATCH', archetype: 'social',
  minPlayers: 3, maxPlayers: 8, supportedProposals: ['vote_sync', 'vote_split', 'target_focus'], proposalTemplates: getMainMetadata('minorityGame').proposalTemplates!, ruleSummary: getMainMetadata('minorityGame').ruleSummary!, View: MinorityGameView, metadata: getMainMetadata('minorityGame'),
  createInitialState: (ctx) => createMinorityGame({...ctx, allowExpandedPlayers: true}),
  getAiDecision: (state, actorId, difficulty, rng) => {
    const observation = buildMinorityObservation({...state, difficulty}, actorId);
    return state.phase === 'DECLARE' ? chooseMinorityDeclaration(observation, rng) : chooseMinorityVote(observation, rng);
  },
  getResult: getMinorityResult, upgradeRuntime: upgradeMinorityRuntime, validateRuntime: (state, ctx) => validateMinorityRuntime(state, ctx.players, ctx.matchId),
});

interface DeathPluginState { match: BlackAndWhiteState; players: Player[]; day: number; profileSnapshot?: Partial<PlayerProfile> }
gameRegistry.registerDeath<DeathPluginState>({
  id: 'blackAndWhite', name: '黑与白', title: '黑与白', subtitle: '九张牌，一位生还者', kind: 'DEATH_MATCH', archetype: 'bluff',
  minPlayers: 2, maxPlayers: 2, View: BlackAndWhiteView, metadata: getDeathMetadata('blackAndWhite'),
  createInitialState: (ctx) => {
    if (ctx.players.length !== 2 || new Set(ctx.players.map((player) => player.id)).size !== 2 || ctx.players.filter((player) => player.isHuman).length > 1) throw new Error('淘汰赛需要两名不同的参赛者。');
    const players = structuredClone(ctx.players).sort((a, b) => Number(b.isHuman) - Number(a.isHuman));
    return {match: createMatch(), players, day: ctx.day, profileSnapshot: ctx.profileSnapshot};
  },
  getAiDecision: (state, actorId, difficulty, rng) => {
    const actor = state.players.find((player) => player.id === actorId);
    if (!actor) throw new Error('决策者不在本场淘汰赛。');
    return chooseCard(buildAiObservation(state.match, actor.id === state.players[0]!.id ? 'human' : 'ai'), actor, state.day, rng, difficulty, state.profileSnapshot);
  },
  getResult: (state): MinigameResult => {
    if (state.match.status !== 'FINISHED' || !state.match.winner) throw new Error('淘汰赛尚未结束。');
    const winner = state.players[state.match.winner === 'human' ? 0 : 1]!;
    const loser = state.players.find((player) => player.id !== winner.id)!;
    return {winnerIds: [winner.id], loserId: loser.id, pieceRewards: {},
      playerStatsDelta: {bluffsAttempted: 0, bluffsCaught: 0, betrayalsCommitted: 0, piecesBurned: Number(state.match.peekUsed.human)},
      summaryLog: [`${winner.name}赢下《黑与白》。`]};
  },
  validateRuntime: (state) => validateBlackWhiteRuntime(state) || typeof state === 'object' && state !== null
    && 'match' in state && validateBlackWhiteRuntime(state.match),
  simulate: (ctx, rng) => {
    if (ctx.players.length !== 2 || ctx.players.some((player) => player.isHuman)) throw new Error('玩家参赛时不能模拟淘汰赛。');
    const actors = {human: ctx.players[0]!, ai: ctx.players[1]!};
    let match = createMatch();
    for (let step = 0; step < 10000 && match.status !== 'FINISHED'; step++) {
      if (match.status === 'PLAYING') {
        const seat = match.turn!;
        match = lockCard(match, seat, chooseCard(buildAiObservation(match, seat), actors[seat], ctx.day, rng, ctx.difficulty, ctx.profileSnapshot).card);
      } else if (match.status === 'AWAITING_REVEAL') match = resolveRound(match);
      else if (match.status === 'ROUND_RESULT') match = advanceRound(match);
      else match = resolveTiebreak(match, rng);
    }
    if (!match.winner) throw new Error('随机抽牌未能收束。');
    const winner = actors[match.winner], loser = actors[match.winner === 'human' ? 'ai' : 'human'];
    return {winnerIds: [winner.id], loserId: loser.id, pieceRewards: {},
      playerStatsDelta: {bluffsAttempted: 0, bluffsCaught: 0, betrayalsCommitted: 0, piecesBurned: 0},
      summaryLog: match.history.map((record) => `《黑与白》R${record.round}：${record.winner ? actors[record.winner].name + '得分' : '平局'}。`)};
  },
});

installLegacyRegistry(gameRegistry);
export const getMainPlugin = (id: string) => gameRegistry.getMain(id);
export const getDeathPlugin = (id: string) => gameRegistry.getDeath(id);
export const listMainPlugins = () => gameRegistry.listMain();
export const listDeathPlugins = () => gameRegistry.listDeath();
export const initializeMainMatch = gameRegistry.createMain.bind(gameRegistry);
export const initializeDeathMatch = gameRegistry.createDeath.bind(gameRegistry);
export type MainMatchDefinition = MainMatchPlugin;
export const mainMatchRegistry = Object.fromEntries(listMainPlugins().map((plugin) => [plugin.id, plugin])) as Record<MainGameId, MainMatchDefinition>;
export function getScheduledMainMatch(day: number): MainMatchDefinition { return getMainPlugin(getMainGameId(day)); }
export { getMainGameId, getMainGameTitle, GameRegistry };
export type { MainMatchPlugin, DeathMatchPlugin, MainMatchPluginProps };
