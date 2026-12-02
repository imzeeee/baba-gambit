import type {PluginRuntimeSnapshot} from '../v2/pluginTypes';
import type {Player} from '../types/game';
import {readMinorityControl} from '../minigames/minorityGame/control';
import {upgradeMinorityRuntime} from '../minigames/minorityGame/engine';
import {upgradeAuctionRuntime,type AuctionState} from '../minigames/blindAuction/engine';
import {upgradeDualCipherRuntime,validateDualCipherRuntime} from '../minigames/dualCipher/engine';
import {upgradeFormulaRuntime,validateFormulaRushRuntime,validateLegacyFormulaRuntime} from '../minigames/formulaRush/engine';
import {validateAuctionRuntime,validateMinorityRuntime} from '../v2/pluginRuntime';
import {record} from '../m3/validation';
import {getRuntimeContract} from '../v34/runtimeRegistry';
export {validateLegacyFormulaRuntime} from '../minigames/formulaRush/engine';

/** Preserve envelope, RNG cursor, telemetry and paid resources while upgrading only validated rule data. */
export function upgradeTableRuntime(runtime:PluginRuntimeSnapshot):PluginRuntimeSnapshot {
  if(!record(runtime.state))return runtime;
  const old=runtime.state;
  try {
    let state:unknown=old;
    if(runtime.pluginId==='minorityGame'){
      if(!Array.isArray(old.players)||!validateMinorityRuntime(old,old.players as Player[],runtime.matchId))return runtime;
      state=upgradeMinorityRuntime(old);
      const current=state as {control?:unknown;round:number;players:Player[]};
      if(current.control!==undefined)state={...current,control:readMinorityControl(current.control,current.round,current.players.map(p=>p.id))};
      if(!validateMinorityRuntime(state,current.players,runtime.matchId))return runtime;
    }else if(runtime.pluginId==='blindAuction'){
      if(!Array.isArray(old.players)||!validateAuctionRuntime(old,old.players as Player[],runtime.matchId))return runtime;
      state=upgradeAuctionRuntime(old as unknown as AuctionState);
      if(!validateAuctionRuntime(state,old.players as Player[],runtime.matchId))return runtime;
    }else if(runtime.pluginId==='formulaRush'){
      if(!validateFormulaRushRuntime(old,undefined,runtime.matchId)&&!validateLegacyFormulaRuntime(old,undefined,runtime.matchId))return runtime;
      state=upgradeFormulaRuntime(old);
      if(!validateFormulaRushRuntime(state,undefined,runtime.matchId))return runtime;
    }else if(runtime.pluginId==='dualCipher'){
      if(!validateDualCipherRuntime(old,undefined,runtime.matchId))return runtime;
      state=upgradeDualCipherRuntime(old);
      if(!validateDualCipherRuntime(state,undefined,runtime.matchId))return runtime;
    }else{
      const contract=getRuntimeContract(runtime.pluginId);
      // Plugin validators must accept every legacy version their upgrade supports.
      // Validate raw data before transforming it, then validate the resulting current version.
      if(!contract?.upgrade||!contract.validate(old,runtime.matchId))return runtime;
      state=contract.upgrade(old);
      if(!contract.validate(state,runtime.matchId))return runtime;
    }
    return state===old?runtime:{...runtime,state};
  }catch{return runtime;}
}
