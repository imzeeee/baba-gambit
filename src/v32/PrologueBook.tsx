import {useEffect,useRef,useState} from 'react';
import {PROLOGUE_QUOTE,PROLOGUE_PANELS} from './storyData';
import {readPrologueProgress,advancePrologue,prologuePage,panelsOnPage,type PrologueProgress} from './storyState';
import StoryScene from './StoryScene';
import {playSfx} from '../utils/sfx';
import {playTransferRumble} from '../v3/presentation/comicAudio';

export interface PrologueBookProps {eventId:string;progress:PrologueProgress;onProgressChange?:(value:PrologueProgress)=>void;onComplete:(id:string)=>void;reducedMotion?:boolean}
export default function PrologueBook({eventId,progress,onProgressChange,onComplete,reducedMotion=false}:PrologueBookProps){
  const [local,setLocal]=useState(()=>readPrologueProgress(progress)),live=useRef(local),container=useRef<HTMLElement>(null),finished=useRef(false),handlers=useRef({onProgressChange,onComplete});handlers.current={onProgressChange,onComplete};
  useEffect(()=>{const state=readPrologueProgress(progress);live.current=state;setLocal(state);},[progress]);
  useEffect(()=>{if(local.stage==='complete'&&!finished.current){finished.current=true;handlers.current.onComplete(eventId);}},[local.stage,eventId]);
  const advance=(skip=false)=>{const before=live.current,next=advancePrologue(before,skip?'SKIP':'NEXT');if(next===before||before.stage==='complete')return;live.current=next;setLocal(next);handlers.current.onProgressChange?.(next);if(!skip){playSfx(next.stage==='comic'&&next.panel===6?'latch':'card');if(next.panel===6)playTransferRumble();}if(next.stage==='complete'&&!finished.current){finished.current=true;handlers.current.onComplete(eventId);}};
  const action=useRef(advance);action.current=advance;
  useEffect(()=>{if(local.stage==='complete')return;const previous=document.activeElement instanceof HTMLElement?document.activeElement:null,overflow=document.body.style.overflow;document.body.style.overflow='hidden';container.current?.focus();const key=(event:KeyboardEvent)=>{if(event.repeat)return;const target=event.target instanceof Element?event.target:null;
    if(event.key==='Tab'){const items=Array.from(container.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')??[]).filter(el=>el.getClientRects().length),first=items[0],last=items.at(-1);if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}return;}
    if(event.key==='Escape'){event.preventDefault();action.current(true);return;}
    if(![' ','ArrowRight','Enter'].includes(event.key)||target?.closest('input,select,textarea,a')||event.key===' '&&target?.closest('button')||event.key==='Enter'&&target?.closest('button'))return;
    event.preventDefault();action.current();};document.addEventListener('keydown',key);return()=>{document.removeEventListener('keydown',key);document.body.style.overflow=overflow;if(previous?.isConnected)previous.focus();};},[eventId,local.stage==='complete']);
  if(local.stage==='complete')return null;
  const quote=local.stage==='quote',page=prologuePage(local.panel);
  return <div className={`presentation-cinematic v32-prologue ${quote?'v32-quote-screen':''} ${reducedMotion?'presentation-reduced':''}`} data-cinematic-kind="INTRO" data-cinematic-id={eventId} data-prologue-stage={local.stage} data-prologue-panel={local.panel} data-comic-page={quote?0:page} data-reduced-motion={reducedMotion}>
    <section className="v32-prologue-book" ref={container} tabIndex={-1} role="dialog" aria-modal="true" aria-label={quote?'清算引言':'陈砚入局漫画'} onClick={event=>{if(!(event.target instanceof Element&&event.target.closest('button,input,select,a')))advance();}}>
      <button className="v32-skip" onClick={()=>advance(true)}>跳过</button>
      {quote?<div className="v32-black-quote"><blockquote>{PROLOGUE_QUOTE}</blockquote><span>点击继续 · 空格 / 回车</span></div>:<><header className="v32-book-heading"><span>陈砚 · NO.07</span><b>{page} / 3</b></header><div className={`v32-comic-page v32-comic-page-${page}`} aria-label={`入局漫画第${page}页`}>{panelsOnPage(page).map(index=><StoryScene key={index} panel={PROLOGUE_PANELS[index]!} index={index} visible={index<=local.panel}/>)}</div><footer className="v32-book-footer"><span>点击画面 · 空格 / →</span><button className="v32-next" onClick={()=>advance()}>{local.panel===7?'进入规则大厅 →':'继续 →'}</button></footer></>}
    </section>
  </div>;
}
