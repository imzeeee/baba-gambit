export const BATTLE_DRAWERS=['quicklook','rules','ledger','records','settings','mind','tactics','recap'] as const;
export type BattleDrawerKind=typeof BATTLE_DRAWERS[number];
export interface DrawerState {active:BattleDrawerKind|null}
export type DrawerAction={type:'OPEN'|'TOGGLE';kind:BattleDrawerKind}|{type:'CLOSE'};
export const emptyDrawerState=():DrawerState=>({active:null});
export function isBattleDrawerKind(value:unknown):value is BattleDrawerKind {return BATTLE_DRAWERS.includes(value as BattleDrawerKind);}
export function drawerReducer(state:DrawerState,action:DrawerAction):DrawerState {
  if(action.type==='CLOSE')return state.active===null?state:emptyDrawerState();
  if(!isBattleDrawerKind(action.kind))return state;
  const active=action.type==='TOGGLE'&&state.active===action.kind?null:action.kind;
  return active===state.active?state:{active};
}
export function readDrawerState(value:unknown):DrawerState {
  const raw=value&&typeof value==='object'?value as {active?:unknown}:{};
  return {active:isBattleDrawerKind(raw.active)?raw.active:null};
}
