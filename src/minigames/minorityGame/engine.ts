import {createMinorityControl,minorityControl,ownMinorityControl,settleMinorityControl,type MinorityControl} from './control';
import type {MatchModifier} from '../../v2/types';
import {resolveIntelDirective,getIntelTarget} from '../../v3/intrigue/intel';
import {latestLoophole,type WithLoopholes} from '../../v3/intrigue/loopholeTypes';
import { adjustRelationship, breakContract } from '../../ai/relationships';
import type { ContractBreach, MainMatchResult } from '../../types/mainMatch';
import type { Player } from '../../types/game';
import type { MainSocialSignal, RelationshipMatrix, SecretContract } from '../../types/social';
import type { RandomSource } from '../../utils/rng';
import { chooseMinorityDeclaration, chooseMinorityVote } from './ai';
import type { DifficultyLevel } from '../../v2/types';
import type { PlayerProfile } from '../../types/meta';
import { difficultyPersonality, leaderPressure,backgroundLeaderPressure,publicLeaderThreat,type PublicLeaderThreat } from '../../v2/difficulty';
import { debtPersonality } from '../../m2/debtPolicy';
import { activeTactic } from '../../m2/matchTactics';
import type { TacticalTerms } from '../../m2/types';

export type VoteSide = 'A' | 'B';
export type MinorityPhase = 'DECLARE' | 'VOTE' | 'REVEAL' | 'ROUND_RESULT' | 'FINISHED';

export interface MinorityInput {
  modifier?:MatchModifier;
  players: Player[];
  day: number;
  relationships: RelationshipMatrix;
  contracts: SecretContract[];
  socialSignals: MainSocialSignal[];
  matchId: string;
  difficulty?: DifficultyLevel;
  profileSnapshot?: Partial<PlayerProfile>;
  allowExpandedPlayers?: boolean;
  m2Enabled?: boolean;
}

export interface MinorityRoundRecord {
  round: number;
  counts: Record<VoteSide, number>;
  survivorIds: string[];
  eliminatedIds: string[];
  outcome: 'MINORITY' | 'REVOTE' | 'FORCED';
  forcedId?: string;
}

export interface MinorityState extends MinorityInput, WithLoopholes {
  control?:MinorityControl;
  phase: MinorityPhase;
  round: number;
  activeIds: string[];
  scores: Record<string, number>;
  declarations: Record<string, VoteSide>;
  /** Private ballot storage: neither the AI projection nor the public view exposes it. */
  votes: Record<string, VoteSide>;
  ghosts: Record<string, VoteSide>;
  ghostUsed: string[];
  tieStreak: number;
  history: MinorityRoundRecord[];
  eliminatedGroups: string[][];
  breaches: ContractBreach[];
  log: string[];
  keptPacts?: {contractId: string; round: number}[];
}

export interface MinorityObservation {
  leaderThreat?:PublicLeaderThreat;
  control?:ReturnType<typeof ownMinorityControl>;
  matchId?: string;
  m2Enabled?: boolean;
  difficulty?: DifficultyLevel;
  profileSnapshot?: Partial<PlayerProfile>;
  actor: Player;
  day: number;
  round: number;
  participants: { id: string; codename: string; personality: Player['personality']; pieceCount: number }[];
  declarations: Record<string, VoteSide>;
  relations: Record<string, { trust: number; grudge: number }>;
  contracts: { id: string; scope: SecretContract['scope']; partnerId: string; plannedBetrayal: boolean; assignedSide: VoteSide; tactical?: TacticalTerms }[];
  signals: Omit<MainSocialSignal, 'truthful'>[];
}

function validSide(value: unknown): value is VoteSide { return value === 'A' || value === 'B'; }

function participant(state: MinorityState, id: string): Player {
  const player = state.players.find((entry) => entry.id === id && state.activeIds.includes(id));
  if (!player) throw new Error('只有本轮仍在少数决中的参赛者可以行动。');
  return player;
}

export function createMinorityGame(input: MinorityInput): MinorityState {
  const players = structuredClone(input.players.filter((player) => player.isAlive));
  if (players.length < 3 || players.length > (input.allowExpandedPlayers ? 8 : 6) || new Set(players.map((player) => player.id)).size !== players.length) {
    throw new Error('少数决需要 3–8 名不同的存活参赛者。');
  }
  return {
    ...input, players, relationships: structuredClone(input.relationships), contracts: structuredClone(input.contracts),
    socialSignals: structuredClone(input.socialSignals), phase: 'DECLARE', round: 1,
    activeIds: players.map((player) => player.id), scores: Object.fromEntries(players.map((player) => [player.id, 0])),
    declarations: {}, votes: {}, ghosts: {}, ghostUsed: [], tieStreak: 0, control:createMinorityControl(),
    history: [], eliminatedGroups: [], breaches: [], log: ['公开表态后匿名投票。只有严格少数且存在真实成员的一方晋级。'],
    ...(input.m2Enabled ? {keptPacts: []} : {}),
  };
}

/** Camps follow explicit negotiated roles, or legacy contestant numbers; sealed ballots are never read. */
export function assignedCoopSide(state: Pick<MinorityState, 'players' | 'm2Enabled'>, contract: SecretContract, playerId: string): VoteSide {
  if (state.m2Enabled && (contract.tactical?.type === 'vote_sync' || contract.tactical?.type === 'target_focus')) return contract.tactical.assignedSide ?? 'A';
  // Negotiated split's baseline belongs to the proposer (first member); legacy promises keep codename assignment.
  if (state.m2Enabled && contract.tactical?.type === 'vote_split' && contract.tactical.assignedSide) return contract.members[0] === playerId
    ? contract.tactical.assignedSide : contract.tactical.assignedSide === 'A' ? 'B' : 'A';
  const members = [...contract.members].sort((a, b) => {
    const left = state.players.find((player) => player.id === a);
    const right = state.players.find((player) => player.id === b);
    return (left?.codename ?? a).localeCompare(right?.codename ?? b);
  });
  return members[0] === playerId ? 'A' : 'B';
}

export function buildMinorityObservation(state: MinorityState, playerId: string): MinorityObservation {
  const actor = participant(state, playerId);
  const ownContracts = state.contracts.filter((c) => !c.isBroken && c.dayCreated === state.day && c.members.includes(playerId) && activeTactic(c, state.round, state.m2Enabled));
  const adjusted = {...structuredClone(actor), personality: difficultyPersonality(actor.personality, state.difficulty, state.profileSnapshot)};
  const alive=state.players.filter(p=>state.activeIds.includes(p.id)),publicScores=state.modifier?.hideMidStats?{}:state.scores,threat=publicLeaderThreat(alive,playerId,publicScores);
  if (state.m2Enabled) adjusted.personality = debtPersonality(adjusted, {game: 'minority', round: state.round,
    participantCount: state.activeIds.length, allyCount: ownContracts.length,
    maxGrudge: Math.max(0, ...Object.values(state.relationships[playerId] ?? {}).map((edge) => edge.grudge)),
    hasDeceptiveSignal: state.socialSignals.some((s) => s.observerId === playerId && s.stance === 'DECEPTIVE'),
    signal: ownContracts.find((c) => c.tactical?.signal)?.tactical?.signal,
    scoreGap: state.scores[playerId] - Math.max(...Object.values(state.scores)),
  });
  return {
    ...(threat?{leaderThreat:threat}:{}),
    actor: adjusted, control:ownMinorityControl(state,playerId), matchId:state.matchId, day: state.day, round: state.round, ...(state.m2Enabled ? {m2Enabled: true} : {}),
    ...(state.difficulty ? {difficulty: state.difficulty, profileSnapshot: state.profileSnapshot} : {}),
    participants: state.players.filter((player) => state.activeIds.includes(player.id)).map((player) => ({
      id: player.id, codename: player.codename, personality: { ...player.personality }, pieceCount: player.pieces.length,
    })),
    declarations: { ...state.declarations },
    relations: Object.fromEntries(state.activeIds.filter((id) => id !== playerId).map((id) => [id, {
      trust: state.relationships[playerId]?.[id]?.trust ?? 0,
      grudge: (state.relationships[playerId]?.[id]?.grudge ?? 0) + (state.difficulty && state.difficulty !== 'rookie' ? leaderPressure(state.players, id, state.difficulty,publicScores) : backgroundLeaderPressure(alive,id,publicScores))*20,
    }])),
    contracts: state.contracts.filter((contract) => !contract.isBroken && contract.dayCreated === state.day
      && contract.members.includes(playerId) && contract.members.every((id) => state.activeIds.includes(id)) && activeTactic(contract, state.round, state.m2Enabled))
      .map((contract) => ({ id: contract.id, scope: contract.scope,
        partnerId: contract.members.find((id) => id !== playerId)!,
        plannedBetrayal: contract.plannedBetrayerIds.includes(playerId),
        assignedSide: assignedCoopSide(state, contract, playerId),
        ...(state.m2Enabled && contract.tactical ? {tactical: {...contract.tactical}} : {}),
      })),
    signals: (state.difficulty === 'rookie' ? [] : state.socialSignals).filter((signal) => signal.day === state.day && signal.observerId === playerId)
      .map(({ truthful: _truthful, ...signal }) => ({ ...signal })),
  };
}

export function declareMinorityRound(state: MinorityState, humanSide?: VoteSide, rng: RandomSource = Math.random): MinorityState {
  if (state.phase !== 'DECLARE') throw new Error('当前不是公开表态阶段。');
  const human = state.players.find((player) => player.isHuman && state.activeIds.includes(player.id));
  if (human && !validSide(humanSide)) throw new Error('请先选择公开表态 A 或 B。');
  // Every NPC declares against the same pre-declaration snapshot.
  const declarations: Record<string, VoteSide> = {};
  for (const player of state.players.filter((entry) => state.activeIds.includes(entry.id))) {
    declarations[player.id] = player.isHuman ? humanSide! : chooseMinorityDeclaration(buildMinorityObservation(state, player.id), rng);
  }
  const misinformation: MainSocialSignal[] = state.m2Enabled ? state.contracts.filter((c) => !c.isBroken && c.dayCreated === state.day
    && c.tactical?.type === 'target_focus' && activeTactic(c, state.round, true)
    && c.tactical.targetId && state.activeIds.includes(c.tactical.targetId)).flatMap((c) => c.members.filter((id) => state.activeIds.includes(id)).map((id) => ({
      id: `${state.matchId}-mislead-${c.id}-${state.round}-${id}`, day: state.day, kind: 'RUMOR' as const,
      observerId: c.tactical!.targetId!, subjectId: id, stance: 'COOPERATIVE' as const, weight: 0.85, truthful: false,
    }))) : [];
  return { ...state, phase: 'VOTE', declarations, socialSignals: [...state.socialSignals, ...misinformation] };
}

export function lockMinorityVote(state: MinorityState, playerId: string, side: VoteSide): MinorityState {
  if (state.phase !== 'VOTE' || !validSide(side)) throw new Error('当前不能提交匿名投票。');
  participant(state, playerId);
  if (state.votes[playerId]) throw new Error('本轮投票已锁定。');
  const hedge=latestLoophole(state,'minorityGame',state.round);
  if(hedge?.side&&playerId===hedge.humanId)side=hedge.side;
  if(hedge?.side&&playerId===hedge.targetId)side=hedge.side==='A'?'B':'A';
  const bought=minorityControl(state).locks[playerId];if(bought)side=bought;
  const votes = { ...state.votes, [playerId]: side };
  return { ...state, votes, phase: state.activeIds.every((id) => votes[id]) ? 'REVEAL' : 'VOTE' };
}

/** All AI votes are computed before any actual human vote is stored. */
export function lockMinorityVotes(state: MinorityState, humanSide?: VoteSide, rng: RandomSource = Math.random): MinorityState {
  if (state.phase !== 'VOTE' || Object.keys(state.votes).length) throw new Error('本轮投票已锁定或无法提交。');
  const human = state.players.find((player) => player.isHuman && state.activeIds.includes(player.id));
  if (human && !validSide(humanSide)) throw new Error('请选择匿名投票 A 或 B。');
  const choices = state.players.filter((entry) => state.activeIds.includes(entry.id)).map((player) => ({
    id: player.id,
    side: player.isHuman ? humanSide! : (():VoteSide=>{const d=resolveIntelDirective(player,'minorityGame',state.matchId),t=getIntelTarget(player,'minorityGame',state.matchId);return d?.command?.kind==='VOTE_A'?'A':d?.command?.kind==='VOTE_B'?'B':t&&validSide(state.declarations[t])?state.declarations[t] as VoteSide:chooseMinorityVote(buildMinorityObservation(state, player.id), rng).vote;})(),
  }));
  let next = state;
  for (const choice of choices) next = lockMinorityVote(next, choice.id, choice.side);
  return next;
}

/** Host payment must be authorized before applying this pure local spend. */
export function burnGhostVote(state: MinorityState, playerId: string, side: VoteSide): MinorityState {
  if (state.phase !== 'VOTE' || !validSide(side)) throw new Error('只能在匿名投票锁定前投放幽灵票。');
  const player = participant(state, playerId);
  if (state.votes[playerId] || state.ghostUsed.includes(playerId)) throw new Error('本局幽灵票已使用或投票已锁定。');
  if (!player.pieces.length) throw new Error('需要 1 枚匹斯投放幽灵票。');
  return {
    ...state, ghosts: { ...state.ghosts, [playerId]: side }, ghostUsed: [...state.ghostUsed, playerId],
    players: state.players.map((entry) => entry.id === playerId ? { ...entry, pieces: entry.pieces.slice(1) } : entry),
  };
}

function settleBreaches(state: MinorityState): MinorityState {
  let next = state;
  for (const contract of state.contracts) {
    if (contract.isBroken || contract.dayCreated !== state.day || contract.scope !== 'COOP_VOTE'
      || !contract.members.every((id) => state.activeIds.includes(id)) || !activeTactic(contract, state.round, state.m2Enabled)) continue;
    const [first, second] = contract.members;
    if (!(state.m2Enabled && contract.tactical) && state.votes[first] !== state.votes[second]) continue;
    const betrayerId = contract.members.find((id) => state.votes[id] !== assignedCoopSide(state, contract, id));
    if (!betrayerId) {
      if (state.m2Enabled && contract.tactical) {
        let relationships = next.relationships;
        for (const [from, to] of [contract.members, [...contract.members].reverse()]) relationships = adjustRelationship(relationships, from!, to!, {trust: 3});
        next = {...next, relationships, keptPacts: [...(next.keptPacts ?? []), {contractId: contract.id, round: state.round}]};
      }
      continue;
    }
    const updated = breakContract({ ...next, actionPoints: 0 }, contract.id, betrayerId);
    const betrayer = state.players.find((player) => player.id === betrayerId)!;
    const victim = state.players.find((player) => contract.members.includes(player.id) && player.id !== betrayerId)!;
    next = {
      ...next, players: updated.players, relationships: updated.relationships, contracts: updated.contracts,
      breaches: [...next.breaches, { contractId: contract.id, betrayerId, round: state.round }],
      log: [...next.log, `${betrayer.name}违背联合投票约定。${victim.name}：“你把承诺也当成了诱饵。”信任下降，仇恨上升。`],
    };
  }
  return next;
}

export function resolveMinorityRound(state: MinorityState): MinorityState {
  if (state.phase !== 'REVEAL' || !state.activeIds.every((id) => validSide(state.votes[id]))) throw new Error('必须等待全部匿名投票锁定。');
  let next = settleMinorityControl(settleBreaches(state));
  const counts: Record<VoteSide, number> = { A: 0, B: 0 };
  const members: Record<VoteSide, string[]> = { A: [], B: [] };
  for (const id of state.activeIds) { counts[state.votes[id]]++; members[state.votes[id]].push(id); }
  for (const side of Object.values(state.ghosts)) counts[side]++;
  const smaller: VoteSide | null = counts.A === counts.B ? null : counts.A < counts.B ? 'A' : 'B';
  const standoff = smaller === null || members[smaller].length === 0;
  let outcome: MinorityRoundRecord['outcome'] = 'MINORITY';
  let survivorIds: string[];
  let eliminatedIds: string[];
  let forcedId: string | undefined;
  if (standoff && state.tieStreak === 0) {
    outcome = 'REVOTE'; survivorIds = [...state.activeIds]; eliminatedIds = [];
  } else if (standoff) {
    outcome = 'FORCED';
    forcedId = [...state.activeIds].sort((a, b) => {
      const left = next.players.find((player) => player.id === a)!;
      const right = next.players.find((player) => player.id === b)!;
      return left.pieces.length - right.pieces.length || left.codename.localeCompare(right.codename);
    })[0]!;
    eliminatedIds = [forcedId]; survivorIds = state.activeIds.filter((id) => id !== forcedId);
  } else {
    survivorIds = members[smaller!]; eliminatedIds = state.activeIds.filter((id) => !survivorIds.includes(id));
  }
  const scores = { ...next.scores };
  if (outcome === 'MINORITY') for (const id of survivorIds) scores[id]++;
  const record: MinorityRoundRecord = { round: state.round, counts, survivorIds: [...survivorIds], eliminatedIds: [...eliminatedIds], outcome, ...(forcedId ? { forcedId } : {}) };
  const finished = survivorIds.length <= 2;
  next = {
    ...next, activeIds: survivorIds, scores, phase: finished ? 'FINISHED' : 'ROUND_RESULT',
    tieStreak: outcome === 'REVOTE' ? 1 : 0, ghosts: {},
    history: [...next.history, record],
    eliminatedGroups: eliminatedIds.length ? [...next.eliminatedGroups, eliminatedIds] : next.eliminatedGroups,
    players: next.players.map((player) => ({ ...player,
      emotion: player.isTilted ? 'tilt' : eliminatedIds.includes(player.id) ? 'sweat' : survivorIds.includes(player.id) && outcome === 'MINORITY' ? 'smirk' : player.emotion,
    })),
    log: [...next.log, `第 ${state.round} 轮：A ${counts.A} / B ${counts.B}。${outcome === 'REVOTE' ? '平票或空边，原班人马重投一次。' : outcome === 'FORCED' ? `连续僵持，按匹斯数与编号移除 ${next.players.find((player) => player.id === forcedId)!.name}。` : `严格少数方晋级，本轮 ${survivorIds.length} 人留在少数决中。`}`],
  };
  return next;
}

export function advanceMinorityRound(state: MinorityState): MinorityState {
  if (state.phase !== 'ROUND_RESULT') throw new Error('当前无法开始下一轮。');
  return { ...state, phase: 'DECLARE', round: state.round + 1, declarations: {}, votes: {}, ghosts: {},control:{...createMinorityControl(state.round+1),hedges:minorityControl(state).hedges,events:minorityControl(state).events} };
}

/** Anonymous public projection deliberately excludes ballot ownership, hidden intentions and ghost owners. */
export function getMinorityPublicView(state: MinorityState, viewerId = 'human') {
  return {
    round: state.round, phase: state.phase, activeIds: [...state.activeIds], scores: { ...state.scores },
    declarations: { ...state.declarations }, history: structuredClone(state.history), log: [...state.log],
    ownVote: state.votes[viewerId] ?? null, ownGhostUsed: state.ghostUsed.includes(viewerId),
    ownGhost: state.ghosts[viewerId] ?? null,
  };
}

export function getMinorityResult(state: MinorityState): MainMatchResult {
  if (state.phase !== 'FINISHED' || !state.eliminatedGroups.length) throw new Error('少数决尚未结束。');
  const compare = (a: string, b: string) => state.scores[b] - state.scores[a]
    || state.players.find((player) => player.id === b)!.pieces.length - state.players.find((player) => player.id === a)!.pieces.length
    || state.players.find((player) => player.id === a)!.codename.localeCompare(state.players.find((player) => player.id === b)!.codename);
  const breachCount = (id: string) => state.breaches.filter((breach) => breach.betrayerId === id).length;
  const rankingIds = [
    ...[...state.activeIds].sort(compare),
    ...[...state.eliminatedGroups].reverse().flatMap((group) => [...group].sort((a, b) => breachCount(a) - breachCount(b) || compare(a, b))),
  ];
  const human = state.players.find((player) => player.isHuman);
  return {
    gameId: 'minorityGame', matchId: state.matchId, rankingIds,
    winnerIds: rankingIds.filter((id) => state.activeIds.includes(id)),
    loserId: rankingIds.at(-1)!, detainedPlayerId: rankingIds.at(-2), pieceRewards: {},
    breaches: state.breaches.map((breach) => ({ ...breach })),
    ...(state.m2Enabled ? {keptPacts: state.keptPacts?.map((fact) => ({...fact})) ?? []} : {}),
    playerStatsDelta: { bluffsAttempted: 0, bluffsCaught: 0,
      betrayalsCommitted: human ? breachCount(human.id) : 0, piecesBurned: Number(Boolean(human && state.ghostUsed.includes(human.id))) },
    summaryLog: [...state.log, `少数决结束：${state.activeIds.map((id) => state.players.find((player) => player.id === id)!.name).join('、')}获胜。`],
  };
}
