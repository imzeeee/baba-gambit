import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {availableActions,dailyMenu} from '../narrative/coldroomMystery';
import {MysteryPaper,type MysteryPaperProps} from './MysteryPapers';
import type {Inspection} from './MysteryInspection';
import type {SecretId} from './coldroomSecrets';

if(typeof document!=='undefined')void import('./mysteryPapers.css');

type Paper = MysteryPaperProps['kind'];
const labels = {poster:'墙上那张纸',scale:'称重价签',menu:'点菜单',cardboard:'旧纸板'};

export function EvidenceViewer({id,inspection,close,reduced}:{
  id:SecretId; inspection:Inspection; close:()=>void; reduced:boolean;
}){
  const {season:s,act}=inspection,m=s.mystery!;
  const dish=dailyMenu(s),price=m.keys.includes('KEY_PRICE');
  const papers:Paper[]=id==='egg_rule_poster'?['poster']:id==='egg_damp_soil'?['cardboard']:[];
  if(id==='egg_torn_menu'){
    if(dish)papers.push('menu');
    if(price)papers.push('scale');
  }
  const [index,select]=useState(0),[flipped,flip]=useState(false);
  const kind=papers[index]??papers[0];
  const ref=useRef<HTMLElement>(null);
  useEffect(()=>{
    const previous=document.activeElement;
    ref.current?.focus({preventScroll:true});
    return ()=>{if(previous instanceof HTMLElement&&previous.isConnected)previous.focus({preventScroll:true});};
  },[]);
  if(!kind||typeof document==='undefined')return null;
  const wiped=m.revisited.includes('egg_rule_poster'),canWipe=availableActions(s,'egg_rule_poster').includes('wipe');
  const onWipe=()=>{
    if(!canWipe)return;
    // Both the stain and its keyboard alternative disappear once rubbed off.
    // Keep Escape/Tab within the paper even when a focused trigger is removed.
    ref.current?.focus({preventScroll:true});
    act('wipe');
  };
  const onFlip=()=>flip(v=>!v);
  const hint=kind==='poster'?wiped?'「粗」字上还沾着一点白油。':canWipe?'拿餐巾纸，按住油斑来回蹭。':'油冻得很硬。去货架边找张能擦油的纸。'
    :kind==='cardboard'?flipped?'那行粉笔字的最后一撇，蹭到了我的手上。':'底下的拖痕还湿着。翻过来，背面有粉笔灰。'
    :kind==='menu'?'纸还潮着，红勾透到了背面。':'热敏纸还烫手。';
  return createPortal(<div className="paper-workbench" data-reduced-motion={reduced} onMouseDown={e=>{if(e.target===e.currentTarget)close();}}>
    <section role="dialog" aria-modal="true" aria-label={labels[kind]} data-secret-card={id} tabIndex={-1} ref={ref}
      onKeyDown={e=>{
        e.stopPropagation();
        if(e.key==='Escape'){e.preventDefault();close();}
        if(e.key==='Tab'){
          const items=[...e.currentTarget.querySelectorAll<HTMLElement>('button,[tabindex="0"]')];
          const next=items.findIndex(item=>item===document.activeElement)+(e.shiftKey?-1:1);
          e.preventDefault();
          items[(next+items.length)%items.length]?.focus({preventScroll:true});
        }
        if(e.target===ref.current&&!e.repeat&&(e.key==='Enter'||e.key===' ')){
          e.preventDefault();
          if(kind==='poster'&&canWipe)onWipe();
          if(kind==='cardboard')onFlip();
        }
      }}>
      <header><span>{id==='egg_rule_poster'?'05　筛选大厅':kind==='cardboard'?'03　储物纸箱':'11　后厨门缝'}</span>
        <button data-paper-close onClick={close}>收好 ×</button></header>
      <div className="mystery-paper-stage" data-side={flipped?'back':'front'}>
        <MysteryPaper kind={kind} dish={dish} pcs={s.players.find(p=>p.isHuman)!.pieces.length}
          wiped={wiped} canWipe={canWipe} onWipe={onWipe} flipped={flipped} onFlip={onFlip}/>
      </div>
      <footer>
        <p role="status">{hint}</p>
        {kind==='poster'&&canWipe&&<button data-mystery-action="wipe" onClick={onWipe}>用餐巾纸擦掉</button>}
        {kind==='cardboard'&&<button data-turn-cardboard onClick={onFlip}>{flipped?'翻回正面':'翻到背面'}</button>}
        {papers.length>1&&papers.map((key,i)=><button key={key} data-paper-select={key} aria-pressed={i===index} onClick={()=>select(i)}>{labels[key]}</button>)}
      </footer>
    </section>
  </div>,document.body);
}
