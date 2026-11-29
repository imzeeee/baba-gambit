import assert from 'node:assert/strict';
import test from 'node:test';
import { createRelationshipMatrix } from '../src/ai/relationships';
import { createSeasonPlayers } from '../src/data/npcs';
import { chooseMinorityVote, scoreMinorityVotes } from '../src/minigames/minorityGame/ai';
import {
  advanceMinorityRound, assignedCoopSide, buildMinorityObservation, burnGhostVote, createMinorityGame,
  declareMinorityRound, getMinorityPublicView, getMinorityResult, lockMinorityVote, lockMinorityVotes,
  resolveMinorityRound, type MinorityState, type VoteSide,
} from '../src/minigames/minorityGame/engine';
import type { PieceItem } from '../src/types/game';
import type { SecretContract } from '../src/types/social';
import { createSeededRng } from '../src/utils/rng';

function fixture(count = 5, funded = false): MinorityState {
  const players = createSeasonPlayers().slice(0, count).map((player) => ({ ...player,
    pieces: funded ? [{ id: `${player.id}-coin`, source: 'TRADE', glyphId: 'NONE', isFlipped: false, rotation: 0 } as PieceItem] : [],
  }));
  return createMinorityGame({ players, relationships: createRelationshipMatrix(players), contracts: [], socialSignals: [], day: 2, matchId: 'minority-test' });
}

function declarations(state: MinorityState) { return declareMinorityRound(state, 'A', createSeededRng(4)); }

function locked(state: MinorityState, ballots: VoteSide[]): MinorityState {
  let next = state.phase === 'DECLARE' ? declarations(state) : state;
  assert.equal(ballots.length, state.activeIds.length);
  for (let index = 0; index < state.activeIds.length; index++) next = lockMinorityVote(next, state.activeIds[index], ballots[index]);
  return next;
}

function coop(state: MinorityState, actorId = 'su-wan', planned = false): MinorityState {
  const contract: SecretContract = { id: 'coop', members: ['human', actorId], dayCreated: state.day,
    scope: 'COOP_VOTE', isBroken: false, plannedBetrayerIds: planned ? [actorId] : [],
  };
  return { ...state, contracts: [contract] };
}

test('minority initializes only season survivors and keeps every current season participant alive', () => {
  const state = fixture();
  assert.equal(state.activeIds.length, 5);
  assert.deepEqual(Object.values(state.scores), [0, 0, 0, 0, 0]);
  assert.equal(state.phase, 'DECLARE');
  assert.throws(() => createMinorityGame({ ...state, players: state.players.slice(0, 2) }));
  const withDead = { ...state, players: state.players.map((player) => player.id === 'chen-yu' ? { ...player, isAlive: false } : player) };
  assert.equal(createMinorityGame(withDead).activeIds.includes('chen-yu'), false);
});

test('odd-player strict minority wins, scores and reports an exhaustive ranking with earliest exits last', () => {
  const state = resolveMinorityRound(locked(fixture(), ['A', 'A', 'B', 'B', 'B']));
  assert.equal(state.phase, 'FINISHED');
  assert.deepEqual(state.activeIds, ['human', 'lin-mo']);
  assert.equal(state.scores.human, 1);
  assert.ok(state.players.every((player) => player.isAlive), 'This game eliminates from the main event, not from the season.');
  const result = getMinorityResult(state);
  assert.equal(result.gameId, 'minorityGame');
  assert.equal(result.matchId, 'minority-test');
  assert.deepEqual(new Set(result.rankingIds), new Set(state.players.map((player) => player.id)));
  assert.deepEqual(new Set(result.winnerIds), new Set(['human', 'lin-mo']));
  assert.ok(['lu-xiao', 'su-wan', 'chen-yu'].includes(result.loserId));
  assert.equal(result.loserId, result.rankingIds.at(-1));
  assert.equal(result.detainedPlayerId, result.rankingIds.at(-2));
});

test('even-player tie triggers one revote without score or participant removal', () => {
  const start = fixture(4);
  const tied = resolveMinorityRound(locked(start, ['A', 'A', 'B', 'B']));
  assert.equal(tied.phase, 'ROUND_RESULT');
  assert.equal(tied.history[0].outcome, 'REVOTE');
  assert.equal(tied.tieStreak, 1);
  assert.deepEqual(tied.activeIds, start.activeIds);
  assert.deepEqual(tied.scores, start.scores);
  const next = advanceMinorityRound(tied);
  assert.equal(next.round, 2);
  assert.deepEqual(next.votes, {});
  assert.deepEqual(next.declarations, {});
});

test('second tie removes the poorest participant with contestant-number tiebreak and then converges', () => {
  let state = fixture(4, true);
  state = { ...state, players: state.players.map((player) => player.id === 'su-wan' ? { ...player, pieces: [] } : player) };
  state = resolveMinorityRound(locked(state, ['A', 'A', 'B', 'B']));
  state = resolveMinorityRound(locked(advanceMinorityRound(state), ['A', 'A', 'B', 'B']));
  assert.equal(state.history.at(-1)!.outcome, 'FORCED');
  assert.equal(state.history.at(-1)!.forcedId, 'su-wan');
  assert.equal(state.activeIds.length, 3);
  assert.equal(state.tieStreak, 0);
  state = resolveMinorityRound(locked(advanceMinorityRound(state), ['A', 'B', 'B']));
  assert.equal(state.phase, 'FINISHED');
  assert.equal(state.activeIds.length, 1);
  assert.equal(getMinorityResult(state).loserId, 'su-wan');
});

test('an empty camp cannot win a zero-versus-all ballot and repeated empty camps cannot deadlock', () => {
  let state = fixture(6);
  let attempts = 0;
  while (state.phase !== 'FINISHED' && attempts < 20) {
    state = resolveMinorityRound(locked(state, state.activeIds.map(() => 'A')));
    attempts++;
    if (state.phase === 'ROUND_RESULT') state = advanceMinorityRound(state);
  }
  assert.equal(state.phase, 'FINISHED');
  assert.equal(state.activeIds.length, 2);
  assert.equal(attempts, 8);
  assert.ok(state.history.every((record) => record.outcome !== 'MINORITY'));
});

test('ghost ballot reverses a real tie, consumes exactly one piece and keeps its owner out of public projection', () => {
  const initial = declarations(fixture(4, true));
  const burned = burnGhostVote(initial, 'human', 'B');
  assert.equal(initial.players[0].pieces.length, 1);
  assert.equal(burned.players[0].pieces.length, 0);
  const state = resolveMinorityRound(locked(burned, ['A', 'A', 'B', 'B']));
  assert.deepEqual(state.history[0].counts, { A: 2, B: 3 });
  assert.deepEqual(state.activeIds, ['human', 'lin-mo']);
  const publicView = getMinorityPublicView(state, 'lin-mo');
  assert.equal('votes' in publicView, false);
  assert.equal('ghosts' in publicView, false);
  assert.equal('ghostUsed' in publicView, false);
  assert.equal('plannedBetrayerIds' in publicView, false);
  assert.ok(Object.keys(publicView.history[0]).every((key) => !['votes', 'ghosts', 'ghostOwner'].includes(key)));
});

test('ghost-only minority has no real survivor and must be treated as a standoff', () => {
  const state = resolveMinorityRound(locked(burnGhostVote(declarations(fixture(5, true)), 'human', 'B'), ['A', 'A', 'A', 'A', 'A']));
  assert.equal(state.phase, 'ROUND_RESULT');
  assert.deepEqual(state.history[0].counts, { A: 5, B: 1 });
  assert.equal(state.history[0].outcome, 'REVOTE');
  assert.equal(state.activeIds.length, 5);
});

test('ghost burn rejects zero balance, repeat use, declarations stage, locked vote and inactive participants atomically', () => {
  assert.throws(() => burnGhostVote(fixture(4, true), 'human', 'A'));
  assert.throws(() => burnGhostVote(declarations(fixture()), 'human', 'A'));
  const initial = declarations(fixture(4, true));
  const burned = burnGhostVote(initial, 'human', 'A');
  assert.throws(() => burnGhostVote(burned, 'human', 'B'));
  assert.throws(() => burnGhostVote(lockMinorityVote(initial, 'human', 'A'), 'human', 'A'));
  assert.throws(() => burnGhostVote({ ...initial, activeIds: initial.activeIds.filter((id) => id !== 'human') }, 'human', 'A'));
  assert.equal(initial.players[0].pieces.length, 1);
  assert.equal(initial.ghostUsed.length, 0);
});

test('phase and duplicate ballot guards reject early reveals, repeat ballots and replay of finished results', () => {
  const initial = fixture();
  assert.throws(() => resolveMinorityRound(initial));
  assert.throws(() => getMinorityResult(initial));
  const declared = declarations(initial);
  const voted = lockMinorityVote(declared, 'human', 'A');
  assert.throws(() => lockMinorityVote(voted, 'human', 'B'));
  assert.throws(() => lockMinorityVote(voted, 'unknown', 'A'));
  assert.throws(() => declareMinorityRound(declared, 'B'));
  const finished = resolveMinorityRound(locked(initial, ['A', 'B', 'B', 'B', 'B']));
  assert.throws(() => advanceMinorityRound(finished));
  assert.throws(() => lockMinorityVotes(finished, 'A'));
});

test('honored opposite-camp contracts stay intact and ensure one partner reaches the strict minority', () => {
  const initial = coop(fixture(), 'chen-yu');
  assert.equal(assignedCoopSide(initial, initial.contracts[0], 'chen-yu'), 'A');
  assert.equal(assignedCoopSide(initial, initial.contracts[0], 'human'), 'B');
  const state = resolveMinorityRound(locked(initial, ['B', 'A', 'B', 'B', 'A']));
  assert.equal(state.breaches.length, 0);
  assert.equal(state.contracts[0].isBroken, false);
  assert.ok(state.activeIds.includes('chen-yu'));
  assert.deepEqual(state.relationships, initial.relationships);
});

test('a realized deceptive joint-vote betrayal updates trust, grudge, memory, emotion and event exactly once', () => {
  const initial = coop(fixture(), 'su-wan', true);
  const snapshot = structuredClone(initial);
  const state = resolveMinorityRound(locked(initial, ['B', 'A', 'A', 'B', 'A']));
  assert.deepEqual(state.breaches, [{ contractId: 'coop', betrayerId: 'su-wan', round: 1 }]);
  assert.equal(state.contracts[0].isBroken, true);
  assert.equal(state.relationships.human['su-wan'].trust, -45);
  assert.ok(state.relationships.human['su-wan'].grudge > 0);
  assert.equal(state.players.find((player) => player.isHuman)!.isTilted, true);
  assert.equal(state.players.find((player) => player.isHuman)!.emotion, 'tilt');
  assert.match(state.log.join('\n'), /苏晚违背联合投票约定/);
  assert.equal(getMinorityResult(state).breaches.length, 1);
  assert.deepEqual(initial, snapshot);
});

test('an active high-loyalty NPC follows the pre-agreed camp without seeing any real partner ballot', () => {
  const initial = declarations(coop(fixture(), 'chen-yu'));
  for (let seed = 0; seed < 12; seed++) {
    const observation = buildMinorityObservation(initial, 'chen-yu');
    assert.equal(chooseMinorityVote(observation, createSeededRng(seed)).vote, 'A');
  }
});

test('planned deception materially raises the utility of following an ally instead of splitting sides', () => {
  const state = { ...declarations(coop(fixture(), 'su-wan', true)), declarations: { human: 'B' as const, 'lin-mo': 'A' as const, 'lu-xiao': 'A' as const, 'su-wan': 'A' as const, 'chen-yu': 'A' as const } };
  const decision = scoreMinorityVotes(buildMinorityObservation(state, 'su-wan'));
  assert.ok(decision.candidates.find((candidate) => candidate.action === 'B')!.utility > decision.candidates.find((candidate) => candidate.action === 'A')!.utility);
  assert.equal(chooseMinorityVote(buildMinorityObservation(state, 'su-wan'), () => 0.99).vote, 'B');
});

test('AI observations ignore private human ballots, ghost owners and the partner hidden intention', () => {
  const state = declarations(coop(fixture(), 'su-wan'));
  const low = lockMinorityVote(state, 'human', 'A');
  const high = lockMinorityVote(state, 'human', 'B');
  assert.deepEqual(buildMinorityObservation(low, 'su-wan'), buildMinorityObservation(high, 'su-wan'));
  assert.deepEqual(buildMinorityObservation({ ...state, ghosts: { human: 'A' } }, 'su-wan'), buildMinorityObservation({ ...state, ghosts: { 'lin-mo': 'B' } }, 'su-wan'));
  assert.deepEqual(buildMinorityObservation(state, 'human'), buildMinorityObservation({ ...state, contracts: state.contracts.map((contract) => ({ ...contract, plannedBetrayerIds: ['su-wan'] })) }, 'human'));
});

test('intelligence and believed rumors alter actual vote utilities while truthfulness and others signals remain private', () => {
  const state = declarations(fixture());
  const baseline = scoreMinorityVotes(buildMinorityObservation(state, 'lin-mo'));
  const signal = { id: 'belief', day: 2, kind: 'RUMOR' as const, observerId: 'lin-mo', subjectId: 'human', stance: 'DECEPTIVE' as const, weight: 1, truthful: false };
  const believed = { ...state, socialSignals: [signal] };
  const observer = buildMinorityObservation(believed, 'lin-mo');
  assert.notDeepEqual(scoreMinorityVotes(observer).candidates, baseline.candidates);
  assert.equal('truthful' in observer.signals[0], false);
  assert.deepEqual(observer, buildMinorityObservation({ ...believed, socialSignals: [{ ...signal, truthful: true }] }, 'lin-mo'));
  assert.deepEqual(buildMinorityObservation(state, 'su-wan'), buildMinorityObservation(believed, 'su-wan'));
  const informed = { ...state, socialSignals: [{ ...signal, kind: 'INTEL' as const, stance: 'CAUTIOUS' as const }] };
  assert.notDeepEqual(scoreMinorityVotes(buildMinorityObservation(informed, 'lin-mo')).candidates, baseline.candidates);
});

test('human exit from the main event leaves a complete NPC-only continuation rather than a dead end', () => {
  let state = resolveMinorityRound(locked(fixture(6), ['A', 'A', 'A', 'A', 'B', 'B']));
  assert.equal(state.phase, 'FINISHED');
  assert.equal(state.activeIds.includes('human'), false);
  assert.ok(getMinorityResult(state).rankingIds.includes('human'));
  // A standoff-forced human exit with three remaining NPCs must support both normal stage helpers.
  const base = fixture(4);
  let spectator = { ...base, players: base.players.map((player) => ({ ...player,
    pieces: player.isHuman ? [] : [{ id: player.id, source: 'TRADE', glyphId: 'NONE', isFlipped: false, rotation: 0 } as PieceItem],
  })) };
  spectator = resolveMinorityRound(locked(spectator, ['A', 'A', 'B', 'B']));
  spectator = resolveMinorityRound(locked(advanceMinorityRound(spectator), ['A', 'A', 'B', 'B']));
  assert.equal(spectator.activeIds.includes('human'), false);
  assert.equal(spectator.activeIds.length, 3);
  state = declareMinorityRound(advanceMinorityRound(spectator), undefined, createSeededRng(9));
  state = lockMinorityVotes(state, undefined, createSeededRng(10));
  assert.equal(state.phase, 'REVEAL');
});
