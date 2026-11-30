import type {getMinorityControlView} from './control';
import type {CSSProperties} from 'react';
type Data=ReturnType<typeof getMinorityControlView>;
const badge=(value:string)=>value==='A'?'公开喊 A':value==='B'?'公开喊 B':value==='SWAYING'?'动摇中':'沉默观望';
export default function MinorityControlBoard({data,humanId}:{data:Data;humanId:string}){
  const point=(id:string)=>{const index=data.seats.findIndex(s=>s.id===id),columns=data.seats.length>4?4:data.seats.length;return {x:(index%columns+.5)/columns*100,y:(Math.floor(index/columns)+.5)/(data.seats.length>4?2:1)*100};};
  return <section className="minority-political-panel" aria-label="少数决公开盘面"><header><h2>席间风向</h2><span>表态可以变，暗票不外露</span></header><div className="minority-political-seats" style={{'--political-columns':Math.min(4,data.seats.length)} as CSSProperties}>
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="minority-hedge-lines" aria-hidden="true">{data.hedges.filter(h=>h.status==='ACCEPTED').map(h=>{const a=point(humanId),b=point(h.targetId);return <line key={h.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y}/>;})}</svg>
    {data.seats.map(seat=><article key={seat.id} className={`minority-political-seat badge-${seat.declaration}`}><b>{seat.name}{seat.id===humanId?' · 你':''}</b><span className="minority-declaration-badge">{badge(seat.declaration)}</span>{seat.boughtSide&&<small className="minority-vote-lock">◆ 已买票锁 {seat.boughtSide}</small>}{data.hedges.some(h=>h.targetId===seat.id&&h.status==='ACCEPTED')&&<small className="minority-hedge-mark">⇄ 对冲 · 承诺投 {data.hedges.find(h=>h.targetId===seat.id)!.humanSide==='A'?'B':'A'}</small>}</article>)}
  </div><p>连线是约定，不是验票。只有已买通的一票会严格锁住。</p></section>;
}
