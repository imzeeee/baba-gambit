import {useSettlementPhase,useTableMotion} from '../v48/TableTactile';
import {useEffect,useRef,useId} from 'react';
import {createPortal} from 'react-dom';
import type {RoundRecap} from './recapTypes';
import RoundRecapToggle from './RoundRecapToggle';
import {isRecapDismissKey} from './recapState';
import {playSfx} from '../utils/sfx';
import {usePreferencesStore} from '../store/usePreferencesStore';

export function RoundRecapBar({recap,onOpen}:{recap:RoundRecap;onOpen:()=>void}){return <button className={`round-recap-bar round-recap-${recap.mode}`} data-testid="round-recap-bar" data-recap-id={recap.id} onClick={onOpen} aria-label={`复看${recap.roundLabel}：${recap.winnerTitle}`}><span>{recap.mode==='banner'?'上步':'上轮'} · {recap.roundLabel}</span><b>{recap.winnerTitle}</b><strong>你 {recap.playerDelta}</strong><small>查看回执 ↗</small></button>;}
export default function RoundRecapPanel({recap,open,onClose,onContinue,terminal=false}:{recap:RoundRecap|null;open:boolean;onClose:()=>void;onContinue:()=>void;terminal?:boolean}){
 const phase=useSettlementPhase(recap?.id,open),motion=useTableMotion();
 const title=useId(),dialog=useRef<HTMLElement>(null),close=useRef(onClose),resume=useRef(onContinue),soundFor=useRef(''),reduced=usePreferencesStore(s=>s.reducedMotion);close.current=onClose;resume.current=onContinue;
 useEffect(()=>{if(!open||!recap)return;const before=document.activeElement instanceof HTMLElement?document.activeElement:null;dialog.current?.querySelector<HTMLButtonElement>('[data-testid="round-recap-continue"]')?.focus();if(soundFor.current!==recap.id){soundFor.current=recap.id;if(!motion.instant)playSfx('chip');}
 const keyboard=(e:KeyboardEvent)=>{if(e.target instanceof Element&&e.target.closest('.global-debug-layer,.reveal-curtain'))return;if(e.key==='Tab'){const nodes=Array.from(dialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled)')??[]);if(!nodes.length)return;const first=nodes[0]!,last=nodes.at(-1)!;if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}return;}if(!isRecapDismissKey(e))return;if(e.target instanceof HTMLInputElement&&e.key===' ')return;e.preventDefault();e.stopImmediatePropagation();if(e.key==='Escape')close.current();else resume.current();};
 document.addEventListener('keydown',keyboard,true);return()=>{document.removeEventListener('keydown',keyboard,true);if(before?.isConnected)before.focus();};},[open,recap?.id]);
 if(!open||!recap||typeof document==='undefined')return null;
 return createPortal(<div className="round-recap-backdrop" data-testid="round-recap-overlay" data-reduced-motion={reduced||motion.instant} onPointerDown={e=>{if(e.target===e.currentTarget)close.current();}}><section className="round-recap-card" role="dialog" aria-modal="true" aria-labelledby={title} ref={dialog} tabIndex={-1} data-recap-game={recap.gameId} data-settlement-phase={phase}>
 <header><div><small>清算回执 <i className="table-result-stamp" aria-hidden="true">已核定</i></small><h2 id={title}>{recap.roundLabel}</h2></div><button aria-label="关闭小轮结算单" onClick={onClose}>关闭 ×</button></header>
 <div className="round-recap-body"><h3>{recap.winnerTitle}</h3><p className="round-recap-reason">{recap.reasonSummary}</p><div className="round-recap-self"><span>你的本轮净变动</span><strong data-testid="round-recap-player-delta">{recap.playerDelta}</strong></div>
 <ul className="round-recap-highlights">{recap.highlights.map(row=><li key={row.actorId} className={`recap-${row.tone}${row.winner?' recap-winner':''}`}><b>{row.winner&&<i aria-label="本轮赢家">胜</i>}{row.name}</b><span>{row.text}</span></li>)}</ul>
 {!!recap.details?.length&&<details className="round-recap-details"><summary>核对结算明细</summary><ul>{recap.details.map((line,i)=><li key={i}>{line}</li>)}</ul></details>}</div>
 <footer><RoundRecapToggle/><button className="round-recap-primary" data-testid="round-recap-continue" onClick={onContinue}>{recap.mode==='banner'?'收起战报':terminal?'确认本局回执':'继续下一轮'} →</button></footer>
 </section></div>,document.body);
}
