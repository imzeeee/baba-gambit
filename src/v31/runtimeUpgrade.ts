import type {PluginRuntimeSnapshot} from '../v2/pluginTypes';
import {readMinorityControl} from '../minigames/minorityGame/control';

/** Optional preparation data is repaired independently of the original ballot. */
export function upgradeTableRuntime(runtime:PluginRuntimeSnapshot):PluginRuntimeSnapshot {
  if(runtime.pluginId!=='minorityGame'||!runtime.state||typeof runtime.state!=='object')return runtime;
  const state=runtime.state as {control?:unknown;round:number;players:{id:string}[]};
  if(state.control===undefined||!Number.isSafeInteger(state.round)||!Array.isArray(state.players)||!state.players.every(p=>p&&typeof p.id==='string'))return runtime;
  return {...runtime,state:{...state,control:readMinorityControl(state.control,state.round,state.players.map(p=>p.id))}};
}
