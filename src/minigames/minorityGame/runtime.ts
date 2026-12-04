import type {MainMatchPlugin} from '../../v2/pluginTypes';
import View from './View';
import {createMinorityGame,getMinorityResult,buildMinorityObservation,upgradeMinorityRuntime} from './engine';
import {chooseMinorityVote,chooseMinorityDeclaration} from './ai';
import {getMainMetadata} from '../catalog';
import {validateMinorityRuntime} from '../../v2/pluginRuntime';
export const plugin:MainMatchPlugin<any>={
  id: 'minorityGame', name: '少数决', title: '少数决', subtitle: '匿名分流与承诺', kind: 'MAIN_MATCH', archetype: 'social',
  minPlayers: 3, maxPlayers: 8, supportedProposals: ['vote_sync', 'vote_split', 'target_focus'], proposalTemplates: getMainMetadata('minorityGame').proposalTemplates!, ruleSummary: getMainMetadata('minorityGame').ruleSummary!, View: View, metadata: getMainMetadata('minorityGame'),
  createInitialState: (ctx) => createMinorityGame({...ctx, allowExpandedPlayers: true}),
  getAiDecision: (state, actorId, difficulty, rng) => {
    const observation = buildMinorityObservation({...state, difficulty}, actorId);
    return state.phase === 'DECLARE' ? chooseMinorityDeclaration(observation, rng) : chooseMinorityVote(observation, rng);
  },
  getResult: getMinorityResult, upgradeRuntime: upgradeMinorityRuntime, validateRuntime: (state, ctx) => validateMinorityRuntime(state, ctx.players, ctx.matchId),
};
export default plugin;
