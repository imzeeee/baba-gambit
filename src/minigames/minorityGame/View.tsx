import {latestLoophole} from '../../v3/intrigue/loopholeTypes';
import { useEffect, useRef, useState } from 'react';
import PixelAvatar from '../../components/pixel/PixelAvatar';
import {MinorityPanel} from '../../v3/MainPanels';
import {buildMinorityDashboard,buildMinorityLedgerFrame,readOwnMinorityVotes} from '../../v3/mainAdapters';
import BehaviorLedger from '../../v3/BehaviorLedger';
import { getContestantPresentation } from '../../data/npcs';
import type { MainMatchPluginProps } from '../../types/mainMatch';
import { playSfx } from '../../utils/sfx';
import { createTrackedRng } from '../../v2/random';
import { acceptedRuntime, validateMinorityRuntime } from '../../v2/pluginRuntime';
import TacticalSignals from '../../m2/TacticalSignals';
import { activeTactic, canSendSignal, revealedBetrayalLines, restoreSignalUi, sendMatchSignal, signalAllies } from '../../m2/matchTactics';
import type { TableSignalKind } from '../../m2/types';
import {
  advanceMinorityRound, assignedCoopSide, burnGhostVote, createMinorityGame, declareMinorityRound,
  getMinorityPublicView, getMinorityResult, lockMinorityVotes, resolveMinorityRound,
  type MinorityState, type VoteSide,
} from './engine';

export default function MinorityGameView(props: MainMatchPluginProps) {
  const [saved] = useState(() => acceptedRuntime(props.runtime, 'minorityGame', props.matchId, (value) => validateMinorityRuntime(value, props.players, props.matchId)));
  const [random] = useState(() => createTrackedRng(props.rngSeed ?? 0, saved?.rngStep ?? 0));
  const rng = props.rngSeed === undefined && !props.m2Enabled ? undefined : random.next;
  const [state, setState] = useState<MinorityState>(() => saved ? structuredClone(saved.state) as MinorityState : createMinorityGame({
    players: props.players, relationships: props.relationships, contracts: props.secretContracts,
    socialSignals: props.socialSignals, day: props.day, matchId: props.matchId,
    allowExpandedPlayers: props.difficulty !== undefined, difficulty: props.difficulty, profileSnapshot: props.profileSnapshot, m2Enabled: props.m2Enabled,
  }));
  const [signalUi, setSignalUi] = useState(() => restoreSignalUi(saved?.ui?.tableSignals));
  const signalCurrent = useRef(signalUi);
  const latest = useRef(state);
  const completed = useRef(false);
  const ownVotes = useRef(readOwnMinorityVotes(saved?.ui?.minorityOwnVotes));
  const profile = useRef({ votesCast: 0, declarationsMade: 0, bluffOpportunities: 0, bluffsAttempted: 0, ...saved?.profileDelta });
  const [declaration, setDeclaration] = useState<VoteSide>('A');
  const [vote, setVote] = useState<VoteSide>('A');
  const [notice, setNotice] = useState('');
  const human = state.players.find((player) => player.isHuman)!;
  const humanActive = state.activeIds.includes(human.id);
  const hedge=latestLoophole(state,'minorityGame',state.round),pledged=hedge?.humanId===human.id?hedge.side:undefined,actualVote=pledged??vote;
  const visible = getMinorityPublicView(state, human.id);
  const last = visible.history.at(-1);
  const ownContracts = state.contracts.filter((contract) => contract.members.includes(human.id)
    && contract.dayCreated === state.day && !contract.isBroken && contract.scope === 'COOP_VOTE'
    && contract.members.every((id) => state.activeIds.includes(id)) && activeTactic(contract, state.round, state.m2Enabled));

  function checkpoint(next: MinorityState) { props.onRuntimeChange?.({pluginId: 'minorityGame', matchId: props.matchId, state: next, rngStep: random.getStep(), profileDelta: {...profile.current}, ui: {tableSignals: signalCurrent.current,minorityOwnVotes:ownVotes.current}}); }
  function update(next: MinorityState) { latest.current = next; checkpoint(next); setState(next); }
  function updateSignalUi(next: typeof signalUi) { signalCurrent.current = next; setSignalUi(next); }
  function signal(targetId: string, kind: TableSignalKind) {
    if (!canSendSignal(latest.current, signalCurrent.current)) return;
    const sent = sendMatchSignal(latest.current, signalCurrent.current, targetId, kind, random.next);
    updateSignalUi(sent.ui); update(sent.state); props.onTableSignal?.(sent.feedback); playSfx('click');
  }
  useEffect(() => { checkpoint(latest.current); }, []);
  function act(apply: (current: MinorityState) => MinorityState) {
    try { update(apply(latest.current)); setNotice(''); playSfx('click'); }
    catch (error) { setNotice(error instanceof Error ? error.message : '操作未完成。'); playSfx('error'); }
  }

  useEffect(() => {
    if (state.phase !== 'REVEAL') return;
    const timer = window.setTimeout(() => {
      if (latest.current !== state) return;
      const next = resolveMinorityRound(state);
      const newBreaches = next.breaches.slice(state.breaches.length);
      if (state.m2Enabled && newBreaches.length) updateSignalUi({...signalCurrent.current, highlight: revealedBetrayalLines(next, newBreaches)});
      update(next);
      playSfx('reveal');
    }, 800);
    return () => window.clearTimeout(timer);
  }, [state]);

  useEffect(() => {
    if (state.phase !== 'FINISHED' || completed.current || signalUi.highlight.length) return;
    completed.current = true;
    props.onComplete({ ...getMinorityResult(state), profileDelta: { ...profile.current } });
  }, [state, props.onComplete, signalUi.highlight.length]);

  function ghost(side: VoteSide) {
    const current = latest.current;
    if (current.phase !== 'VOTE' || !current.activeIds.includes(human.id) || current.ghostUsed.includes(human.id)
      || current.votes[human.id] || current.players.find((player) => player.id === human.id)!.pieces.length === 0) return;
    if (!props.onBurnPiece(human.id, 'MINORITY_GHOST')) { setNotice('匹斯不足或本局特权已使用，未投放幽灵票。'); playSfx('error'); return; }
    update(burnGhostVote(current, human.id, side));
    setNotice(`已烧毁 1 枚匹斯，向 ${side} 投放幽灵票。身份不会公开。`);
    playSfx('chip');
  }

  return <div className="main-plugin minority-plugin">
    <div className="main-header"><div><span className="section-label">MAIN MATCH / MINORITY GAME</span><h1>少数决</h1></div><span>第 {state.round} 轮 · {state.activeIds.length} 人留场</span></div>
    <p className="main-help">先公开表态，再匿名投票。严格少数方晋级，剩余 1–2 人获胜；本小游戏出局不等于赛季淘汰。平票或空边重投一次，连续僵持按匹斯少者、参赛编号依次移除一人。</p>
    <MinorityPanel data={buildMinorityDashboard(state,human.id,ownVotes.current)}/>
    <BehaviorLedger frame={buildMinorityLedgerFrame(state,human.id,ownVotes.current)} humanId={human.id}/>
    {props.difficulty === 'rookie' && <p className="main-notice">观摩提示：公开表态不是实际票。尝试判断哪一侧人数更少；全员同侧和平票都不能直接获胜。</p>}
    {!humanActive && <p className="main-notice">你已退出本场少数决，仍保留赛季存活资格。请继续旁观，待主赛确定排名与淘汰赛名单。</p>}
    {ownContracts.map((contract) => <p className="main-notice" key={contract.id}>联合投票约定：你投 {assignedCoopSide(state, contract, human.id)}；与{state.players.find((player) => contract.members.includes(player.id) && player.id !== human.id)!.name}{state.m2Enabled && contract.tactical?.type === 'vote_sync' ? '同投约定阵营' : state.m2Enabled && contract.tactical?.type === 'target_focus' ? '按约定侧投票，并以公开表态误导目标' : '分投两侧，争取至少一人晋级'}。真实暗票始终保密。</p>)}
    {props.m2Enabled && <TacticalSignals allies={signalAllies(state)} players={state.players} ui={signalUi} enabled={canSendSignal(state, signalUi)} onSignal={signal} onDismiss={() => {updateSignalUi({...signalCurrent.current, highlight: signalCurrent.current.highlight.slice(3)}); checkpoint(latest.current);}} onDismissAll={() => {updateSignalUi({...signalCurrent.current, highlight: []}); checkpoint(latest.current);}} />}

    <div className="main-roster">{state.players.map((player) => <div key={player.id} className={`main-player ${!state.activeIds.includes(player.id) ? 'main-player-out' : ''}`}>
      <PixelAvatar seed={player.avatarSeed} emotion={player.emotion} name={player.name} accent={getContestantPresentation(player.id).accent} />
      <b>{player.name}</b><span>{state.activeIds.includes(player.id) ? '留场' : '本场出局'} · {state.scores[player.id]} 分</span>
      <small>{visible.declarations[player.id] && state.activeIds.includes(player.id) ? `公开表态 ${visible.declarations[player.id]}` : '尚未表态'}</small>
      <small>◇ {player.pieces.length} 匹斯</small>
    </div>)}</div>

    {state.phase === 'DECLARE' && <section className="main-decision">
      <h2>{humanActive ? '你的公开表态' : '继续观察下一轮表态'}</h2>
      {humanActive && <div className="main-actions">{(['A', 'B'] as VoteSide[]).map((side) => <button key={side} className={`button ${declaration === side ? 'primary' : ''}`} aria-pressed={declaration === side} onClick={() => { setDeclaration(side); playSfx('click'); }}>公开宣称 {side}</button>)}</div>}
      <button className="button primary" onClick={() => act((current) => declareMinorityRound(current, humanActive ? declaration : undefined, rng))}>{humanActive ? '公开表态，进入匿名投票' : '继续旁观：公开表态'}</button>
    </section>}

    {state.phase === 'VOTE' && <section className="main-decision">
      <h2>{humanActive ? '你的匿名选择' : '其他参赛者即将秘密锁票'}</h2>
      <p className="main-help">公开表态可能是谎言。系统只公布总票数，不公布个人投票或幽灵票投放者。</p>
      {humanActive && <>
        {pledged&&<p className="main-notice">交叉对冲已签：你依约投{pledged}，盟友投相反阵营。最终实际匹斯收益按约分配；本轮不能单方撤销。</p>}
        <div className="main-actions">{(['A', 'B'] as VoteSide[]).map((side) => <button key={side} className={`button ${actualVote === side ? 'primary' : ''}`} disabled={Boolean(pledged)} aria-pressed={actualVote === side} onClick={() => { setVote(side); playSfx('click'); }}>匿名投 {side}</button>)}</div>
        <div className="main-actions">{(['A', 'B'] as VoteSide[]).map((side) => <button key={side} className="button burn-button" disabled={props.modifier?.disablePieceBurn || human.pieces.length === 0 || visible.ownGhostUsed} onClick={() => ghost(side)}>向 {side} 投幽灵票 · ◇1</button>)}</div>
        <p className="main-help">{visible.ownGhostUsed ? '本场幽灵票特权已用尽。' : '幽灵票计入阵营总票数，每场限一次；空阵营不能凭幽灵票获胜。'}</p>
      </>}
      <button className="button primary" onClick={() => act((current) => {
        const active = current.activeIds.includes(human.id);
        const next = lockMinorityVotes(current, active ? actualVote : undefined, rng);
        if (active) {
          ownVotes.current=[...ownVotes.current.filter(v=>v.round!==current.round),{round:current.round,side:next.votes[human.id]!}];
          profile.current.votesCast++;
          profile.current.declarationsMade++;
          profile.current.bluffOpportunities++;
          if (current.declarations[human.id] !== next.votes[human.id]) profile.current.bluffsAttempted++;
        }
        return next;
      })}>{humanActive ? pledged?`依约投${pledged} · 锁定匿名投票`:'锁定匿名投票' : '继续旁观：锁定匿名投票'}</button>
    </section>}

    {state.phase === 'REVEAL' && <div className="main-notice" role="status"><h2>封存身份，等待揭票…</h2><p>0.8 秒后仅公布阵营票数。</p><span className="reveal-progress" /></div>}

    {state.phase === 'ROUND_RESULT' && last && <section className="main-decision">
      <h2>A {last.counts.A} 票 / B {last.counts.B} 票</h2>
      <p className="main-help">{last.outcome === 'REVOTE' ? '平票或空阵营，所有本轮参与者重投一次。' : last.outcome === 'FORCED' ? '连续僵持，已按匹斯少者优先规则移除一名参赛者。' : `严格少数方晋级，${last.survivorIds.length} 人仍在场上。`}</p>
      <button className="button primary" disabled={signalUi.highlight.length > 0} onClick={() => {if(!signalCurrent.current.highlight.length)act(advanceMinorityRound);}}>{humanActive ? '下一轮表态' : '继续旁观：下一轮表态'}</button>
    </section>}
    {notice && <p className="main-notice" role="status">{notice}</p>}
    <details className="v3-compact-report"><summary>展开少数决公开战报（{state.log.length} 条）</summary><div className="main-log" role="log" aria-label="少数决公开记录">{state.log.slice(-8).map((line, index) => <p key={`${state.log.length}-${index}`}>{line}</p>)}</div></details>
  </div>;
}
