import type {DeathMatchPlugin} from '../../v2/pluginTypes';
import type {MinigameResult} from '../../types/minigame';
import type {Player} from '../../types/game';
import type {PlayerProfile} from '../../types/meta';
import View from './View';
import {createMatch,buildAiObservation,lockCard,resolveRound,advanceRound,resolveTiebreak,type BlackAndWhiteState} from './engine';
import {chooseCard,registerBlackWhiteCfr} from './ai';
import {chooseCfrBlackWhite} from '../../ai/cfr/games/blackAndWhite';
import {getDeathMetadata} from '../catalog';
import {validateBlackWhiteRuntime} from '../../v2/pluginRuntime';
interface DeathPluginState {match:BlackAndWhiteState;players:Player[];day:number;profileSnapshot?:Partial<PlayerProfile>}
registerBlackWhiteCfr(chooseCfrBlackWhite);
export const plugin:DeathMatchPlugin<DeathPluginState>={
  id: 'blackAndWhite', name: '黑与白', title: '黑与白', subtitle: '九张牌，一位生还者', kind: 'DEATH_MATCH', archetype: 'bluff',
  minPlayers: 2, maxPlayers: 2, View: View, metadata: getDeathMetadata('blackAndWhite'),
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
};
export default plugin;
