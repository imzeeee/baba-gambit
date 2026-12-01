import {useEffect,useRef} from 'react';
import type {MainlineRecord} from './mainline';
import {MAINLINE_ART_PATHS} from './mainlineData';
import PanelArt,{ChenPortrait} from '../v32/PanelArt';
import {useState} from 'react';
import {playSfx} from '../utils/sfx';

export interface MainlineSceneProps {record:MainlineRecord;onNext:()=>void;onSkip:()=>void;reducedMotion?:boolean}
/** A single authored panel. Advancing presentation never chooses a game action. */
export default function MainlineScene({record,onNext,onSkip,reducedMotion=false}:MainlineSceneProps){
  const dialog=useRef<HTMLElement>(null),actions=useRef({onNext,onSkip});actions.current={onNext,onSkip};
  const source=MAINLINE_ART_PATHS[record.artId],[failed,setFailed]=useState(false);
  useEffect(()=>setFailed(false),[source]);
  const next=()=>{playSfx('card');actions.current.onNext();},skip=()=>{playSfx('click');actions.current.onSkip();};
  const handlers=useRef({next,skip});handlers.current={next,skip};
  useEffect(()=>{
    const previous=document.activeElement instanceof HTMLElement?document.activeElement:null,overflow=document.body.style.overflow;
    document.body.style.overflow='hidden';dialog.current?.focus();
    const key=(event:KeyboardEvent)=>{
      if(event.defaultPrevented||event.repeat)return;
      const target=event.target instanceof Element?event.target:null;
      if(target?.closest('.global-debug-layer')||document.querySelector('.global-debug-panel'))return;
      if(event.key==='Tab'){
        const nodes=Array.from(dialog.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')??[]),first=nodes[0],last=nodes.at(-1);
        if(event.shiftKey&&(document.activeElement===first||document.activeElement===dialog.current)){event.preventDefault();last?.focus();}
        else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}
        return;
      }
      if(event.key==='Escape'){event.preventDefault();handlers.current.skip();return;}
      if(![' ','ArrowRight','Enter'].includes(event.key)||target?.closest('input,select,textarea,a')||event.key!=='ArrowRight'&&target?.closest('button'))return;
      event.preventDefault();handlers.current.next();
    };
    document.addEventListener('keydown',key);
    return()=>{document.removeEventListener('keydown',key);document.body.style.overflow=overflow;if(previous?.isConnected)previous.focus();};
  },[record.id]);
  const index=Math.max(0,Math.min(record.lines.length-1,record.line)),line=record.lines[index];
  if(!line)return null;
  const last=index===record.lines.length-1,narration=line.speaker==='旁白';
  return <div className="v33-mainline-overlay" data-mainline-id={record.nodeId} data-mainline-day={record.day} data-reduced-motion={reducedMotion}>
    <section className="v33-mainline-dialog" ref={dialog} tabIndex={-1} role="dialog" aria-modal="true" aria-label={`第${record.day}天 · ${record.title}`} onClick={event=>{event.stopPropagation();if(!(event.target instanceof Element&&event.target.closest('button,a,input,select')))next();}}>
      <header className="v33-mainline-heading"><div><small>第 {record.day} 天 · 查案实录</small><h2>{record.title}</h2></div><button className="v33-mainline-skip" data-mainline-skip onClick={skip}>跳过</button></header>
      <article className="v33-mainline-panel" aria-label={record.title}>
        <div className="v33-mainline-image">{source&&!failed?<img className="v32-scene-art" src={source} alt="" onError={()=>setFailed(true)}/>:<PanelArt id={record.artId}/>}</div>
        <p className="v33-mainline-location">{record.location}</p>
        {['auditor','coin','invitation'].includes(record.artId)&&<ChenPortrait/>}
        <span className="v33-mainline-stamp" aria-hidden="true">NO.07</span>
      </article>
      <div className={`v33-mainline-caption ${narration?'v33-mainline-narration':'v33-mainline-dialogue'}`} aria-live="polite" aria-atomic="true" data-mainline-line={index}>
        <b>{narration?'记录':line.speaker}</b><p>{line.text}</p>
      </div>
      <footer className="v33-mainline-footer"><span aria-label={`第${index+1}句，共${record.lines.length}句`}>{Array.from({length:record.lines.length},(_,dot)=><i key={dot} data-current={dot===index} data-read={dot<index}/>)}<small>{index+1} / {record.lines.length}</small></span><button className="v33-mainline-next" data-mainline-next onClick={next}>{last?'继续清算':'继续 →'}</button></footer>
    </section>
  </div>;
}
