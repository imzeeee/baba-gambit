import assert from 'node:assert/strict';
import test from 'node:test';
import {
  checkOverrideCode, createLightsOut, createLightsOutGame, createMastermind, createMastermindGame,
  pressLight, scoreMastermind, solveLightsOut, submitMastermindGuess, terminalHasExpired,
  terminalSecondsRemaining, toggleLightsOut, type LightsOutGame, type MastermindGame,
} from '../src/meta/puzzles';
import { createSeededRng } from '../src/utils/rng';

test('all seeded lights boards are non-empty and provably solvable within the eight-step budget', () => {
  for (let seed = 0; seed < 100; seed++) {
    const board = createLightsOut(createSeededRng(seed));
    assert.equal(board.length, 9);
    assert.ok(board.some(Boolean));
    const solution = solveLightsOut(board);
    assert.ok(solution);
    assert.ok(solution.length > 0 && solution.length <= 8);
    assert.ok(solution.reduce((current, index) => toggleLightsOut(current, index), board).every((cell) => !cell));
    assert.deepEqual(board, createLightsOut(createSeededRng(seed)));
  }
});

test('light presses affect only the cell and orthogonal neighbors without wrapping or mutating the original', () => {
  const board = Array<boolean>(9).fill(false);
  const corner = toggleLightsOut(board, 0);
  assert.deepEqual(corner, [true, true, false, true, false, false, false, false, false]);
  const edge = toggleLightsOut(board, 2);
  assert.deepEqual(edge, [false, true, true, false, false, true, false, false, false]);
  assert.deepEqual(toggleLightsOut(corner, 0), board);
  assert.ok(board.every((cell) => !cell));
});

test('lights engine ends at success and rejects all subsequent presses', () => {
  let game = createLightsOutGame(createSeededRng('win'));
  const initial = structuredClone(game);
  const solution = solveLightsOut(game.board)!;
  for (const index of solution) game = pressLight(game, index);
  assert.equal(game.status, 'WON');
  assert.equal(game.stepsUsed, solution.length);
  assert.throws(() => pressLight(game, 0), /结束/);
  assert.equal(initial.stepsUsed, 0);
  assert.ok(initial.board.some(Boolean));
});

test('lights eight-step limit fails atomically and permits a winning eighth press', () => {
  const board = toggleLightsOut(Array<boolean>(9).fill(false), 0);
  const seventh: LightsOutGame = { kind: 'LIGHTS_OUT', board, stepsUsed: 7, maxSteps: 8, status: 'PLAYING' };
  const success = pressLight(seventh, 0);
  assert.equal(success.status, 'WON');
  assert.equal(success.stepsUsed, 8);
  const failure = pressLight(seventh, 8);
  assert.equal(failure.status, 'LOST');
  assert.equal(failure.stepsUsed, 8);
  assert.throws(() => pressLight(failure, 0));
  assert.equal(seventh.stepsUsed, 7);
  assert.ok(seventh.board.some(Boolean));
});

test('illegal lights input cannot mutate a challenge or consume a step', () => {
  const game = createLightsOutGame(createSeededRng(6));
  const before = structuredClone(game);
  for (const index of [-1, 9, 1.5, Number.NaN]) assert.throws(() => pressLight(game, index));
  assert.throws(() => toggleLightsOut([false], 0));
  assert.throws(() => solveLightsOut([true, false]));
  assert.deepEqual(game, before);
  assert.deepEqual(solveLightsOut(Array<boolean>(9).fill(false)), []);
});

test('mastermind secrets contain exactly four different symbols from six and are seed reproducible', () => {
  for (let seed = 0; seed < 100; seed++) {
    const secret = createMastermind(createSeededRng(seed));
    assert.equal(secret.length, 4);
    assert.equal(new Set(secret).size, 4);
    assert.ok(secret.every((symbol) => Number.isInteger(symbol) && symbol >= 0 && symbol < 6));
    assert.deepEqual(secret, createMastermind(createSeededRng(seed)));
  }
});

test('mastermind feedback distinguishes exact positions, misplaced matches and absent symbols', () => {
  const secret = [0, 1, 2, 3];
  assert.deepEqual(scoreMastermind(secret, [0, 1, 2, 3]), { bulls: 4, cows: 0 });
  assert.deepEqual(scoreMastermind(secret, [3, 2, 1, 0]), { bulls: 0, cows: 4 });
  assert.deepEqual(scoreMastermind(secret, [0, 2, 4, 5]), { bulls: 1, cows: 1 });
  assert.deepEqual(scoreMastermind(secret, [4, 5, 0, 1]), { bulls: 0, cows: 2 });
  assert.deepEqual(secret, [0, 1, 2, 3]);
});

test('duplicate symbols, out-of-range guesses and repeated complete guesses are rejected without spending attempts', () => {
  const game: MastermindGame = { kind: 'MASTERMIND', secret: [0, 1, 2, 3], attempts: [], maxAttempts: 6, status: 'PLAYING' };
  const before = structuredClone(game);
  for (const guess of [[0, 0, 1, 2], [0, 1, 2], [0, 1, 2, 6], [0, 1, 2, -1], [0, 1, 2, 1.5]]) {
    assert.throws(() => submitMastermindGuess(game, guess));
  }
  assert.deepEqual(game, before);
  const tried = submitMastermindGuess(game, [4, 5, 0, 1]);
  const triedBefore = structuredClone(tried);
  assert.throws(() => submitMastermindGuess(tried, [4, 5, 0, 1]), /已经尝试/);
  assert.deepEqual(tried, triedBefore);
});

test('mastermind stops at six failed guesses while allowing the sixth attempt to solve the lock', () => {
  const wrong = [[0, 1, 3, 2], [0, 2, 1, 3], [0, 2, 3, 1], [0, 3, 1, 2], [0, 3, 2, 1], [1, 0, 2, 3]];
  let game: MastermindGame = { kind: 'MASTERMIND', secret: [0, 1, 2, 3], attempts: [], maxAttempts: 6, status: 'PLAYING' };
  for (const guess of wrong.slice(0, 5)) game = submitMastermindGuess(game, guess);
  assert.equal(game.status, 'PLAYING');
  const solved = submitMastermindGuess(game, [0, 1, 2, 3]);
  assert.equal(solved.status, 'WON');
  assert.equal(solved.attempts.length, 6);
  assert.throws(() => submitMastermindGuess(solved, [5, 4, 3, 2]));
  const lost = submitMastermindGuess(game, wrong[5]!);
  assert.equal(lost.status, 'LOST');
  assert.equal(lost.attempts.length, 6);
  assert.throws(() => submitMastermindGuess(lost, [0, 1, 2, 3]));
});

test('mastermind factory and submit return independent boards and detached guess history', () => {
  const first = createMastermindGame(createSeededRng(10));
  const second = createMastermindGame(createSeededRng(10));
  assert.deepEqual(first, second);
  assert.notStrictEqual(first.secret, second.secret);
  const guess = [0, 1, 2, 3];
  const next = submitMastermindGuess(first, guess);
  guess[0] = 5;
  assert.equal(next.attempts[0]!.guess[0], 0);
  assert.equal(first.attempts.length, 0);
});

test('terminal code gate accepts four-letter-digit codes and rejects partial or foreign codes', () => {
  assert.equal(checkOverrideCode('7k09', '7K09'), true);
  assert.equal(checkOverrideCode(' 7K09 ', '7K09'), true);
  assert.equal(checkOverrideCode('7K0', '7K09'), false);
  assert.equal(checkOverrideCode('7K099', '7K09'), false);
  assert.equal(checkOverrideCode('7K08', '7K09'), false);
  assert.equal(checkOverrideCode('####', '####'), false);
});

test('terminal pressure uses the original absolute deadline and isolation has no expiry', () => {
  const deadline = 60_000;
  assert.equal(terminalSecondsRemaining(deadline, 0), 60);
  assert.equal(terminalSecondsRemaining(deadline, 1), 60);
  assert.equal(terminalSecondsRemaining(deadline, 59_999), 1);
  assert.equal(terminalHasExpired(deadline, 59_999), false);
  assert.equal(terminalHasExpired(deadline, 60_000), true);
  assert.equal(terminalHasExpired(deadline, 120_000), true);
  assert.equal(terminalSecondsRemaining(deadline, 120_000), 0);
  assert.equal(terminalSecondsRemaining(null, 10 ** 12), null);
  assert.equal(terminalHasExpired(null, 10 ** 12), false);
});
