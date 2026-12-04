import type {Player} from '../types/game';

/** Validators are installed by their own lazy engine module. This registry never imports an engine. */
export interface EngineRuntimeContract {
  validate: (state: unknown, matchId?: string) => boolean;
  validateCurrent?: (state: unknown, matchId?: string) => boolean;
  validateLegacy?: (state: unknown, matchId?: string, players?: readonly Player[]) => boolean;
  /** Additional version guard used by the shared first-generation envelope validator. */
  validateRules?: (state: unknown) => boolean;
  upgrade?: (state: unknown) => unknown;
}

const contracts = new Map<string, EngineRuntimeContract>();
export function registerEngineRuntime(id: string, contract: EngineRuntimeContract): void {
  contracts.set(id, contract);
}
export const getEngineRuntime = (id: string): EngineRuntimeContract | undefined => contracts.get(id);
