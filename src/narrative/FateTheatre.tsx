import {useEffect, useId, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {getFoodPreset} from '../story/foodRoster';
import {playSfx, type SfxName} from '../utils/sfx';
import type {FateReceipt} from './finale';
import {FatePrint, type Plate} from './FatePrint';
import {mudLine} from './mudLines';

if (typeof document !== 'undefined') void import('./fateTheatre.css');

const names = {A:'荣耀端盘', B:'第三代犹大', C:'泥坑里的小白花', D:'借厨杀鬼'};
const rooms = {'Z-06':'主厨品鉴室', 'Z-02':'特级食材筛选室', 'Z-07':'冷链卸货区'};
type Frame = {plate:Plate; caption:string; line:string; cue:SfxName; blindSlip?:boolean;
  replies?:NonNullable<ReturnType<typeof mudLine>>[]};

/** Replays refer only to the signed receipt. The next season's cast may be completely different. */
export function fateFrames(r:FateReceipt):Frame[] {
  const leader = !r.emptySeat && r.judasId ? getFoodPreset(r.judasId)?.name : undefined;
  const innocent = r.wrongedId && getFoodPreset(r.wrongedId)?.name;
  const others = r.allies.map(id=>getFoodPreset(id)?.name).filter(Boolean).join('、');
  const getaway = others ? `我跟${others}挤在一筐。滚进泥坑时，谁都没肯先撒手。`
    : '我在泥坑里打了个滚。雨水灌进嘴里，带着股铁锈味。';
  switch (r.ending) {
    case 'A': return [
      {plate:'supper', cue:'cutleryClink', caption:'金丝蝴蝶结系了两遍，才把我摆稳在骨瓷盘正中。', line:'「头一名。整颗上。」'},
      {plate:'wipe', cue:'pencil', caption:leader
        ? `冷库门外，${leader}掏出一块布，擦掉海报边上多出来的指印。`
        : '冷库门外没人接班。帮厨经过，随手把翘起的海报角捋平。',
        line:'雨棚下，下一袋菜到了。',blindSlip:r.blindSlip},
    ];
    case 'B': return [
      {plate:'swap', cue:'plasticRustle', caption:'第二天夜里又下雨。袋底裂开，新菜跌了一地。', line:'我撕下胸前的旧条码，贴给抖得最厉害的那颗小土豆。'},
      {plate:'grease', cue:'pencil', caption:'「九号，我能活着出去吗？」', line:'我把勺背贴到「粗」字上。冷猪油一抹，刚好盖严。'},
    ];
    case 'C': return [
      {plate:'scales', cue:'alarm', caption:'红灯一亮，秤盘朝东一歪。', line:innocent
        ? `${innocent}捏着「留晚市」的签，走进磨砂门前还在问：「你们叫的真是我？」`
        : '「都冒芽了，谁还敢用？连筐倒出去！」'},
      {plate:'ditch', cue:'latch', caption:getaway, line:leader
        ? `卷帘门落下。又有人洗牌了。最后那道缝里，${leader}扯了扯嘴角。`
        : '卷帘门落下。领班的椅子空着。隔了一会儿，里头又响起洗牌声。'},
    ];
    case 'D': return [
      {plate:'ticket', cue:'tableStamp', caption:`「${leader ?? '领班'}，${r.topPcs} PCS。头一名，留晚市。」`,
        line:'红签贴上去的那一下，它把手里的牌全撒了。磨砂门从里面拉开。'},
      {plate:'ditch', cue:'alarm', caption:'秤上的报废铃响个不停。头顶的芽擦过卷帘门下沿。', line:getaway},
      {plate:'flower', cue:'breath', caption:others ? '我们笑得满脸都是泥。再抬头，排水沟沿上还蹲着一棵土豆苗。'
        : '我躺在泥里笑出了声。一抬头，水泥缝里还长着一棵土豆苗。',
        line:'风一吹，那朵小白花把雨珠抖到了我的鼻尖。',
        replies:r.allies.map(id=>mudLine(id,'ditch')).filter(v=>v!==undefined)},
    ];
  }
}

export function FateCopy({frame}:{frame:Frame}) {
  return <div className="fate-copy" aria-live="polite">
    {!!frame.replies?.length&&<div className="fate-replies">
      {frame.replies.map(({id,name,text})=><div key={id} data-ditch-line={id}><b>{name}</b>「{text}」</div>)}
    </div>}
    <p>{frame.caption}</p><p>{frame.line}</p>
    {frame.blindSlip&&<aside data-blind-slip="">
      <span>盘底压着半张卷边旧签：</span>
      <strong>08 席入库清单 · 实到 <em>09</em> 号</strong>
      <span>——八个位子的冷库，<span>为什么你叫九号？</span></span>
    </aside>}
  </div>;
}

export default function FateTheatre({receipt:r, onClose}:{receipt:FateReceipt; onClose:()=>void}) {
  const [index,setIndex] = useState(0);
  const title = useId();
  const root = useRef<HTMLElement>(null);
  const frames = fateFrames(r), frame = frames[index];
  const last = index === frames.length - 1;
  const next = ()=>last ? onClose() : setIndex(index+1);
  const prev = ()=>setIndex(Math.max(0,index-1));
  useEffect(()=>{
    const previous=document.activeElement;
    return ()=>{if(previous instanceof HTMLElement && previous.isConnected) previous.focus({preventScroll:true});};
  },[]);
  useEffect(()=>{
    root.current?.focus({preventScroll:true});
    playSfx(frame.cue);
  },[index,frame.cue]);
  const theatre = <section ref={root} role="dialog" aria-modal="true" aria-labelledby={title} tabIndex={-1}
    className="fate-theatre" data-fate-theatre="" data-fate={r.ending} data-frame={index}
    onKeyDown={e=>{
      if (e.altKey||e.ctrlKey||e.metaKey) return;
      e.stopPropagation();
      if (e.key==='Tab') {
        const buttons=Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('button:enabled'));
        const i=buttons.findIndex(b=>b===document.activeElement);
        buttons[(i+(e.shiftKey?(i<0?0:buttons.length)-1:1)+buttons.length)%buttons.length]?.focus();
        e.preventDefault();
      } else if (e.key==='Escape') {
        e.preventDefault(); if(!e.repeat) onClose();
      } else if (e.key==='ArrowLeft') {
        e.preventDefault(); if(!e.repeat) prev();
      } else if(e.key==='ArrowRight'||e.key===' '||e.key==='Enter') {
        if(e.key==='ArrowRight'||e.target===root.current||e.repeat) {
          e.preventDefault(); if(!e.repeat) next();
        }
      }
    }}>
    <article>
      <header>
        <span>尾声 · {r.ending}</span>
        <h1 id={title}>{names[r.ending]}</h1>
        {!last && <button type="button" data-fate-skip="" onClick={onClose}>跳过</button>}
      </header>
      <div className="fate-page" key={frame.plate} onClick={next}>
        <FatePrint receipt={r} plate={frame.plate}/>
        <FateCopy frame={frame}/>
      </div>
      <footer>
        <span className="fate-place">{r.zone}　{rooms[r.zone]}</span>
        <div>
          <button type="button" aria-label="上一幕" disabled={index===0} onClick={prev}>←</button>
          <span>0{index+1} / 0{frames.length}</span>
          <button type="button" data-fate-next={!last?'':undefined} data-fate-close={last?'':undefined} onClick={next}>
            {last?'收起尾声':'下一幕 →'}
          </button>
        </div>
      </footer>
    </article>
  </section>;
  return typeof document === 'undefined' ? theatre : createPortal(theatre,document.body);
}
