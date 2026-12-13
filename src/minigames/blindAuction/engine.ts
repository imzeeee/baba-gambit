import {chefInitialResource} from '../../season/chefModifiers';
import {registerEngineRuntime} from '../../v2/engineRuntimeRegistry';
import {validateAuctionRuntime} from '../../v2/pluginRuntime';
import {auctionPublicLots} from '../../v40/publicHelpers/auctionLots';
import {backgroundInitialResource} from '../../v32/backgrounds';
import {resolveIntelDirective,getIntelTarget} from '../../v3/intrigue/intel';
import {type WithLoopholes} from '../../v3/intrigue/loopholeTypes';
import { adjustRelationship, breakContract } from '../../ai/relationships';
import type { Player } from '../../types/game';
import type { ContractBreach, MainMatchResult } from '../../types/mainMatch';
import type { MainSocialSignal, RelationshipMatrix, SecretContract } from '../../types/social';
import { createSeededRng, randomIndex, type RandomSource } from '../../utils/rng';
import { buildAuctionObservation, chooseAuctionBid, chooseAuctionDeclaration } from './ai';
import type { DifficultyLevel } from '../../v2/types';
import type { PlayerProfile } from '../../types/meta';
import { activeTactic } from '../../m2/matchTactics';
import type {MatchModifier} from '../../v2/pluginTypes';
import {modifierInitialResource} from '../../m6/modifiers';

/** Pre-M1 archive schedule; new rounds award the settled hidden lot's true value. */
export const GEM_SCORES = [2, 3, 4, 5, 6] as const;
export const AUCTION_VALUE_BOUNDS = [10, 50] as const;
export type AuctionClue =
  | { kind: 'LOWER'; min: number }
  | { kind: 'UPPER'; max: number }
  | { kind: 'PARITY'; parity: 'ODD' | 'EVEN' }
  | { kind: 'RANGE'; min: number; max: number };
export interface AuctionLot { round: number; trueValue: number; clues: Record<string, AuctionClue> }
export type AuctionStatus = 'DECLARE' | 'BIDDING' | 'AWAITING_REVEAL' | 'ROUND_RESULT' | 'FINISHED';
export type AuctionPrivilege = 'CHIPS' | 'PEEK';
export type BidBand = '低 0–4' | '中 5–10' | '高 11+';

export interface AuctionRoundRecord {
  round: number;
  gem: number;
  bids: Record<string, number>;
  winnerId: string | null;
  cancelledBidLevels: number[];
  trueValue?: number;
  profitByPlayer?: Record<string, number>;
}

export interface AuctionInput {
  players: Player[];
  relationships: RelationshipMatrix;
  contracts: SecretContract[];
  socialSignals: MainSocialSignal[];
  day: number;
  matchId: string;
  difficulty?: DifficultyLevel;
  profileSnapshot?: Partial<PlayerProfile>;
  initialChips?: number;
  modifier?: MatchModifier;
  allowExpandedPlayers?: boolean;
  m2Enabled?: boolean;
  rngSeed?: number | string;
}

/** Private engine state. Render bids only from history, never the sealed bid map. */
export interface AuctionState extends AuctionInput, WithLoopholes {
  round: number;
  status: AuctionStatus;
  actionPoints: number;
  declarations: Record<string, boolean>;
  bids: Record<string, number>;
  scores: Record<string, number>;
  history: AuctionRoundRecord[];
  breaches: ContractBreach[];
  exchangeCount: Record<string, number>;
  peekUsed: Record<string, boolean>;
  peekInfo: { round: number; targetId: string; band: BidBand } | null;
  keptPacts?: {contractId: string; round: number}[];
  valuationVersion: 1;
  /** Engine-only. Never pass this schedule to an opponent or render it directly. */
  hiddenLots: AuctionLot[];
}

export function auctionClueMatches(clue: AuctionClue, value: number): boolean {
  switch (clue.kind) {
    case 'LOWER': return value >= clue.min;
    case 'UPPER': return value <= clue.max;
    case 'PARITY': return value % 2 === (clue.parity === 'ODD' ? 1 : 0);
    case 'RANGE': return value >= clue.min && value <= clue.max;
  }
}

export function describeAuctionClue(clue: AuctionClue): string {
  switch (clue.kind) {
    case 'LOWER': return `真值不低于 ${clue.min}`;
    case 'UPPER': return `真值不高于 ${clue.max}`;
    case 'PARITY': return `真值为${clue.parity === 'ODD' ? '奇数' : '偶数'}`;
    case 'RANGE': return `真值在 ${clue.min}–${clue.max} 之间（含边界）`;
  }
}

/** Uniform public prior conditioned on this actor's one truthful clue. */
export function estimateAuctionValue(clue: AuctionClue): number {
  const possible = Array.from({length: 41}, (_, i) => i + 10).filter(value => auctionClueMatches(clue, value));
  return possible.length ? possible.reduce((sum, value) => sum + value, 0) / possible.length : 30;
}

function createHiddenLots(players: Pick<Player, 'id'>[], rng: RandomSource): AuctionLot[] {
  return Array.from({length: 5}, (_, index) => {
    const trueValue = 10 + randomIndex(41, rng);
    const clues = Object.fromEntries(players.map(player => {
      const kind = randomIndex(4, rng);
      let clue: AuctionClue;
      if (kind === 0) clue = {kind: 'LOWER', min: 10 + randomIndex(Math.max(1, trueValue - 10), rng)};
      else if (kind === 1) clue = {kind: 'UPPER', max: trueValue + Math.min(50 - trueValue, 1 + randomIndex(Math.max(1, 50 - trueValue), rng))};
      else if (kind === 2) clue = {kind: 'PARITY', parity: trueValue % 2 ? 'ODD' : 'EVEN'};
      else {
        const min = Math.max(10, trueValue - 3 - randomIndex(9, rng));
        clue = {kind: 'RANGE', min, max: Math.min(50, Math.max(trueValue + 3, min + 15))};
      }
      return [player.id, clue];
    }));
    return {round: index + 1, trueValue, clues};
  });
}

/** Upgrade legacy private snapshots without resetting chips, inventories, random cursors or sealed bids. */
export function upgradeAuctionRuntime(old: Omit<AuctionState, 'hiddenLots' | 'valuationVersion'> & Partial<Pick<AuctionState, 'hiddenLots' | 'valuationVersion'>>): AuctionState {
  if (old.hiddenLots?.length === 5 && old.valuationVersion === 1) return old as AuctionState;
  return {...old, valuationVersion: 1, hiddenLots: createHiddenLots(old.players,
    createSeededRng(old.rngSeed ?? `${old.matchId}:${old.day}:auction-values`))};
}

/** The only lot projection for UI: local clue and values from completed settlements. */
export function buildAuctionPublicView(state: AuctionState, viewerId = state.players.find(p => p.isHuman)!.id) {
  const ownClue = state.hiddenLots[state.round - 1]!.clues[viewerId];
  if (!ownClue) throw new Error('竞拍观察者不在存活名单中。');
  const settled = state.history.find(record => record.round === state.round);
  return {
    round: state.round, status: state.status, valueBounds: [...AUCTION_VALUE_BOUNDS],
    ownClue: {...ownClue}, estimatedValue: estimateAuctionValue(ownClue),
    currentValue: settled?.trueValue ?? null,
    lots: auctionPublicLots(state),
    history: state.history.map(record => ({...record, bids: {...record.bids}, cancelledBidLevels: [...record.cancelledBidLevels],
      ...(record.profitByPlayer ? {profitByPlayer: {...record.profitByPlayer}} : {})})),
  };
}

export function createAuction(input: AuctionInput, rng: RandomSource = createSeededRng(input.rngSeed ?? `${input.matchId}:${input.day}:auction-values`)): AuctionState {
  const survivors = input.players.filter((player) => player.isAlive);
  if (survivors.length < (input.allowExpandedPlayers ? 3 : 4) || survivors.length > (input.allowExpandedPlayers ? 8 : 6) || survivors.filter((player) => player.isHuman).length !== 1
    || new Set(survivors.map((player) => player.id)).size !== survivors.length) throw new Error('竞拍需要三至八名存活者，且包含一名玩家。');
  if (input.initialChips !== undefined && (!Number.isInteger(input.initialChips) || input.initialChips < 1 || input.initialChips > 100)) throw new Error('初始临时筹码无效。');
  return {
    ...input,
    ...(input.modifier?.resourceMultiplier?{initialChips:modifierInitialResource(input.initialChips??30,input.modifier)}:{}),
    players: survivors.map((player) => ({ ...player, pieces: [...player.pieces], personality: { ...player.personality }, memory: { ...player.memory, grudgeByTarget: { ...player.memory.grudgeByTarget } }, tempChips: chefInitialResource(player,backgroundInitialResource(player,modifierInitialResource(input.initialChips??30,input.modifier),input.day)) })),
    contracts: input.contracts.map((contract) => ({ ...contract, members: [...contract.members], plannedBetrayerIds: [...contract.plannedBetrayerIds], ...(contract.tactical ? {tactical: {...contract.tactical}} : {}) })),
    round: 1, status: 'DECLARE', actionPoints: 0, declarations: {}, bids: {},
    scores: Object.fromEntries(survivors.map((player) => [player.id, 0])),
    history: [], breaches: [], exchangeCount: {}, peekUsed: {}, peekInfo: null,
    ...(input.m2Enabled ? {keptPacts: []} : {}),
    valuationVersion: 1, hiddenLots: createHiddenLots(survivors, rng),
  };
}

export function declareAuctionInterest(state: AuctionState, playerId: string, wantsGem: boolean): AuctionState {
  if (state.status !== 'DECLARE' || typeof wantsGem !== 'boolean' || !state.players.some((player) => player.id === playerId && player.isAlive)) throw new Error('当前不能修改公开表态。');
  return { ...state, declarations: { ...state.declarations, [playerId]: wantsGem } };
}

/** The NPCs commit before receiving the human's sealed bid. No candidate can inspect another sealed bid. */
export function prepareAuctionBids(state: AuctionState, rng: RandomSource = createSeededRng(`${state.rngSeed??0}:${state.matchId}:auction-lock:${state.round}`)): AuctionState {
  const human = state.players.find((player) => player.isHuman)!;
  if (state.status !== 'DECLARE' || state.declarations[human.id] === undefined) throw new Error('请先声明本轮是否争夺。');
  let prepared = state;
  for (const player of state.players.filter((entry) => !entry.isHuman)) {
    const declares = chooseAuctionDeclaration(buildAuctionObservation(prepared, player.id), player, rng);
    prepared = declareAuctionInterest(prepared, player.id, declares);
  }
  const bids: Record<string, number> = {};
  // Every actor observes the same public snapshot: no preceding NPC bid enters the next actor's input.
  for (const player of prepared.players.filter((entry) => !entry.isHuman)) {
    const directive=resolveIntelDirective(player,'blindAuction',state.matchId),target=getIntelTarget(player,'blindAuction',state.matchId);
    const targeted=target?state.history.map(h=>h.bids[target]??0).at(-1):undefined;
    bids[player.id] = directive?.command?.kind==='YIELD_AUCTION'?0:targeted!==undefined?Math.min(player.tempChips,targeted+1):chooseAuctionBid(buildAuctionObservation(prepared, player.id), player, rng).bid;
  }
  return { ...prepared, status: 'BIDDING', bids };
}

export function lockAuctionBid(state: AuctionState, playerId: string, amount: number): AuctionState {
  const player = state.players.find((entry) => entry.id === playerId);
  if (state.status !== 'BIDDING' || !player?.isHuman || state.bids[playerId] !== undefined) throw new Error('当前不能再次锁定出价。');
  if (!Number.isInteger(amount) || amount < 0 || amount > player.tempChips) throw new Error('出价必须为剩余筹码范围内的整数。');
  return { ...state, status: 'AWAITING_REVEAL', bids: { ...state.bids, [playerId]: amount } };
}

export function canBurnAuctionPiece(state: AuctionState, playerId: string, privilege: AuctionPrivilege, targetId?: string): boolean {
  if(state.modifier?.disablePieceBurn)return false;
  const player = state.players.find((entry) => entry.id === playerId && entry.isAlive);
  if (!player || !player.pieces.length || !['DECLARE', 'BIDDING'].includes(state.status) || state.bids[playerId] !== undefined) return false;
  if (privilege === 'CHIPS') return (state.exchangeCount[playerId] ?? 0) < 2;
  if (privilege !== 'PEEK' || state.status !== 'BIDDING' || !player.isHuman || state.peekUsed[playerId]) return false;
  return Boolean(targetId && targetId !== playerId && state.players.some((entry) => entry.id === targetId && !entry.isHuman) && state.bids[targetId] !== undefined);
}

/** Host must first confirm onBurnPiece succeeds; this then accounts for the same spend in local rule state. */
export function burnAuctionPiece(state: AuctionState, playerId: string, privilege: AuctionPrivilege, targetId?: string): AuctionState {
  if (!canBurnAuctionPiece(state, playerId, privilege, targetId)) throw new Error('匹斯不足、出价已锁定或本局特权次数已用尽。');
  const players = state.players.map((player) => player.id === playerId
    ? { ...player, pieces: player.pieces.slice(1), tempChips: player.tempChips + (privilege === 'CHIPS' ? 10 : 0) } : player);
  if (privilege === 'CHIPS') return { ...state, players, exchangeCount: { ...state.exchangeCount, [playerId]: (state.exchangeCount[playerId] ?? 0) + 1 } };
  const bid = state.bids[targetId!]!;
  return { ...state, players, peekUsed: { ...state.peekUsed, [playerId]: true }, peekInfo: { round: state.round, targetId: targetId!, band: bid <= 4 ? '低 0–4' : bid <= 10 ? '中 5–10' : '高 11+' } };
}

export function resolveAuctionRound(state: AuctionState): AuctionState {
  if (state.status !== 'AWAITING_REVEAL') throw new Error('双方出价尚未全部封存。');
  if (Object.keys(state.bids).length !== state.players.length || state.players.some((player) => !Number.isInteger(state.bids[player.id]) || state.bids[player.id] < 0 || state.bids[player.id] > player.tempChips)) throw new Error('出价数据不合法。');
  const levels = [...new Set(Object.values(state.bids))].sort((a, b) => b - a);
  const cancelledBidLevels: number[] = [];
  let winnerId: string | null = null;
  for (const level of levels) {
    const matching = state.players.filter((player) => state.bids[player.id] === level);
    if (matching.length === 1) { winnerId = matching[0]!.id; break; }
    cancelledBidLevels.push(level);
  }
  let next = state;
  const newBreaches: ContractBreach[] = [];
  for (const contract of state.contracts.filter((entry) => entry.dayCreated === state.day && !entry.isBroken && entry.scope === 'NO_ATTACK')) {
    if (!activeTactic(contract, state.round, state.m2Enabled)) continue;
    const pressure = state.m2Enabled && contract.tactical?.type === 'auction_pressure';
    const targetId = contract.tactical?.targetId;
    const violating = pressure
      ? targetId && state.declarations[targetId] ? contract.members.filter((id) => state.players.some((p) => p.id === id && p.tempChips > 0) && state.bids[id] === 0) : []
      : contract.members.filter((id) => (state.bids[id] ?? 0) > 0 && state.declarations[contract.members.find((member) => member !== id)!]);
    // A breach is recorded once per contract. If both attack, the higher bid initiates the conflict.
    const betrayerId = violating.sort((a, b) => state.bids[b] - state.bids[a] || a.localeCompare(b))[0];
    if (!betrayerId) {
      const obligation = pressure ? !!targetId && !!state.declarations[targetId]
        && contract.members.every((id) => state.players.some((p) => p.id === id && p.tempChips > 0))
        : contract.members.some((id) => state.declarations[id]);
      if (state.m2Enabled && contract.tactical && obligation) {
        let relationships = next.relationships;
        for (const [from, to] of [contract.members, [...contract.members].reverse()]) relationships = adjustRelationship(relationships, from!, to!, {trust: 3});
        next = {...next, relationships, keptPacts: [...(next.keptPacts ?? []), {contractId: contract.id, round: state.round}]};
      }
      continue;
    }
    next = breakContract(next, contract.id, betrayerId);
    newBreaches.push({ contractId: contract.id, betrayerId, round: state.round });
  }
  const gem = state.hiddenLots[state.round - 1]!.trueValue;
  return {
    ...next,
    players: next.players.map((player): Player => ({ ...player, tempChips: player.tempChips - state.bids[player.id], emotion: player.isTilted ? 'tilt' : player.id === winnerId ? 'smirk' : player.tempChips - state.bids[player.id] < 9 ? 'sweat' : 'calm' })),
    scores: { ...state.scores, ...(winnerId ? { [winnerId]: state.scores[winnerId]! + gem } : {}) },
    history: [...state.history, { round: state.round, gem, trueValue: gem, bids: { ...state.bids }, winnerId, cancelledBidLevels,
      profitByPlayer: Object.fromEntries(state.players.map(player => [player.id, (player.id === winnerId ? gem : 0) - state.bids[player.id]])) }],
    breaches: [...state.breaches, ...newBreaches],
    status: state.round === 5 ? 'FINISHED' : 'ROUND_RESULT',
  };
}

export function nextAuctionRound(state: AuctionState): AuctionState {
  if (state.status !== 'ROUND_RESULT') throw new Error('当前不能进入下一轮竞拍。');
  return { ...state, round: state.round + 1, status: 'DECLARE', declarations: {}, bids: {}, peekInfo: null };
}

export function getAuctionRanking(state: AuctionState): string[] {
  return [...state.players].sort((a, b) => state.scores[b.id] - state.scores[a.id] || b.tempChips - a.tempChips || a.codename.localeCompare(b.codename)).map((player) => player.id);
}

export function getAuctionResult(state: AuctionState): MainMatchResult {
  if (state.status !== 'FINISHED') throw new Error('五轮竞拍尚未结束。');
  const rankingIds = getAuctionRanking(state);
  const human = state.players.find((player) => player.isHuman)!;
  return {
    gameId: 'blindAuction', matchId: state.matchId, rankingIds,
    winnerIds: [rankingIds[0]!], loserId: rankingIds.at(-1)!, detainedPlayerId: rankingIds.at(-2)!, pieceRewards: {},
    breaches: state.breaches.map((entry) => ({ ...entry })),
    ...(state.m2Enabled ? {keptPacts: state.keptPacts?.map((fact) => ({...fact})) ?? []} : {}),
    playerStatsDelta: { bluffsAttempted: 0, bluffsCaught: 0, betrayalsCommitted: state.breaches.filter((entry) => entry.betrayerId === human.id).length, piecesBurned: (state.exchangeCount[human.id] ?? 0) + Number(state.peekUsed[human.id] ?? false) },
    summaryLog: state.history.map((record) => `竞拍 R${record.round}：${record.winnerId ? `${state.players.find((player) => player.id === record.winnerId)!.name}获得真值 ${record.gem} 分拍品，出价 ${record.bids[record.winnerId]}，${record.gem >= record.bids[record.winnerId] ? '赚' : '超付'} ${Math.abs(record.gem - record.bids[record.winnerId])}` : '所有报价撞车，拍品流拍'}。`),
  };
}

registerEngineRuntime('blindAuction', {
  validate: (state, matchId) => !!state && typeof state === 'object' && Array.isArray((state as AuctionState).players)
    && validateAuctionRuntime(state, (state as AuctionState).players, matchId ?? (state as AuctionState).matchId),
  upgrade: state => upgradeAuctionRuntime(state as AuctionState),
});
