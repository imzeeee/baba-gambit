import {useEffect,useRef,useState} from 'react';
import {playSfx} from '../../utils/sfx';
import {advanceEnding,readComicStory,motivationEcho,type ComicStoryState} from './comicState';
import type {EndingKind} from './visualData';

export interface EndingFacts {pieces:number;survivors:number;alive?:boolean}
export interface EndingEpilogueProps {kind:EndingKind;story?:ComicStoryState;onStoryChange?:(story:ComicStoryState)=>void;facts?:EndingFacts;skipStory?:boolean}
/** The CG remains behind these pages; only the player turns them. */
export default function EndingEpilogue({kind,story,onStoryChange,facts,skipStory=false}:EndingEpilogueProps){
  const [local,setLocal]=useState(()=>readComicStory(story)),live=useRef(local),handler=useRef(onStoryChange);handler.current=onStoryChange;
  useEffect(()=>{const restored=readComicStory(story);setLocal(restored);live.current=restored;},[story]);
  const page=skipStory?3:local.endings[kind]??0;
  const turn=(skip=false)=>{const next=advanceEnding(live.current,kind,skip);live.current=next;setLocal(next);handler.current?.(next);if(!skip)playSfx('card');};
  const actions=useRef(turn);actions.current=turn;
  useEffect(()=>{if(page>=3)return;const key=(event:KeyboardEvent)=>{if(event.repeat)return;if(event.key==='Escape'){event.preventDefault();actions.current(true);return;}if(event.key!==' '&&event.key!=='ArrowRight')return;const target=event.target instanceof Element?event.target:null;if(target?.closest('input,select,textarea,a')||event.key===' '&&target?.closest('button'))return;event.preventDefault();actions.current();};document.addEventListener('keydown',key);return()=>document.removeEventListener('keydown',key);},[page]);
  if(page>=3)return null;
  const pieces=Number.isFinite(facts?.pieces)?Math.max(0,Math.floor(facts!.pieces)):0,survivors=Number.isFinite(facts?.survivors)?Math.max(0,Math.floor(facts!.survivors)):1;
  const trueEnding=kind==='TRUE',failed=kind==='MIRROR_DEFEAT';
  return <section className="manual-ending-book" aria-label="结局翻页漫画" data-ending-page={page} onClick={event=>{event.stopPropagation();if(!(event.target instanceof Element&&event.target.closest('button')))turn();}}>
    <header><span>归程记录</span><b>第 {page+1} / 3 格</b><button className="text-button" onClick={()=>turn(true)}>跳过尾声</button></header>
    <div className="manual-ending-panel" key={page}>
      <svg viewBox="0 0 320 130" aria-hidden="true" shapeRendering="crispEdges"><rect width="320" height="130" fill="#e4e4d8"/>{page===0?<><path d="M43 11h226v106H43Z" fill="#161612"/><path d="M59 22h194v86H59Z" fill="#eeeee0"/><path d="M73 39h116m-116 16h166m-166 16h133m-133 16h166" stroke="#44443b" strokeWidth="4"/><text x="220" y="100" fontSize="13" fill="#752c2c">清算</text></>:page===1?<><path d="M0 130l95-71h134l91 71M88 0v75m144-75v75" fill="#22221d"/><rect x="126" y="14" width="68" height="97" fill="#99998c"/><path d="M135 28h50v78h-50Z" fill="#eeeede"/><path d="M156 70h12v18h-12m-8 18h28l9 24h-46Z" fill="#14140f"/></>:<><rect width="320" height="130" fill="#151510"/><path d="M122 6h90v124h-90Z" fill={trueEnding?'#eeeede':'#515147'}/><path d="M0 130l122-32h90l108 32" fill="#7e7e6f"/><path d="M153 69h17v20h-17m-6 20h29l8 21h-45Z" fill="#080805"/>{trueEnding&&<path d="M103 5v49l-17 13m147-62v45l17 12" stroke="#aaa997" strokeWidth="4" fill="none"/>}</>}</svg>
      <div>{page===0?<><h3>{failed?'清算单留下了，门还没有打开。':trueEnding?'最后一张清算单，没有签收人。':'他们把清算单推到我面前。'}</h3><p>{facts?.alive===false?'我的编号留在桌上，名字被划去。':`桌上还剩${survivors}个编号。我带走了${pieces}枚匹斯。`}</p></>
        :page===1?<><h3>我还记得，来时选的那个理由。</h3><p>{motivationEcho(local,'ending')}</p></>
          :<><h3>{trueEnding?'门外的脚步声，终于属于我。':failed?'下一次，我会记住门后的那个人。':'门开了，灯却没有熄。'}</h3><p>{trueEnding?'我没有回头。没人再替我数剩下的秒数。':failed?'债已经清了。那笔没有结完的账，我自己记着。':'我把那张纸折好。外面天亮了吗，我还不知道。'}</p></>}</div>
    </div>
    <footer><small>点击画面 · 空格 / → 翻页</small><button className="button primary" onClick={()=>turn()}>{page===2?'合上这一页':'下一格 →'}</button></footer>
  </section>;
}
