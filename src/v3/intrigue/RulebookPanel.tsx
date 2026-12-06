import {useEffect,useId,useRef,useState} from 'react';
import type {MatchModifier} from '../../v2/types';
import {playSfx} from '../../utils/sfx';
import {getLoopholeDefinition,getRulebookDefinition} from '../../v40/reading';
import {isLoopholeKnown,markRuleClause,readBookState,type BookState} from './rulebook';
import {isAuditNeighbour} from './rulebook';
import type {BackgroundId} from '../../v32/backgrounds';

interface Props {backgroundId?:BackgroundId;gameId:string;modifier?:MatchModifier;state?:BookState;onChange?:(state:BookState)=>void;onClue?:(gameId:string)=>void}
export default function Rulebook({backgroundId,gameId,modifier,state,onChange,onClue}:Props){
  const definition=getRulebookDefinition(gameId),[open,setOpen]=useState(false),[local,setLocal]=useState(()=>readBookState(state));
  const [message,setMessage]=useState('逐条查阅，点击标记你认为值得质询的条款。'),[pulse,setPulse]=useState<string|null>(null);
  const id=useId(),trigger=useRef<HTMLButtonElement>(null),dialog=useRef<HTMLElement>(null);
  const book=state?readBookState(state):local,loophole=getLoopholeDefinition(gameId);
  const close=()=>{setOpen(false);trigger.current?.focus();};
  useEffect(()=>{
    if(!open)return;
    const previous=document.activeElement instanceof HTMLElement?document.activeElement:null;
    dialog.current?.querySelector<HTMLButtonElement>('button')?.focus();
    const key=(event:KeyboardEvent)=>{
      if(event.key==='Escape'){event.preventDefault();setOpen(false);previous?.focus();}
      if(event.key==='Tab'){
        const nodes=dialog.current?.querySelectorAll<HTMLButtonElement>('button:not([disabled])');if(!nodes?.length)return;
        const first=nodes[0]!,last=nodes[nodes.length-1]!;
        if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
        else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
      }
    };
    document.addEventListener('keydown',key);return()=>document.removeEventListener('keydown',key);
  },[open]);
  if(!definition)return null;
  const mark=(clauseId:string)=>{
    const result=markRuleClause(book,gameId,clauseId);setLocal(result.state);onChange?.(result.state);setMessage(result.message);
    const nearby=backgroundId==='forensic_auditor'&&isAuditNeighbour(gameId,clauseId);
    if(nearby&&!result.hit)setMessage('核验记录：相邻条款的权利边界值得交叉检查。');
    playSfx('slap');setPulse(result.hit||nearby?clauseId:null);if(result.hit)onClue?.(gameId);
  };
  return <div className="intrigue-book-entry"><button ref={trigger} data-game-tooltip="hud.rulebook" className="text-button intrigue-book-button" onClick={()=>{playSfx('card');setOpen(true);}} aria-haspopup="dialog" aria-expanded={open}>▤ 本局规则书</button>
    {open&&<div className="intrigue-modal-backdrop" onClick={event=>{if(event.target===event.currentTarget)close();}}>
      <section className="intrigue-rulebook" ref={dialog} role="dialog" aria-modal="true" aria-labelledby={id}>
        <header><div><span className="section-label">OFFICIAL RULES / 可质询条款</span><h2 id={id}>{definition.name} · 本局规则书</h2></div><button className="text-button" onClick={close} aria-label="关闭本局规则书">关闭 ×</button></header>
        <p className="intrigue-book-notice">字面条款不可违反。标记只提供推导线索，不保证收益，不公开对手秘密。</p>
        <section className="intrigue-modifier" aria-label="本场附加条款"><b data-game-tooltip="hud.ruleModifier" tabIndex={0}>附加条款：{modifier?.name??'标准规则'}</b><p>{modifier?.description??'本场无附加条款，依下列章程执行。'}</p></section>
        <ol className="intrigue-clause-list">{definition.clauses.map(clause=>{const marked=book.marks.includes(clause.id);return <li key={clause.id} data-marked={marked} className={pulse===clause.id?'intrigue-clause-hit':''}><span>{clause.code}</span><p>{clause.text}</p><button className="text-button" aria-pressed={marked} onClick={()=>mark(clause.id)}>{marked?'已标记 · 再次质询':'标记可疑条款'}</button></li>;})}</ol>
        <p role="status" className="intrigue-book-result">{message}</p>
        {loophole&&isLoopholeKnown(book,gameId)&&<aside className="intrigue-operation-note"><h3>操作说明 / {loophole.name}</h3><p>{loophole.operation}</p><small>{loophole.cost}</small><p>关闭手册，在比赛的【条款战术】区域操作；当前阶段、盟友与资源条件仍须满足。</p></aside>}
      </section>
    </div>}
  </div>;
}
