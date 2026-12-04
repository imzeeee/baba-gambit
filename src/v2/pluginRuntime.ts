import type { Player } from '../types/game';
import type { PluginRuntimeSnapshot } from './pluginTypes';
import type { AuctionState } from '../minigames/blindAuction/engine';
import type { MinorityState } from '../minigames/minorityGame/engine';
import type { AuctionClue } from '../minigames/blindAuction/engine';
import type { BlackAndWhiteState } from '../minigames/blackAndWhite/engine';
import { validateTacticalTerms } from '../m2/persistence';
import { getEngineRuntime } from './engineRuntimeRegistry';

// A clue is a small data predicate, not a reason to load an auction engine at the title screen.
function auctionClueMatches(clue: AuctionClue, value: number): boolean {
  switch (clue.kind) {
    case 'LOWER': return value >= clue.min;
    case 'UPPER': return value <= clue.max;
    case 'PARITY': return value % 2 === (clue.parity === 'ODD' ? 1 : 0);
    case 'RANGE': return value >= clue.min && value <= clue.max;
  }
}

const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const integer = (value: unknown, min = 0, max = 1_000_000) => Number.isInteger(value) && Number(value) >= min && Number(value) <= max;
const side = (value: unknown) => value === 'A' || value === 'B';
const seat = (value: unknown) => value === null || value === 'human' || value === 'ai';
const color = (value: unknown) => value === 'black' || value === 'white';
const card = (value: unknown) => integer(value, 0, 8);
function numberMap(value: unknown, ids?: readonly string[]) {
  return record(value) && Object.values(value).every((entry) => integer(entry)) && (!ids || ids.every((id) => integer(value[id])));
}
function contracts(value: unknown, _ids: readonly string[]) {
  return Array.isArray(value) && value.every((entry) => record(entry) && typeof entry.id === 'string'
    && Array.isArray(entry.members) && entry.members.length === 2 && entry.members.every((id) => typeof id === 'string' && id.length > 0)
    && ['NO_ATTACK','COOP_VOTE','SHARE_INFO'].includes(String(entry.scope)) && typeof entry.isBroken === 'boolean'
    && Array.isArray(entry.plannedBetrayerIds) && entry.plannedBetrayerIds.every((id) => (entry.members as string[]).includes(id))
    && integer(entry.dayCreated, 1) && validateTacticalTerms(entry.tactical));
}
function mainBase(value: unknown, players: readonly Player[], matchId: string, signedScores = false): value is Record<string, unknown> & {players: Player[]} {
  if (!record(value) || value.matchId !== matchId || !Array.isArray(value.players) || value.players.length !== players.length) return false;
  const ids = players.map((player) => player.id);
  if (new Set(value.players.map((entry) => record(entry) ? entry.id : '')).size !== ids.length) return false;
  return value.players.every((entry) => record(entry) && ids.includes(String(entry.id)) && integer(entry.tempChips)
    && ['name','codename','avatarSeed','roleTitle'].every((key) => typeof entry[key] === 'string')
    && typeof entry.isHuman === 'boolean' && typeof entry.isAlive === 'boolean' && ['calm','smirk','sweat','tilt'].includes(String(entry.emotion))
    && Array.isArray(entry.pieces) && entry.pieces.every((piece) => record(piece) && typeof piece.id === 'string')
    && record(entry.personality) && Object.values(entry.personality).every((x) => typeof x === 'number' && Number.isFinite(x))
    && record(entry.memory) && record(entry.memory.grudgeByTarget))
    && record(value.relationships) && ids.every((id) => record((value.relationships as Record<string, unknown>)[id]))
    && Array.isArray(value.socialSignals) && contracts(value.contracts, ids)
    && Array.isArray(value.breaches) && value.breaches.every((entry) => record(entry) && typeof entry.contractId === 'string' && ids.includes(String(entry.betrayerId)) && integer(entry.round, 1))
    && (signedScores ? record(value.scores) && Object.values(value.scores).every(entry => integer(entry, -10, 40)) && ids.every(id => integer((value.scores as Record<string, unknown>)[id], -10, 40)) : numberMap(value.scores, ids));
}
export function validateAuctionRuntime(value: unknown, players: readonly Player[], matchId: string): value is AuctionState {
  if (!mainBase(value, players, matchId) || !integer(value.round, 1, 5)
    || !['DECLARE','BIDDING','AWAITING_REVEAL','ROUND_RESULT','FINISHED'].includes(String(value.status))) return false;
  const ids = players.map((player) => player.id);
  // A partially present schedule is damaged new data, never a reason to regenerate clues.
  const legacy = value.valuationVersion === undefined && value.hiddenLots === undefined;
  if (!legacy && (value.valuationVersion !== 1 || !Array.isArray(value.hiddenLots) || value.hiddenLots.length !== 5
    || !value.hiddenLots.every((lot, index) => record(lot) && lot.round === index + 1 && integer(lot.trueValue, 10, 50)
      && record(lot.clues) && Object.keys(lot.clues).length === ids.length && ids.every(id => {
        const clue = (lot.clues as Record<string, unknown>)[id];
        if (!record(clue)) return false;
        const valid = clue.kind === 'LOWER' ? integer(clue.min, 10, 50) : clue.kind === 'UPPER' ? integer(clue.max, 10, 50)
          : clue.kind === 'PARITY' ? clue.parity === 'ODD' || clue.parity === 'EVEN'
          : clue.kind === 'RANGE' && integer(clue.min, 10, 50) && integer(clue.max, 10, 50) && Number(clue.min) <= Number(clue.max);
        return valid && auctionClueMatches(clue as unknown as AuctionClue, Number(lot.trueValue));
      })))) return false;
  return record(value.declarations) && Object.values(value.declarations).every((entry) => typeof entry === 'boolean')
    && numberMap(value.bids) && numberMap(value.exchangeCount) && record(value.peekUsed)
    && Object.values(value.peekUsed).every((entry) => typeof entry === 'boolean')
    && (value.peekInfo === null || record(value.peekInfo) && ids.includes(String(value.peekInfo.targetId)) && integer(value.peekInfo.round, 1, 5) && typeof value.peekInfo.band === 'string')
    && Array.isArray(value.history) && value.history.length <= 5 && value.history.every((entry) => record(entry) && integer(entry.round, 1, 5)
      && (integer(entry.gem, 2, 6) || !legacy && integer(entry.gem, 10, 50))
      && (entry.trueValue === undefined || integer(entry.trueValue, 10, 50) && entry.trueValue === entry.gem)
      && (entry.profitByPlayer === undefined || record(entry.profitByPlayer) && ids.every(id => integer((entry.profitByPlayer as Record<string, unknown>)[id], -1_000_000, 1_000_000)))
      && numberMap(entry.bids, ids) && (entry.winnerId === null || ids.includes(String(entry.winnerId))) && Array.isArray(entry.cancelledBidLevels));
}
export function validateMinorityRuntime(value: unknown, players: readonly Player[], matchId: string): value is MinorityState {
  if (!mainBase(value, players, matchId, record(value) && value.rulesVersion === 2) || !integer(value.round, 1, 100)
    || !['DECLARE','VOTE','REVEAL','ROUND_RESULT','FINISHED'].includes(String(value.phase))) return false;
  if (value.rulesVersion === 2) return getEngineRuntime('minorityGame')?.validateRules?.(value) ?? false;
  if (value.rulesVersion !== undefined && value.rulesVersion !== 1) return false;
  const ids = players.map((player) => player.id);
  const idList = (x: unknown) => Array.isArray(x) && new Set(x).size === x.length && x.every((id) => ids.includes(id));
  const resolved=value.phase==='ROUND_RESULT'||value.phase==='FINISHED';
  if(!Array.isArray(value.history)||value.history.length!==Number(value.round)-(resolved?0:1)
    ||value.history.some((entry,index)=>!record(entry)||entry.round!==index+1)
    ||value.phase==='DECLARE'&&(!record(value.votes)||Object.keys(value.votes).length>0))return false;
  return idList(value.activeIds) && integer(value.tieStreak, 0, 2) && idList(value.ghostUsed)
    && ['declarations','votes','ghosts'].every((key) => record(value[key]) && Object.values(value[key]).every(side))
    && Array.isArray(value.log) && value.log.every((x) => typeof x === 'string')
    && Array.isArray(value.eliminatedGroups) && value.eliminatedGroups.every(idList)
    && Array.isArray(value.history) && value.history.every((entry) => record(entry) && integer(entry.round, 1, 100)
      && record(entry.counts) && integer(entry.counts.A) && integer(entry.counts.B)
      && idList(entry.survivorIds) && idList(entry.eliminatedIds) && ['MINORITY','REVOTE','FORCED'].includes(String(entry.outcome)));
}
export function validateBlackWhiteRuntime(value: unknown): value is BlackAndWhiteState {
  if (!record(value) || !integer(value.round, 1, 9) || !seat(value.leader) || value.leader === null || !seat(value.turn)
    || !['PLAYING','AWAITING_REVEAL','ROUND_RESULT','TIEBREAK','FINISHED'].includes(String(value.status))
    || !record(value.hands) || !record(value.committed) || !numberMap(value.scores, ['human','ai'])
    || !record(value.peekUsed) || !record(value.peekInfo) || !seat(value.winner) || !integer(value.tiebreakCount)) return false;
  for (const id of ['human','ai']) {
    const hand = value.hands[id];
    if (!Array.isArray(hand) || new Set(hand).size !== hand.length || !hand.every(card)
      || !(value.committed[id] === null || card(value.committed[id])) || typeof value.peekUsed[id] !== 'boolean') return false;
    const peek = value.peekInfo[id];
    if (peek !== null && (!record(peek) || !integer(peek.round, 1, 9) || !card(peek.value) || !['committed','maximum'].includes(String(peek.kind)))) return false;
  }
  const history = (entry: unknown) => record(entry) && record(entry.colors) && color(entry.colors.human) && color(entry.colors.ai) && seat(entry.winner);
  return Array.isArray(value.history) && value.history.length <= 9 && value.history.every((entry) => history(entry) && record(entry) && numberMap(entry.scores,['human','ai']))
    && Array.isArray(value.tiebreakHistory) && value.tiebreakHistory.every(history);
}
export function acceptedRuntime(runtime: PluginRuntimeSnapshot | undefined, id: string, matchId: string, valid: (state: unknown) => boolean): PluginRuntimeSnapshot | undefined {
  return runtime?.pluginId === id && runtime.matchId === matchId && integer(runtime.rngStep)
    && record(runtime.profileDelta) && Object.values(runtime.profileDelta).every((x) => typeof x === 'number' && Number.isFinite(x) && x >= 0)
    && valid(runtime.state) ? runtime : undefined;
}
