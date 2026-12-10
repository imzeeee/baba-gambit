import {MatchRegion} from '../v31/BattleDock';
import {useState} from 'react';
import type {ContactDashboard,HorseDashboard} from './strategicAdapters';

const TRACK_INKS=['var(--riso-red)','var(--riso-blue)','var(--riso-green)','var(--riso-yellow)'];
const number=(n:number)=>Number.isInteger(n)?String(n):n.toFixed(2);
const signed=(n:number)=>`${n>0?'+':''}${number(n)}`;
const changeClass=(n:number)=>n>0?'sv3-up':n<0?'sv3-down':'';

function HorseSprite(){return <svg viewBox="0 0 24 20" aria-hidden="true"><path fill="currentColor" d="M2 6h3V3h3v3h8V2h4v3h3v5h-5v5h-3v5h-3v-7H7v7H4v-7H2z"/><path fill="var(--paper-recess)" d="M18 4h2v2h-2z"/></svg>;}

/** Receives a fair-view DTO, never an engine state. */
export function HorseDashboardPanel({data:d}:{data:HorseDashboard}){
  const [reading,setReading]=useState<number|null>(null);
  const maxRound=d.completedRounds,selected=Math.min(reading??maxRound,maxRound);
  const plot={left:40,right:578,top:18,bottom:180},maxPrice=Math.max(10,...d.tracks.flatMap(t=>t.history.map(h=>h.price)));
  const yMax=Math.ceil(maxPrice/5)*5,x=(r:number)=>plot.left+r/Math.max(1,maxRound)*(plot.right-plot.left),y=(price:number)=>plot.bottom-price/yMax*(plot.bottom-plot.top);
  const ticks=[0,.25,.5,.75,1].map(n=>n*yMax),cashMax=Math.max(1,...d.actors.map(a=>a.cash));
  return <section className="sv3-dashboard sv3-horse-dashboard" aria-label="暗股赛马可视化仪表盘">
    <div className="sv3-panel-title"><h2>四轨实况</h2><span>PUBLIC FEED · 已结算 {maxRound} / 5 轮</span></div>
    <div className="sv3-track-list">{d.tracks.map(t=><div className="sv3-track" key={t.trackIndex} style={{'--track-color':TRACK_INKS[t.trackIndex%4]!} as React.CSSProperties}>
      <div className="sv3-track-label"><b><span className="sv3-rank">{t.rank}</span>{t.trackIndex+1}号 · {t.name}</b><span>{t.position} 格 · 距标尺端 {t.markerRemaining}</span></div>
      <div className="sv3-race-lane" role="meter" aria-label={`${t.name}公开身位`} aria-valuemin={0} aria-valuemax={d.markerEnd} aria-valuenow={t.position}>
        <span className="sv3-race-distance" style={{width:`${t.position/d.markerEnd*100}%`}}/>
        <span className="sv3-horse-sprite" style={{left:`${t.position/d.markerEnd*100}%`}}><HorseSprite/></span><span className="sv3-finish-marker"/>
      </div>
      <div className="sv3-track-intel">{d.ownIntel.filter(i=>i.trackIndex===t.trackIndex).map((i,index)=><span key={index} className={`sv3-intel-chip ${i.certainty.toLowerCase()}`} data-game-tooltip="hud.publicHistory" tabIndex={0} aria-description={`${i.source} · ${i.certainty==='CONFIRMED'?'合法确定情报':i.certainty==='DISPROVED'?'已被公开结果证伪':'尚未核实的传闻'}`}>R{i.round} {signed(i.delta)}格 {i.certainty==='CONFIRMED'?'◆':i.certainty==='DISPROVED'?'×':'?'}</span>)}</div>
    </div>)}</div>
    <MatchRegion target="records"><p className="sv3-caption">0—{d.markerEnd} 为公开身位的动态视觉标尺，标尺端不代表获胜阈值；第5轮按最终距离排名。◆ 你的确定情报　? 合法获取的未核实传闻　× 已证伪</p></MatchRegion>

    <div className="sv3-panel-title"><h2>股价终端</h2><span>第 {selected} 轮读数 · 仅已清算价格</span></div>
    <div className="sv3-price-chart">
      <svg viewBox="0 0 600 212" role="group" aria-label="四赛道已公开股价折线图">
        {ticks.map(t=><g key={t}><line x1={plot.left} x2={plot.right} y1={y(t)} y2={y(t)} className="sv3-gridline"/><text x={plot.left-8} y={y(t)+4} textAnchor="end">{number(t)}</text></g>)}
        {Array.from({length:maxRound+1},(_,r)=><g key={r}><line x1={x(r)} x2={x(r)} y1={plot.top} y2={plot.bottom} className="sv3-gridline vertical"/><text x={x(r)} y={202} textAnchor="middle">R{r}</text></g>)}
        <line x1={x(selected)} x2={x(selected)} y1={plot.top} y2={plot.bottom} className="sv3-readline"/>
        {d.tracks.map(t=><g key={t.trackIndex} style={{color:'var(--ink)'}}><polyline points={t.history.map(p=>`${x(p.round)},${y(p.price)}`).join(' ')} fill="none" stroke={TRACK_INKS[t.trackIndex%4]!} strokeWidth="2.5" strokeDasharray={t.trackIndex===1?'7 3':t.trackIndex===2?'2 3':t.trackIndex===3?'10 3 2 3':undefined}/>
          {t.history.map(p=><g key={p.round}><circle cx={x(p.round)} cy={y(p.price)} r={selected===p.round?5:3} fill={TRACK_INKS[t.trackIndex%4]!}/><circle className="sv3-chart-hit" cx={x(p.round)} cy={y(p.price)} r="9" tabIndex={0} role="button" aria-label={`${t.name}第${p.round}轮股价${p.price}`} onMouseEnter={()=>setReading(p.round)} onFocus={()=>setReading(p.round)} onClick={()=>setReading(p.round)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();setReading(p.round);}}}><title>{`${t.name} · R${p.round} · ${p.price}`}</title></circle></g>)}</g>)}
      </svg>
      <div className="sv3-chart-readout" aria-live="polite">{d.tracks.map(t=><span key={t.trackIndex} style={{color:'var(--ink)'}}><i style={{background:TRACK_INKS[t.trackIndex%4]!}}/>{t.name} <b>{number(t.history.find(h=>h.round===selected)?.price??5)}</b></span>)}</div>
      <div className="sv3-round-selector" aria-label="选择股价读数轮次">{Array.from({length:maxRound+1},(_,r)=><button className={r===selected?'active':''} type="button" key={r} aria-pressed={r===selected} onClick={()=>setReading(r)}>R{r}</button>)}</div>
    </div>

    <div className="sv3-panel-title"><h2>像素行情盘口</h2><span>持仓成本含买入手续费</span></div>
    <div className="sv3-market-grid" role="table" aria-label="公开盘口与个人持仓">{d.tracks.map(t=><div className="sv3-market-card" role="row" key={t.trackIndex} style={{borderTopColor:TRACK_INKS[t.trackIndex%4]!}}>
      <b role="rowheader" style={{color:'var(--ink)'}}>{t.trackIndex+1}号 {t.name}</b>
      <div className="sv3-quote"><strong>{number(t.price)}</strong><span className={changeClass(t.change)}>{t.change>0?'▲':t.change<0?'▼':'▬'} {signed(t.change)} ({signed(t.changePercent)}%)</span></div>
      <dl><div><dt>公开净买盘</dt><dd className={changeClass(t.netBuy)}>{signed(t.netBuy)} 股</dd></div><div><dt>你的持仓</dt><dd>{t.holding} 股</dd></div><div><dt>持仓均价</dt><dd>{t.averageCost===null?'—':number(t.averageCost)}</dd></div><div><dt>浮动盈亏</dt><dd className={changeClass(t.floatingPnl??0)}>{t.floatingPnl===null?'待补成交记录':signed(t.floatingPnl)}</dd></div></dl>
      <div className="sv3-order-heat" role="meter" aria-label={`${t.name}已结算净买盘`} aria-valuemin={-24} aria-valuemax={24} aria-valuenow={t.netBuy}><span style={{left:`${t.netBuy<0?50-Math.min(24,-t.netBuy)/24*50:50}%`,width:`${Math.min(24,Math.abs(t.netBuy))/24*50}%`}} className={t.netBuy<0?'negative':'positive'}/></div>
    </div>)}</div>
    <MatchRegion target="records"><details className="sv3-report"><summary>展开全场公开现金与当前市值</summary><div className="sv3-cash-bars">{d.actors.map(a=><div key={a.id}><span>{a.name}</span><div className="sv3-bar-track"><i style={{width:`${Math.max(0,a.cash)/cashMax*100}%`}}/></div><b>{a.cash}</b><small>市值 {a.marketValue} · ◇{a.pieces}</small></div>)}</div><p className="sv3-caption">市值按当前公开股价计算；终局兑付另按赛道名次。浮盈不含未来卖出手续费，卖出保留剩余持仓均价。</p></details></MatchRegion>
  </section>;
}

export function ContactDashboardPanel({data:d}:{data:ContactDashboard}){
  const [selected,setSelected]=useState<string|null>(null),active=d.nodes.find(n=>n.id===selected),node=(id:string)=>d.nodes.find(n=>n.id===id)!;
  return <section className="sv3-dashboard sv3-contact-dashboard" aria-label="潜伏接触公开关系网">
    <div className="sv3-panel-title"><h2>接触链监控</h2><span>{d.nodes.length} 人 / 初始秘密载体 {d.initialCarrierCount} 名</span></div>
    <div className="sv3-contact-layout"><div className="sv3-contact-map">
      <svg viewBox="0 0 360 330" role="group" aria-label="已结算轮次的公开环形接触网">
        <circle cx="180" cy="165" r="118" className="sv3-contact-orbit"/>
        {d.links.map(l=>{const a=node(l.a),b=node(l.b),dim=active&&!([l.a,l.b].includes(active.id));return <g key={`${l.a}-${l.b}`} className={`${l.playerLinked?'player-path':'public-path'} ${dim?'dim':''}`}><line x1={a.x} y1={a.y} x2={b.x} y2={b.y} strokeWidth={1.5+l.count*1.2}><title>{`${a.name} ↔ ${b.name} · ${l.count}次 · R${l.rounds.join('/R')}`}</title></line><rect x={(a.x+b.x)/2-10} y={(a.y+b.y)/2-8} width="20" height="16"/><text x={(a.x+b.x)/2} y={(a.y+b.y)/2+4} textAnchor="middle">{l.count}</text></g>;})}
        {!d.links.length&&<text x="180" y="165" textAnchor="middle" className="sv3-empty-text">等待公开接触记录</text>}
        {d.nodes.map(n=><g key={n.id} className={`sv3-contact-node ${n.isViewer?'self':''} ${active?.id===n.id?'selected':''}`} tabIndex={0} role="button" aria-label={`${n.name}，公开接触${n.contacts}次${n.test?`，第${n.test.round}轮已检测`:''}`} onMouseEnter={()=>setSelected(n.id)} onClick={()=>setSelected(n.id)} onFocus={()=>setSelected(n.id)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();setSelected(n.id);}}}>
          {n.test&&<circle cx={n.x} cy={n.y} r="29" className={`sv3-tested-ring ${n.test.positive?'positive':'negative'} ${n.test.stale?'stale':''}`}><title>{`你的合法检测：R${n.test.round} ${n.test.positive?'阳性':'当时阴性'}${n.test.stale?'；旧结果不代表当前健康':''}`}</title></circle>}
          <circle cx={n.x} cy={n.y} r="23"/><text x={n.x} y={n.y-2} textAnchor="middle">{n.name}</text><text x={n.x} y={n.y+12} textAnchor="middle" className="sv3-node-count">{n.isViewer?'你 · ':''}{n.contacts} 次</text>
        </g>)}
      </svg>
      <div className="sv3-contact-legend"><span><i className="self-line"/>你的公开路径</span><span><i/>其他公开接触</span><span>数字＝接触次数</span></div>
    </div><div className="sv3-contact-notes"><h3>{active?`${active.name} / 公开履历`:'点击节点追踪路径'}</h3>
      {active?<><dl><div><dt>公开接触</dt><dd>{active.contacts} 次</dd></div><div><dt>公开得分变动合计</dt><dd>{signed(active.score)}</dd></div><div><dt>主动独处</dt><dd>{active.aloneRounds.length?active.aloneRounds.map(r=>`R${r}`).join(' / '):'无'}</dd></div><div><dt>未配对轮空</dt><dd>{active.byeRounds.length?active.byeRounds.map(r=>`R${r}`).join(' / '):'无'}</dd></div></dl>
        {active.ownState&&<p className="sv3-private-note">你的私密回执：{active.ownState==='INFECTED'?'已感染':'健康'}，以本轮已收到的通知为准。</p>}
        {active.test?<p className="sv3-private-note">你的检测：R{active.test.round} {active.test.positive?'阳性':'当时阴性'}。{active.test.stale?'这是旧检测；阴性不能保证现在安全。':'只代表检测当刻。'}</p>:!active.isViewer&&<p className="sv3-caption">感染状态未确认；连线仅表示公开接触，不代表传播。</p>}
      </>:<p className="sv3-caption">已结算 {d.completedRounds} 轮。尚未揭晓的邀约与拒绝不会绘入监控网。点击角色可查看独处、轮空与已获检测。</p>}
      <button type="button" className="button" onClick={()=>setSelected(null)} disabled={!active}>显示全部公开路径</button>
    </div></div>
    <MatchRegion target="records"><div className="sv3-contact-cards">{d.nodes.map(n=><button type="button" key={n.id} className={`sv3-contact-card ${n.isViewer?'self':''}`} onClick={()=>setSelected(n.id)} aria-pressed={active?.id===n.id}><b>{n.name}{n.isViewer?' · 你':''}</b><span>{n.contacts} 次接触 · 独处 {n.aloneRounds.length}</span><small>{n.ownState?`私密回执：${n.ownState==='INFECTED'?'已感染':'健康'}`:n.test?`检测 R${n.test.round} · ${n.test.positive?'阳性':'当时阴性'}${n.test.stale?'（旧）':''}`:'感染状态：未确认'}</small></button>)}</div></MatchRegion>
    <p className="sv3-caption">绿色连线只标记你的接触路径。节点外环仅来自你付费获得的检测；未确认角色统一中性显示，不能据此判定感染。</p>
  </section>;
}
