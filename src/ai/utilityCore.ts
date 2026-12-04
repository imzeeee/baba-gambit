import {createSeededRng as deterministicFallback} from '../utils/rng';
import type {
  EffectivePersonality,
  TiltContext,
  UtilityCandidate,
  WeightedCandidate,
} from '../types/ai';
import type { PersonalityVector, PlayerMemory } from '../types/game';
import type { RandomSource } from '../utils/rng';

export function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

export function decisionTemperature(logic: number): number {
  return 36 - 26 * clamp(logic, 0.05, 1);
}

/** Stable softmax. Clamp before exponentiation as prescribed by the PRD. */
export function softmax<T>(
  candidates: readonly UtilityCandidate<T>[],
  logic: number,
): WeightedCandidate<T>[] {
  if (candidates.length === 0) throw new Error('AI 候选动作不能为空。');
  if (!Number.isFinite(logic) || candidates.some(({ utility }) => !Number.isFinite(utility))) {
    throw new Error('AI 理性度与效用必须为有限数字。');
  }
  const temperature = decisionTemperature(logic);
  const utilities = candidates.map(({ utility }) => clamp(utility, 5, 100));
  const maximum = Math.max(...utilities);
  const weights = utilities.map((utility) => Math.exp((utility - maximum) / temperature));
  const sum = weights.reduce((total, weight) => total + weight, 0);
  return candidates.map(({ action }, index) => ({
    action,
    utility: utilities[index]!,
    probability: weights[index]! / sum,
  }));
}

export function sampleSoftmax<T>(
  candidates: readonly UtilityCandidate<T>[],
  logic: number,
  rng: RandomSource = deterministicFallback('src/ai/utilityCore.ts'),
): T {
  const weighted = softmax(candidates, logic);
  const draw = rng();
  if (!Number.isFinite(draw) || draw < 0 || draw >= 1) throw new Error('AI 随机数必须位于 [0, 1)。');
  let cumulative = 0;
  for (const candidate of weighted) {
    cumulative += candidate.probability;
    if (draw < cumulative) return candidate.action;
  }
  return weighted[weighted.length - 1]!.action;
}

/** This is a temporary decision adjustment: the actor's base personality is never mutated. */
export function evaluateTilt(
  base: PersonalityVector,
  context: TiltContext,
): EffectivePersonality {
  const noPieces = context.day >= 2 && context.pieceCount === 0;
  const lowChips = context.initialTempChips !== undefined
    && context.initialTempChips > 0
    && context.currentTempChips !== undefined
    && context.currentTempChips < context.initialTempChips * 0.3;
  const betrayed = Boolean(context.betrayedThisRound || context.betrayedPreviousRound);
  const isTilted = noPieces || lowChips || betrayed;
  return {
    personality: {
      ...base,
      logic: isTilted ? Math.max(0.1, base.logic - 0.25) : base.logic,
      risk: isTilted ? Math.min(1, base.risk + 0.3) : base.risk,
    },
    isTilted,
    emotion: betrayed ? 'tilt' : isTilted ? 'sweat' : 'calm',
  };
}

export function bluffCatchBonus(memory: PlayerMemory): number {
  return memory.observedPlayerBluffs >= 2 ? 25 : 0;
}
