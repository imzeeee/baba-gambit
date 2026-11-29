import assert from 'node:assert/strict';
import test from 'node:test';
import { createRelationshipMatrix, attachContract } from '../src/ai/relationships';
import { createSeasonPlayers } from '../src/data/npcs';
import {
  burnAuctionPiece, canBurnAuctionPiece, createAuction, declareAuctionInterest, getAuctionRanking,
  getAuctionResult, lockAuctionBid, nextAuctionRound, prepareAuctionBids, resolveAuctionRound,
  type AuctionState,
} from '../src/minigames/blindAuction/engine';
import { buildAuctionObservation, chooseAuctionBid } from '../src/minigames/blindAuction/ai';
import type { PieceItem } from '../src/types/game';
import type { SecretContract } from '../src/types/social';
import { createSeededRng } from '../src/utils/rng';

function pieces(owner: string, count: number): PieceItem[] {
  return Array.from({ length: count }, (_, index) => ({ id: `${owner}-${index}`, source: 'TRADE', glyphId: 'NONE', isFlipped: false, rotation: 0 }));
}

function fixture(count = 6, funded = 0): AuctionState {
  const players = createSeasonPlayers().slice(0, count).map((player) => ({ ...player, pieces: pieces(player.id, funded) }));
  return createAuction({ players, contracts: [], relationships: createRelationshipMatrix(players), socialSignals: [], day: 1, matchId: 'test-auction' });
}

function bidsFor(state: AuctionState, amounts: number[]): Record<string, number> {
  return Object.fromEntries(state.players.map((player, index) => [player.id, amounts[index]!]));
}

function settle(state: AuctionState, amounts: number[]): AuctionState {
  return resolveAuctionRound({ ...state, status: 'AWAITING_REVEAL', bids: bidsFor(state, amounts) });
}

function promise(state: AuctionState, allyId: string, betrayerId?: string): AuctionState {
  const contract: SecretContract = { id: `promise-${allyId}`, members: ['human', allyId], dayCreated: state.day, scope: 'NO_ATTACK', isBroken: false, plannedBetrayerIds: betrayerId ? [betrayerId] : [] };
  return { ...state, contracts: [...state.contracts, contract], relationships: attachContract(state.relationships, contract) };
}

test('auction independently issues exactly thirty temporary chips to each live entrant', () => {
  const roster = createSeasonPlayers();
  roster[5]!.isAlive = false;
  roster[0]!.tempChips = 999;
  const snapshot = structuredClone(roster);
  const state = createAuction({ players: roster, contracts: [], relationships: createRelationshipMatrix(roster), socialSignals: [], day: 1, matchId: 'initial' });
  assert.equal(state.players.length, 5);
  assert.ok(state.players.every((player) => player.tempChips === 30 && player.pieces.length === 0));
  assert.equal(state.scores['xia-zhi'], undefined);
  assert.deepEqual(roster, snapshot);
  assert.throws(() => createAuction({ ...state, players: roster.slice(0, 3) }));
});

test('all-pay charges every valid bid, awards the gem only once and preserves the input snapshot', () => {
  const state = fixture(4);
  const snapshot = structuredClone(state);
  const next = settle(state, [10, 9, 2, 0]);
  assert.deepEqual(next.players.map((player) => player.tempChips), [20, 21, 28, 30]);
  assert.equal(next.scores.human, 2);
  assert.equal(next.history[0]!.winnerId, 'human');
  assert.equal(Object.values(next.scores).reduce((sum, value) => sum + value, 0), 2);
  assert.deepEqual(state, snapshot);
});

test('collided high levels cancel recursively until the highest remaining unique bid wins', () => {
  const state = fixture();
  const next = settle(state, [10, 10, 7, 7, 3, 0]);
  assert.equal(next.history[0]!.winnerId, 'chen-yu');
  assert.deepEqual(next.history[0]!.cancelledBidLevels, [10, 7]);
  assert.equal(next.players.find((player) => player.id === 'human')!.tempChips, 20);
  assert.equal(next.scores['chen-yu'], 2);
});

test('all collided bids discard the gem, while a unique zero bid may still win', () => {
  const tied = settle(fixture(), [10, 10, 5, 5, 0, 0]);
  assert.equal(tied.history[0]!.winnerId, null);
  assert.equal(Object.values(tied.scores).reduce((sum, value) => sum + value, 0), 0);
  const zeroWinner = settle(fixture(5), [10, 10, 5, 5, 0]);
  assert.equal(zeroWinner.history[0]!.winnerId, 'chen-yu');
});

test('invalid negative, fractional, overspent or missing bids cannot settle or mutate state', () => {
  const state = fixture(4);
  for (const invalid of [-1, 1.5, 31, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.throws(() => settle(state, [invalid, 0, 0, 0]));
  }
  assert.throws(() => resolveAuctionRound({ ...state, status: 'AWAITING_REVEAL', bids: { human: 0 } }));
  assert.ok(state.players.every((player) => player.tempChips === 30));
  assert.throws(() => resolveAuctionRound(state));
});

test('sealed human bids must be legal integers and cannot be changed after locking', () => {
  const state = prepareAuctionBids(declareAuctionInterest(fixture(), 'human', true), createSeededRng(7));
  for (const invalid of [-1, 30.1, 31, Number.NaN]) assert.throws(() => lockAuctionBid(state, 'human', invalid));
  assert.throws(() => lockAuctionBid(state, 'lin-mo', 5));
  const locked = lockAuctionBid(state, 'human', 30);
  assert.equal(locked.status, 'AWAITING_REVEAL');
  assert.throws(() => lockAuctionBid(locked, 'human', 0));
  assert.throws(() => nextAuctionRound(locked));
  assert.throws(() => declareAuctionInterest(locked, 'human', false));
});

test('chip exchange burns exactly one actual piece for ten chips, limited to two per match', () => {
  const initial = fixture(4, 4);
  const first = burnAuctionPiece(initial, 'human', 'CHIPS');
  const second = burnAuctionPiece(first, 'human', 'CHIPS');
  assert.equal(initial.players[0]!.pieces.length, 4);
  assert.equal(initial.players[0]!.tempChips, 30);
  assert.equal(first.players[0]!.pieces.length, 3);
  assert.equal(second.players[0]!.pieces.length, 2);
  assert.equal(second.players[0]!.tempChips, 50);
  assert.equal(second.exchangeCount.human, 2);
  assert.throws(() => burnAuctionPiece(second, 'human', 'CHIPS'));
  assert.throws(() => burnAuctionPiece(fixture(4), 'human', 'CHIPS'));
});

test('privileges reject unknown actors, invalid targets, completed rounds and locked bids', () => {
  let state = fixture(4, 4);
  assert.equal(canBurnAuctionPiece(state, 'missing', 'CHIPS'), false);
  assert.throws(() => burnAuctionPiece(state, 'human', 'PEEK', 'lin-mo'));
  state = prepareAuctionBids(declareAuctionInterest(state, 'human', false), createSeededRng(2));
  assert.throws(() => burnAuctionPiece(state, 'human', 'PEEK', 'human'));
  assert.throws(() => burnAuctionPiece(state, 'human', 'PEEK', 'missing'));
  const locked = lockAuctionBid(state, 'human', 1);
  assert.throws(() => burnAuctionPiece(locked, 'human', 'CHIPS'));
  assert.throws(() => burnAuctionPiece(locked, 'human', 'PEEK', 'lin-mo'));
  assert.throws(() => burnAuctionPiece(resolveAuctionRound(locked), 'human', 'CHIPS'));
});

test('peek reveals only a band, costs one piece once, and expires after the round', () => {
  const initial = prepareAuctionBids(declareAuctionInterest(fixture(4, 3), 'human', false), createSeededRng(2));
  for (const [bid, band] of [[0, '低 0–4'], [4, '低 0–4'], [5, '中 5–10'], [10, '中 5–10'], [11, '高 11+']] as const) {
    const state = { ...initial, bids: { ...initial.bids, 'lin-mo': bid } };
    const peeked = burnAuctionPiece(state, 'human', 'PEEK', 'lin-mo');
    assert.deepEqual(peeked.peekInfo, { round: 1, targetId: 'lin-mo', band });
    assert.equal('value' in peeked.peekInfo!, false);
    assert.equal(peeked.players[0]!.pieces.length, 2);
    assert.throws(() => burnAuctionPiece(peeked, 'human', 'PEEK', 'lu-xiao'));
    const next = nextAuctionRound(resolveAuctionRound(lockAuctionBid(peeked, 'human', 1)));
    assert.equal(next.peekInfo, null);
    assert.equal(next.peekUsed.human, true);
  }
});

test('five full rounds stop exactly once, rank points then remaining chips then number, and report host-compatible settlement', () => {
  let state = fixture(4, 1);
  assert.throws(() => getAuctionResult(state));
  for (let index = 0; index < 5; index++) {
    state = settle(state, index % 2 ? [0, 1, 0, 0] : [1, 0, 0, 0]);
    if (index < 4) state = nextAuctionRound(state);
  }
  assert.equal(state.status, 'FINISHED');
  assert.equal(state.history.length, 5);
  assert.equal(state.scores.human, 12);
  assert.equal(state.scores['lin-mo'], 8);
  const result = getAuctionResult(state);
  assert.deepEqual(result.rankingIds, ['human', 'lin-mo', 'lu-xiao', 'su-wan']);
  assert.deepEqual(result.winnerIds, ['human']);
  assert.equal(result.loserId, 'su-wan');
  assert.equal(result.detainedPlayerId, 'lu-xiao');
  assert.deepEqual(result.pieceRewards, {});
  assert.ok(state.players.every((player) => player.pieces.length === 1));
  assert.throws(() => nextAuctionRound(state));
  const tiedScores = { ...state, scores: { human: 0, 'lin-mo': 0, 'lu-xiao': 0, 'su-wan': 0 } };
  assert.deepEqual(getAuctionRanking(tiedScores), ['lu-xiao', 'su-wan', 'lin-mo', 'human']);
});

test('a loyal NO_ATTACK ally yields a declared round and creates no betrayal event', () => {
  let state = promise(fixture(), 'chen-yu');
  state = declareAuctionInterest(state, 'human', true);
  const actor = state.players.find((player) => player.id === 'chen-yu')!;
  for (const draw of [0, 0.5, 0.999]) {
    const action = chooseAuctionBid(buildAuctionObservation(state, actor.id), actor, () => draw);
    assert.equal(action.bid, 0);
    assert.equal(action.strategy, 'EVADE');
  }
  const result = settle(state, [1, 0, 0, 0, 0, 0]);
  assert.equal(result.contracts[0]!.isBroken, false);
  assert.deepEqual(result.breaches, []);
});

test('a planned auction betrayal changes bid utility and actual attack rewrites directed trust and grudge once', () => {
  let state = promise(fixture(), 'su-wan', 'su-wan');
  state = declareAuctionInterest(state, 'human', true);
  const npc = state.players.find((player) => player.id === 'su-wan')!;
  const planned = chooseAuctionBid(buildAuctionObservation(state, npc.id), npc, () => 0.8);
  const honest = chooseAuctionBid(buildAuctionObservation({ ...state, contracts: [{ ...state.contracts[0]!, plannedBetrayerIds: [] }] }, npc.id), npc, () => 0.8);
  assert.notDeepEqual(planned.probabilities, honest.probabilities);
  const before = structuredClone(state);
  const resolved = settle(state, [0, 0, 0, 10, 0, 0]);
  assert.deepEqual(resolved.breaches, [{ contractId: state.contracts[0]!.id, betrayerId: 'su-wan', round: 1 }]);
  assert.equal(resolved.contracts[0]!.isBroken, true);
  assert.equal(resolved.relationships.human!['su-wan']!.trust, -45);
  assert.ok(resolved.relationships.human!['su-wan']!.grudge > 0);
  assert.equal(resolved.players[0]!.isTilted, true);
  const next = settle(declareAuctionInterest(nextAuctionRound(resolved), 'human', true), [0, 0, 0, 5, 0, 0]);
  assert.equal(next.breaches.length, 1);
  assert.equal(next.relationships.human!['su-wan']!.trust, -45);
  assert.deepEqual(state, before);
});

test('human attack on a claiming ally is recorded as a genuine breach with victim memory', () => {
  let state = promise(fixture(), 'chen-yu');
  state = declareAuctionInterest(state, 'chen-yu', true);
  const next = settle(state, [5, 0, 0, 0, 0, 0]);
  const victim = next.players.find((player) => player.id === 'chen-yu')!;
  assert.equal(next.breaches[0]!.betrayerId, 'human');
  assert.equal(victim.memory.observedPlayerBetrayals, 1);
  assert.equal(victim.memory.trustTowardPlayer, -45);
  assert.equal(victim.emotion, 'tilt');
});

test('AI cannot observe sealed bids, hidden signal truth or another NPC betrayal plan', () => {
  const state = promise(fixture(), 'su-wan', 'human');
  const changedBids = { ...state, bids: { human: 30, 'su-wan': 20 } };
  assert.deepEqual(buildAuctionObservation(state, 'lin-mo'), buildAuctionObservation(changedBids, 'lin-mo'));
  const signals = [{ id: 'intel', day: 1, kind: 'INTEL' as const, observerId: 'lin-mo', subjectId: 'human', stance: 'AGGRESSIVE' as const, weight: 1, truthful: false }];
  const low = buildAuctionObservation({ ...state, socialSignals: signals }, 'lin-mo');
  const high = buildAuctionObservation({ ...state, socialSignals: signals.map((signal) => ({ ...signal, truthful: true })) }, 'lin-mo');
  assert.deepEqual(low, high);
  assert.equal('truthful' in low.beliefs[0]!, false);
  assert.deepEqual(buildAuctionObservation(state, 'lin-mo').promises, []);
  assert.deepEqual(buildAuctionObservation(state, 'su-wan').promises, [{ allyId: 'human', plansBetrayal: false }]);
});

test('public history and observer-specific social beliefs materially alter pricing without changing base traits', () => {
  const initial = fixture();
  const actor = initial.players.find((player) => player.id === 'lin-mo')!;
  const before = structuredClone(actor);
  const quiet = buildAuctionObservation(initial, actor.id);
  const history = [{ round: 1, gem: 2, bids: bidsFor(initial, [25, 0, 24, 23, 22, 21]), winnerId: 'human', cancelledBidLevels: [] }];
  const noisy = buildAuctionObservation({ ...initial, history }, actor.id);
  const quietDecision = chooseAuctionBid(quiet, actor, createSeededRng(5));
  const noisyDecision = chooseAuctionBid(noisy, actor, createSeededRng(5));
  assert.notDeepEqual(quietDecision.probabilities, noisyDecision.probabilities);
  const believed = chooseAuctionBid({ ...quiet, beliefs: [{ subjectId: 'human', stance: 'DECEPTIVE', weight: 2 }] }, actor, createSeededRng(5));
  assert.notDeepEqual(quietDecision.probabilities, believed.probabilities);
  assert.deepEqual(actor, before);
});

test('seeded normal auctions finish legally for four, five and six players without overspending', () => {
  for (const count of [4, 5, 6]) {
    const run = () => {
      const rng = createSeededRng(`auction-${count}`);
      let state = fixture(count);
      for (let round = 1; round <= 5; round++) {
        state = prepareAuctionBids(declareAuctionInterest(state, 'human', round % 2 === 0), rng);
        const human = state.players.find((player) => player.isHuman)!;
        state = resolveAuctionRound(lockAuctionBid(state, 'human', Math.min(round, human.tempChips)));
        assert.ok(state.players.every((player) => player.tempChips >= 0));
        if (round < 5) state = nextAuctionRound(state);
      }
      return getAuctionResult(state);
    };
    assert.deepEqual(run(), run());
  }
});

test('funded NPCs can use the same emergency exchange without touching another participant inventory', () => {
  const state = fixture(4, 1);
  const npcBefore = state.players.find((player) => player.id === 'lu-xiao')!;
  const next = burnAuctionPiece(state, 'lu-xiao', 'CHIPS');
  assert.equal(next.players.find((player) => player.id === 'lu-xiao')!.tempChips, 40);
  assert.equal(next.players.find((player) => player.id === 'lu-xiao')!.pieces.length, 0);
  assert.strictEqual(next.players[0], state.players[0]);
  assert.equal(npcBefore.pieces.length, 1);
});
