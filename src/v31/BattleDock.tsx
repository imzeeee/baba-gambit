import {createContext,useContext,type ReactNode} from 'react';
import {createPortal} from 'react-dom';
export type Pocket='ledger'|'records'|'tactics'|'mind'|'settings';
export interface Dock {targets:Record<Pocket,HTMLElement>|null;open:(kind:Pocket)=>void}
export const DockContext=createContext<Dock|null>(null);
export function MatchRegion({target,children}:{target:Pocket;children:ReactNode}){const dock=useContext(DockContext);return dock?.targets?createPortal(children,dock.targets[target]):<>{children}</>;}
