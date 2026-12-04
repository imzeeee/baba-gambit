import {registerEngineRuntime} from '../../v2/engineRuntimeRegistry';
import {validateMinorityRuntime} from '../../v2/pluginRuntime';
import {createMinorityControl,minorityControl,ownMinorityControl,readMinorityControl,settleMinorityControl,type MinorityControl} from './control';
import type {MatchModifier} from '../../v2/types';
import {resolveIntelDirective,getIntelTarget} from '../../v3/intrigue/intel';
import {latestLoophole,type WithLoopholes} from '../../v3/intrigue/loopholeTypes';
import { adjustRelationship, breakContract } from '../../ai/relationships';
import type { ContractBreach, MainMatchResult } from '../../types/mainMatch';
import type { Player } from '../../types/game';
import type { MainSocialSignal, RelationshipMatrix, SecretContract } from '../../types/social';
import { createSeededRng, type RandomSource } from '../../utils/rng';
import { chooseMinorityDeclaration, chooseMinorityVote } from './ai';
import type { DifficultyLevel } from '../../v2/types';
import type { PlayerProfile } from '../../types/meta';
import { difficultyPersonality, leaderPressure,backgroundLeaderPressure,publicLeaderThreat,type PublicLeaderThreat } from '../../v2/difficulty';
import { debtPersonality } from '../../m2/debtPolicy';
import { activeTactic } from '../../m2/matchTactics';
import type { TacticalTerms } from '../../m2/types';

export type VoteSide = 'A' | 'B';
export type MinorityConfidence = 1 | 2;
export interface MinorityOdds { A: number; B: number }
export const MINORITY_ROUNDS = 5;
export type MinorityPhase = 'DECLARE' | 'VOTE' | 'REVEAL' | 'ROUND_RESULT' | 'FINISHED';

export interface MinorityInput {
  rngSeed?: number;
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
  /** Legacy outcome tags are read only for safe save upgrades. */
  outcome: 'MINORITY' | 'TIE' | 'REVOTE' | 'FORCED';
  odds?: MinorityOdds;
  minoritySide?: VoteSide | null;
  /** Already-public differences between successive scoreboard totals; never ballot data. */
  scoreChanges?: Record<string, number>;
  forcedId?: string;
}

export interface MinorityState extends MinorityInput, WithLoopholes {
  rulesVersion: 2;
  maxRounds: 5;
  odds: MinorityOdds;
  /** Private confidence choices, committed atomically with each ballot. */
  confidence: Record<string, MinorityConfidence>;
  sealedRounds: {round: number; odds: MinorityOdds; votes: Record<string, VoteSide>; confidence: Record<string, MinorityConfidence>}[];
  legacyHistory?: MinorityRoundRecord[];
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
  odds: MinorityOdds;
  maxRounds: number;
  scores: Record<string, number>;
  history: {round: number; counts: Record<VoteSide, number>; odds?: MinorityOdds; minoritySide?: VoteSide | null}[];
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
    ...input, rulesVersion: 2, maxRounds: 5, odds: minorityRoundOdds(input, 1), confidence: {}, sealedRounds: [], players, relationships: structuredClone(input.relationships), contracts: structuredClone(input.contracts),
    socialSignals: structuredClone(input.socialSignals), phase: 'DECLARE', round: 1,
    activeIds: players.map((player) => player.id), scores: Object.fromEntries(players.map((player) => [player.id, 0])),
    declarations: {}, votes: {}, ghosts: {}, ghostUsed: [], tieStreak: 0, control:createMinorityControl(),
    history: [], eliminatedGroups: [], breaches: [], log: ['五轮全员留场。少数方按赔率与信心加分，多数或平票按信心扣分；总分决定最终排名。'],
    ...(input.m2Enabled ? {keptPacts: []} : {}),
  };
}

/** Round-local seed keeps odds stable across reloads without consuming the deal/AI stream. */
export function minorityRoundOdds(input: Pick<MinorityInput, 'matchId' | 'day' | 'rngSeed'>, round: number): MinorityOdds {
  const rng = createSeededRng(`${input.rngSeed ?? 0}:${input.matchId}:${input.day}:minority-odds:${round}`);
  return rng() < .5 ? {A: 2, B: 4} : {A: 4, B: 2};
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
    odds: {...state.odds}, maxRounds: MINORITY_ROUNDS, scores: {...publicScores},
    history: state.history.map(({round, counts, odds, minoritySide}) => ({round, counts: {...counts}, ...(odds ? {odds: {...odds}} : {}), ...(minoritySide !== undefined ? {minoritySide} : {})})),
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

export function declareMinorityRound(state: MinorityState, humanSide?: VoteSide, rng: RandomSource = createSeededRng(`${state.rngSeed??0}:${state.matchId}:minority-declare:${state.round}`)): MinorityState {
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

export function lockMinorityVote(state: MinorityState, playerId: string, side: VoteSide, confidence: MinorityConfidence = 1): MinorityState {
  if (confidence !== 1 && confidence !== 2) throw new Error('信心倍率只能选择 1x 或 2x。');
  if (state.phase !== 'VOTE' || !validSide(side)) throw new Error('当前不能提交匿名投票。');
  participant(state, playerId);
  if (state.votes[playerId]) throw new Error('本轮投票已锁定。');
  const hedge=latestLoophole(state,'minorityGame',state.round);
  if(hedge?.side&&playerId===hedge.humanId)side=hedge.side;
  if(hedge?.side&&playerId===hedge.targetId)side=hedge.side==='A'?'B':'A';
  const bought=minorityControl(state).locks[playerId];if(bought)side=bought;
  const votes = { ...state.votes, [playerId]: side };
  return { ...state, votes, confidence: {...state.confidence, [playerId]: confidence}, phase: state.activeIds.every((id) => votes[id]) ? 'REVEAL' : 'VOTE' };
}

/** All AI votes are computed before any actual human vote is stored. */
export function lockMinorityVotes(state: MinorityState, humanSide?: VoteSide, rng: RandomSource = createSeededRng(`${state.rngSeed??0}:${state.matchId}:minority-lock:${state.round}`), humanConfidence: MinorityConfidence = 1): MinorityState {
  if (humanConfidence !== 1 && humanConfidence !== 2) throw new Error('信心倍率只能选择 1x 或 2x。');
  if (state.phase !== 'VOTE' || Object.keys(state.votes).length) throw new Error('本轮投票已锁定或无法提交。');
  const human = state.players.find((player) => player.isHuman && state.activeIds.includes(player.id));
  if (human && !validSide(humanSide)) throw new Error('请选择匿名投票 A 或 B。');
  const choices = state.players.filter((entry) => state.activeIds.includes(entry.id)).map((player) => {
    if (player.isHuman) return {id: player.id, side: humanSide!, confidence: humanConfidence};
    const decision = chooseMinorityVote(buildMinorityObservation(state, player.id), rng);
    const directive = resolveIntelDirective(player, 'minorityGame', state.matchId);
    const target = getIntelTarget(player, 'minorityGame', state.matchId);
    const side: VoteSide = directive?.command?.kind === 'VOTE_A' ? 'A' : directive?.command?.kind === 'VOTE_B' ? 'B'
      : target && validSide(state.declarations[target]) ? state.declarations[target] : decision.vote;
    return {id: player.id, side, confidence: decision.confidence};
  });
  let next = state;
  for (const choice of choices) next = lockMinorityVote(next, choice.id, choice.side, choice.confidence);
  return next;
}

/** Host payment must be authorized before applying this pure local spend. */
export function burnGhostVote(state: MinorityState, playerId: string, side: VoteSide): MinorityState {
  if (state.modifier?.disablePieceBurn) throw new Error('本轮禁止烧匹斯。');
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
  // A ghost may tip the count, but an empty real camp never generates a scorer.
  const minoritySide = smaller !== null && members[smaller].length > 0 ? smaller : null;
  const scores = {...next.scores};
  for (const id of state.activeIds) {
    const multiplier = state.confidence[id] ?? 1;
    scores[id] += (minoritySide !== null && state.votes[id] === minoritySide ? state.odds[minoritySide] : -1) * multiplier;
  }
  const scoreChanges = Object.fromEntries(state.activeIds.map(id => [id, scores[id] - next.scores[id]]));
  const record: MinorityRoundRecord = {round: state.round, counts, odds: {...state.odds}, minoritySide, scoreChanges,
    survivorIds: [...state.activeIds], eliminatedIds: [], outcome: minoritySide === null ? 'TIE' : 'MINORITY'};
  next = {
    ...next, scores, phase: state.round >= MINORITY_ROUNDS ? 'FINISHED' : 'ROUND_RESULT',
    tieStreak: 0, ghosts: {}, history: [...next.history, record], eliminatedGroups: [],
    sealedRounds: [...next.sealedRounds, {round: state.round, odds: {...state.odds}, votes: {...state.votes}, confidence: Object.fromEntries(state.activeIds.map(id => [id, state.confidence[id] ?? 1]))}],
    players: next.players.map(player => ({...player, emotion: player.isTilted ? 'tilt'
      : minoritySide && state.votes[player.id] === minoritySide ? 'smirk' : 'sweat'})),
    log: [...next.log, `第 ${state.round} / ${MINORITY_ROUNDS} 轮：A ${counts.A} / B ${counts.B}。${minoritySide ? `${minoritySide} 为真实非空少数方，获得 ${state.odds[minoritySide]} × 信心倍率分；其余扣 1 × 信心倍率分。` : '平票或空边僵局，全员扣 1 × 信心倍率分。'}全员继续留场。`],
  };
  return next;
}

export function advanceMinorityRound(state: MinorityState): MinorityState {
  if (state.phase !== 'ROUND_RESULT' || state.round >= MINORITY_ROUNDS) throw new Error('当前无法开始下一轮。');
  return { ...state, phase: 'DECLARE', round: state.round + 1, odds: minorityRoundOdds(state, state.round + 1), confidence: {}, declarations: {}, votes: {}, ghosts: {},control:{...createMinorityControl(state.round+1),hedges:minorityControl(state).hedges,events:minorityControl(state).events} };
}

/** Anonymous public projection deliberately excludes ballot ownership, hidden intentions and ghost owners. */
export function getMinorityPublicView(state: MinorityState, viewerId = 'human') {
  return {
    round: state.round, maxRounds: MINORITY_ROUNDS, odds: {...state.odds}, phase: state.phase, activeIds: [...state.activeIds], scores: { ...state.scores },
    declarations: { ...state.declarations },
    history: state.history.map(({round, counts, survivorIds, eliminatedIds, outcome, odds, minoritySide, scoreChanges}) => ({round, counts: {...counts}, survivorIds: [...survivorIds], eliminatedIds: [...eliminatedIds], outcome, ...(odds ? {odds: {...odds}} : {}), ...(minoritySide !== undefined ? {minoritySide} : {}), ...(scoreChanges ? {scoreChanges: {...scoreChanges}} : {})})), log: [...state.log],
    ownVote: state.votes[viewerId] ?? null, ownConfidence: state.confidence[viewerId] ?? null, ownGhostUsed: state.ghostUsed.includes(viewerId),
    ownGhost: state.ghosts[viewerId] ?? null,
  };
}

export function getMinorityResult(state: MinorityState): MainMatchResult {
  if (state.phase !== 'FINISHED' || state.round !== MINORITY_ROUNDS || state.history.length !== MINORITY_ROUNDS) throw new Error('少数决尚未结束。');
  const compare = (a: string, b: string) => state.scores[b] - state.scores[a]
    || state.players.find((player) => player.id === b)!.pieces.length - state.players.find((player) => player.id === a)!.pieces.length
    || state.players.find((player) => player.id === a)!.codename.localeCompare(state.players.find((player) => player.id === b)!.codename, undefined, {numeric: true}) || a.localeCompare(b);
  const breachCount = (id: string) => state.breaches.filter((breach) => breach.betrayerId === id).length;
  const rankingIds = [...state.activeIds].sort(compare);
  const human = state.players.find((player) => player.isHuman);
  return {
    gameId: 'minorityGame', matchId: state.matchId, rankingIds,
    winnerIds: [rankingIds[0]!],
    loserId: rankingIds.at(-1)!, detainedPlayerId: rankingIds.at(-2), pieceRewards: {},
    breaches: state.breaches.map((breach) => ({ ...breach })),
    ...(state.m2Enabled ? {keptPacts: state.keptPacts?.map((fact) => ({...fact})) ?? []} : {}),
    playerStatsDelta: { bluffsAttempted: 0, bluffsCaught: 0,
      betrayalsCommitted: human ? breachCount(human.id) : 0, piecesBurned: Number(Boolean(human && state.ghostUsed.includes(human.id))) },
    summaryLog: [...state.log, `少数决结束：${state.players.find(player => player.id === rankingIds[0])!.name}以 ${state.scores[rankingIds[0]]} 分获胜；同分按匹斯与编号裁决。`],
  };
}

const runtimeObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const runtimeInteger = (value: unknown, min: number, max: number) => Number.isSafeInteger(value) && Number(value) >= min && Number(value) <= max;

/** New-rule structural guard. The host additionally checks players, resources, contracts and paid receipts. */
export function validateV34MinorityRuntime(value: unknown): value is MinorityState {
  if (!runtimeObject(value) || value.rulesVersion !== 2 || value.maxRounds !== MINORITY_ROUNDS
    || !runtimeInteger(value.round, 1, MINORITY_ROUNDS) || !Array.isArray(value.players)
    || value.players.length < 3 || value.players.length > 8 || !value.players.every(p => runtimeObject(p) && typeof p.id === 'string')) return false;
  const ids = value.players.map(p => (p as Record<string, unknown>).id as string);
  const idList = (list: unknown) => Array.isArray(list) && list.length === ids.length && new Set(list).size === ids.length && list.every(id => ids.includes(id));
  const map = (data: unknown, valid: (entry: unknown) => boolean, full = false) => runtimeObject(data)
    && Object.entries(data).every(([id, entry]) => ids.includes(id) && valid(entry)) && (!full || ids.every(id => valid(data[id])));
  const confidence = (entry: unknown) => entry === 1 || entry === 2;
  const odds = (data: unknown) => runtimeObject(data) && ((data.A === 2 && data.B === 4) || (data.A === 4 && data.B === 2));
  if (new Set(ids).size !== ids.length || !idList(value.activeIds) || !map(value.scores, entry => runtimeInteger(entry, -10, 40), true)
    || !odds(value.odds) || !map(value.votes, validSide) || !map(value.declarations, validSide) || !map(value.ghosts, validSide)
    || !map(value.confidence, confidence) || !Array.isArray(value.ghostUsed) || new Set(value.ghostUsed).size !== value.ghostUsed.length
    || !value.ghostUsed.every(id => ids.includes(id)) || value.tieStreak !== 0 || !Array.isArray(value.eliminatedGroups) || value.eliminatedGroups.length !== 0
    || !Array.isArray(value.history) || !Array.isArray(value.sealedRounds) || value.history.length !== value.sealedRounds.length
    || !Array.isArray(value.log) || !value.log.every(line => typeof line === 'string')
    || !['DECLARE','VOTE','REVEAL','ROUND_RESULT','FINISHED'].includes(String(value.phase))) return false;
  const votes = value.votes as Record<string, unknown>, confidences = value.confidence as Record<string, unknown>;
  if (Object.keys(votes).length !== Object.keys(confidences).length || Object.keys(votes).some(id => !confidence(confidences[id]))) return false;
  const resolved = value.phase === 'ROUND_RESULT' || value.phase === 'FINISHED';
  const expectedHistory = Number(value.round) - (resolved ? 0 : 1);
  if (value.history.length !== expectedHistory || (value.phase === 'FINISHED') !== (resolved && value.round === MINORITY_ROUNDS)
    || value.phase === 'DECLARE' && (Object.keys(votes).length > 0 || Object.keys(value.declarations as object).length > 0)
    || ['REVEAL','ROUND_RESULT','FINISHED'].includes(String(value.phase)) && Object.keys(votes).length !== ids.length) return false;
  const settledScores = Object.fromEntries(ids.map(id => [id, 0]));
  for (let index = 0; index < value.history.length; index++) {
    const entry = value.history[index], sealed = value.sealedRounds[index];
    if (!runtimeObject(entry) || entry.round !== index + 1 || !runtimeObject(entry.counts)
      || !runtimeInteger(entry.counts.A, 0, ids.length * 2) || !runtimeInteger(entry.counts.B, 0, ids.length * 2)
      || Number(entry.counts.A) + Number(entry.counts.B) < ids.length || Number(entry.counts.A) + Number(entry.counts.B) > ids.length * 2
      || !odds(entry.odds) || !idList(entry.survivorIds) || !Array.isArray(entry.eliminatedIds) || entry.eliminatedIds.length !== 0
      || !['MINORITY','TIE'].includes(String(entry.outcome)) || !(entry.minoritySide === null || validSide(entry.minoritySide))
      || (entry.outcome === 'MINORITY') !== validSide(entry.minoritySide)
      || !runtimeObject(sealed) || sealed.round !== index + 1 || !odds(sealed.odds)
      || !map(sealed.votes, validSide, true) || !map(sealed.confidence, confidence, true)) return false;
    const savedVotes = sealed.votes as Record<string, VoteSide>, savedConfidence = sealed.confidence as Record<string, MinorityConfidence>;
    const savedOdds = sealed.odds as unknown as MinorityOdds;
    const realA = ids.filter(id => savedVotes[id] === 'A').length, realB = ids.length - realA;
    const smaller = entry.counts.A === entry.counts.B ? null : Number(entry.counts.A) < Number(entry.counts.B) ? 'A' : 'B';
    const minoritySide = smaller && (smaller === 'A' ? realA : realB) > 0 ? smaller : null;
    if (Number(entry.counts.A) < realA || Number(entry.counts.B) < realB || entry.minoritySide !== minoritySide
      || (entry.odds as MinorityOdds).A !== savedOdds.A || (entry.odds as MinorityOdds).B !== savedOdds.B) return false;
    if (entry.scoreChanges !== undefined && !map(entry.scoreChanges, change => runtimeInteger(change, -2, 8), true)) return false;
    for (const id of ids) {
      const change = (minoritySide && savedVotes[id] === minoritySide ? savedOdds[minoritySide] : -1) * savedConfidence[id];
      if (entry.scoreChanges !== undefined && (entry.scoreChanges as Record<string, number>)[id] !== change) return false;
      settledScores[id] += change;
    }
  }
  return ids.every(id => (value.scores as Record<string, number>)[id] === settledScores[id]);
}

/** Called only after the host has validated the legacy resource envelope. Never charges or mints pieces. */
export function upgradeMinorityRuntime(value: unknown): unknown {
  if (!runtimeObject(value) || value.rulesVersion === 2 || value.rulesVersion !== undefined && value.rulesVersion !== 1
    || !Array.isArray(value.players) || !Array.isArray(value.history) || !Array.isArray(value.activeIds)
    || !runtimeInteger(value.round, 1, 100) || typeof value.matchId !== 'string' || !runtimeInteger(value.day, 1, 100)) return value;
  const old = structuredClone(value) as unknown as MinorityState;
  const ids = old.players.map(p => p.id);
  const pristine = old.round === 1 && old.history.length === 0 && old.activeIds.length === ids.length;
  const currentControl = readMinorityControl(old.control, old.round, ids);
  const control = pristine ? currentControl : {...currentControl, round: 1,
    // Current paid agreements keep their receipt and power; older agreements stay historical.
    hedges: currentControl.hedges.filter(h => h.round === old.round).map(h => ({...h, round: 1})),
    events: currentControl.events.map(e => e.round === old.round ? {...e, round: 1} : e)};
  return {...old, rulesVersion: 2, maxRounds: MINORITY_ROUNDS, odds: minorityRoundOdds(old, 1),
    round: 1, activeIds: ids, tieStreak: 0, eliminatedGroups: [], sealedRounds: [],
    confidence: pristine ? Object.fromEntries(Object.keys(old.votes).map(id => [id, 1])) : {},
    scores: Object.fromEntries(ids.map(id => [id, 0])), history: [],
    ...(old.history.length ? {legacyHistory: old.history} : {}),
    phase: pristine ? old.phase : 'DECLARE', declarations: pristine ? old.declarations : {},
    votes: pristine ? old.votes : {}, ghosts: pristine ? old.ghosts : {},
    control, log: [...old.log, pristine ? '旧档已升级为五轮积分；现有匹斯、幽灵票用量与已付操盘原样保留。'
      : '旧淘汰式少数决已安全重开为五轮积分。当前实际匹斯、已付操盘、幽灵票用量、难度及赛季进度保留；旧记录已归档，不会重复收费或发奖。']};
}

registerEngineRuntime('minorityGame', {
  validate: (state, matchId) => !!state && typeof state === 'object' && Array.isArray((state as MinorityState).players)
    && validateMinorityRuntime(state, (state as MinorityState).players, matchId ?? (state as MinorityState).matchId),
  validateRules: validateV34MinorityRuntime,
  upgrade: state => {
    const current = upgradeMinorityRuntime(state) as MinorityState;
    return current.control === undefined ? current : {...current, control: readMinorityControl(current.control, current.round, current.players.map(p => p.id))};
  },
});
