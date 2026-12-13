import {setAiTimeout,clearAiTimeout} from '../../tempo/timers';
import GameTooltip from '../../components/GameTooltip';
import {MatchRegion} from '../../v31/BattleDock';
import {useEffect,useRef,useState} from 'react';
import type {MainMatchPluginProps} from '../../types/mainMatch';
import type {TableSignalKind} from '../../m2/types';
import {createTrackedRng} from '../../v2/random';
import {acceptedRuntime} from '../../v2/pluginRuntime';
import TacticalSignals from '../../m2/TacticalSignals';
import {canSendSignal,signalAllies,sendMatchSignal,restoreSignalUi,revealedBetrayalLines,type MatchSignalUi} from '../../m2/matchTactics';
import PixelAvatar from '../../components/pixel/PixelAvatar';
import {getContestantPresentation} from '../../data/npcs';
import {playSfx} from '../../utils/sfx';
import {HorseDashboardPanel} from '../../v3/StrategicPanels';
import {buildHorseDashboard,buildHorseLedgerFrame} from '../../v3/strategicAdapters';
import BehaviorLedger from '../../v3/BehaviorLedger';
import {HORSE_TRACKS,HORSE_PAYOUTS,createDarkHorse,prepareHorseOrders,lockHorseOrder,resolveHorseRound,advanceHorseRound,setHorseShareMode,burnHorseIntel,canBurnHorseIntel,horsePeekCandidates,isHorseOrderLegal,getDarkHorseResult,validateDarkHorseRuntime,type DarkHorseState,type HorseOrder} from './engine';

export default function DarkHorseView(props:MainMatchPluginProps){
  const [saved]=useState(()=>acceptedRuntime(props.runtime,'darkHorseRace',props.matchId,v=>validateDarkHorseRuntime(v,props.players,props.matchId)));
  const [rng]=useState(()=>createTrackedRng(props.rngSeed??1,saved?.rngStep??0));
  const [s,set]=useState<DarkHorseState>(()=>saved?structuredClone(saved.state) as DarkHorseState:createDarkHorse({...props,contracts:props.secretContracts},rng.next));
  const live=useRef(s),done=useRef(false);const [ui,setUi]=useState(()=>restoreSignalUi(saved?.ui?.tableSignals)),signals=useRef(ui);
  const [order,setOrder]=useState<HorseOrder>({trade:'HOLD',trackIndex:0,quantity:0,pushTrack:0,push:0});const [peek,setPeek]=useState(''),[notice,setNotice]=useState('');
  const human=s.players.find(p=>p.isHuman)!,last=s.history.at(-1),peekList=horsePeekCandidates(s,human.id),peekId=peekList.find(e=>e.id===peek)?.id??peekList[0]?.id??'';
  function checkpoint(next:DarkHorseState){props.onRuntimeChange?.({pluginId:'darkHorseRace',matchId:props.matchId,state:next,rngStep:rng.getStep(),profileDelta:{},ui:{tableSignals:signals.current}});}
  function update(next:DarkHorseState){live.current=next;checkpoint(next);set(next);}
  function signalUpdate(next:MatchSignalUi){signals.current=next;setUi(next);}
  function act(fn:(state:DarkHorseState)=>DarkHorseState){try{update(fn(live.current));setNotice('');playSfx('click');}catch(e){setNotice(e instanceof Error?e.message:'指令无效。');}}
  function send(id:string,kind:TableSignalKind){try{const sent=sendMatchSignal(live.current,signals.current,id,kind,rng.next);signalUpdate(sent.ui);update(sent.state);props.onTableSignal?.(sent.feedback);playSfx('click');}catch(e){setNotice(String(e));}}
  function dismiss(all=false){signalUpdate({...signals.current,highlight:all?[]:signals.current.highlight.slice(3)});checkpoint(live.current);}
  useEffect(()=>{checkpoint(live.current);},[]);
  useEffect(()=>{if(s.status!=='AWAITING_REVEAL')return;const timer=setAiTimeout(()=>{if(live.current!==s)return;const next=resolveHorseRound(s),fresh=next.breaches.slice(s.breaches.length);if(fresh.length)signalUpdate({...signals.current,highlight:revealedBetrayalLines(next,fresh)});update(next);playSfx('reveal');},650, 'reveal');return()=>clearAiTimeout(timer);},[s]);
  useEffect(()=>{if(s.status==='FINISHED'&&!ui.highlight.length&&!done.current){done.current=true;props.onComplete(getDarkHorseResult(s));}},[s,ui.highlight.length,props.onComplete]);
  function burn(){try{const next=burnHorseIntel(live.current,human.id,peekId);if(!props.onBurnPiece(human.id,`HORSE_INTEL:${s.round}`)){setNotice('支付失败，未读取情报。');return;}update(next);playSfx('chip');setNotice('已烧1匹斯。秘密读取的事件已加入你的情报册，本轮不可再次付费。');}catch(e){setNotice(String(e));}}
  const patchOrder=(patch:Partial<HorseOrder>)=>setOrder(old=>({...old,...patch}));
  return <div className="main-plugin m4-horse"><MatchRegion target="records"><div className="main-header"><div><span className="section-label">MAIN MATCH / DARK HORSE RACE</span><h1>暗股赛马</h1></div><span>第 {s.round} / 5 轮</span></div></MatchRegion>
    <MatchRegion target="records"><details className="sv3-rule-summary"><summary>交易与兑付规则速览</summary>
    <p className="main-help">四轨五轮，基础推进2＋本轮隐藏事件（−2～＋4）＋所有推马筹码。每人每轮仅一笔买／卖／持有指令；交易每笔手续费1，统一成交价＝上轮价＋净买盘（最多±3、底价2）。不能同轮反向或重复交易。</p>
    <p className="main-help">终局按距离排名，每股兑付 {HORSE_PAYOUTS.join(' / ')}，赛道同距按轨号。最终现金＋持股兑付排名，同分按参赛编号。烧1匹斯每轮限一次，仅自己获得指定未知事件；赛季币与临时现金独立。</p>
    </details></MatchRegion>
    <HorseDashboardPanel data={buildHorseDashboard(s,human.id)}/>
    <BehaviorLedger frame={buildHorseLedgerFrame(s,human.id)}/>
    {props.m2Enabled&&<TacticalSignals allies={signalAllies(s)} players={s.players} ui={ui} enabled={canSendSignal(s,ui)} onSignal={send} onDismiss={()=>dismiss()} onDismissAll={()=>dismiss(true)}/>}
    <section className="main-decision" aria-label="你的私密赛道情报"><MatchRegion target="records"><details className="sv3-report"><summary>你的私密情报册 · 赛道上已挂载合法标记</summary><p className="main-help">只有“系统发放／付费核验”为确定消息。其他来源仅为对方声称；相应轮次揭晓前无法核实。</p>
      {s.intel[human.id]!.map((item,index)=><p key={`${item.id}-${index}`} className="main-notice">R{item.round} · {HORSE_TRACKS[item.trackIndex]} · {item.delta>=0?'+':''}{item.delta}格 · 来源：{item.sourceId==='SYSTEM'?'系统发放':item.sourceId==='BURN'?'付费核验':s.players.find(p=>p.id===item.sourceId)?.name??'赛前传闻'}</p>)}
      </details></MatchRegion>
      {s.status==='DECLARE'&&s.round===1&&s.contracts.some(c=>c.members.includes(human.id)&&c.tactical?.type==='horse_intel')&&<label><input data-game-tooltip={"darkHorseRace.lie"} type="checkbox" checked={s.shareModes[human.id]==='LIE'} onChange={e=>act(st=>setHorseShareMode(st,human.id,e.target.checked?'LIE':'TRUTH'))}/>向情报互换盟友谎报本条消息（揭晓时将构成背刺）</label>}
    </section>
    {s.status==='DECLARE'&&<section className="main-decision"><h2>盘口准备</h2><p>封存前仍可递暗语。首轮先交换约定的消息，之后各自落单。</p><button data-game-tooltip={"darkHorseRace.lock"} className="button primary" onClick={()=>act(st=>prepareHorseOrders(st,rng.next))}>准备本轮盘口</button></section>}
    {s.status==='CHOOSING'&&<section className="main-decision"><h2>锁定唯一一笔交易与推马</h2><p className="main-notice">现金 {s.cash[human.id]} · 赛季匹斯 ◇{human.pieces.length} · 买入需预留最高涨3的成交价及手续费，卖出仅限此前已有持股。</p>
      <div className="main-actions"><label>交易<select data-game-tooltip={"darkHorseRace.trade"} aria-label="赛马交易方向" value={order.trade} onChange={e=>patchOrder({trade:e.target.value as HorseOrder['trade'],quantity:e.target.value==='HOLD'?0:1})}><option value="HOLD">持有／不交易</option><option value="BUY">买入</option><option value="SELL">卖出／砸盘</option></select></label>
        <label>股份赛道<select data-game-tooltip={"darkHorseRace.trade"} aria-label="赛马交易赛道" value={order.trackIndex} onChange={e=>patchOrder({trackIndex:Number(e.target.value)})}>{HORSE_TRACKS.map((name,i)=><option key={name} value={i}>{name}</option>)}</select></label>
        <label>股数<GameTooltip tooltip={"darkHorseRace.trade"} unavailable={(order.trade==='HOLD')?("当前选择了持有，无需填写买卖股数。"):undefined}><input aria-label="赛马交易股数" type="number" min={order.trade==='HOLD'?0:1} max={order.trade==='HOLD'?0:3} step={1} disabled={order.trade==='HOLD'} value={order.quantity} onChange={e=>patchOrder({quantity:Number(e.target.value)})}/></GameTooltip></label></div>
      <div className="main-actions"><label>推马赛道<select data-game-tooltip={"darkHorseRace.push"} aria-label="赛马推动赛道" value={order.pushTrack} onChange={e=>patchOrder({pushTrack:Number(e.target.value)})}>{HORSE_TRACKS.map((name,i)=><option key={name} value={i}>{name}</option>)}</select></label><label>投放筹码<input data-game-tooltip={"darkHorseRace.push"} aria-label="赛马推动筹码" type="number" min={0} max={3} step={1} value={order.push} onChange={e=>patchOrder({push:Number(e.target.value)})}/></label></div>
      <div className="main-actions"><select data-game-tooltip={"darkHorseRace.peek"} aria-label="赛马秘密情报对象" value={peekId} onChange={e=>setPeek(e.target.value)}>{peekList.map(e=><option key={e.id} value={e.id}>R{e.round} · {HORSE_TRACKS[e.trackIndex]} · 未知事件</option>)}</select><GameTooltip tooltip={"darkHorseRace.peek"} unavailable={(props.modifier?.disablePieceBurn || !canBurnHorseIntel(s,human.id))?((props.modifier?.disablePieceBurn)?"本轮词条禁止烧匹斯":"授权窗口未开启、本局读取次数已用尽或匹斯不足。"):undefined}><button className="button burn-button" disabled={props.modifier?.disablePieceBurn || !canBurnHorseIntel(s,human.id)} onClick={burn}>烧1匹斯 · 秘密窥探赛道事件</button></GameTooltip><GameTooltip tooltip={"darkHorseRace.lock"} unavailable={(!isHorseOrderLegal(s,human.id,order))?("当前交易或推马数量超出筹码、持仓或单轮交易边界。"):undefined}><button className="button primary" disabled={!isHorseOrderLegal(s,human.id,order)} onClick={()=>act(st=>lockHorseOrder(st,human.id,order))}>封存本轮交易与推马</button></GameTooltip></div>
      {!isHorseOrderLegal(s,human.id,order)&&<p className="main-notice">请检查股数、已有持股及现金；买入需预留最坏成交价和手续费，每轮仅能提交一次。</p>}
    </section>}
    {s.status==='AWAITING_REVEAL'&&<p className="main-notice">交易均已封存，等待统一清算与事件揭晓…</p>}
    {last&&['ROUND_RESULT','FINISHED'].includes(s.status)&&<section className="main-round-result"><MatchRegion target="records"><details className="sv3-report"><summary>第{last.round}轮盘口已揭晓 · 展开精简战报</summary><p>{last.summary}</p>{last.events.map(e=><p key={e.id}>{HORSE_TRACKS[e.trackIndex]} 实际事件：{e.delta>=0?'+':''}{e.delta}</p>)}<p className="main-help">持股、交易与现金已公开，后续事件继续保密。</p></details></MatchRegion>{s.status==='ROUND_RESULT'&&<button data-round-continue className="button primary" disabled={ui.highlight.length>0} onClick={()=>{setOrder({trade:'HOLD',trackIndex:0,quantity:0,pushTrack:0,push:0});act(advanceHorseRound);}}>进入下一轮赛马</button>}</section>}
    <MatchRegion target="records"><details className="sv3-report"><summary>参赛者公开持仓明细</summary><div className="main-roster">{s.players.map(p=><div className="main-player" key={p.id}><PixelAvatar seed={p.avatarSeed} emotion={p.emotion} name={p.name} accent={getContestantPresentation(p.id).accent}/><b>{p.name}</b><span>现金 {s.cash[p.id]} · 净值 {s.scores[p.id]}</span><small>持股 {s.shares[p.id]!.join(' / ')}</small></div>)}</div></details></MatchRegion>
    {notice&&<p className="main-notice" role="status">{notice}</p>}
  </div>;
}
