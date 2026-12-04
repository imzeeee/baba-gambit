import {createSeededRng as deterministicFallback} from '../utils/rng';
import { randomIndex, shuffle, type RandomSource } from '../utils/rng';

export const LIGHTS_SIZE = 3;
export const LIGHTS_MAX_STEPS = 8;
export const MASTERMIND_SYMBOL_COUNT = 6;
export const MASTERMIND_MAX_ATTEMPTS = 6;
export type PuzzleStatus = 'PLAYING' | 'WON' | 'LOST';
export type LightsBoard = boolean[];

function validateLights(board: readonly boolean[]): void {
  if (board.length !== LIGHTS_SIZE * LIGHTS_SIZE || board.some((cell) => typeof cell !== 'boolean')) {
    throw new Error('熄灯阵必须是 3×3 的九格布尔盘面。');
  }
}

/** A press flips the cell itself and its orthogonal neighbors; never wraps across rows. */
export function toggleLightsOut(board: readonly boolean[], index: number): LightsBoard {
  validateLights(board);
  if (!Number.isInteger(index) || index < 0 || index >= board.length) throw new Error('熄灯格子位置无效。');
  const row = Math.floor(index / LIGHTS_SIZE);
  const column = index % LIGHTS_SIZE;
  return board.map((cell, target) => {
    const targetRow = Math.floor(target / LIGHTS_SIZE);
    const targetColumn = target % LIGHTS_SIZE;
    return Math.abs(row - targetRow) + Math.abs(column - targetColumn) <= 1 ? !cell : cell;
  });
}

/** Exhaustive 2^9 search returns a shortest solution, not a heuristic suggestion. */
export function solveLightsOut(board: readonly boolean[]): number[] | null {
  validateLights(board);
  let solution: number[] | null = null;
  for (let mask = 0; mask < 1 << board.length; mask++) {
    const presses = Array.from({ length: board.length }, (_, index) => index).filter((index) => mask & 1 << index);
    if (solution && presses.length >= solution.length) continue;
    const result = presses.reduce((current, index) => toggleLightsOut(current, index), [...board]);
    if (result.every((cell) => !cell)) solution = presses;
  }
  return solution;
}

/** Scramble a solved board with 4–7 distinct legal presses: the inverse is always within 8 steps. */
export function createLightsOut(rng: RandomSource = deterministicFallback('src/meta/puzzles.ts')): LightsBoard {
  const count = 4 + randomIndex(4, rng);
  const presses = shuffle(Array.from({ length: 9 }, (_, index) => index), rng).slice(0, count);
  const board = presses.reduce((current, index) => toggleLightsOut(current, index), Array<boolean>(9).fill(false));
  // Retain a deterministic non-empty fallback if a future board shape gains a null-space scramble.
  return board.some(Boolean) ? board : toggleLightsOut(board, 4);
}

export interface LightsOutGame {
  kind: 'LIGHTS_OUT';
  board: LightsBoard;
  stepsUsed: number;
  maxSteps: number;
  status: PuzzleStatus;
}

export function createLightsOutGame(rng: RandomSource = deterministicFallback('src/meta/puzzles.ts')): LightsOutGame {
  return { kind: 'LIGHTS_OUT', board: createLightsOut(rng), stepsUsed: 0, maxSteps: LIGHTS_MAX_STEPS, status: 'PLAYING' };
}

export function pressLight(state: LightsOutGame, index: number): LightsOutGame {
  if (state.status !== 'PLAYING' || state.stepsUsed >= state.maxSteps) throw new Error('这次熄灯挑战已经结束。');
  const board = toggleLightsOut(state.board, index);
  const stepsUsed = state.stepsUsed + 1;
  return { ...state, board, stepsUsed, status: board.every((cell) => !cell) ? 'WON' : stepsUsed >= state.maxSteps ? 'LOST' : 'PLAYING' };
}

function validateSymbols(symbols: readonly number[], label: string): void {
  if (symbols.length !== 4 || symbols.some((symbol) => !Number.isInteger(symbol) || symbol < 0 || symbol >= MASTERMIND_SYMBOL_COUNT)
    || new Set(symbols).size !== 4) throw new Error(`${label}必须为六种符号中四个互不重复的符号。`);
}

export function createMastermind(rng: RandomSource = deterministicFallback('src/meta/puzzles.ts')): number[] {
  return shuffle(Array.from({ length: MASTERMIND_SYMBOL_COUNT }, (_, index) => index), rng).slice(0, 4);
}

export function scoreMastermind(secret: readonly number[], guess: readonly number[]): { bulls: number; cows: number } {
  validateSymbols(secret, '密码');
  validateSymbols(guess, '猜测');
  const bulls = guess.filter((symbol, index) => symbol === secret[index]).length;
  const matches = guess.filter((symbol) => secret.includes(symbol)).length;
  return { bulls, cows: matches - bulls };
}

export interface MastermindAttempt {
  guess: number[];
  bulls: number;
  cows: number;
}

export interface MastermindGame {
  kind: 'MASTERMIND';
  secret: number[];
  attempts: MastermindAttempt[];
  maxAttempts: number;
  status: PuzzleStatus;
}

export function createMastermindGame(rng: RandomSource = deterministicFallback('src/meta/puzzles.ts')): MastermindGame {
  return { kind: 'MASTERMIND', secret: createMastermind(rng), attempts: [], maxAttempts: MASTERMIND_MAX_ATTEMPTS, status: 'PLAYING' };
}

export function submitMastermindGuess(state: MastermindGame, guess: readonly number[]): MastermindGame {
  if (state.status !== 'PLAYING' || state.attempts.length >= state.maxAttempts) throw new Error('这次密码门挑战已经结束。');
  const feedback = scoreMastermind(state.secret, guess);
  if (state.attempts.some((attempt) => attempt.guess.every((symbol, index) => symbol === guess[index]))) throw new Error('这组排列已经尝试过，请使用新的猜测。');
  const attempts = [...state.attempts, { guess: [...guess], ...feedback }];
  return { ...state, attempts, status: feedback.bulls === 4 ? 'WON' : attempts.length >= state.maxAttempts ? 'LOST' : 'PLAYING' };
}

export function checkOverrideCode(input: string, expected: string): boolean {
  return /^[A-Z0-9]{4}$/.test(expected) && input.trim().toUpperCase() === expected;
}

/** Use the same absolute wall-clock deadline for display, moves and final reward authorization. */
export function terminalHasExpired(deadlineAt: number | null, now: number): boolean {
  return deadlineAt !== null && now >= deadlineAt;
}

export function terminalSecondsRemaining(deadlineAt: number | null, now: number): number | null {
  return deadlineAt === null ? null : Math.max(0, Math.ceil((deadlineAt - now) / 1000));
}
