import type {PluginRuntimeSnapshot} from '../v2/pluginTypes';
import type {Player} from '../types/game';
import type {FormulaRushState} from '../minigames/formulaRush/engine';
import {record} from '../m3/validation';
import {getRuntimeContract} from '../v34/runtimeRegistry';
import {getEngineRuntime} from '../v2/engineRuntimeRegistry';

/** Compatibility export. The engine is loaded before production save hydration. */
export function validateLegacyFormulaRuntime(value:unknown,players?:readonly Player[],matchId?:string):value is FormulaRushState {
  return getEngineRuntime('formulaRush')?.validateLegacy?.(value,matchId,players) ?? false;
}

/** Preserve envelope, RNG cursor, telemetry and paid resources while upgrading only validated rule data. */
export function upgradeTableRuntime(runtime:PluginRuntimeSnapshot):PluginRuntimeSnapshot {
  if(!record(runtime.state))return runtime;
  const old=runtime.state;
  try {
    const engine=getEngineRuntime(runtime.pluginId);
    const plugin=getRuntimeContract(runtime.pluginId);
    const validate=engine?.validate ?? ((state:unknown)=>plugin?.validate(state,runtime.matchId)??false);
    const upgrade=engine?.upgrade ?? plugin?.upgrade;
    // Reject damaged raw data before any migration can rebuild a private schedule.
    if(!upgrade||!validate(old,runtime.matchId))return runtime;
    const state=upgrade(old);
    if(!(engine?.validateCurrent ?? validate)(state,runtime.matchId))return runtime;
    return state===old?runtime:{...runtime,state};
  }catch{return runtime;}
}
