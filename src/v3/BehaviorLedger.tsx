import {createContext,useContext,useMemo,useState,type ReactNode} from 'react';
import {aggregateLedger,type LedgerFrame,type LedgerKind} from './ledger';
import {useMindReading} from './psychology/context';
import {MatchRegion} from '../v31/BattleDock';

const HistoryContext=createContext<readonly LedgerFrame[]>([]);
export function LedgerHistoryProvider({frames,children}:{frames:readonly LedgerFrame[];children:ReactNode}){return <HistoryContext.Provider value={frames}>{children}</HistoryContext.Provider>;}
const labels:Record<LedgerKind,string>={bid:'公开报价',bet:'公开下注',raise:'公开加注',fold:'弃牌',alone:'独处',plunder:'掠夺',cooperate:'共筑',vote:'已知投票',pact_kept:'核实履约',pact_broken:'公开违约',chips:'临时筹码',pieces:'匹斯',play:'公开出牌',contact:'接触',capture:'吃子／翻色',guess:'推理尝试'};
function Trend({values,label}:{values:number[];label:string}){
  if(!values.length)return <span className="v3-ledger-empty">尚无公开记录</span>;
  const low=Math.min(0,...values),high=Math.max(1,...values),range=high-low||1;
  const points=values.map((v,i)=>`${4+i*152/Math.max(1,values.length-1)},${27-(v-low)*23/range}`).join(' ');
  return <svg className="v3-ledger-trend" viewBox="0 0 160 32" role="img" aria-label={`${label}：${values.join('、')}`}><title>{`${label}：${values.join('、')}`}</title><path d="M4 28H156" className="v3-chart-grid"/><polyline points={points} fill="none" stroke="currentColor" strokeWidth="2"/>{values.map((v,i)=><circle key={i} cx={4+i*152/Math.max(1,values.length-1)} cy={27-(v-low)*23/range} r="2"/>)}</svg>;
}
export default function BehaviorLedger({frame,humanId='human'}:{frame?:LedgerFrame;humanId?:string}){
  const history=useContext(HistoryContext),[open,setOpen]=useState(false),[selected,setSelected]=useState('all');
  const mind=useMindReading();
  const frames=useMemo(()=>frame?[...history.filter(f=>f.matchId!==frame.matchId),frame]:[...history],[history,frame]);
  const summaries=useMemo(()=>open?aggregateLedger(frames):[],[frames,open]);
  const others=summaries.filter(s=>s.actor.id!==humanId),visible=selected==='all'?others:others.filter(s=>s.actor.id===selected);
  const pieceMax=Math.max(1,...others.map(s=>s.pieces.at(-1)??0));
  return <MatchRegion target="ledger"><details className="v3-ledger" aria-label="行为履历面板" onToggle={e=>setOpen(e.currentTarget.open)}><summary><span>行为履历面板</span><small>{history.length?'累计公开记录':'当前单局'} · 点击展开／收起</small></summary>{open&&<div className="v3-ledger-body">
    <p className="v3-data-note">只记已经发生的事。暗票、底牌与未证实的身份仍是空白；筹码起落，以当时留下的账为准。</p>
    <label className="v3-ledger-filter">履历对象<select aria-label="行为履历对象" value={selected} onChange={e=>setSelected(e.target.value)}><option value="all">全部对手</option>{others.map(s=><option key={s.actor.id} value={s.actor.id}>{s.actor.name}</option>)}</select></label>
    {(mind.clues.length>0||mind.notes.length>0)&&<section className="mind-ledger-observations" aria-label="已获读心与习惯笔记"><h3>已获取的生理线索与观察笔记</h3><ol>{mind.clues.filter(c=>selected==='all'||c.actorId===selected).map(c=><li key={c.id}><b>{c.actorName} · R{c.round} · {c.kind==='INSIGHT'?'主动洞察':'语言试探'}</b><small>估测约{c.estimatedBpm} BPM · {c.physicalTell}</small>{c.behavioralHint}{c.reply&&<small>回应：“{c.reply}”</small>}</li>)}{mind.notes.filter(n=>selected==='all'||n.actorId===selected).map(n=><li key={`${n.actorId}:${n.id}`}><b>{n.actorName} · {n.title}</b><small>{n.samples>=2?`${n.samples}次核实观察`:'人物档案交叉线索'}</small>{n.text}</li>)}</ol></section>}
    {!visible.length&&<p className="v3-ledger-empty">尚无可观察的对手记录。</p>}
    <div className="v3-ledger-grid">{visible.map(s=><article className="v3-ledger-actor" key={s.actor.id}><header><b>{s.actor.name}</b><small>{s.events.filter(e=>!['pieces','chips'].includes(e.kind)).length} 条行为记录</small></header>
      <div className="v3-ledger-counts">{(['bid','raise','fold','alone','plunder','cooperate','pact_kept','pact_broken'] as const).map(kind=><span key={kind}>{labels[kind]}<b>{s.counts[kind]??0}</b></span>)}</div>
      <div className="v3-ledger-metrics"><div><small>公开报价走势</small><Trend values={s.bids} label={`${s.actor.name}报价`}/></div><div><small>公开下注走势</small><Trend values={s.bets} label={`${s.actor.name}下注`}/></div><div><small>临时筹码变动</small><Trend values={s.chips} label={`${s.actor.name}临时筹码`}/></div><div><small>匹斯账目</small><Trend values={s.pieces} label={`${s.actor.name}匹斯`}/></div></div>
      {s.pieces.length>0&&<div className="v3-ledger-resource"><span>当前可见 ◇{s.pieces.at(-1)}</span><i style={{width:`${Math.max(0,(s.pieces.at(-1)??0)/pieceMax*100)}%`}}/></div>}
      <details className="v3-ledger-events"><summary>最近已观测事实</summary><ul>{s.events.filter(e=>!['pieces','chips'].includes(e.kind)).slice(-8).map((e,i)=><li key={`${e.id}-${i}`}>R{e.round} · {labels[e.kind]}{e.value!==undefined?` ${e.value}`:''}{e.label?` · ${e.label}`:''}</li>)}</ul></details>
    </article>)}</div></div>}</details></MatchRegion>;
}
