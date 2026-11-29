import type { EmotionState, PersonalityVector, PlayerMemory } from './game';

export type { PersonalityVector, PlayerMemory } from './game';

export interface UtilityCandidate<T> {
  action: T;
  utility: number;
}

export interface WeightedCandidate<T> extends UtilityCandidate<T> {
  probability: number;
}

export interface TiltContext {
  day: number;
  pieceCount: number;
  /** Omit for games such as Black & White that do not use temporary chips. */
  initialTempChips?: number;
  currentTempChips?: number;
  betrayedThisRound?: boolean;
  betrayedPreviousRound?: boolean;
}

export interface EffectivePersonality {
  personality: PersonalityVector;
  isTilted: boolean;
  emotion: EmotionState;
}

export interface DecisionActor {
  personality: PersonalityVector;
  memory: PlayerMemory;
}
