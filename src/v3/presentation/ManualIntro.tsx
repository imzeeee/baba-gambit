import {useEffect,useRef,useState} from 'react';
import {playSfx} from '../../utils/sfx';
import ComicArt from './ComicArt';
import {OPENING_COMIC,DEBT_CHOICES} from './comicData';
import {readComicStory,reduceComicStory,motivationEcho,type ComicStoryState,type ComicAction} from './comicState';
import type {CinematicEvent} from './visualState';
import type {CinematicCue} from './CinematicOverlay';
import {IntroIllustration} from './IntroIllustration';
import {playTransferRumble} from './comicAudio';

export interface ManualIntroProps {event:CinematicEvent;story?:ComicStoryState;onStoryChange?:(story:ComicStoryState)=>void;onComplete:(id:string)=>void;reducedMotion?:boolean;onCue?:(cue:CinematicCue)=>void}
export default function ManualIntro({event,story,onStoryChange,onComplete,reducedMotion=false,onCue}:ManualIntroProps){
  const [local,setLocal]=useState(()=>readComicStory(story)),live=useRef(local),dialog=useRef<HTMLElement>(null),finished=useRef(false),press=useRef<ReturnType<typeof setTimeout>>();
  const handlers=useRef({onStoryChange,onComplete,onCue});handlers.current={onStoryChange,onComplete,onCue};
  useEffect(()=>{const restored=readComicStory(story);setLocal(restored);live.current=restored;},[story]);
  useEffect(()=>{if(local.introStep===7&&!finished.current){finished.current=true;handlers.current.onComplete(event.id);}},[local.introStep,event.id]);
  const act=(action:ComicAction)=>{
    const before=live.current,next=reduceComicStory(before,action);if(JSON.stringify(before)===JSON.stringify(next))return;
    live.current=next;setLocal(next);handlers.current.onStoryChange?.(next);
    if(action.type==='SIGN'){handlers.current.onCue?.('impact');playSfx('latch');playTransferRumble();}
    else if(action.type!=='SKIP')handlers.current.onCue?.('paper');
    if(next.introStep===7&&!finished.current){finished.current=true;handlers.current.onComplete(event.id);}
  };
  const action=useRef(act);action.current=act;
  useEffect(()=>{const previous=document.activeElement instanceof HTMLElement?document.activeElement:null;dialog.current?.focus();
    const key=(e:KeyboardEvent)=>{if(e.repeat)return;if(e.key==='Escape'){e.preventDefault();action.current({type:'SKIP'});return;}
      if(e.key==='Tab'){const nodes=Array.from(dialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),[tabindex="0"]')??[]).filter(el=>el.getClientRects().length>0),first=nodes[0],last=nodes.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}return;}
      if(e.key!==' '&&e.key!=='ArrowRight')return;const target=e.target instanceof Element?e.target:null;if(target?.closest('input,select,textarea,a,.manual-debt-choices,.manual-fingerprint')||e.key===' '&&target?.closest('button'))return;e.preventDefault();action.current({type:'NEXT'});
    };document.addEventListener('keydown',key);return()=>{document.removeEventListener('keydown',key);if(press.current)clearTimeout(press.current);if(previous?.isConnected)previous.focus();};
  },[event.id]);
  const stopPress=()=>{if(press.current)clearTimeout(press.current);press.current=undefined;};
  const advance=()=>act({type:'NEXT'}),first=local.introStep<4;
  return <div className={`presentation-cinematic manual-opening ${reducedMotion?'presentation-reduced':''}`} data-cinematic-kind="INTRO" data-cinematic-id={event.id} data-cinematic-phase="manual" data-comic-page={first?1:2} data-comic-step={local.introStep} data-reduced-motion={reducedMotion}>
    <section ref={dialog} tabIndex={-1} className="presentation-cinematic-dialog manual-comic-book" role="dialog" aria-modal="true" aria-label="债务入场漫画" onClick={e=>{if(!(e.target as HTMLElement)?.closest('button,input,label,a'))advance();}}>
      <button className="presentation-skip text-button" onClick={()=>act({type:'SKIP'})}>跳过开场漫画</button>
      <header className="manual-comic-header"><span>债务入场记录 / {event.codename??'06'}</span><b>第 {first?1:2} / 2 页</b></header>
      {first?<div className="manual-comic-grid" aria-label="绝境四格漫画">{OPENING_COMIC.map((panel,index)=><article className={`manual-ink-panel ${index<=local.introStep?'revealed':'unread'}`} key={panel.art} data-comic-panel={index} aria-hidden={index>local.introStep}>{index<=local.introStep?<><ComicArt id={panel.art} label={panel.title}/><div><small>{panel.title}</small><p>{panel.line}</p></div></>:<span aria-hidden="true">未翻开的纸页</span>}</article>)}</div>
        :local.introStep===4?<div className="manual-contract"><ComicArt id="comic_contract" label="摊开的债务豁免清算协议"/><h2>这张纸，能换回什么？</h2><p>只留一个理由。等出去时，我还得记得自己为什么来。</p><div className="manual-debt-choices" role="group" aria-label="选择参赛执念">{DEBT_CHOICES.map(choice=><button key={choice.id} aria-pressed={local.motivation===choice.id} onClick={()=>act({type:'CHOOSE',motivation:choice.id})}><b>{choice.label}</b><small>{choice.detail}</small></button>)}</div><button className={`manual-fingerprint ${local.motivation?'ready':''}`} disabled={!local.motivation} onPointerDown={()=>{stopPress();press.current=setTimeout(()=>{press.current=undefined;action.current({type:'SIGN'});},650);}} onPointerUp={stopPress} onPointerCancel={stopPress} onPointerLeave={stopPress} onClick={()=>act({type:'SIGN'})}><svg viewBox="0 0 60 60" aria-hidden="true"><path d="M10 38C-1 1 60-7 53 36M17 43C6 13 50 1 47 35M24 48C11 22 42 12 41 35M30 53C18 32 35 22 35 34M35 54C26 39 27 32 29 31" fill="none" stroke="currentColor" strokeWidth="3"/></svg><strong>按下指纹签字</strong><small>{local.motivation?'点击或长按落印':'先选定一个参赛理由'}</small></button></div>
          :local.introStep===5?<article className="manual-transfer manual-ink-panel revealed"><IntroIllustration id="transport"/><div><small>门锁落下</small><h2>我按过的指纹，还留在那张纸上。</h2><p>{motivationEcho(local,'entry')}</p></div></article>
            :<article className="manual-ink-panel revealed"><IntroIllustration id="hall"/><div><small>规则大厅</small><h2>冷白灯亮起。我的名字，被换成了编号。</h2><p>没有人问我欠债的原因。桌上只留着一枚空托盘。</p></div></article>}
      <nav className="presentation-comic-actions manual-comic-actions" aria-label="漫画分镜控制"><button className="text-button" disabled={local.introStep>=4} onClick={()=>act({type:'FAST_FORWARD'})}>快进至末格</button><small>点击画面 · 空格 / → 翻页</small><button className="button primary" disabled={local.introStep===4} onClick={advance}>{local.introStep===6?'进入规则大厅':local.introStep===3?'翻开协议 →':'下一格 →'}</button></nav>
    </section>
  </div>;
}
