import {useEffect,useRef,type ReactNode} from 'react';
import {createPortal} from 'react-dom';

export default function LaunchModal({kind,title,onClose,children}:{kind:string;title:string;onClose:()=>void;children:ReactNode}){
  const dialog=useRef<HTMLElement>(null),close=useRef(onClose);close.current=onClose;
  useEffect(()=>{const previous=document.activeElement instanceof HTMLElement?document.activeElement:null,overflow=document.body.style.overflow;document.body.style.overflow='hidden';dialog.current?.focus();
    const key=(event:KeyboardEvent)=>{if(event.target instanceof Element&&event.target.closest('.global-debug-layer,.potato-story-overlay,[data-fate-theatre]'))return;
      if(event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();const back=dialog.current?.querySelector<HTMLButtonElement>('[data-b1-back]');if(back)back.click();else close.current();}
      if(event.key==='Tab'){const nodes=Array.from(dialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select:not(:disabled),a[href],[tabindex="0"]')??[]).filter(n=>n.getClientRects().length);if(!nodes.length)return;
        if(event.shiftKey&&(document.activeElement===nodes[0]||document.activeElement===dialog.current)){event.preventDefault();nodes.at(-1)?.focus();}else if(!event.shiftKey&&document.activeElement===nodes.at(-1)){event.preventDefault();nodes[0]?.focus();}}
    };document.addEventListener('keydown',key,true);return()=>{document.removeEventListener('keydown',key,true);document.body.style.overflow=overflow;if(previous?.isConnected)previous.focus();};
  },[]);
  return createPortal(<div className="v33-modal-backdrop" onClick={e=>{if(e.target===e.currentTarget)onClose();}}><section className={`v33-launch-modal v33-modal-${kind}`} data-title-modal={kind} role="dialog" aria-modal="true" aria-label={title} ref={dialog} tabIndex={-1}>
    <header className="v33-modal-heading"><h2>{title}</h2><button data-modal-close className="text-button" onClick={onClose} aria-label={`关闭${title}`}>关闭 ×</button></header><div className="v33-modal-content">{children}</div>
  </section></div>,document.body);
}
