import {useEffect,useRef,useState,type RefObject,type CSSProperties} from 'react';
import {createPortal} from 'react-dom';
import {usePreferencesStore} from '../store/usePreferencesStore';
import {playSfx} from '../utils/sfx';
import type {RoundRecap} from '../v341/recapTypes';
import {isTableConfirmLabel,isTableStakeLabel,settlementTimeline,stampReducer,tableKeyboardAction,publicChipTransfers,type TableSettlementPhase,type StampState} from './tactileState';
import {activateTableAction,collectTableActions,hasNativeKeyboardAction,isEditableTarget,isTableActionAvailable,isTableAuxiliaryAction,tableActionLabel,TABLE_ACTION_SELECTOR} from './tactileDom';
if(typeof document!=='undefined')void import('./tactile.css');

function useSystemReducedMotion(){
 const [reduced,set]=useState(()=>typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches);
 useEffect(()=>{if(typeof matchMedia!=='function')return;const query=matchMedia('(prefers-reduced-motion: reduce)'),change=()=>set(query.matches);query.addEventListener('change',change);return()=>query.removeEventListener('change',change);},[]);return reduced;
}
export function useTableMotion(){
 const reduced=usePreferencesStore(s=>s.reducedMotion),speed=usePreferencesStore(s=>s.aiSpeed),system=useSystemReducedMotion();
 // Isolated QA normally skips cosmetic clocks, with one explicit opt-in for screenshot evidence.
 const qaSkip=typeof location!=='undefined'&&new URLSearchParams(location.search).get('qa')==='1'&&new URLSearchParams(location.search).get('qaTactile')!=='1';
 return {reducedMotion:reduced,systemReducedMotion:system,speed,instant:reduced||system||speed==='fast'||qaSkip};
}
export function useSettlementPhase(id:string|undefined,enabled=true):TableSettlementPhase{
 const preferences=useTableMotion(),[phase,set]=useState<TableSettlementPhase>('ready');
 useEffect(()=>{if(!id||!enabled){set('ready');return;}const timeline=settlementTimeline({...preferences,reducedMotion:preferences.instant});set(timeline[0]!.phase);const timers=timeline.slice(1).map(step=>setTimeout(()=>set(step.phase),step.at));return()=>timers.forEach(clearTimeout);},[id,enabled,preferences.instant,preferences.speed]);
 return preferences.instant?'ready':phase;
}
type Point={x:number;y:number};
type Effect={id:number;kind:'chips'|'stamp'|'border';from:Point;to:Point;stars:boolean;speed:number};
type Hint={key:string;x:number;y:number};
const center=(rect:DOMRect):Point=>({x:rect.left+rect.width/2,y:rect.top+rect.height/2});

/** All inputs are public receipt/DOM controls; this layer has no engine, RNG or save access. */
export default function TableTactile({root,stage,recap,blocked=false}:{root:RefObject<HTMLElement>;stage:RefObject<HTMLElement>;recap:RoundRecap|null;blocked?:boolean}){
 const motion=useTableMotion(),phase=useSettlementPhase(recap?.id),[effects,setEffects]=useState<Effect[]>([]),[hints,setHints]=useState<Hint[]>([]),serial=useRef(0),pending=useRef(new Set<ReturnType<typeof setTimeout>>()),wins=useRef({id:'',streak:0}),stamp=useRef<StampState>({phase:'idle',serial:0}),active=useRef({blocked,motion});active.current={blocked,motion};
 const later=(fn:()=>void,ms:number)=>{const timer=setTimeout(()=>{pending.current.delete(timer);fn();},ms);pending.current.add(timer);return timer;};
 const add=(kind:Effect['kind'],from:Point,to=from,stars=false)=>{
  const current=active.current.motion;if(current.instant){if(!current.reducedMotion&&!current.systemReducedMotion)return;kind='border';stars=false;}
  const effect:Effect={id:++serial.current,kind,from,to,stars,speed:current.speed==='2x'?220:430};setEffects(old=>[...old.slice(-5),effect]);later(()=>setEffects(old=>old.filter(e=>e.id!==effect.id)),kind==='border'?140:650);
  if(kind==='stamp')playSfx('tableStamp');else if(kind==='chips')playSfx('ceramicChip');
 };
 useEffect(()=>()=>{pending.current.forEach(clearTimeout);pending.current.clear();},[]);
 useEffect(()=>{const frame=root.current;if(!frame)return;frame.dataset.tactilePhase=phase;return()=>{delete frame.dataset.tactilePhase;};},[phase,root]);
 useEffect(()=>{const frame=root.current;if(!frame)return;frame.dataset.tableReducedMotion=String(motion.instant);return()=>{delete frame.dataset.tableReducedMotion;};},[motion.instant,root]);
 useEffect(()=>{
  if(!recap||wins.current.id===recap.id)return;const won=Boolean(recap.highlights.find(row=>row.actorId==='human')?.winner),streak=won?wins.current.streak+1:0;wins.current={id:recap.id,streak};
  if(active.current.motion.instant||recap.mode==='banner')return;
  const frame=root.current;if(!frame)return;const rect=frame.getBoundingClientRect(),pool={x:rect.left+rect.width*.48,y:rect.top+rect.height*.42};
  const transfer=()=>{for(const row of publicChipTransfers(recap.highlights)){
   const seat=[...frame.querySelectorAll<HTMLElement>('[data-table-actor]')].find(node=>node.dataset.tableActor===row.actorId),place=seat?center(seat.getBoundingClientRect()):{x:rect.left+rect.width*.45,y:Math.min(window.innerHeight-48,rect.bottom-80)};
   add('chips',row.direction==='to-pool'?place:pool,row.direction==='to-pool'?pool:place,row.actorId==='human'&&streak>=2);
   if(seat)later(()=>{if(active.current.motion.instant)return;seat.dataset.tactileStack='true';later(()=>delete seat.dataset.tactileStack,150);},active.current.motion.speed==='2x'?220:430);
  }};
  later(transfer,active.current.motion.speed==='2x'?40:90);
 },[recap?.id]);
 useEffect(()=>{
  const frame=root.current,canvas=stage.current;if(!frame||!canvas)return;
  let refreshTimer:ReturnType<typeof setTimeout>|undefined,pressed:Element|null=null,inked:Element|null=null,refreshing=false;
  const modal=()=>[...document.querySelectorAll('[role="dialog"][aria-modal="true"],.reveal-curtain')].some(node=>node.getClientRects().length>0);
  const clearPressed=()=>{pressed?.removeAttribute('data-table-pressed');pressed=null;};
  const refresh=()=>{refreshTimer=undefined;if(refreshing)return;refreshing=true;try{
   canvas.querySelectorAll('[data-table-hotkey],[data-table-confirm]').forEach(node=>{node.removeAttribute('data-table-hotkey');node.removeAttribute('data-table-confirm');node.removeAttribute('aria-keyshortcuts');});
   if(active.current.blocked||modal()){setHints([]);return;}
   const actions=collectTableActions(canvas),next:Hint[]=[];
   actions.options.forEach((node,index)=>{const rect=node.getBoundingClientRect(),key=String(index+1);node.setAttribute('data-table-hotkey',key);node.setAttribute('aria-keyshortcuts',key);if(rect.width>=32&&rect.height>=24)next.push({key,x:Math.min(window.innerWidth-16,rect.right-14),y:Math.max(2,rect.top+2)});});
   if(actions.confirm){actions.confirm.setAttribute('data-table-confirm','true');actions.confirm.setAttribute('aria-keyshortcuts','Enter Space');const rect=actions.confirm.getBoundingClientRect();if(rect.width>=62&&rect.height>=28)next.push({key:'↵',x:Math.min(window.innerWidth-16,rect.right-14),y:Math.max(2,rect.top+2)});}
   setHints(old=>JSON.stringify(old)===JSON.stringify(next)?old:next);
  }finally{refreshing=false;}};
  const schedule=()=>{if(refreshTimer!==undefined)clearTimeout(refreshTimer);refreshTimer=setTimeout(refresh,0);};
  const pointer=(event:PointerEvent)=>{if(active.current.blocked||modal())return;const node=event.target instanceof Element?event.target.closest(TABLE_ACTION_SELECTOR):null;if(!node||!canvas.contains(node)||!isTableActionAvailable(node)||isTableAuxiliaryAction(node)||!(node.getAttribute('data-table-confirm')==='true'||isTableConfirmLabel(tableActionLabel(node))))return;stamp.current=stampReducer(stamp.current,{type:'PRESS'});pressed=node;if(!active.current.motion.instant)node.setAttribute('data-table-pressed','true');};
  const click=(event:MouseEvent)=>{
   clearPressed();if(active.current.blocked||modal())return;const node=event.target instanceof Element?event.target.closest(TABLE_ACTION_SELECTOR):null;
   if(!node||!canvas.contains(node)||!isTableActionAvailable(node)||isTableAuxiliaryAction(node))return;const label=tableActionLabel(node);if(node.getAttribute('data-table-confirm')!=='true'&&!isTableConfirmLabel(label))return;
   const from=center(node.getBoundingClientRect()),area=canvas.getBoundingClientRect();
   stamp.current=stampReducer(stamp.current,{type:'RELEASE',reducedMotion:active.current.motion.instant});const stampSerial=stamp.current.serial;
   inked?.removeAttribute('data-table-inked');inked=node;node.setAttribute('data-table-inked','true');later(()=>{const next=stampReducer(stamp.current,{type:'CLEAR',serial:stampSerial});if(next!==stamp.current){node.removeAttribute('data-table-inked');stamp.current=next;}},180);
   if(!active.current.motion.instant){frame.dataset.tableShake='true';later(()=>delete frame.dataset.tableShake,140);}
   add('stamp',from);if(isTableStakeLabel(label)&&!active.current.motion.instant)add('chips',from,{x:area.left+area.width*.5,y:area.top+area.height*.42});schedule();
  };
  const key=(event:KeyboardEvent)=>{
   if(event.defaultPrevented)return;const target=event.target instanceof Element?event.target:null;
   const actions=collectTableActions(canvas),action=tableKeyboardAction({key:event.key,repeat:event.repeat,editable:isEditableTarget(target),modal:active.current.blocked||modal(),modifier:event.altKey||event.ctrlKey||event.metaKey, nativeInteractive:hasNativeKeyboardAction(target),optionCount:actions.options.length,hasConfirm:Boolean(actions.confirm)});
   if(!action)return;
   if(action.kind==='close'){const tooltip=document.querySelector('[role="tooltip"]');if(!tooltip)return;document.dispatchEvent(new Event('table-tactile-close'));return;}
   if(action.kind==='tips'){
    const tip=frame.querySelector<HTMLElement>('[data-game-tooltip="hud.rulebook"]')??frame.querySelector<HTMLElement>('[data-game-tooltip="hud.publicResource"]');if(!tip)return;event.preventDefault();tip.focus();return;
   }
   event.preventDefault();event.stopImmediatePropagation();const node=action.kind==='option'?actions.options[action.index]:actions.confirm;if(node)activateTableAction(node);schedule();
  };
  const resize=new ResizeObserver(schedule),observer=new MutationObserver(schedule);resize.observe(canvas);observer.observe(canvas,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['disabled','aria-disabled','hidden','aria-hidden','aria-pressed']});
  canvas.addEventListener('pointerdown',pointer,true);canvas.addEventListener('click',click,true);document.addEventListener('pointerup',clearPressed,true);document.addEventListener('pointercancel',clearPressed,true);document.addEventListener('keydown',key,true);window.addEventListener('resize',schedule);window.addEventListener('scroll',schedule,true);refresh();
  return()=>{if(refreshTimer!==undefined)clearTimeout(refreshTimer);observer.disconnect();resize.disconnect();clearPressed();inked?.removeAttribute('data-table-inked');delete frame.dataset.tableShake;canvas.querySelectorAll('[data-table-hotkey],[data-table-confirm]').forEach(node=>{node.removeAttribute('data-table-hotkey');node.removeAttribute('data-table-confirm');node.removeAttribute('aria-keyshortcuts');});canvas.removeEventListener('pointerdown',pointer,true);canvas.removeEventListener('click',click,true);document.removeEventListener('pointerup',clearPressed,true);document.removeEventListener('pointercancel',clearPressed,true);document.removeEventListener('keydown',key,true);window.removeEventListener('resize',schedule);window.removeEventListener('scroll',schedule,true);};
 },[root,stage,blocked]);
 if(typeof document==='undefined')return null;
 return createPortal(<div className="table-tactile-layer" aria-hidden="true" data-testid="table-tactile-layer" data-reduced-motion={motion.instant}>{hints.map(h=><span className="table-keycap" key={h.key} style={{left:h.x,top:h.y}}>{h.key}</span>)}{effects.map(e=><div key={e.id} data-tactile-effect={e.kind}>{e.kind==='chips'?<div className="table-tactile-chips" style={{left:e.from.x,top:e.from.y,'--flight-x':`${e.to.x-e.from.x}px`,'--flight-y':`${e.to.y-e.from.y}px`,'--flight-ms':`${e.speed}ms`} as CSSProperties}>{[0,1,2,3].map(i=><i className="table-tactile-chip" key={i} style={{'--chip-index':i} as CSSProperties}/>)}</div>:e.kind==='stamp'?<span className="table-tactile-stamp" style={{left:e.from.x,top:e.from.y}}>确认</span>:null}{e.stars&&[0,1,2].map(i=><span key={i} className="table-tactile-star" style={{left:e.to.x+i*8-8,top:e.to.y-12,'--star-x':`${(i-1)*22}px`} as CSSProperties}>✧</span>)}</div>)}</div>,document.body);
}
