import {useState} from 'react';
import type {PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import {loopholeOptions,type LoopholeContext,type LoopholeAction} from './loopholes';
import {isLoopholeKnown,type BookState} from './rulebook';

export default function LoopholePanel({runtime,context,book,onExecute,notice}:{runtime:PluginRuntimeSnapshot;context:LoopholeContext;book:BookState;onExecute:(action:LoopholeAction)=>void;notice:string}) {
  const [target,setTarget]=useState(''),[eventId,setEventId]=useState(''),[lie,setLie]=useState(false),[side,setSide]=useState<'A'|'B'>('A'),[ownBid,setOwnBid]=useState('0');
  const options=loopholeOptions(runtime,context);
  if(!options.length)return null;
  return <details className="loophole-console"><summary>条款战术 / {options[0]!.name}</summary><p>这些操作仍须满足字面规则。可自行尝试；标亮规则书盲区或找到线索后可查看完整操作说明。</p>{options.map(option=>{
    const selected=option.targets.some(t=>t.id===target)?target:option.targets[0]?.id;
    const selectedEvent=option.events?.some(e=>e.id===eventId)?eventId:option.events?.[0]?.id;
    return <section key={option.gameId}><h3>{option.name}</h3>{isLoopholeKnown(book,option.gameId)&&<p>{option.description}</p>}
      {option.targets.length>0&&<label>交涉对象<select aria-label="条款战术对象" value={selected??''} onChange={e=>setTarget(e.target.value)}>{option.targets.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label>}
      {option.gameId==='blindAuction'&&<label>我的拟价（仅展示，尚未扣标）<input aria-label="暗标互亮我的拟价" type="number" min="0" max="1000" step="1" value={ownBid} onChange={e=>setOwnBid(e.target.value)}/></label>}
      {!!option.events?.length&&<label>自有合法情报<select aria-label="公开喊单情报" value={selectedEvent??''} onChange={e=>setEventId(e.target.value)}>{option.events.map(event=><option key={event.id} value={event.id}>{event.label}</option>)}</select></label>}
      {option.gameId==='darkHorseRace'&&<label><input type="checkbox" checked={lie} onChange={e=>setLie(e.target.checked)}/>反向喊单（假消息，揭穿后反噬）</label>}
      {option.gameId==='minorityGame'&&<label>自己站队<select aria-label="交叉对冲自身阵营" value={side} onChange={e=>setSide(e.target.value as 'A'|'B')}><option>A</option><option>B</option></select></label>}
      <button className="button" disabled={!option.enabled} onClick={()=>onExecute({gameId:option.gameId,targetId:selected,eventId:selectedEvent,lie,side,...(option.gameId==='blindAuction'?{ownBid:ownBid.trim()===''?Number.NaN:Number(ownBid)}:{})})}>执行 · {option.name}</button>
      {option.reason&&<p className="v2-help">{option.reason}</p>}{option.readings?.map((line,i)=><p key={i} className="loophole-reading">{line}</p>)}
    </section>;
  })}{notice&&<p role="status" className="loophole-notice">{notice}</p>}</details>;
}
