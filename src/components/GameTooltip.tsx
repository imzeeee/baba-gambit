import {isValidElement,useEffect,useId,useLayoutEffect,useRef,useState,type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import {getGameTooltip,type TooltipDefinition} from '../data/tooltipCatalog';
import {usePreferencesStore} from '../store/usePreferencesStore';
import {placeTooltip,TooltipController} from './tooltipState';

/** Non-disabled, focusable anchor keeps unavailable controls readable without enabling them. */
export default function GameTooltip({tooltip,unavailable,children,className=''}:{tooltip:string;unavailable?:string;children:ReactNode;className?:string}){
  const disabled=isValidElement<{disabled?:boolean}>(children)&&Boolean(children.props.disabled);
  return <span className={`game-tooltip-anchor ${className}`.trim()} data-game-tooltip={tooltip} data-tooltip-unavailable={unavailable||undefined} tabIndex={disabled?0:undefined} aria-disabled={disabled||undefined}>{children}</span>;
}
interface OpenTooltip {anchor:Element;key:string;definition:TooltipDefinition;unavailable:string}
function unavailableReason(anchor:Element){
  const explicit=anchor.getAttribute('data-tooltip-unavailable');if(explicit)return explicit;
  if(anchor.matches(':disabled,[aria-disabled="true"]')||anchor.querySelector(':disabled'))return '当前状态不可用，请先完成本回合所需步骤。';
  return '';
}
/** A single body portal serves all annotated public controls, including lazy-loaded games. */
export function GameTooltipLayer(){
  const reduced=usePreferencesStore(s=>s.reducedMotion),id=`game-tooltip-${useId().replaceAll(':','')}`;
  const [open,setOpen]=useState<OpenTooltip|null>(null),[position,setPosition]=useState<ReturnType<typeof placeTooltip>|null>(null);
  const box=useRef<HTMLElement>(null),controller=useRef<TooltipController<Element>|null>(null);
  useEffect(()=>{
    let keyboard=false,touch:{anchor:Element;x:number;y:number}|null=null,consumeClick:Element|null=null,consumeTimer:ReturnType<typeof setTimeout>|undefined;
    const find=(target:EventTarget|null)=>target instanceof Element?target.closest('[data-game-tooltip]'):null;
    const c=new TooltipController<Element>({now:()=>Date.now(),set:(f,ms)=>setTimeout(f,ms),clear:timer=>clearTimeout(timer as ReturnType<typeof setTimeout>)},(anchor,key,isTouch)=>{
      const definition=getGameTooltip(key);if(!definition)return;
      if(isTouch){consumeClick=anchor;clearTimeout(consumeTimer);}
      setPosition(null);setOpen({anchor,key,definition,unavailable:unavailableReason(anchor)});
    },()=>setOpen(null),(anchor,key)=>anchor.getAttribute('data-game-tooltip')===key&&!!getGameTooltip(key));
    controller.current=c;
    const over=(e:PointerEvent)=>{if(e.pointerType&&e.pointerType!=='mouse')return;const a=find(e.target);if(a)c.request(a,a.getAttribute('data-game-tooltip')!,'mouse');};
    const out=(e:PointerEvent)=>{if(e.pointerType&&e.pointerType!=='mouse')return;const a=find(e.target);if(a&&!a.contains(e.relatedTarget as Node|null))c.close('leave');};
    const focus=(e:FocusEvent)=>{const a=find(e.target);if(a&&(keyboard||(e.target instanceof Element&&e.target.matches(':focus-visible')))){c.close('focus');c.request(a,a.getAttribute('data-game-tooltip')!,'focus');}};
    const blur=()=>c.close('blur');
    const down=(e:PointerEvent)=>{
      keyboard=false;c.close('click');consumeClick=null;clearTimeout(consumeTimer);
      const a=find(e.target);touch=e.pointerType==='touch'&&a?{anchor:a,x:e.clientX,y:e.clientY}:null;
      if(touch)c.request(touch.anchor,touch.anchor.getAttribute('data-game-tooltip')!,'touch');
    };
    const move=(e:PointerEvent)=>{if(touch&&Math.hypot(e.clientX-touch.x,e.clientY-touch.y)>9){touch=null;c.close('move');}};
    const up=(e:PointerEvent)=>{if(e.pointerType==='touch'){touch=null;c.close('release');consumeTimer=setTimeout(()=>{consumeClick=null;},500);}};
    const click=(e:MouseEvent)=>{c.close('click');if(consumeClick&&e.target instanceof Node&&consumeClick.contains(e.target)){consumeClick=null;e.preventDefault();e.stopImmediatePropagation();}};
    const key=(e:KeyboardEvent)=>{keyboard=true;if(e.key==='Escape'){const visible=c.key!==null;c.close('escape');if(visible){e.preventDefault();e.stopPropagation();}}};
    const cancelTouch=()=>{touch=null;consumeClick=null;clearTimeout(consumeTimer);};
    const scroll=()=>{cancelTouch();c.close('scroll');},resize=()=>{cancelTouch();c.close('resize');};
    const context=(e:MouseEvent)=>{if(touch||consumeClick)e.preventDefault();};
    document.addEventListener('pointerover',over,true);document.addEventListener('pointerout',out,true);
    document.addEventListener('focusin',focus,true);document.addEventListener('focusout',blur,true);
    document.addEventListener('pointerdown',down,true);document.addEventListener('pointermove',move,true);document.addEventListener('pointerup',up,true);document.addEventListener('pointercancel',scroll,true);
    document.addEventListener('click',click,true);document.addEventListener('keydown',key,true);document.addEventListener('scroll',scroll,true);document.addEventListener('contextmenu',context,true);window.addEventListener('resize',resize);
    return()=>{c.dispose();controller.current=null;clearTimeout(consumeTimer);document.removeEventListener('pointerover',over,true);document.removeEventListener('pointerout',out,true);document.removeEventListener('focusin',focus,true);document.removeEventListener('focusout',blur,true);document.removeEventListener('pointerdown',down,true);document.removeEventListener('pointermove',move,true);document.removeEventListener('pointerup',up,true);document.removeEventListener('pointercancel',scroll,true);document.removeEventListener('click',click,true);document.removeEventListener('keydown',key,true);document.removeEventListener('scroll',scroll,true);document.removeEventListener('contextmenu',context,true);window.removeEventListener('resize',resize);};
  },[]);
  useLayoutEffect(()=>{
    if(!open||!box.current)return;
    const anchor=open.anchor,r=anchor.getBoundingClientRect(),b=box.current.getBoundingClientRect();
    setPosition(placeTooltip(r,b,{width:window.innerWidth,height:window.innerHeight}));
    const focused=document.activeElement,described=focused instanceof Element&&anchor.contains(focused)?focused:anchor;
    const old=described.getAttribute('aria-describedby'),tokens=new Set((old??'').split(/\s+/).filter(Boolean));tokens.add(id);described.setAttribute('aria-describedby',[...tokens].join(' '));
    const resizeObserver=new ResizeObserver(()=>{if(!box.current)return;const next=placeTooltip(anchor.getBoundingClientRect(),box.current.getBoundingClientRect(),{width:innerWidth,height:innerHeight});setPosition(prior=>prior&&prior.left===next.left&&prior.top===next.top&&prior.width===next.width&&prior.height===next.height?prior:next);});
    resizeObserver.observe(box.current);
    let frame=0;
    const check=()=>{if(!anchor.isConnected||anchor.getAttribute('data-game-tooltip')!==open.key){controller.current?.close('unmount');return;}const n=anchor.getBoundingClientRect();if(Math.max(Math.abs(n.left-r.left),Math.abs(n.top-r.top),Math.abs(n.width-r.width),Math.abs(n.height-r.height))>8){controller.current?.close('move');return;}frame=requestAnimationFrame(check);};
    frame=requestAnimationFrame(check);
    const observer=new MutationObserver(()=>{if(!anchor.isConnected){controller.current?.close('unmount');return;}const reason=unavailableReason(anchor);setOpen(current=>current&&current.unavailable!==reason?{...current,unavailable:reason}:current);});
    observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['disabled','aria-disabled','data-game-tooltip','data-tooltip-unavailable']});
    return()=>{cancelAnimationFrame(frame);observer.disconnect();resizeObserver.disconnect();const rest=(described.getAttribute('aria-describedby')??'').split(/\s+/).filter(token=>token&&token!==id);if(rest.length)described.setAttribute('aria-describedby',rest.join(' '));else described.removeAttribute('aria-describedby');};
  },[open?.anchor,open?.key,open?.unavailable,id]);
  if(!open||typeof document==='undefined')return null;
  return createPortal(<aside ref={box} id={id} role="tooltip" data-game-tooltip-panel={open.key} className={`game-tooltip-panel${reduced?' reduced-motion':''}`} style={{left:position?.left??8,top:position?.top??8,visibility:position?'visible':'hidden',maxWidth:'min(320px, calc(100vw - 16px))',maxHeight:'calc(100dvh - 16px)'}}><header><small>{open.definition.tag}</small><b>{open.definition.title}</b></header><p>{open.definition.effect}</p>{open.definition.tip&&<p className="game-tooltip-tip">{open.definition.tip}</p>}{open.unavailable&&<p className="game-tooltip-unavailable">当前不可用：{open.unavailable}</p>}</aside>,document.body);
}
