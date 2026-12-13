import {setAiTimeout,clearAiTimeout} from '../../tempo/timers';
import GameTooltip from '../../components/GameTooltip';
import {MatchRegion} from '../../v31/BattleDock';
import {useRevealGate} from '../../v3/presentation/revealGate';
import {modifierInitialResource} from '../../m6/modifiers';
import {useState,useRef,useEffect} from 'react';
import type {MinigamePluginProps} from '../../types/minigame';
import {acceptedRuntime} from '../../v2/pluginRuntime';
import {createTrackedRng} from '../../v2/random';
import {createIndianPoker,validateIndianPokerRuntime,getIndianPokerObservation,choosePokerAction,applyPokerAction,advancePokerRound,resolvePokerTiebreak,canProbePoker,probeIndianPoker,getIndianPokerResult,pokerLimits,type IndianPokerState,type PokerAction} from './engine';
import PixelAvatar from '../../components/pixel/PixelAvatar';
import {getContestantPresentation} from '../../data/npcs';
import {playSfx} from '../../utils/sfx';
import {PokerDashboard} from '../../v3/DeathPanels';
import {buildPokerDashboard,buildPokerLedgerFrame} from '../../v3/deathAdapters';
import BehaviorLedger from '../../v3/BehaviorLedger';
export function IndianPokerHistory({state:s}:{state:IndianPokerState}){
  return <details><summary>公开回收牌与下注历史</summary>{s.history.map(h=><p key={h.round}>第{h.round}局 · {h.foldedId?'弃牌收池，未摊暗牌封存':s.players.map(p=>`${p.name}:${h.cards[p.id]}`).join(' / ')} · {h.actions.map(a=>`${s.players.find(p=>p.id===a.actorId)!.name} ${a.kind} ${a.amount}`).join('，')}</p>)}</details>;
}
export default function IndianPokerView(props:MinigamePluginProps){
  const gate=useRevealGate();const id=props.matchId??'practice-poker';const [saved]=useState(()=>acceptedRuntime(props.runtime,'indianPoker',id,v=>validateIndianPokerRuntime(v,props.players,id)));
  const [rng]=useState(()=>createTrackedRng(props.rngSeed??1,saved?.rngStep??0));
  const [s,set]=useState<IndianPokerState>(()=>saved?structuredClone(saved.state) as IndianPokerState:createIndianPoker({...props,matchId:id},rng.next));
  const current=useRef(s),done=useRef(false);const [raise,setRaise]=useState(1),[notice,setNotice]=useState('');
  const human=s.players.find(p=>p.isHuman)!,npc=s.players.find(p=>!p.isHuman)!;
  const humanTurn=s.status==='PLAYING'&&s.turn===human.id,limits=pokerLimits(s,human.id);
  const checkpoint=(next:IndianPokerState)=>props.onRuntimeChange?.({pluginId:'indianPoker',matchId:id,state:next,rngStep:rng.getStep(),profileDelta:{}});
  function update(next:IndianPokerState){const before=current.current;const publish=()=>{if(current.current!==before)return;current.current=next;checkpoint(next);set(next);};if(next.history.length>before.history.length||next.status==='FINISHED'&&before.status!=='FINISHED')gate.defer(`${id}:poker:${next.round}:${next.history.length}:${next.status}`,'盲牌与底池即将揭晓',publish);else publish();}
  function act(fn:(state:IndianPokerState)=>IndianPokerState){if(gate.pending())return;try{update(fn(current.current));setNotice('');if(!gate.pending())playSfx('card');}catch(e){setNotice(e instanceof Error?e.message:'行动无效。');}}
  useEffect(()=>{checkpoint(current.current);},[]);
  useEffect(()=>{if(s.status!=='PLAYING'||s.turn===human.id)return;const timer=setAiTimeout(()=>{if(current.current!==s)return;act(st=>applyPokerAction(st,npc.id,choosePokerAction(getIndianPokerObservation(st,npc.id),npc,rng.next)));},600);return()=>clearAiTimeout(timer);},[s]);
  useEffect(()=>{if(s.status==='FINISHED'&&!done.current){done.current=true;props.onComplete(getIndianPokerResult(s));}},[s,props.onComplete]);
  function probe(kind:'PARITY'|'BAND'){try{const next=probeIndianPoker(current.current,human.id,kind);if(!props.onBurnPiece(human.id,`IP_PROBE:${s.round}`)){setNotice('未支付成功，未探测牌面。');return;}update(next);playSfx('chip');}catch(e){setNotice(String(e));}}
  const play=(action:PokerAction)=>act(st=>applyPokerAction(st,human.id,action));const last=s.history.at(-1);
  return <section className="main-plugin m3-death"><MatchRegion target="records"><div className="main-header"><div><span className="section-label">DEATH MATCH / INDIAN POKER</span><h1>印第安扑克</h1></div><span>第 {s.round} / 8 局</span></div></MatchRegion>
    <MatchRegion target="records"><p className="main-help">每人{modifierInitialResource(20,props.modifier)}临时筹码，每局底注1。只能看对方牌，自己牌面隐藏；每轮加注最多4次、每次1–5，金额不超过双方可匹配余额。10号牌弃牌额外赔3，余额不足按实际赔付。八局比筹码；同分公开抽取两张不重复牌加赛。</p></MatchRegion>
    {s.modifier&&<p className="main-notice">本场词条：{s.modifier.name}</p>}
    <MatchRegion target="records"><div className="m3-duel-faces">{[human,npc].map(p=><article key={p.id}><PixelAvatar seed={p.avatarSeed} name={p.name} emotion={p.emotion} accent={getContestantPresentation(p.id).accent}/><h2>{p.name}</h2><span>筹码 {s.chips[p.id]} · 匹斯 ◇{p.pieces.length}</span></article>)}</div></MatchRegion>
    <PokerDashboard data={buildPokerDashboard(s)}/><BehaviorLedger frame={buildPokerLedgerFrame(s)}/>
    {s.status==='PLAYING'&&<section className="main-decision"><h2>{humanTurn?'轮到你决策':'对手正在观察你的明牌…'}</h2><p>需要跟注 {limits.toCall}。他的牌也背向本人。明牌、弃牌与下注，才是桌上留下的线索。</p><div className="main-actions"><GameTooltip tooltip={"indianPoker.check"} unavailable={(!humanTurn||!!limits.toCall)?((!humanTurn)?"仅限己方行动回合":(!!limits.toCall)?"尚有待跟金额，不能过牌":(!limits.toCall)?"没有待跟金额，可选择过牌":"当前步骤尚未完成，请核对本项的使用条件。"):undefined}><button className="button" disabled={!humanTurn||!!limits.toCall} onClick={()=>play({kind:'CHECK'})}>过牌</button></GameTooltip><GameTooltip tooltip={"indianPoker.call"} unavailable={(!humanTurn||!limits.toCall)?((!humanTurn)?"仅限己方行动回合":(!limits.toCall)?"没有待跟金额，可选择过牌":"没有合法的待跟金额。"):undefined}><button className="button primary" disabled={!humanTurn||!limits.toCall} onClick={()=>play({kind:'CALL'})}>跟注 {limits.toCall}</button></GameTooltip><GameTooltip tooltip={"indianPoker.fold"} unavailable={(!humanTurn)?((!humanTurn)?"仅限己方行动回合":"当前步骤尚未完成，请核对本项的使用条件。"):undefined}><button className="button" disabled={!humanTurn} onClick={()=>play({kind:'FOLD'})}>弃牌</button></GameTooltip></div>
      <label className="season-field">加注筹码<input data-game-tooltip={"indianPoker.raise"} aria-label="扑克加注额度" type="number" min={1} max={Math.max(1,limits.maxRaise)} value={raise} onChange={e=>setRaise(Number(e.target.value))}/></label><GameTooltip tooltip={"indianPoker.raise"} unavailable={(!humanTurn||s.raises>=4||raise>limits.maxRaise||raise<1||!Number.isInteger(raise))?((!humanTurn)?"仅限己方行动回合":(!Number.isInteger(raise))?"加注必须是合法整数":(s.raises>=4)?"本手4次加注次数已用尽":"筹码不足以完成该加注，或额度超出本手合法上限。"):undefined}><button className="button" disabled={!humanTurn||s.raises>=4||raise>limits.maxRaise||raise<1||!Number.isInteger(raise)} onClick={()=>play({kind:'RAISE',amount:raise})}>加注并施压</button></GameTooltip>
      <div className="main-actions"><GameTooltip tooltip={"indianPoker.parity"} unavailable={(props.modifier?.disablePieceBurn || !canProbePoker(s,human.id))?((props.modifier?.disablePieceBurn)?"本轮词条禁止烧匹斯":"当前步骤尚未完成，请核对本项的使用条件。"):undefined}><button className="button burn-button" disabled={props.modifier?.disablePieceBurn || !canProbePoker(s,human.id)} onClick={()=>probe('PARITY')}>烧1匹斯 · 探测自身奇偶</button></GameTooltip><GameTooltip tooltip={"indianPoker.band"} unavailable={(props.modifier?.disablePieceBurn || !canProbePoker(s,human.id))?((props.modifier?.disablePieceBurn)?"本轮词条禁止烧匹斯":"当前步骤尚未完成，请核对本项的使用条件。"):undefined}><button className="button burn-button" disabled={props.modifier?.disablePieceBurn || !canProbePoker(s,human.id)} onClick={()=>probe('BAND')}>烧1匹斯 · 探测自身区间</button></GameTooltip></div>
      {s.hints[human.id]&&<p className="main-notice">仅你可读的合法探测：{s.hints[human.id]!.value}。本轮不能再次支付。</p>}
    </section>}
    {last&&s.status!=='PLAYING'&&<div className="main-round-result"><h2>{last.winnerId?s.players.find(p=>p.id===last.winnerId)!.name+'拿下底池':'同点，退还各自下注'}</h2><p>{last.foldedId?'弃牌收池，未摊开的暗牌继续封存。':`公开回收牌：${s.players.map(p=>`${p.name} ${last.cards[p.id]}`).join(' / ')}`}{last.penalty?` · 弃牌额外赔付${last.penalty}筹码`:''}</p>{s.status==='ROUND_RESULT'&&<button className="button primary" data-round-continue="true" onClick={()=>act(advancePokerRound)}>发下一局盲牌</button>}</div>}
    {s.status==='TIEBREAK'&&<button className="button primary" onClick={()=>act(st=>resolvePokerTiebreak(st,rng.next))}>筹码平局，进行公开抽牌加赛</button>}
    {notice&&<p className="main-notice" role="status">{notice}</p>}
    <MatchRegion target="records"><IndianPokerHistory state={s}/></MatchRegion>
  </section>;
}
