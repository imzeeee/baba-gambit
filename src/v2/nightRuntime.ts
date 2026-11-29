import { scoreMastermind, solveLightsOut, type LightsOutGame, type MastermindGame } from '../meta/puzzles';

export interface NightTerminalSnapshot {
  codeInput: string;
  unlocked: boolean;
  challenge: LightsOutGame | MastermindGame | null;
  guess: number[];
  notice: string;
  hintVisible: boolean;
}

const record = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);
const integer = (value: unknown, min: number, max: number): value is number => Number.isInteger(value) && Number(value) >= min && Number(value) <= max;
const symbols = (value: unknown, distinct: boolean): value is number[] => Array.isArray(value) && value.length === 4
  && value.every((entry) => integer(entry, 0, 5)) && (!distinct || new Set(value).size === 4);

function validLights(value: Record<string, unknown>): value is Record<string, unknown> & LightsOutGame {
  if (!Array.isArray(value.board) || value.board.length !== 9 || value.board.some((cell) => typeof cell !== 'boolean')
    || value.maxSteps !== 8 || !integer(value.stepsUsed, 0, 8)) return false;
  const board = value.board as boolean[];
  if (solveLightsOut(board) === null) return false;
  const solved = board.every((cell) => !cell);
  return value.status === 'WON' ? solved && value.stepsUsed > 0
    : value.status === 'LOST' ? !solved && value.stepsUsed === 8
      : value.status === 'PLAYING' && !solved && value.stepsUsed < 8;
}

function validMastermind(value: Record<string, unknown>): value is Record<string, unknown> & MastermindGame {
  if (!symbols(value.secret, true) || value.maxAttempts !== 6 || !Array.isArray(value.attempts) || value.attempts.length > 6) return false;
  const seen = new Set<string>();
  let wonAt = -1;
  for (const [index, attempt] of value.attempts.entries()) {
    if (!record(attempt) || !symbols(attempt.guess, true) || !integer(attempt.bulls, 0, 4) || !integer(attempt.cows, 0, 4)) return false;
    const key = attempt.guess.join('');
    if (seen.has(key) || wonAt !== -1) return false;
    seen.add(key);
    const expected = scoreMastermind(value.secret, attempt.guess);
    if (attempt.bulls !== expected.bulls || attempt.cows !== expected.cows) return false;
    if (expected.bulls === 4) wonAt = index;
  }
  return value.status === 'WON' ? wonAt === value.attempts.length - 1 && wonAt >= 0
    : value.status === 'LOST' ? wonAt === -1 && value.attempts.length === 6
      : value.status === 'PLAYING' && wonAt === -1 && value.attempts.length < 6;
}

/** Persisted locks resume their actual state. A malformed checkpoint is never treated as a new challenge. */
export function readNightRuntime(value: unknown): NightTerminalSnapshot | undefined {
  if (!record(value) || typeof value.codeInput !== 'string' || !/^[A-Z0-9]{0,4}$/.test(value.codeInput)
    || typeof value.unlocked !== 'boolean' || typeof value.notice !== 'string' || value.notice.length > 2000
    || typeof value.hintVisible !== 'boolean' || !symbols(value.guess, false)) return undefined;
  if (value.challenge !== null) {
    const challenge = value.challenge;
    if (!value.unlocked || !record(challenge)
      || !(challenge.kind === 'LIGHTS_OUT' ? validLights(challenge) : challenge.kind === 'MASTERMIND' && validMastermind(challenge))) return undefined;
  }
  return JSON.parse(JSON.stringify(value)) as NightTerminalSnapshot;
}
