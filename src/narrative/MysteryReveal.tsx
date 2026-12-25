import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
if(typeof document!=='undefined')void import('./mystery.css');

/** Show only the transition in this load epoch. Restores merely display the amended footer. */
export function MysteryReveal({epoch,revised,reduced}:{epoch:number;revised:boolean;reduced:boolean}){
  const prev=useRef({epoch,revised});
  const [visible,setVisible]=useState(false);
  useEffect(()=>{
    const trigger=prev.current.epoch===epoch&&revised&&!prev.current.revised;
    prev.current={epoch,revised};
    setVisible(trigger);
    if(!trigger)return;
    const dismiss=()=>setVisible(false);
    const timer=window.setTimeout(dismiss,1500);
    return ()=>window.clearTimeout(timer);
  },[epoch,revised]);
  useEffect(()=>{
    if(!visible)return;
    const key=(e:KeyboardEvent)=>{e.preventDefault();e.stopImmediatePropagation();if(e.key==='Escape')setVisible(false);};
    window.addEventListener('keydown',key,true);
    return ()=>window.removeEventListener('keydown',key,true);
  },[visible]);
  return visible?createPortal(<div data-mystery-reveal data-still={reduced} onClick={()=>setVisible(false)} role="status">
    <div><small>NO.09　/　勘误 · 05</small><del>免烹登记尚未签发</del><strong>免粗烹排号已确认</strong><span>保持新鲜，等待叫号</span></div>
  </div>,document.body):null;
}
