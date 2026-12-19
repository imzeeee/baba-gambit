import QualityIdentity from '../story/QualityIdentity';
import type {PotatoNodeId,PotatoStage} from '../story/potatoStory';
import {lazy,Suspense,useEffect,useRef,useState} from 'react';
import BrainInspector from '../ai/kernel/Inspector';
import {createPortal} from 'react-dom';
import type {GlobalDebugAction} from './debugActions';
const ColdroomSandbox=lazy(()=>import('../coldroom/ColdroomSandbox'));
const ChallengeSandbox=lazy(()=>import('../season/ChallengeSandbox'));
const ArtGallery=lazy(()=>import('../art/ArtGallery'));

interface Props {
  unlocked:boolean;open:boolean;debugSession:boolean;notice:string|null;reducedMotion?:boolean;
  pureUnlocked:boolean;loopholeCount:number;
  onOpen:()=>void;onClose:()=>void;onHide:()=>void;onMenu:()=>void;
  onAction:(action:GlobalDebugAction)=>void;
  qualityValue?:unknown;
  onPotatoStory?:(node:PotatoNodeId)=>void;onPotatoStage?:(stage:PotatoStage)=>void;
  onStoryDay?:(day:1|2|3|4|5)=>void;
  onBanterPreview?:()=>void;
  onStickerPreview?:()=>void;onChefPreview?:(ids:import('../season/chefModifiers').ChefModifierId[])=>void;
}

/** The body portal escapes every table, cinematic and dossier stacking context. */
export default function GlobalDebugOverlay(props:Props){
  const [brainTab,setBrainTab]=useState(false),[artOpen,setArtOpen]=useState(false);
  useEffect(()=>{if(!props.open)setArtOpen(false);},[props.open]);
  const panel=useRef<HTMLElement>(null),launcher=useRef<HTMLButtonElement>(null);
  useEffect(()=>{
    const button=launcher.current;if(!props.unlocked||props.open||!button)return;
    let frame=0;
    const place=()=>{frame=0;const width=button.offsetWidth,height=button.offsetHeight;
      const controls=Array.from(document.querySelectorAll<HTMLElement>('button,input,select,summary,[data-sticker-toast]')).filter(node=>{
        if(node.hasAttribute('data-sticker-toast'))return getComputedStyle(node).visibility!=='hidden';
        if(node.closest('.global-debug-layer,[inert],[hidden]')||!node.getClientRects().length||getComputedStyle(node).visibility==='hidden'||node.closest('details:not([open])')&&node.tagName!=='SUMMARY')return false;
        const r=node.getBoundingClientRect();if(r.bottom<=0||r.top>=innerHeight||r.right<=0||r.left>=innerWidth)return false;
        const hit=document.elementsFromPoint(Math.max(1,Math.min(innerWidth-1,r.x+r.width/2)),Math.max(1,Math.min(innerHeight-1,r.y+r.height/2))).find(el=>!el.closest('.global-debug-layer'));
        return !!hit&&node.contains(hit);
      }).map(node=>node.getBoundingClientRect());
      const xs=[12,Math.max(12,(innerWidth-width)/2),Math.max(12,innerWidth-width-12)],ys=[Math.max(12,innerHeight-height-12),12,Math.max(12,innerHeight-height-76),...Array.from({length:Math.max(1,Math.floor((innerHeight-height-24)/24))},(_,index)=>12+index*24)];
      const candidates=ys.flatMap(y=>xs.map(x=>({x,y,score:controls.reduce((sum,r)=>sum+Math.max(0,Math.min(x+width+3,r.right)-Math.max(x-3,r.left))*Math.max(0,Math.min(y+height+3,r.bottom)-Math.max(y-3,r.top)),0)})));
      const best=candidates.reduce((a,b)=>b.score<a.score?b:a);Object.assign(button.style,{left:`${best.x}px`,top:`${best.y}px`,right:'auto',bottom:'auto'});
    };
    const schedule=()=>{if(!frame)frame=requestAnimationFrame(place);};schedule();
    const observer=new MutationObserver(schedule);observer.observe(document.body,{childList:true,subtree:true});window.addEventListener('resize',schedule);window.addEventListener('scroll',schedule,true);
    return()=>{observer.disconnect();cancelAnimationFrame(frame);window.removeEventListener('resize',schedule);window.removeEventListener('scroll',schedule,true);button.removeAttribute('style');};
  },[props.unlocked,props.open]);
  useEffect(()=>{if(!props.open)return;const previous=document.activeElement instanceof HTMLElement?document.activeElement:null;
    const roots=Array.from(document.querySelectorAll<HTMLElement>('.app-shell,.v33-modal-backdrop')),
      inertBefore=roots.map(root=>root.inert);roots.forEach(root=>{root.inert=true;});
    const focus=()=>panel.current?.querySelector<HTMLButtonElement>('button')?.focus();focus();
    const constrain=(event:FocusEvent)=>{if(event.target instanceof Element&&!event.target.closest('.global-debug-layer,.coldroom-secret-backdrop,.rpg-dialogue-backdrop'))focus();};
    document.addEventListener('focusin',constrain,true);
    return()=>{document.removeEventListener('focusin',constrain,true);roots.forEach((root,index)=>{root.inert=inertBefore[index];});if(previous?.isConnected)previous.focus();else launcher.current?.focus();};
  },[props.open]);
  if(!props.unlocked||typeof document==='undefined')return null;
  return createPortal(<div className="global-debug-layer" data-global-debug="unlocked" data-reduced-motion={props.reducedMotion}>
    <button ref={launcher} className={`global-debug-launcher ${props.open?'is-open':''}`} aria-label="DEBUG 控制台" aria-expanded={props.open} aria-controls="global-debug-panel" onClick={()=>props.open?props.onClose():props.onOpen()}>[DEBUG 控制台]</button>
    {props.open&&<div className="global-debug-backdrop" onClick={event=>{if(event.target===event.currentTarget)props.onClose();}}>
      <aside id="global-debug-panel" className="global-debug-panel" ref={panel} role="dialog" aria-modal="true" aria-label="全局调试控制台" onClick={event=>event.stopPropagation()} onKeyDownCapture={event=>{
        event.stopPropagation();
        if(event.key==='Escape'){event.preventDefault();props.onClose();return;}
        if(event.key==='Tab'){
          const items=Array.from(panel.current?.querySelectorAll<HTMLElement>('button:not(:disabled),select:not(:disabled),input:not(:disabled),[tabindex="0"]')??[]).filter(node=>node.getClientRects().length),first=items[0],last=items.at(-1);
          if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}
          else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}
        }
      }}>
        <header><div><small>BLACKBOX / <button className="version-trigger" data-version-trigger aria-label="版本 v4.9.0">v4.9.0</button></small><h2>全局调试控制台</h2></div><button className="global-debug-close" aria-label="收起调试控制台" onClick={props.onClose}>收起 ×</button></header>
        <p className="global-debug-description">Alt + Shift + D 随时开关。审阅状态与原赛季分开，自动存档及三个手动槽保持原样。</p>
        <p className="global-debug-session" role="status">{props.debugSession?'当前：独立审阅状态 · 存档写入已隔离':'当前：原有进度 · 选择操作后进入审阅状态'}</p>
        <div aria-label="玩家入库履历"><QualityIdentity value={props.qualityValue}/></div><nav className="global-debug-tabs" role="tablist"><button role="tab" aria-selected={!brainTab} onClick={()=>setBrainTab(false)}>跳关与审阅</button><button role="tab" data-testid="ai-debug-tab" aria-selected={brainTab} onClick={()=>setBrainTab(true)}>AI 画像与决策</button></nav>
        {brainTab?<BrainInspector/>:<div>
        <section aria-label="结局审阅区"><h3>结局审阅</h3><div className="global-debug-grid">
          <button data-debug-action="NORMAL_ENDING" onClick={()=>props.onAction('NORMAL_ENDING')}>直达常规结局</button>
          <button data-debug-action="TRUE_ENDING" onClick={()=>props.onAction('TRUE_ENDING')}>直达真结局</button>
          <button data-debug-action="OVERRIDE" onClick={()=>props.onAction('OVERRIDE')}>直达终局覆写战 (镜像 Boss)</button>
        </div><p>两套结局均从漫画第一页开始；覆写战补齐前置并发放审阅匹斯。</p></section>
        <section aria-label="赛季与暗线跳关区"><h3>赛季与暗线跳关</h3><div className="global-debug-grid">
          <button data-debug-action="SKIP_MAIN" onClick={()=>props.onAction('SKIP_MAIN')}>跳过当前主赛</button>
          <button data-debug-action="DEATH_CHOICE" onClick={()=>props.onAction('DEATH_CHOICE')}>直达淘汰赛 · 随机抽选3项备选</button>
          <button data-debug-action="TEST_NIGHT" onClick={()=>props.onAction('TEST_NIGHT')}>进入测试夜 (夜间 CRT 终端)</button>
          <button data-debug-action="GRANT_PIECES" onClick={()=>props.onAction('GRANT_PIECES')}>一键 +5 匹斯并集齐 4 种暗纹残片</button>
        </div></section>
        {props.onStoryDay&&<section aria-label="主线剧本审阅"><h3>主线剧本审阅</h3><p>逐日审阅查案记录，关闭后恢复原进度。</p><div className="global-debug-grid">{([1,2,3,4,5] as const).map(day=><button key={day} data-debug-story-day={day} onClick={()=>props.onStoryDay?.(day)}>预览 Day {day} 主线节点</button>)}</div></section>}
        <section aria-label="剧情与画面预览"><h3>剧情与画面预览</h3><p>独立图文审阅；关闭后原赛季及存档不变。</p><div className="global-debug-grid">{([['prologue','序幕两幕'],['first_blood','首杀震撼'],['mid_pressure','中期高压'],['final_eve','终局前夜'],['victory','独赢四幕'],['eliminated','风味处理结局'],['hidden_uprising','冷库大起义'],['hidden_forgotten_root','墙角生根'],['hidden_speedrun_fries','极速薯条优等生']] as const).map(([node,title])=><button key={node} data-debug-potato={node} onClick={()=>props.onPotatoStory?.(node)}>预览 {title}</button>)}{([0,1,2] as const).map(stage=><button key={stage} data-debug-potato-stage={stage} onClick={()=>props.onPotatoStage?.(stage)}>土豆阶段 {stage} / 顶灯</button>)}<button type="button" data-debug-banter onClick={props.onBanterPreview}>预览 冤家互怼气泡</button><button type="button" data-debug-art aria-expanded={artOpen} onClick={()=>setArtOpen(value=>!value)}>表情与绘本鉴赏</button></div>{artOpen&&<Suspense fallback={<p role="status">正在摊开绘本校样…</p>}><ArtGallery onClose={()=>setArtOpen(false)}/></Suspense>}</section>
        <Suspense fallback={<p>正在摊开试印页…</p>}><ColdroomSandbox/><ChallengeSandbox onStickerPreview={props.onStickerPreview} onChefPreview={props.onChefPreview}/></Suspense><section aria-label="永久解锁开关"><h3>永久解锁开关</h3><p>以下三个开关会更新对应收集进度，保留所有手动存档槽。</p><div className="global-debug-grid">
          <button data-debug-action="TOGGLE_PURE" onClick={()=>props.onAction('TOGGLE_PURE')}>切换：纯玩模式解锁 · {props.pureUnlocked?'已解锁':'未解锁'}</button>
          <button data-debug-action="TOGGLE_ARCHIVES" onClick={()=>props.onAction('TOGGLE_ARCHIVES')}>切换：全部黑箱档案</button>
          <button data-debug-action="TOGGLE_LOOPHOLES" onClick={()=>props.onAction('TOGGLE_LOOPHOLES')}>切换：全部漏洞图鉴 · {props.loopholeCount}/6</button>
        </div></section>
        </div>}
        {(props.notice)&&<p className="global-debug-notice" role="status">{props.notice}</p>}
        <footer><button data-debug-menu onClick={props.onMenu}>返回主菜单</button><button data-debug-hide onClick={props.onHide}>关闭并隐藏调试模式</button></footer>
      </aside>
    </div>}
  </div>,document.body);
}
