import assert from 'node:assert/strict';
import test from 'node:test';
import { executeSocialAction } from '../src/ai/socialEngine';
import {
  completeSeasonDuel, createSeason, debugMainMatch, enterMainMatch,
  getEligibleOpponents, nextDay, pickEliminationOpponent, social,
} from '../src/season/engine';
import { createSeededRng } from '../src/utils/rng';

test('probing records actionable beliefs for both the investigator and the NPC being questioned', () => {
  const state = createSeason();
  const before = structuredClone(state);
  const next = executeSocialAction(state, { kind: 'PROBE', targetId: 'lu-xiao', paid: false }, () => 0);
  assert.equal(next.socialSignals!.length, 2);
  const intelligence = next.socialSignals!.find((signal) => signal.observerId === 'human')!;
  const awareness = next.socialSignals!.find((signal) => signal.observerId === 'lu-xiao')!;
  assert.equal(intelligence.subjectId, 'lu-xiao');
  assert.equal(intelligence.stance, 'AGGRESSIVE');
  assert.equal(intelligence.truthful, true);
  assert.equal(awareness.subjectId, 'human');
  assert.equal(awareness.stance, 'DECEPTIVE');
  assert.ok(awareness.weight > 0);
  assert.equal(next.actionPoints, 2);
  assert.deepEqual(state, before);
});

test('misleading intelligence carries the stated belief rather than letting AI read the hidden truth', () => {
  const next = executeSocialAction(createSeason(), { kind: 'PROBE', targetId: 'lu-xiao', paid: false }, () => 0.999);
  const belief = next.socialSignals!.find((signal) => signal.observerId === 'human')!;
  assert.equal(belief.stance, 'CAUTIOUS');
  assert.equal(belief.truthful, false);
  assert.match(next.publicLog, /保守观望/);
  assert.doesNotMatch(next.publicLog, /truthful|false|DECEPTIVE/);
});

test('a believed rumor targets its subject while an exposed rumor targets the liar in later main-game beliefs', () => {
  const state = createSeason();
  const action = { kind: 'RUMOR', targetId: 'lin-mo', rumorTargetId: 'su-wan' } as const;
  const exposed = executeSocialAction(state, action, () => 0);
  const believed = executeSocialAction(state, action, () => 0.999);
  assert.equal(exposed.socialSignals!.at(-1)!.subjectId, 'human');
  assert.equal(exposed.socialSignals!.at(-1)!.truthful, true);
  assert.equal(believed.socialSignals!.at(-1)!.subjectId, 'su-wan');
  assert.equal(believed.socialSignals!.at(-1)!.truthful, false);
  assert.equal(believed.socialSignals!.at(-1)!.observerId, 'lin-mo');
  assert.equal(believed.socialSignals!.at(-1)!.stance, 'DECEPTIVE');
  assert.ok(believed.relationships['lin-mo']['su-wan'].trust < state.relationships['lin-mo']['su-wan'].trust);
});

test('season carries beliefs into the actual main-match input and expires them on the next day', () => {
  const prepared = social(createSeason(), { kind: 'PROBE', targetId: 'lu-xiao', paid: false }, createSeededRng(1));
  assert.ok(prepared.socialSignals.length > 0);
  const main = enterMainMatch(prepared, createSeededRng(2));
  assert.deepEqual(main.socialSignals, prepared.socialSignals);
  const ranking = debugMainMatch(main, { loserId: 'human' }, createSeededRng(3));
  const opponent = getEligibleOpponents(ranking)[0]!;
  const duel = pickEliminationOpponent(ranking, opponent.id);
  const night = completeSeasonDuel(duel, {
    winnerIds: ['human'], loserId: opponent.id, pieceRewards: {}, summaryLog: [],
    playerStatsDelta: { bluffsAttempted: 0, bluffsCaught: 0, betrayalsCommitted: 0, piecesBurned: 0 },
  }, duel.duelId);
  const next = nextDay(night);
  assert.equal(next.day, 2);
  assert.deepEqual(next.socialSignals, []);
});
