import {ChefBadges,SeasonSeedShare} from '../season/ChallengeHud';
import {useEffect,useRef,useState,type ReactNode} from 'react';
import {IngredientBanterSlot} from '../story/BanterContext';
import AudioSettings from '../v3/presentation/AudioSettings';
import {requestTableNavigation} from '../v31/focusState';
import './phaseFocus.css';

export interface PhaseDrawer {id:string;label:string;content:ReactNode}
interface PhaseFrameProps {
  phase:string;title:string;eyebrow:string;day:number;finalDay:number;alive:number;pieces:number;ap:number;
  detained?:boolean;aside:ReactNode;children:ReactNode;drawers:PhaseDrawer[];terminal?:ReactNode;location?:ReactNode;
}

export default function PhaseFrame({phase,title,eyebrow,day,finalDay,alive,pieces,ap,detained,aside,children,drawers,terminal,location}:PhaseFrameProps){
  const [open,setOpen]=useState<string|null>(null);
  const dialog=useRef<HTMLElement>(null);
  const drawer=drawers.find(item=>item.id===open);
  useEffect(()=>{
    if(!drawer)return;
    const previous=document.activeElement instanceof HTMLElement?document.activeElement:null;
    const root=dialog.current;
    root?.querySelector<HTMLElement>('button')?.focus();
    const key=(event:KeyboardEvent)=>{
      if(event.defaultPrevented||event.target instanceof Element&&event.target.closest('.global-debug-layer,.v33-mainline-overlay,.v33-modal-backdrop,.intrigue-modal-backdrop'))return;
      if(event.key==='Escape'){event.preventDefault();event.stopPropagation();setOpen(null);return;}
      if(event.key!=='Tab')return;
      const nodes=Array.from(root?.querySelectorAll<HTMLElement>('button:not(:disabled),select:not(:disabled),input:not(:disabled),summary,[tabindex="0"]')??[]).filter(node=>node.getClientRects().length);
      const first=nodes[0],last=nodes.at(-1);
      if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}
      else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}
    };
    document.addEventListener('keydown',key);
    return()=>{document.removeEventListener('keydown',key);if(previous?.isConnected)previous.focus();};
  },[drawer?.id]);
  return <section className={`phase-focus-frame ${phase==='NIGHT_SHIFT'?'night-mode':''} ${detained?'isolation-mode':''}`} data-phase={phase} aria-label={title}>
    <header className="phase-focus-header">
      <div className="phase-focus-brand"><span>冷库筛选室 / NO.09</span><b>特级食材筛选室</b></div>
      <div className="phase-focus-status" aria-label="赛季资源"><ChefBadges/><span data-game-tooltip="hud.day" tabIndex={0}>DAY <b>{day}</b> / {finalDay}</span><span data-game-tooltip="hud.alive" tabIndex={0}>存活 <b>{alive}</b></span><button data-game-tooltip="hud.pieces" onClick={()=>requestTableNavigation('pieces')} aria-label={`检查匹斯，当前 ${pieces} 枚`}>◇ <b>{pieces}</b></button><span data-game-tooltip="hud.ap" tabIndex={0}>AP <b>{ap}</b></span></div>
      <nav className="phase-focus-tools" aria-label="赛季工具"><button onClick={()=>requestTableNavigation('menu')}>主菜单</button><button onClick={()=>requestTableNavigation('save')}>存档</button><button onClick={()=>requestTableNavigation('archives')}>档案</button><AudioSettings withMaster/></nav>
    </header>
    <div className="phase-focus-title"><div><span className="section-label">{eyebrow}</span><h1>{title}</h1></div>{location}<ol className="phase-focus-steps" aria-label="每日阶段">{['密谋','主赛','指定','决斗','夜间'].map((label,index)=><li key={label} className={index===(phase==='ELIMINATION_PICK'?2:phase==='NIGHT_SHIFT'?4:3)?'current':''}>{label}</li>)}</ol></div>
    <div className="phase-focus-body"><section className="phase-focus-action" aria-label="阶段行动" data-core-actions>{children}</section><aside className="phase-focus-aside" aria-label="阶段公开信息"><IngredientBanterSlot/>{aside}<SeasonSeedShare/></aside></div>
    <footer className="phase-focus-footer"><nav aria-label="记录与资源">{drawers.map(item=><button key={item.id} onClick={()=>setOpen(item.id)} aria-haspopup="dialog" aria-expanded={open===item.id}>{item.label}<span aria-hidden="true">↗</span></button>)}</nav><button className="phase-focus-version" data-version-trigger aria-label="版本 5.1.1">5.1.1</button></footer>
    {drawer&&<div className="phase-focus-drawer-backdrop" onClick={()=>setOpen(null)}><section className="phase-focus-drawer" ref={dialog} role="dialog" aria-modal="true" aria-labelledby="phase-drawer-title" onClick={event=>event.stopPropagation()}><header><div><span className="section-label">CLEARING RECORD / 公开记录</span><h2 id="phase-drawer-title">{drawer.label}</h2></div><button onClick={()=>setOpen(null)} aria-label="关闭记录抽屉">关闭 ×</button></header><div className="phase-focus-drawer-content">{drawer.content}</div></section></div>}
    {terminal}
  </section>;
}
