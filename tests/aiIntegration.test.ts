import assert from 'node:assert/strict';
import test from 'node:test';
import { breakContract } from '../src/ai/relationships';
import { executeSocialAction } from '../src/ai/socialEngine';
import { chooseCard } from '../src/minigames/blackAndWhite/ai';
import {
  advanceRound, buildAiObservation, createMatch, lockCard, resolveRound, resolveTiebreak,
} from '../src/minigames/blackAndWhite/engine';
import {
  buyImmunity, completeSeasonDuel, createSeason, debugMainMatch, enterMainMatch,
  getEligibleOpponents, nextDay, pickEliminationOpponent, simulateSeasonDuel, social,
} from '../src/season/engine';
import type { MinigameResult } from '../src/types/minigame';
import type { SeasonState } from '../src/types/season';
import { createSeededRng, type RandomSource } from '../src/utils/rng';

test('a realized social betrayal reaches card AI as temporary Tilt without changing its base personality', () => {
  const initial = createSeason();
  const promised = executeSocialAction(initial, {
    kind: 'ALLIANCE', targetId: 'chen-yu', scope: 'NO_ATTACK',
  }, () => 0);
  const betrayed = breakContract(promised, promised.contracts[0]!.id, 'human');
  const original = initial.players.find((player) => player.id === 'chen-yu')!;
  const victim = betrayed.players.find((player) => player.id === 'chen-yu')!;
  const actorBefore = structuredClone(victim);
  const observation = buildAiObservation(lockCard(createMatch(), 'human', 1));
  const observationBefore = structuredClone(observation);
  const calm = chooseCard(observation, original, 1, createSeededRng(91));
  const tilted = chooseCard(observation, victim, 1, createSeededRng(91));

  assert.equal(calm.effective.isTilted, false);
  assert.equal(tilted.effective.isTilted, true);
  assert.equal(tilted.effective.emotion, 'tilt');
  assert.ok(Math.abs(tilted.effective.personality.logic - (original.personality.logic - 0.25)) < 1e-12);
  assert.ok(Math.abs(tilted.effective.personality.risk - (original.personality.risk + 0.30)) < 1e-12);
  assert.equal(tilted.effective.personality.loyalty, original.personality.loyalty);
  assert.equal(tilted.effective.personality.vengeance, original.personality.vengeance);
  assert.notDeepEqual(tilted.probabilities, calm.probabilities);
  assert.ok(observation.ownHand.includes(tilted.card));
  assert.deepEqual(victim.personality, original.personality);
  assert.deepEqual(victim, actorBefore);
  assert.deepEqual(observation, observationBefore);
});

test('legacy P0 decision actors may omit the new Tilt flag and retain the exact original decision', () => {
  const original = createSeason().players.find((player) => player.id === 'lu-xiao')!;
  const legacy = {
    personality: original.personality, memory: original.memory,
    pieces: original.pieces, tempChips: original.tempChips,
  };
  const observation = buildAiObservation(lockCard(createMatch(), 'human', 7));
  const previousContract = chooseCard(observation, legacy, 1, createSeededRng('P0'));
  const explicitCalm = chooseCard(observation, { ...legacy, isTilted: false }, 1, createSeededRng('P0'));
  assert.deepEqual(previousContract, explicitCalm);
  assert.equal(previousContract.effective.isTilted, false);
  assert.deepEqual(previousContract.effective.personality, original.personality);
});

/** Test driver only: the actual human View still requires interactive play. */
function playHumanDuel(state: SeasonState, rng: RandomSource): MinigameResult {
  const actors = {
    human: state.players.find((player) => player.id === state.eliminationPair![0])!,
    ai: state.players.find((player) => player.id === state.eliminationPair![1])!,
  };
  let duel = createMatch();
  for (let step = 0; step < 200 && duel.status !== 'FINISHED'; step++) {
    if (duel.status === 'PLAYING') {
      const seat = duel.turn!;
      const action = chooseCard(buildAiObservation(duel, seat), actors[seat], state.day, rng);
      duel = lockCard(duel, seat, action.card);
    } else if (duel.status === 'AWAITING_REVEAL') duel = resolveRound(duel);
    else if (duel.status === 'ROUND_RESULT') duel = advanceRound(duel);
    else duel = resolveTiebreak(duel, rng);
  }
  assert.ok(duel.winner);
  return {
    winnerIds: [actors[duel.winner].id],
    loserId: actors[duel.winner === 'human' ? 'ai' : 'human'].id,
    pieceRewards: {},
    playerStatsDelta: { bluffsAttempted: 0, bluffsCaught: 0, betrayalsCommitted: 0, piecesBurned: 0 },
    summaryLog: ['测试驱动完整九牌规则。'],
  };
}

function runSeason(seed: number): { state: SeasonState; purchases: number } {
  const rng = createSeededRng(seed);
  let state = createSeason(`seed-${seed}`);
  let rewards = 0;
  let purchases = 0;
  for (let step = 0; step < 32 && state.phase !== 'SEASON_END'; step++) {
    if (state.phase === 'PRE_MATCH_SOCIAL') {
      const target = state.players.find((player) => !player.isHuman && player.isAlive)!;
      state = social(state, { kind: 'PROBE', targetId: target.id, paid: false }, rng);
      if (state.day >= 2 && state.players.find((player) => player.isHuman)!.pieces.length >= 2) {
        state = buyImmunity(state);
        purchases++;
      }
      state = enterMainMatch(state, rng);
    } else if (state.phase === 'MAIN_MATCH') {
      state = debugMainMatch(state, {}, rng);
      rewards += 3;
      const bottom = state.players.find((player) => player.id === state.mainResult!.loserId)!;
      assert.equal(bottom.isAlive, true);
      assert.equal(bottom.hasImmunity, false);
    } else if (state.phase === 'ELIMINATION_PICK') {
      const eligible = getEligibleOpponents(state);
      assert.ok(eligible.length >= 1);
      assert.ok(eligible.every((player) => player.isAlive && !player.hasImmunity
        && player.id !== state.mainResult!.loserId));
      state = pickEliminationOpponent(state,
        state.mainResult!.loserId === 'human' ? eligible[0]!.id : undefined, rng);
    } else if (state.phase === 'DEATH_MATCH') {
      const activeCount = state.players.filter((player) => player.isAlive).length;
      const result = state.eliminationPair!.includes('human')
        ? playHumanDuel(state, rng) : simulateSeasonDuel(state, rng);
      state = completeSeasonDuel(state, result, state.duelId);
      assert.equal(state.players.filter((player) => player.isAlive).length, activeCount - 1);
    } else if (state.phase === 'NIGHT_SHIFT') state = nextDay(state);
    else assert.fail(`Unexpected phase ${state.phase}`);

    const pieces = state.players.flatMap((player) => player.pieces);
    assert.equal(pieces.length, rewards - purchases * 2);
    assert.equal(new Set(pieces.map((piece) => piece.id)).size, pieces.length);
    assert.ok(state.players.filter((player) => !player.isAlive).every((player) => player.pieces.length === 0));
    assert.ok(state.day >= 1 && state.day <= 3);
  }
  assert.equal(state.phase, 'SEASON_END');
  return { state, purchases };
}

test('seeded complete seasons remain reproducible and conserve all awarded and spent pieces', () => {
  let purchases = 0;
  for (let seed = 0; seed < 16; seed++) {
    const first = runSeason(seed);
    const repeated = runSeason(seed);
    assert.deepEqual(first, repeated);
    purchases += first.purchases;
    const ended = first.state;
    assert.throws(() => social(ended, { kind: 'PROBE', targetId: 'lin-mo', paid: false }));
  }
  assert.ok(purchases > 0, 'The seeded scenarios must exercise purchases funded by earlier main rewards.');
});
