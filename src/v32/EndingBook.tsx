import {useEffect,useRef,useState} from 'react';
import type {EndingKind} from '../v3/presentation/visualData';
import type {EndingFacts} from '../v3/presentation/EndingEpilogue';
import {advanceEnding,readComicStory,type ComicStoryState} from '../v3/presentation/comicState';
import {EPILOGUE_PANELS} from './storyData';
import StoryScene from './StoryScene';
import {playSfx} from '../utils/sfx';

export interface EndingBookProps {kind:EndingKind;story?:ComicStoryState;onStoryChange?:(story:ComicStoryState)=>void;facts?:EndingFacts;skipStory?:boolean}
export default function EndingBook({kind,story,onStoryChange,facts,skipStory=false}:EndingBookProps){
  const [local,setLocal]=useState(()=>readComicStory(story)),live=useRef(local),handler=useRef(onStoryChange);handler.current=onStoryChange;
  useEffect(()=>{const restored=readComicStory(story);live.current=restored;setLocal(restored);},[story]);
  useEffect(()=>{if(skipStory||(local.endings[kind]??0)>=3)return;const overflow=document.body.style.overflow;document.body.style.overflow='hidden';return()=>{document.body.style.overflow=overflow;};},[skipStory,kind,local.endings[kind]]);
  const page=skipStory?3:local.endings[kind]??0,turn=(skip=false)=>{const next=advanceEnding(live.current,kind,skip);live.current=next;setLocal(next);handler.current?.(next);if(!skip)playSfx('card');},action=useRef(turn);action.current=turn;
  useEffect(()=>{if(page>=3)return;const key=(event:KeyboardEvent)=>{if(event.repeat)return;if(event.key==='Escape'){event.preventDefault();action.current(true);return;}if(![' ','ArrowRight','Enter'].includes(event.key))return;const target=event.target instanceof Element?event.target:null;if(target?.closest('input,select,textarea,a')||event.key!=='ArrowRight'&&target?.closest('button'))return;event.preventDefault();action.current();};document.addEventListener('keydown',key);return()=>document.removeEventListener('keydown',key);},[page]);
  if(page>=3)return null;
  const panels=EPILOGUE_PANELS[kind],pieces=Math.max(0,Math.floor(facts?.pieces??0)),survivors=Math.max(0,Math.floor(facts?.survivors??1));
  return <section className="manual-ending-book v32-ending-book" aria-label="结局翻页漫画" data-ending-page={page} data-modern-ending={kind} onClick={event=>{event.stopPropagation();if(!(event.target instanceof Element&&event.target.closest('button')))turn();}}>
    <header className="v32-book-heading"><div><span>陈砚 · NO.07 / 清算回执</span><small>存活编号 {survivors} · 持有匹斯 {pieces}{facts?.alive===false?' · 参赛记录已终止':''}</small></div><button className="v32-skip" onClick={()=>turn(true)}>跳过</button></header>
    <div className="v32-comic-page v32-comic-page-ending">{panels.map((panel,index)=><StoryScene key={panel.id} panel={panel} index={index} visible={index<=page}/>)}</div>
    <footer className="v32-book-footer"><span>点击画面 · 空格 / →</span><button className="v32-next" onClick={()=>turn()}>{page===2?'查看清算记录 →':'继续 →'}</button></footer>
  </section>;
}
