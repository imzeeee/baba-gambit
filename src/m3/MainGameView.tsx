import {setAiTimeout,clearAiTimeout} from '../tempo/timers';
import GameTooltip from '../components/GameTooltip';
import {MatchRegion} from '../v31/BattleDock';
import {useEffect,useRef,useState} from 'react';
import type {MainMatchPluginProps} from '../types/mainMatch';
import {createTrackedRng} from '../v2/random';
import {acceptedRuntime} from '../v2/pluginRuntime';
import {createNewMain,prepareNewMain,lockNewMain,resolveNewMain,advanceNewMain,burnNewMain,canBurnNewMain,getNewMainResult,validateNewMainRuntime,COMMONS_LABELS,type NewMainId,type NewMainState,type MainChoice} from './mainEngine';
import {COMMONS_META,MEAN_META} from './metadata';
import TacticalSignals from '../m2/TacticalSignals';
import {canSendSignal,signalAllies,sendMatchSignal,restoreSignalUi,revealedBetrayalLines,type MatchSignalUi} from '../m2/matchTactics';
import type {TableSignalKind} from '../m2/types';
import PixelAvatar from '../components/pixel/PixelAvatar';
import {getContestantPresentation} from '../data/npcs';
import {playSfx} from '../utils/sfx';
import {CommonsPanel,GoldenPanel} from '../v3/MainPanels';
import {buildCommonsDashboard,buildGoldenDashboard,buildCommonsLedgerFrame,buildGoldenLedgerFrame} from '../v3/mainAdapters';
import BehaviorLedger from '../v3/BehaviorLedger';

export default function MainGameView(props:MainMatchPluginProps&{gameId:NewMainId}) {
  const [saved]=useState(()=>acceptedRuntime(props.runtime,props.gameId,props.matchId,v=>validateNewMainRuntime(v,props.players,props.matchId)&&v.gameId===props.gameId));
  const [random]=useState(()=>createTrackedRng(props.rngSeed??1,saved?.rngStep??0));
  const [s,set]=useState<NewMainState>(()=>saved?structuredClone(saved.state) as NewMainState:createNewMain(props.gameId,{...props,contracts:props.secretContracts}));
  const live=useRef(s),done=useRef(false);
  const [signalUi,setSignalUi]=useState(()=>restoreSignalUi(saved?.ui?.tableSignals));const signals=useRef(signalUi);
  const [choice,setChoice]=useState<MainChoice>(props.gameId==='commonsPlunder'?'BUILD':32);
  const [target,setTarget]=useState(props.players.find(p=>!p.isHuman)?.id??'');const [notice,setNotice]=useState('');
  const human=s.players.find(p=>p.isHuman)!;const meta=s.gameId==='commonsPlunder'?COMMONS_META:MEAN_META;
  function checkpoint(next:NewMainState){props.onRuntimeChange?.({pluginId:props.gameId,matchId:props.matchId,state:next,rngStep:random.getStep(),profileDelta:{},ui:{tableSignals:signals.current}});}
  function update(next:NewMainState){live.current=next;checkpoint(next);set(next);}
  function signalUpdate(ui:MatchSignalUi){signals.current=ui;setSignalUi(ui);}
  function act(fn:(state:NewMainState)=>NewMainState){try{update(fn(live.current));setNotice('');playSfx('click');}catch(e){setNotice(e instanceof Error?e.message:'操作无效。');}}
  function signal(id:string,kind:TableSignalKind){try{const sent=sendMatchSignal(live.current,signals.current,id,kind,random.next);signalUpdate(sent.ui);update(sent.state);props.onTableSignal?.(sent.feedback);playSfx('click');}catch(e){setNotice(String(e));}}
  function dismiss(all=false){signalUpdate({...signals.current,highlight:all?[]:signals.current.highlight.slice(3)});checkpoint(live.current);}
  useEffect(()=>{checkpoint(live.current);},[]);
  useEffect(()=>{if(s.status!=='AWAITING_REVEAL')return;const timer=setAiTimeout(()=>{
    if(live.current!==s)return;const next=resolveNewMain(s);const fresh=next.breaches.slice(s.breaches.length);
    if(fresh.length)signalUpdate({...signals.current,highlight:revealedBetrayalLines(next,fresh)});update(next);playSfx('reveal');
  },650);return()=>clearAiTimeout(timer);},[s]);
  useEffect(()=>{if(s.status==='FINISHED'&&!signalUi.highlight.length&&!done.current){done.current=true;props.onComplete(getNewMainResult(s));}},[s,signalUi.highlight.length,props.onComplete]);
  const burn=()=>{try{const next=burnNewMain(live.current,human.id,target);if(!props.onBurnPiece(human.id,s.gameId==='commonsPlunder'?'CPL_PROTECT':'MEAN_PEEK')){setNotice('支付未成功，未启用特权。');return;}update(next);playSfx('chip');setNotice(s.gameId==='commonsPlunder'?'已烧1匹斯，本轮共筑收益防单人掠夺。':'已烧1匹斯；只能看到区间，可调整后最终封存一次。');}catch(e){setNotice(String(e));}};
  const last=s.history.at(-1),fog=s.modifier?.hideMidStats&&s.status!=='FINISHED';
  return <div className="main-plugin m3-main"><MatchRegion target="records"><div className="main-header"><div><span className="section-label">MAIN MATCH / {s.gameId==='commonsPlunder'?'COMMONS PLUNDER':'GOLDEN MEAN'}</span><h1>{meta.name}</h1></div><span>第 {s.round} / {s.maxRounds} 轮</span></div></MatchRegion>
    <MatchRegion target="records"><p className="main-help">{meta.ruleSummary}</p></MatchRegion>{s.modifier&&<p className="main-notice">本场词条：{s.modifier.name} · {s.modifier.description}</p>}
    {s.gameId==='commonsPlunder'?<CommonsPanel data={buildCommonsDashboard(s)}/>:<GoldenPanel data={buildGoldenDashboard(s)}/>}
    <BehaviorLedger frame={s.gameId==='commonsPlunder'?buildCommonsLedgerFrame(s,human.id):buildGoldenLedgerFrame(s,human.id)} humanId={human.id}/>
    {s.gameId==='commonsPlunder'?<MatchRegion target="records"><p className="main-help">共筑池 = 人数×4＋⌊人数²/2⌋，整数平分，余数按参赛编号补齐；单个掠夺者拿走未保护份额。多人掠夺得0，共筑收益保留。积分第一获胜，同分按编号。</p></MatchRegion>:<MatchRegion target="records"><p className="main-help">第1轮允许撞数；第2轮起重复数字全部失效；第3轮起精确命中得2分，否则最近者各得1分。全员无效则本轮0分，照常推进。常规场人数保持不变。</p></MatchRegion>}
    {props.m2Enabled&&<TacticalSignals allies={signalAllies(s)} players={s.players} ui={signalUi} enabled={canSendSignal(s,signalUi)} onSignal={signal} onDismiss={()=>dismiss()} onDismissAll={()=>dismiss(true)}/>}
    <MatchRegion target="records"><div className="main-roster">{s.players.map(p=><div className="main-player" key={p.id}><PixelAvatar seed={p.avatarSeed} emotion={p.emotion} name={p.name} accent={getContestantPresentation(p.id).accent}/><b>{p.name}</b><span>{fog?'积分遮蔽':`${s.scores[p.id]} 分`} · ◇{p.pieces.length}</span><small>{s.status==='CHOOSING'&&!p.isHuman?'已封存':s.status==='AWAITING_REVEAL'?'等待揭晓':'公开积分'}</small></div>)}</div></MatchRegion>
    {s.status==='DECLARE'&&<section className="main-decision"><h2>本轮策略准备</h2><p>只在封存前递暗语；你的选择仍压在封条之下。</p><button data-game-tooltip={s.gameId==='commonsPlunder'?'commonsPlunder.start':'goldenMean.start'} className="button primary" onClick={()=>act(st=>prepareNewMain(st,random.next))}>开始本轮秘密决策</button></section>}
    {s.status==='CHOOSING'&&<section className="main-decision"><h2>{s.gameId==='commonsPlunder'?'选择你的资源策略':'提交你的整数'}</h2>{s.gameId==='commonsPlunder'?<div className="main-actions">{(['FARM','BUILD','RAID'] as const).map(c=><button data-game-tooltip={`commonsPlunder.${c}`} key={c} className={`button ${choice===c?'primary':''}`} aria-pressed={choice===c} onClick={()=>setChoice(c)}>{COMMONS_LABELS[c]}</button>)}</div>:<label className="season-field">秘密数字<input data-game-tooltip={"goldenMean.number"} aria-label="黄金均数秘密数字" type="number" min={0} max={100} step={1} value={Number(choice)} onChange={e=>setChoice(Number(e.target.value))}/></label>}
      <div className="main-actions">{s.gameId==='goldenMean'&&<select data-game-tooltip={"goldenMean.target"} aria-label="均数窥探对象" value={target} onChange={e=>setTarget(e.target.value)}>{s.players.filter(p=>!p.isHuman).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>}<GameTooltip tooltip={s.gameId==='commonsPlunder'?'commonsPlunder.burn':'goldenMean.burn'} unavailable={(props.modifier?.disablePieceBurn || !canBurnNewMain(s,human.id))?((props.modifier?.disablePieceBurn)?"本轮词条禁止烧匹斯":"当前步骤尚未完成，请核对本项的使用条件。"):undefined}><button className="button burn-button" disabled={props.modifier?.disablePieceBurn || !canBurnNewMain(s,human.id)} onClick={burn}>{s.gameId==='commonsPlunder'?'烧1匹斯 · 本轮共筑保护':'烧1匹斯 · 窥探区间并改价'}</button></GameTooltip><GameTooltip tooltip={s.gameId==='commonsPlunder'?'commonsPlunder.lock':'goldenMean.lock'} unavailable={(s.gameId==='goldenMean'&&(!Number.isInteger(choice)||Number(choice)<0||Number(choice)>100))?("当前步骤尚未完成，请核对本项的使用条件。"):undefined}><button className="button primary" disabled={s.gameId==='goldenMean'&&(!Number.isInteger(choice)||Number(choice)<0||Number(choice)>100)} onClick={()=>act(st=>lockNewMain(st,human.id,choice))}>最终封存，等待裁决</button></GameTooltip></div>
      {s.peek[human.id]&&<p className="main-notice">合法透视：{s.players.find(p=>p.id===s.peek[human.id]!.targetId)?.name} · {s.peek[human.id]!.band}</p>}
    </section>}
    {s.status==='AWAITING_REVEAL'&&<p className="main-notice">全员选择已封存，等待统一揭晓…</p>}
    {last&&['ROUND_RESULT','FINISHED'].includes(s.status)&&<section className="main-round-result"><MatchRegion target="records"><details className="v3-compact-report"><summary>第 {last.round} 轮已揭晓 · 展开公开战报</summary><p>{fog?'迷雾遮蔽本轮得分，终场将公开全部账本。':last.summary}</p><div className="m3-results">{s.players.map(p=><div key={p.id}><b>{p.name}</b><span>{s.gameId==='commonsPlunder'?COMMONS_LABELS[last.choices[p.id] as keyof typeof COMMONS_LABELS]:String(last.choices[p.id])}</span><span>{fog?'得分遮蔽':`+${last.gains[p.id]} 分`}</span></div>)}</div></details></MatchRegion>{s.status==='ROUND_RESULT'&&<button data-round-continue className="button primary" disabled={!!signalUi.highlight.length} onClick={()=>act(advanceNewMain)}>进入下一轮</button>}</section>}
    {notice&&<p className="main-notice" role="status">{notice}</p>}
  </div>;
}
