import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {useStickerStore} from './useStickerStore';
import {getSticker,type StickerId} from './stickerBook';
import {usePreferencesStore} from '../store/usePreferencesStore';
import {playStickerStampSound} from './stickerSound';
import RisoStickerArt from './RisoStickerArt';
import {findStickerToastPosition} from './stickerPlacement';
if(typeof document!=='undefined')void import('./stickers.css');

/** Body-level, pointer-transparent notice placed only in a control-free safe area. */
export interface StickerToastProps {preview?:boolean;stickerId?:StickerId;onDismiss?:()=>void}
function LiveStickerToast(){const unlock=useStickerStore(s=>s.pending[0]);return unlock?<StickerNotice id={unlock.id} noticeKey={`${unlock.id}:${unlock.unlockedAt}`} onDismiss={()=>useStickerStore.getState().dismissToast(unlock.id)}/>:null;}
export default function StickerToast({preview=false,stickerId='first_checkin',onDismiss}:StickerToastProps) {
  return preview?<StickerNotice key={stickerId} id={stickerId} noticeKey={`preview:${stickerId}`} preview onDismiss={onDismiss}/>:<LiveStickerToast/>;
}
function StickerNotice({id,noticeKey,preview=false,onDismiss}:{id:StickerId;noticeKey:string;preview?:boolean;onDismiss?:()=>void}) {
  const reduced=usePreferencesStore(s=>s.reducedMotion),[open,setOpen]=useState(true),sounded=useRef(''),dismiss=useRef(onDismiss),box=useRef<HTMLElement>(null);
  const [position,setPosition]=useState<{left:number;top:number}|null>(null);dismiss.current=onDismiss;
  const sticker=getSticker(id);
  useLayoutEffect(()=>{
    if(!open||typeof document==='undefined')return;
    let frame=0;
    const place=()=>{frame=0;if(!box.current)return;const size=box.current.getBoundingClientRect();
      const obstacles=[...document.querySelectorAll<HTMLElement>('button,input,select,textarea,summary,[role="dialog"]')].filter(element=>{
        const r=element.getBoundingClientRect(),style=getComputedStyle(element);return r.width>0&&r.height>0&&r.bottom>0&&r.top<innerHeight&&style.visibility!=='hidden'&&style.display!=='none';
      }).map(element=>element.getBoundingClientRect());
      const next=findStickerToastPosition({width:innerWidth,height:innerHeight},{width:size.width,height:size.height},obstacles);
      setPosition(old=>old?.left===next?.left&&old?.top===next?.top?old:next);
    };
    const schedule=()=>{if(!frame)frame=requestAnimationFrame(place);};
    place();const geometryTimer=setInterval(schedule,240);const observer=new MutationObserver(schedule);observer.observe(document.body,{childList:true,subtree:true});
    window.addEventListener('resize',schedule);document.addEventListener('scroll',schedule,true);
    return()=>{clearInterval(geometryTimer);cancelAnimationFrame(frame);observer.disconnect();window.removeEventListener('resize',schedule);document.removeEventListener('scroll',schedule,true);};
  },[open,noticeKey]);
  useEffect(()=>{
    if(!sticker||!position)return;
    if(sounded.current!==noticeKey){sounded.current=noticeKey;playStickerStampSound();}
    const timer=setTimeout(()=>{setOpen(false);dismiss.current?.();},4200);
    return()=>clearTimeout(timer);
  },[noticeKey,sticker,position]);
  if(!sticker||!open||typeof document==='undefined')return null;
  return createPortal(<aside ref={box} className="sticker-toast" style={{left:position?.left??0,top:position?.top??0,visibility:position?'visible':'hidden'}} role="status" aria-live="polite" aria-atomic="true" data-sticker-toast={sticker.id} data-sticker-preview={preview||undefined} data-reduced-motion={reduced}><RisoStickerArt id={sticker.id} size={42}/><div><span>新贴纸盖章</span><b>{sticker.name}</b></div><i aria-hidden="true">NO.09</i></aside>,document.body);
}
