import {useEffect,useId,useRef,useState,type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import type {AiSpeed} from '../tempo/types';
import {rpgAdvanceIntent,rpgRevealCount,rpgTextCharacters,rpgTypingInterval} from './rpgDialogueState';
if(typeof document!=='undefined')void import('./rpgDialogue.css');

export interface RpgDialoguePortrait {
  id:string;
  name:string;
  number?:string;
  art:ReactNode;
  active?:boolean;
}
export interface RpgDialogueFrameProps {
  title:string;
  eyebrow?:string;
  speaker?:string;
  text:string;
  textKey?:string|number;
  portraits:readonly RpgDialoguePortrait[];
  aiSpeed?:AiSpeed;
  reducedMotion?:boolean;
  preview?:boolean;
  onClose:()=>void;
  onAdvance?:()=>void;
  actions?:ReactNode;
  footer?:ReactNode;
  details?:ReactNode;
  className?:string;
  marker?:string;
  panelAttributes?:Record<`data-${string}`,string|number|boolean|undefined>;
}

/** One bottom-anchored dialogue surface for actors, two-speaker banter and objects. */
export default function RpgDialogueFrame({title,eyebrow='冷库见闻',speaker,text,textKey,portraits,aiSpeed='1x',reducedMotion=false,preview=false,onClose,onAdvance,actions,footer,details,className='',marker,panelAttributes}:RpgDialogueFrameProps) {
  const titleId=useId(),panel=useRef<HTMLElement>(null),callbacks=useRef({onClose,onAdvance});
  callbacks.current={onClose,onAdvance};
  const [systemReduced,setSystemReduced]=useState(()=>typeof window!=='undefined'&&Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches));
  const reduce=reducedMotion||systemReduced,characters=rpgTextCharacters(text),total=characters.length;
  const [progress,setProgress]=useState({text,key:textKey,revealed:reduce?total:0});
  const revealed=reduce?total:progress.text===text&&progress.key===textKey?progress.revealed:0,complete=revealed>=total;
  const advance=useRef<()=>void>(()=>undefined);
  advance.current=()=>{
    if(rpgAdvanceIntent(total,revealed)==='reveal')setProgress({text,key:textKey,revealed:total});
    else (callbacks.current.onAdvance??callbacks.current.onClose)();
  };
  useEffect(()=>{
    const media=window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if(!media)return;
    const update=()=>setSystemReduced(media.matches);update();
    media.addEventListener?.('change',update);return()=>media.removeEventListener?.('change',update);
  },[]);
  useEffect(()=>{
    setProgress(previous=>previous.text===text&&previous.key===textKey?previous:{text,key:textKey,revealed:0});
  },[text,textKey]);
  useEffect(()=>{
    const delay=rpgTypingInterval(aiSpeed,reduce);
    if(!delay||complete)return;
    const timer=window.setInterval(()=>setProgress(previous=>({text,key:textKey,revealed:rpgRevealCount(total,previous.text===text&&previous.key===textKey?previous.revealed:0)})),delay);
    return()=>window.clearInterval(timer);
  },[text,textKey,total,aiSpeed,reduce,complete]);
  useEffect(()=>{
    const previous=document.activeElement instanceof HTMLElement?document.activeElement:null;
    panel.current?.focus();
    const onKey=(event:KeyboardEvent)=>{
      if(event.key==='Escape'){event.preventDefault();event.stopPropagation();callbacks.current.onClose();return;}
      const target=event.target instanceof Element?event.target:null;
      if((event.key===' '||event.code==='Space'||event.key==='Enter')&&!target?.closest('button,input,select,textarea,a,[contenteditable="true"],summary')){
        event.preventDefault();event.stopPropagation();if(!event.repeat)advance.current();return;
      }
      if(event.key==='Tab'){
        const controls=panel.current?.querySelectorAll<HTMLElement>('button:not(:disabled),[href],input:not(:disabled),select:not(:disabled),textarea,[tabindex="0"],summary');
        const first=controls?.[0],last=controls?.[controls.length-1];
        if(!first){event.preventDefault();return;}
        if(event.shiftKey&&(document.activeElement===first||document.activeElement===panel.current)){event.preventDefault();last?.focus();}
        else if(!event.shiftKey&&(document.activeElement===last||document.activeElement===panel.current)){event.preventDefault();first.focus();}
      }
    };
    document.addEventListener('keydown',onKey,true);
    return()=>{document.removeEventListener('keydown',onKey,true);if(previous?.isConnected)previous.focus();};
  },[]);
  if(typeof document==='undefined')return null;
  return createPortal(<div className="rpg-dialogue-backdrop" data-rpg-dialogue-backdrop data-reduced-motion={reduce} onMouseDown={event=>{if(event.target===event.currentTarget)onClose();}}>
    <section ref={panel} className={`rpg-dialogue${details?' has-details':''} ${className}`.trim()} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} data-rpg-dialogue={marker??true} data-coldroom-dialogue data-rpg-preview={preview||undefined} {...panelAttributes} onKeyDown={event=>event.stopPropagation()} onKeyUp={event=>event.stopPropagation()}>
      <header className="rpg-dialogue-heading"><div><small>{eyebrow}{preview?' · 校样预览':''}</small><h2 id={titleId}>{title}</h2></div><button type="button" className="rpg-dialogue-close" onClick={onClose} aria-label="收起对话">收起 <span aria-hidden="true">×</span></button></header>
      <div className="rpg-dialogue-body">
        <div className={`rpg-dialogue-portraits${portraits.length>1?' is-pair':''}`}>{portraits.map(portrait=><figure key={portrait.id} className={`rpg-dialogue-portrait${portrait.active?' is-speaking':''}`} data-rpg-speaker={portrait.id} data-speaking={portrait.active||undefined}>
          <div className="rpg-dialogue-art">{portrait.art}</div>{portrait.number&&<b className="rpg-dialogue-sticker">NO.{portrait.number}</b>}<figcaption>{portrait.name}</figcaption>
        </figure>)}</div>
        <div className="rpg-dialogue-conversation"><b className="rpg-dialogue-speaker">{speaker??'旁白'}</b>
          <div className="rpg-dialogue-text" role="button" tabIndex={0} aria-label={`${text}。${complete?'继续对话':'显示完整对话'}`} data-rpg-text-complete={complete} onClick={()=>advance.current()} onKeyDown={event=>{if(event.key==='Enter'){event.preventDefault();advance.current();}}}>
            <p aria-hidden="true">{characters.slice(0,revealed).join('')}<span className="rpg-dialogue-caret" aria-hidden="true">{complete?' ▾':' ▌'}</span></p>
          </div>
          {details&&<div className="rpg-dialogue-details">{details}</div>}
          {actions&&<div className="rpg-dialogue-actions">{actions}</div>}
        </div>
      </div>
      <footer className="rpg-dialogue-footer"><span>{footer??'点文字 / 空格：显示全文，再按继续'}</span><span>Esc 收起</span></footer>
    </section>
  </div>,document.body);
}
