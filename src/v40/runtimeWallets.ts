import type {Player} from '../types/game';
import type {PluginRuntimeSnapshot} from '../v2/pluginTypes';
import {getGameExtension} from './extensions';

/** Host ledgers own permanent pieces. A synchronous payment can precede React's next render. */
export function reconcileRuntimeWallets(runtime:PluginRuntimeSnapshot,authoritative:readonly Player[]):PluginRuntimeSnapshot {
  if(!getGameExtension(runtime.pluginId)?.publicSeatResources||!runtime.state||typeof runtime.state!=='object')return runtime;
  const state=runtime.state as {players?:Player[]};if(!Array.isArray(state.players))return runtime;
  let changed=false;
  const players=state.players.map(player=>{
    const current=authoritative.find(p=>p.id===player.id);if(!current||JSON.stringify(current.pieces)===JSON.stringify(player.pieces))return player;
    changed=true;return {...player,pieces:current.pieces.map(piece=>({...piece}))};
  });
  return changed?{...runtime,state:{...state,players}}:runtime;
}
