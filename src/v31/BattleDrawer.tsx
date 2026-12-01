import {useEffect,useId,useRef,type ReactNode} from 'react';
import type {BattleDrawerKind} from './drawerState';

export interface BattleDrawerProps {open:boolean;title:string;onClose:()=>void;children:ReactNode;kind?:BattleDrawerKind;className?:string}
/** One overlay, with its own scroll area. No game or timer is mounted inside a duplicate view. */
export default function BattleDrawer({open,title,onClose,children,kind,className=''}:BattleDrawerProps){
  const titleId=useId(),dialog=useRef<HTMLElement>(null),close=useRef(onClose);close.current=onClose;
  useEffect(()=>{if(!open)return;
    const previous=document.activeElement instanceof HTMLElement?document.activeElement:null,overflow=document.body.style.overflow;
    document.body.style.overflow='hidden';dialog.current?.querySelector<HTMLElement>('button,input,select,a[href],[tabindex="0"]')?.focus();
    const key=(event:KeyboardEvent)=>{if(event.target instanceof Element&&event.target.closest('.global-debug-layer,.v33-mainline-overlay'))return;if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close.current();}
      if(event.key!=='Tab')return;const nodes=Array.from(dialog.current?.querySelectorAll<HTMLElement>('button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href],[tabindex="0"]')??[]).filter(node=>node.getClientRects().length>0&&getComputedStyle(node).visibility!=='hidden');
      if(!nodes?.length){event.preventDefault();dialog.current?.focus();return;}const first=nodes[0]!,last=nodes[nodes.length-1]!;
      if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
    };
    document.addEventListener('keydown',key,true);return()=>{document.body.style.overflow=overflow;document.removeEventListener('keydown',key,true);if(previous?.isConnected)previous.focus();};
  },[open]);
  if(!open)return null;
  return <div className={`battle-drawer-backdrop ${className}`} data-drawer-kind={kind} onPointerDown={event=>{if(event.target===event.currentTarget)close.current();}}>
    <section ref={dialog} className={`battle-drawer battle-drawer-${kind??'general'}`} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
      <header className="battle-drawer-heading"><h2 id={titleId}>{title}</h2><button className="text-button" aria-label={`关闭${title}`} onClick={()=>close.current()}>关闭 ×</button></header>
      <div className="battle-drawer-content">{children}</div>
    </section>
  </div>;
}
