import type {ReactNode} from 'react';
import type {PluginRuntimeSnapshot} from '../v2/pluginTypes';
import type {LedgerFrame} from '../v3/ledger';
/** Pure runtime contracts avoid pulling React plugins into save validation. */
export interface RuntimeContract {validate:(state:unknown,matchId:string)=>boolean;upgrade?:(state:unknown)=>unknown; replay?:(runtime:PluginRuntimeSnapshot,viewerId:string)=>ReactNode;ledger?:(state:unknown,viewerId:string)=>LedgerFrame}
const contracts=new Map<string,RuntimeContract>();
export function registerRuntimeContract(id:string,contract:RuntimeContract){contracts.set(id,contract);}
export const getRuntimeContract=(id:string)=>contracts.get(id);
