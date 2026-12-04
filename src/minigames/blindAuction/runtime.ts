import type {Player} from '../../types/game';
import type {MainMatchPlugin} from '../../v2/pluginTypes';
import View from './View';
import {createAuction,getAuctionResult,upgradeAuctionRuntime} from './engine';
import {buildAuctionObservation,chooseAuctionBid,chooseAuctionDeclaration} from './ai';
import {getMainMetadata} from '../catalog';
import {validateAuctionRuntime} from '../../v2/pluginRuntime';
import {getDifficultyConfig} from '../../v2/difficulty';
export const plugin:MainMatchPlugin<any>={
  id: 'blindAuction', name: '盲注竞拍', title: '盲注竞拍', subtitle: '暗标与资源定价', kind: 'MAIN_MATCH', archetype: 'bluff',
  minPlayers: 3, maxPlayers: 8, supportedProposals: ['auction_yield', 'auction_pressure'], proposalTemplates: getMainMetadata('blindAuction').proposalTemplates!, ruleSummary: getMainMetadata('blindAuction').ruleSummary!, View: View, metadata: getMainMetadata('blindAuction'),
  createInitialState: (ctx) => createAuction({...ctx, allowExpandedPlayers: true, initialChips: ctx.initialChips ?? getDifficultyConfig(ctx.difficulty).initialChips}),
  getAiDecision: (state, actorId, difficulty, rng) => {
    const actor = state.players.find((player:Player) => player.id === actorId);
    if (!actor) throw new Error('决策者不在本场主赛。');
    const observation = buildAuctionObservation({...state, difficulty}, actorId);
    return state.status === 'DECLARE' ? chooseAuctionDeclaration(observation, actor, rng) : chooseAuctionBid(observation, actor, rng);
  },
  getResult: getAuctionResult, upgradeRuntime: state=>upgradeAuctionRuntime(state as Parameters<typeof upgradeAuctionRuntime>[0]), validateRuntime: (state, ctx) => validateAuctionRuntime(state, ctx.players, ctx.matchId),
};
export default plugin;
