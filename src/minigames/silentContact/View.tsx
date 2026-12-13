import {setAiTimeout,clearAiTimeout} from '../../tempo/timers';
import GameTooltip from '../../components/GameTooltip';
import {MatchRegion} from '../../v31/BattleDock';
import {useEffect,useRef,useState} from 'react';
import type {MainMatchPluginProps} from '../../types/mainMatch';
import type {TableSignalKind} from '../../m2/types';
import {acceptedRuntime} from '../../v2/pluginRuntime';
import {createTrackedRng} from '../../v2/random';
import TacticalSignals from '../../m2/TacticalSignals';
import {canSendSignal,signalAllies,sendMatchSignal,restoreSignalUi,revealedBetrayalLines,type MatchSignalUi} from '../../m2/matchTactics';
import PixelAvatar from '../../components/pixel/PixelAvatar';
import {getContestantPresentation} from '../../data/npcs';
import {playSfx} from '../../utils/sfx';
import {ContactDashboardPanel} from '../../v3/StrategicPanels';
import {buildContactDashboard,buildContactLedgerFrame} from '../../v3/strategicAdapters';
import BehaviorLedger from '../../v3/BehaviorLedger';
import {createSilentContact,prepareContactRound,setContactTarget,lockContactChoice,incomingContactInvitations,respondToContactInvitations,resolveContactRound,advanceContactRound,canTestContact,testContact,getSilentContactResult,validateSilentContactRuntime,type SilentContactState} from './engine';

export default function SilentContactView(props:MainMatchPluginProps) {
  const [saved]=useState(()=>acceptedRuntime(props.runtime,'silentContact',props.matchId,v=>validateSilentContactRuntime(v,props.players,props.matchId)));
  const [rng]=useState(()=>createTrackedRng(props.rngSeed??1,saved?.rngStep??0));
  const [s,set]=useState<SilentContactState>(()=>saved?structuredClone(saved.state) as SilentContactState:createSilentContact({...props,contracts:props.secretContracts},rng.next));
  const live=useRef(s),completed=useRef(false);
  const [signalUi,setSignalUi]=useState(()=>restoreSignalUi(saved?.ui?.tableSignals));const signals=useRef(signalUi);
  const [notice,setNotice]=useState(''),[selectedTest,setSelectedTest]=useState('');
  const human=s.players.find(p=>p.isHuman)!;
  const name=(id:string)=>s.players.find(p=>p.id===id)?.name??id;
  function checkpoint(next:SilentContactState){props.onRuntimeChange?.({pluginId:'silentContact',matchId:props.matchId,state:next,rngStep:rng.getStep(),profileDelta:{},ui:{tableSignals:signals.current}});}
  function update(next:SilentContactState){live.current=next;checkpoint(next);set(next);}
  function signalUpdate(next:MatchSignalUi){signals.current=next;setSignalUi(next);}
  function act(fn:(state:SilentContactState)=>SilentContactState){try{update(fn(live.current));setNotice('');playSfx('click');}catch(e){setNotice(e instanceof Error?e.message:'操作未完成。');}}
  function signal(targetId:string,kind:TableSignalKind){try{const sent=sendMatchSignal(live.current,signals.current,targetId,kind,rng.next);signalUpdate(sent.ui);update(sent.state);props.onTableSignal?.(sent.feedback);playSfx('click');}catch(e){setNotice(String(e));}}
  function dismiss(all=false){signalUpdate({...signals.current,highlight:all?[]:signals.current.highlight.slice(3)});checkpoint(live.current);}
  useEffect(()=>{checkpoint(live.current);},[]);
  useEffect(()=>{
    if(s.status!=='AWAITING_REVEAL')return;
    const timer=setAiTimeout(()=>{if(live.current!==s)return;const next=resolveContactRound(s),fresh=next.breaches.slice(s.breaches.length);
      if(fresh.length)signalUpdate({...signals.current,highlight:revealedBetrayalLines(next,fresh)});update(next);playSfx('reveal');},650, 'reveal');
    return()=>clearAiTimeout(timer);
  },[s]);
  useEffect(()=>{if(s.status==='FINISHED'&&!signalUi.highlight.length&&!completed.current){completed.current=true;props.onComplete(getSilentContactResult(s));}},[s,signalUi.highlight.length,props.onComplete]);
  const draft=s.drafts[human.id]??null;
  const previousPartners=s.history.at(-1)?.pairs.filter(pair=>pair.includes(human.id)).flatMap(pair=>pair.filter(id=>id!==human.id))??[];
  const testTargets=[...new Set([draft,s.choices[human.id],...previousPartners].filter((id):id is string=>typeof id==='string'))];
  const testTarget=testTargets.includes(selectedTest)?selectedTest:testTargets[0]??'';
  const latestTest=s.tests[human.id]?.[testTarget];
  const incoming=incomingContactInvitations(s,human.id),last=s.history.at(-1);
  function probe(){try{const next=testContact(live.current,human.id,testTarget);if(!props.onBurnPiece(human.id,`CONTACT_TEST:${s.round}`)){setNotice('匹斯支付未成功，没有执行检测。');return;}update(next);setNotice('已烧1匹斯。检测结果只对你可见，本轮不能重复检测。');playSfx('chip');}catch(e){setNotice(e instanceof Error?e.message:'检测失败。');}}
  return <div className="main-plugin m4-contact">
    <MatchRegion target="records"><div className="main-header"><div><span className="section-label">MAIN MATCH / SILENT CONTACT</span><h1>潜伏接触</h1></div><span>第 {s.round} / 5 轮</span></div></MatchRegion>
    <MatchRegion target="records"><details className="sv3-rule-summary"><summary>接触与阵营排名规则速览</summary>
    <p className="main-help">本场 {s.players.length} 人，初始秘密载体 {s.players.length>=7?2:1} 名。接触必须双方同意，每人每轮最多一次，各得3分；带毒会传播，新感染仅本人下轮收到通知。</p>
    <p className="main-help">连续主动独处从第2轮起每轮扣1分；尝试邀约但未配对的轮空不扣分。全场接触少于2次，终局另扣2分。先排健康者积分，再排感染者积分＋每次传播2分；全员感染时初始载体优先，同组同分按编号。</p>
    </details></MatchRegion>
    <ContactDashboardPanel data={buildContactDashboard(s,human.id)}/>
    <BehaviorLedger frame={buildContactLedgerFrame(s,human.id)}/>
    <p className="main-notice" aria-label="你的私密感染状态">私密回执 / 第{s.round}轮：你目前{s.knownInfected[human.id]?'已感染':'健康'}。{s.status==='ROUND_RESULT'?'本轮变化暂未通知，请等到下轮。':'其他人的感染状态仍然保密。'}</p>
    {props.m2Enabled&&<TacticalSignals allies={signalAllies(s)} players={s.players} ui={signalUi} enabled={canSendSignal(s,signalUi)} onSignal={signal} onDismiss={()=>dismiss()} onDismissAll={()=>dismiss(true)}/>}
    <MatchRegion target="records"><details className="sv3-report"><summary>参赛者公开积分与匹斯明细</summary><div className="main-roster">{s.players.map(p=><div className="main-player" key={p.id}><PixelAvatar seed={p.avatarSeed} name={p.name} emotion={p.emotion} accent={getContestantPresentation(p.id).accent}/><b>{p.name}</b><span>{s.scores[p.id]}分 · ◇{p.pieces.length}</span><small>公开接触 {s.contactCounts[p.id]} 次</small></div>)}</div></details></MatchRegion>
    {s.status==='DECLARE'&&<section className="main-decision"><h2>本轮接触准备</h2><p>可先向盟友发送暗语。每轮轮换匹配顺序，互相邀约优先，避免固定编号长期占先。</p><button data-game-tooltip={"silentContact.start"} className="button primary" onClick={()=>act(st=>prepareContactRound(st,rng.next))}>开启本轮接触邀约</button></section>}
    {s.status==='CHOOSING'&&<section className="main-decision"><h2>选择拟邀约对象或独处</h2><label className="season-field">拟邀约对象<select data-game-tooltip={"silentContact.invite"} aria-label="潜伏接触邀约对象" value={draft??'SOLO'} onChange={event=>act(st=>setContactTarget(st,human.id,event.target.value==='SOLO'?null:event.target.value))}><option value="SOLO">独处：不主动接触</option>{s.players.filter(p=>!p.isHuman).map(p=><option key={p.id} value={p.id}>{p.name} · 对你信任 {s.relationships[p.id]?.[human.id]?.trust??0}</option>)}</select></label>
      <p>发送邀请不保证配对。若有人主动邀请你，你仍可明确接受其中一人或全部拒绝。</p>
      <button data-game-tooltip={"silentContact.invite"} className="button primary" onClick={()=>act(st=>lockContactChoice(st,human.id,st.drafts[human.id]??null,rng.next))}>{draft?'发送邀约，等待回应':'确认本轮独处意向'}</button>
    </section>}
    {s.status==='RESPONDING'&&<section className="main-decision"><h2>有人向你发出接触邀约</h2><p>接受其中一人将替换原来的邀约，并拒绝其余来邀；也可全部拒绝，保留原邀约。所有配对仍需双方同意。</p>
      {s.choices[human.id]&&<p className="main-notice">你的原邀约：{name(s.choices[human.id]!)} · {s.responses[`${human.id}>${s.choices[human.id]}`]?'对方已接受':'对方已拒绝'}。</p>}
      <div className="main-actions">{incoming.map(id=><button data-game-tooltip={"silentContact.accept"} key={id} className="button" onClick={()=>act(st=>respondToContactInvitations(st,human.id,id))}>接受 {name(id)} 的邀约</button>)}<button data-game-tooltip={"silentContact.accept"} className="button primary" onClick={()=>act(st=>respondToContactInvitations(st,human.id,null))}>拒绝全部来邀，保留原计划</button></div>
    </section>}
    {['CHOOSING','RESPONDING'].includes(s.status)&&<section className="main-decision"><h3>私密检测 · 每轮一次</h3><p>仅限上轮与你接触的人，或本轮拟邀约对象。当前 ◇{human.pieces.length} · 本轮{s.testRounds[human.id]?.includes(s.round)?'已检测':'尚未检测'}。</p>
      <div className="main-actions"><GameTooltip tooltip={"silentContact.detect"} unavailable={(!testTargets.length)?("只可检测规则允许的邀约或上轮接触对象，每轮限一次且需持有匹斯。"):undefined}><select aria-label="潜伏接触检测对象" value={testTarget} disabled={!testTargets.length} onChange={event=>setSelectedTest(event.target.value)}>{testTargets.map(id=><option key={id} value={id}>{name(id)}</option>)}</select></GameTooltip><GameTooltip tooltip={"silentContact.detect"} unavailable={(props.modifier?.disablePieceBurn || !canTestContact(s,human.id,testTarget))?((props.modifier?.disablePieceBurn)?"本轮词条禁止烧匹斯":"只可检测规则允许的邀约或上轮接触对象，每轮限一次且需持有匹斯。"):undefined}><button className="button burn-button" disabled={props.modifier?.disablePieceBurn || !canTestContact(s,human.id,testTarget)} onClick={probe}>烧1匹斯 · 私密检测接触风险</button></GameTooltip></div>
      {latestTest&&<p className="main-notice" role="status">第{latestTest.round}轮检测 / {name(testTarget)}：{latestTest.infected?'感染阳性':'当时健康'}。{latestTest.round<s.round?'旧阴性结果不能保证现在安全。':'本轮检测有效。'}</p>}
    </section>}
    {s.status==='AWAITING_REVEAL'&&<p className="main-notice">邀约与回应已经封存，正在统一裁决接触链…</p>}
    {last&&['ROUND_RESULT','FINISHED'].includes(s.status)&&<section className="main-round-result"><MatchRegion target="records"><details className="sv3-report"><summary>第 {last.round} 轮公开接触链 · 展开精简战报</summary><p>{last.summary}</p><div className="m3-results">{last.pairs.map(([a,b])=><div key={`${a}-${b}`}><b>{name(a)} ↔ {name(b)}</b><span>双方各得3分</span></div>)}</div><p>未配对轮空：{last.byes.map(name).join('、')||'无'}；主动独处：{last.aloneIds.map(name).join('、')||'无'}。</p></details></MatchRegion>{s.status==='ROUND_RESULT'&&<button data-round-continue className="button primary" disabled={!!signalUi.highlight.length} onClick={()=>act(advanceContactRound)}>读取下轮通知，继续接触实验</button>}</section>}
    {s.history.length>0&&<MatchRegion target="records"><details className="main-help"><summary>查看历轮公开接触链</summary>{s.history.map(h=><p key={h.round}>R{h.round}：{h.pairs.map(([a,b])=>`${name(a)}↔${name(b)}`).join('；')||'无人成功配对'}。</p>)}</details></MatchRegion>}
    {notice&&<p className="main-notice" role="status">{notice}</p>}
  </div>;
}
