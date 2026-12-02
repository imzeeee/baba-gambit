import assert from 'node:assert/strict';
import test from 'node:test';
import { createRelationshipMatrix } from '../src/ai/relationships';
import { createSeasonPlayers } from '../src/data/npcs';
import { chooseMinorityVote, scoreMinorityVotes } from '../src/minigames/minorityGame/ai';
import {
  advanceMinorityRound, assignedCoopSide, buildMinorityObservation, burnGhostVote, createMinorityGame,
  declareMinorityRound, getMinorityPublicView, getMinorityResult, lockMinorityVote, lockMinorityVotes,
  resolveMinorityRound, upgradeMinorityRuntime, validateV34MinorityRuntime, minorityRoundOdds, type MinorityState, type VoteSide,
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

function finish(state: MinorityState): MinorityState {
  let next = state;
  while (next.phase !== 'FINISHED') {
    if (next.phase === 'ROUND_RESULT') next = advanceMinorityRound(next);
    next = resolveMinorityRound(locked(next, next.activeIds.map(() => 'A')));
  }
  return next;
}

test('odd-player strict minority scores asymmetric odds while all players remain through five rounds', () => {
  const start = fixture();
  const state = resolveMinorityRound(locked(start, ['A', 'A', 'B', 'B', 'B']));
  assert.equal(state.phase, 'ROUND_RESULT');
  assert.deepEqual(state.activeIds, start.activeIds);
  assert.equal(state.scores.human, start.odds.A);
  assert.equal(state.scores['su-wan'], -1);
  assert.ok(state.players.every(player => player.isAlive));
  const ended = finish(state), result = getMinorityResult(ended);
  assert.equal(ended.history.length, 5);
  assert.equal(result.gameId, 'minorityGame');
  assert.equal(result.matchId, 'minority-test');
  assert.deepEqual(new Set(result.rankingIds), new Set(state.players.map(player => player.id)));
  assert.deepEqual(result.winnerIds, [result.rankingIds[0]]);
  assert.equal(result.loserId, result.rankingIds.at(-1));
  assert.equal(result.detainedPlayerId, result.rankingIds.at(-2));
});

test('even-player tie deducts the confidence multiplier and advances without revoting or removal', () => {
  const start = fixture(4);
  const tied = resolveMinorityRound(locked(start, ['A', 'A', 'B', 'B']));
  assert.equal(tied.phase, 'ROUND_RESULT');
  assert.equal(tied.history[0].outcome, 'TIE');
  assert.equal(tied.tieStreak, 0);
  assert.deepEqual(tied.activeIds, start.activeIds);
  assert.deepEqual(Object.values(tied.scores), [-1,-1,-1,-1]);
  const next = advanceMinorityRound(tied);
  assert.equal(next.round, 2);
  assert.deepEqual(next.votes, {});
  assert.deepEqual(next.confidence, {});
  assert.deepEqual(next.declarations, {});
});

test('repeated ties keep everyone in play and finish with a deterministic total score ranking', () => {
  let state = fixture(4, true);
  state = {...state, players: state.players.map(player => player.id === 'su-wan' ? {...player, pieces: []} : player)};
  for (let round = 1; round <= 5; round++) {
    state = resolveMinorityRound(locked(state, ['A','A','B','B']));
    assert.equal(state.activeIds.length, 4);
    assert.equal(state.history.at(-1)!.outcome, 'TIE');
    if (round < 5) state = advanceMinorityRound(state);
  }
  assert.equal(state.phase, 'FINISHED');
  assert.deepEqual(Object.values(state.scores), [-5,-5,-5,-5]);
  assert.equal(getMinorityResult(state).loserId, 'su-wan');
  assert.deepEqual(getMinorityResult(JSON.parse(JSON.stringify(state))), getMinorityResult(state));
});

test('empty camps cannot score and every unanimous game ends after exactly five rounds', () => {
  const state = finish(fixture(6));
  assert.equal(state.phase, 'FINISHED');
  assert.equal(state.activeIds.length, 6);
  assert.equal(state.history.length, 5);
  assert.ok(state.history.every(record => record.outcome === 'TIE'));
  assert.deepEqual(Object.values(state.scores), [-5,-5,-5,-5,-5,-5]);
});

test('ghost ballot reverses a real tie, consumes exactly one piece and keeps its owner out of public projection', () => {
  const initial = declarations(fixture(4, true));
  const burned = burnGhostVote(initial, 'human', 'B');
  assert.equal(initial.players[0].pieces.length, 1);
  assert.equal(burned.players[0].pieces.length, 0);
  const state = resolveMinorityRound(locked(burned, ['A', 'A', 'B', 'B']));
  assert.deepEqual(state.history[0].counts, { A: 2, B: 3 });
  assert.deepEqual(state.activeIds, initial.activeIds);
  assert.equal(state.scores.human, initial.odds.A);
  assert.equal(state.scores['su-wan'], -1);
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
  assert.equal(state.history[0].outcome, 'TIE');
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
  const finished = finish(resolveMinorityRound(locked(initial, ['A', 'B', 'B', 'B', 'B'])));
  assert.throws(() => advanceMinorityRound(finished));
  assert.throws(() => lockMinorityVotes(finished, 'A'));
});

test('honored opposite-camp contracts stay intact and award the strict minority without removing the other partner', () => {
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
  assert.equal(getMinorityResult(finish(state)).breaches.length, 1);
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

test('human remains active through every round even after a majority loss or repeated ties', () => {
  let state = resolveMinorityRound(locked(fixture(6), ['A','A','A','A','B','B']));
  assert.equal(state.phase, 'ROUND_RESULT');
  assert.equal(state.activeIds.includes('human'), true);
  state = declareMinorityRound(advanceMinorityRound(state), 'A', createSeededRng(9));
  state = lockMinorityVotes(state, 'B', createSeededRng(10), 2);
  assert.equal(state.phase, 'REVEAL');
  assert.equal(state.confidence.human, 2);
  assert.ok(getMinorityResult(finish(resolveMinorityRound(state))).rankingIds.includes('human'));
});

test('confidence locks atomically with a vote and doubles both gains and losses without spending pieces', () => {
  const initial = declarations(fixture(5, true));
  let state = lockMinorityVote(initial, 'human', 'A', 2);
  assert.equal(state.confidence.human, 2);
  assert.throws(() => lockMinorityVote(state, 'human', 'B', 1));
  assert.throws(() => lockMinorityVotes(initial, 'A', () => .5, 3 as 2));
  for (const id of initial.activeIds.filter(id => id !== 'human')) state = lockMinorityVote(state, id, 'B', 2);
  state = resolveMinorityRound(state);
  assert.equal(state.scores.human, initial.odds.A * 2);
  assert.equal(state.scores['lin-mo'], -2);
  assert.deepEqual(state.players.map(p => p.pieces), initial.players.map(p => p.pieces));
  assert.equal(state.sealedRounds[0].confidence.human, 2);
  assert.equal(state.sealedRounds[0].votes.human, 'A');
  assert.deepEqual(state.sealedRounds[0].odds, initial.odds);
  assert.equal(validateV34MinorityRuntime(state), true);
});

test('public observations never access sealed ballots, confidence, ghost owners or archived commitments at any difficulty', () => {
  for (const difficulty of ['rookie','pro','god'] as const) {
    const state = {...declarations(fixture()), difficulty};
    for (const key of ['votes','confidence','ghosts','ghostUsed','sealedRounds']) Object.defineProperty(state,key,{get:()=>{throw Error(`${key} leaked`);}});
    const observed = buildMinorityObservation(state, 'lin-mo');
    assert.deepEqual(observed.odds, state.odds);
    assert.deepEqual(chooseMinorityVote(observed, createSeededRng(42)), chooseMinorityVote(observed, createSeededRng(42)));
  }
});

test('round odds are asymmetric, seeded and stable across reload and UI-independent random draws', () => {
  const state = fixture();
  const odds = Array.from({length: 5}, (_, index) => minorityRoundOdds(state, index + 1));
  assert.ok(odds.every(value => value.A !== value.B && value.A + value.B === 6));
  assert.deepEqual(odds, Array.from({length: 5}, (_, index) => minorityRoundOdds(JSON.parse(JSON.stringify(state)), index + 1)));
  assert.ok(Array.from({length: 20}, (_, rngSeed) => minorityRoundOdds({...state,rngSeed},1)).some(value => value.A !== odds[0].A));
});

test('new runtime validator rejects forged confidence, missing seats and inconsistent round history', () => {
  const state = fixture();
  assert.equal(validateV34MinorityRuntime(state), true);
  for (const changed of [{...state,confidence:{human:3}}, {...state,scores:{...state.scores,human:-11}}, {...state,activeIds:['human']}, {...state,round:6}, {...state,phase:'FINISHED'}]) assert.equal(validateV34MinorityRuntime(changed), false);
});

test('legacy upgrade preserves snapshot pieces, difficulty, day, spent ghost and paid control while safely restarting obsolete rounds', () => {
  const initial = declarations(fixture(4, true));
  initial.ghostUsed = ['human']; initial.players[0].pieces = [];
  const old: Record<string, unknown> = {...initial, round: 2, phase: 'ROUND_RESULT', activeIds: ['lin-mo','su-wan'], history:[{round:1, counts:{A:1,B:3},survivorIds:['human'],eliminatedIds:initial.activeIds.slice(1),outcome:'MINORITY'}], control:{...initial.control!,round:2,remaining:1,actionIds:['paid'],locks:{'lin-mo':'B'}}};
  for (const key of ['rulesVersion','maxRounds','odds','confidence','sealedRounds']) delete old[key];
  const migrated = upgradeMinorityRuntime(old) as MinorityState;
  assert.equal(migrated.round, 1); assert.equal(migrated.phase, 'DECLARE');
  assert.deepEqual(migrated.players.map(p=>p.pieces), initial.players.map(p=>p.pieces));
  assert.equal(migrated.day, initial.day); assert.equal(migrated.difficulty, initial.difficulty);
  assert.deepEqual(migrated.ghostUsed, ['human']);
  assert.equal(migrated.control!.remaining, 1); assert.equal(migrated.control!.locks['lin-mo'], 'B');
  assert.equal(migrated.legacyHistory!.length, 1);
  assert.equal(validateV34MinorityRuntime(migrated), true);
  assert.deepEqual(upgradeMinorityRuntime(JSON.parse(JSON.stringify(migrated))), migrated);
});

test('legacy first-round sealed votes resume with 1x confidence and never charge or reopen preparations', () => {
  const initial = lockMinorityVotes(declarations(fixture()), 'B', createSeededRng(82));
  const old: Record<string, unknown> = {...initial};
  for (const key of ['rulesVersion','maxRounds','odds','confidence','sealedRounds']) delete old[key];
  const migrated = upgradeMinorityRuntime(old) as MinorityState;
  assert.deepEqual(migrated.votes, initial.votes); assert.equal(migrated.phase, 'REVEAL');
  assert.ok(Object.values(migrated.confidence).every(value=>value===1));
  assert.deepEqual(migrated.players, initial.players);
  assert.equal(validateV34MinorityRuntime(migrated), true);
  assert.equal(resolveMinorityRound(migrated).phase, 'ROUND_RESULT');
});
