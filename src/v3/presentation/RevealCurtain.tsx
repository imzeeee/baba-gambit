import {useEffect,useRef,useSyncExternalStore,type CSSProperties} from 'react';
import {getRevealSnapshot,subscribeReveal,skipReveal} from './reveal';

export default function RevealCurtain(){
  const reveal=useSyncExternalStore(subscribeReveal,getRevealSnapshot,()=>null),button=useRef<HTMLButtonElement>(null);
  useEffect(()=>{if(!reveal)return;const previous=document.activeElement instanceof HTMLElement?document.activeElement:null;button.current?.focus();const key=(event:KeyboardEvent)=>{if(event.key==='Tab'){event.preventDefault();button.current?.focus();}else if(event.key==='Escape'){event.preventDefault();skipReveal();}};document.addEventListener('keydown',key);return()=>{document.removeEventListener('keydown',key);if(previous?.isConnected)previous.focus();};},[reveal?.key]);
  if(!reveal)return null;
  return <div className="reveal-curtain" role="dialog" aria-modal="true" aria-labelledby="dramatic-reveal-title" data-reveal-key={reveal.key}>
    <span className="section-label">SIGNAL / OUTPUT SUSPENDED</span><div className="reveal-breath" aria-hidden="true">◇</div>
    <h2 id="dramatic-reveal-title">{reveal.label}</h2><p>声场暂歇。裁决仍按已封存规则执行。</p>
    <div className="reveal-silence-meter" style={{'--reveal-duration':`${reveal.durationMs}ms`} as CSSProperties} aria-hidden="true"><i/></div>
    <button ref={button} className="button" onClick={skipReveal}>跳过停顿，立即揭晓</button>
  </div>;
}
