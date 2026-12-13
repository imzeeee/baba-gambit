import {setAiTimeout,clearAiTimeout} from '../../tempo/timers';
import GameTooltip from '../../components/GameTooltip';
import {MatchRegion} from '../../v31/BattleDock';
import { useEffect, useRef, useState } from 'react';
import PixelAvatar from '../../components/pixel/PixelAvatar';
import {AuctionPanel} from '../../v3/MainPanels';
import {buildAuctionDashboard,buildAuctionLedgerFrame} from '../../v3/mainAdapters';
import BehaviorLedger from '../../v3/BehaviorLedger';
import { getContestantPresentation } from '../../data/npcs';
import type { MainMatchPluginProps } from '../../types/mainMatch';
import { playSfx } from '../../utils/sfx';
import { createTrackedRng } from '../../v2/random';
import { acceptedRuntime, validateAuctionRuntime } from '../../v2/pluginRuntime';
import { getDifficultyConfig } from '../../v2/difficulty';
import TacticalSignals from '../../m2/TacticalSignals';
import AuctionValuation from './Valuation';
import { activeTactic, canSendSignal, revealedBetrayalLines, restoreSignalUi, sendMatchSignal, signalAllies } from '../../m2/matchTactics';
import type { TableSignalKind } from '../../m2/types';
import {
  buildAuctionPublicView, burnAuctionPiece, canBurnAuctionPiece, createAuction, declareAuctionInterest,
  getAuctionRanking, getAuctionResult, lockAuctionBid, nextAuctionRound, prepareAuctionBids,
  resolveAuctionRound, upgradeAuctionRuntime, type AuctionPrivilege, type AuctionState,
} from './engine';

export default function BlindAuctionView(props: MainMatchPluginProps) {
  const [saved] = useState(() => acceptedRuntime(props.runtime, 'blindAuction', props.matchId, (value) => validateAuctionRuntime(value, props.players, props.matchId)));
  const [random] = useState(() => createTrackedRng(props.rngSeed ?? 0, saved?.rngStep ?? 0));
  const rng = props.rngSeed === undefined && !props.m2Enabled ? undefined : random.next;
  const [state, setState] = useState(() => saved ? upgradeAuctionRuntime(structuredClone(saved.state) as AuctionState) : createAuction({ players: props.players, relationships: props.relationships, contracts: props.secretContracts, socialSignals: props.socialSignals, day: props.day, matchId: props.matchId,
    rngSeed: props.rngSeed, allowExpandedPlayers: props.difficulty !== undefined, difficulty: props.difficulty, profileSnapshot: props.profileSnapshot, m2Enabled: props.m2Enabled, initialChips: getDifficultyConfig(props.difficulty).initialChips, modifier: props.modifier }));
  const [signalUi, setSignalUi] = useState(() => restoreSignalUi(saved?.ui?.tableSignals));
  const signalCurrent = useRef(signalUi);
  const current = useRef(state);
  const completed = useRef(false);
  const profile = useRef({ bidsPlaced: 0, bidAggressionTotal: 0, bidChipsSpent: 0, ...saved?.profileDelta });
  const [wantsGem, setWantsGem] = useState(true);
  const [bidText, setBidText] = useState('0');
  const [peekTarget, setPeekTarget] = useState(state.players.find((player) => !player.isHuman)!.id);
  const [notice, setNotice] = useState('');
  const human = state.players.find((player) => player.isHuman)!;
  const amount = Number(bidText);
  const validBid = bidText.trim() !== '' && Number.isInteger(amount) && amount >= 0 && amount <= human.tempChips;
  const bidding = state.status === 'BIDDING';
  const last = state.history.at(-1);
  const ranking = getAuctionRanking(state);
  const publicView = buildAuctionPublicView(state, human.id);
  const suggestedBid = Math.min(human.tempChips, Math.ceil(human.tempChips * publicView.estimatedValue / (publicView.estimatedValue + (5 - state.round) * 30)) + 1);

  function checkpoint(next: AuctionState) { props.onRuntimeChange?.({pluginId: 'blindAuction', matchId: props.matchId, state: next, rngStep: random.getStep(), profileDelta: {...profile.current}, ui: {tableSignals: signalCurrent.current}}); }
  function update(next: AuctionState) { current.current = next; checkpoint(next); setState(next); }
  function updateSignalUi(next: typeof signalUi) { signalCurrent.current = next; setSignalUi(next); }
  function signal(targetId: string, kind: TableSignalKind) {
    if (!canSendSignal(current.current, signalCurrent.current)) return;
    const sent = sendMatchSignal(current.current, signalCurrent.current, targetId, kind, random.next);
    updateSignalUi(sent.ui); update(sent.state); props.onTableSignal?.(sent.feedback); playSfx('click');
  }
  useEffect(() => { checkpoint(current.current); }, []);

  useEffect(() => {
    if (state.status !== 'AWAITING_REVEAL') return;
    const timer = setAiTimeout(() => {
      if (current.current !== state) return;
      const next = resolveAuctionRound(state);
      const newBreaches = next.breaches.slice(state.breaches.length);
      if (state.m2Enabled && newBreaches.length) updateSignalUi({...signalCurrent.current, highlight: revealedBetrayalLines(next, newBreaches)});
      update(next);
      setNotice(newBreaches.length ? newBreaches.map((breach) => `${next.players.find((player) => player.id === breach.betrayerId)!.name}违背了竞拍约定，契约破裂。`).join(' ') : '所有出价均已扣除，数字已公开。');
      playSfx('reveal');
    }, 800, 'reveal');
    return () => clearAiTimeout(timer);
  }, [state]);

  function beginBidding() {
    if (current.current.status !== 'DECLARE') return;
    let next = declareAuctionInterest(current.current, human.id, wantsGem);
    // Resource-starved risk takers may pay for a rescue before their bids are locked.
    for (const npc of next.players.filter((player) => !player.isHuman)) {
      if (npc.tempChips < 3 && npc.personality.risk >= 0.65 && canBurnAuctionPiece(next, npc.id, 'CHIPS')
        && props.onBurnPiece(npc.id, 'AUCTION_CHIPS')) next = burnAuctionPiece(next, npc.id, 'CHIPS');
    }
    update(prepareAuctionBids(next, rng));
    setBidText('0'); setNotice('其他参赛者已独立锁标。你看不到暗标点数，只有使用特权才能获得区间。');
    playSfx('card');
  }

  function burn(privilege: AuctionPrivilege) {
    const previous = current.current;
    if (!canBurnAuctionPiece(previous, human.id, privilege, peekTarget)) return;
    if (!props.onBurnPiece(human.id, privilege === 'CHIPS' ? 'AUCTION_CHIPS' : 'AUCTION_PEEK')) {
      setNotice('匹斯不足或主办方未接受此次特权请求。'); playSfx('error'); return;
    }
    update(burnAuctionPiece(previous, human.id, privilege, peekTarget));
    setNotice(privilege === 'CHIPS' ? '已烧毁 1 枚局外匹斯，立刻获得 10 枚本场临时筹码。局末清零。' : '已烧毁 1 枚匹斯。本轮仅显示指定对手的出价区间，精确数字仍封存。');
    playSfx('chip');
  }

  function lock() {
    if (current.current.status !== 'BIDDING' || !validBid) return;
    const budget = current.current.players.find((player) => player.id === human.id)!.tempChips;
    const next = lockAuctionBid(current.current, human.id, amount);
    profile.current.bidsPlaced++;
    profile.current.bidAggressionTotal += budget > 0 ? amount / budget : 0;
    profile.current.bidChipsSpent += amount;
    update(next);
    setNotice(''); playSfx('card');
  }

  function submitResult() {
    if (current.current.status !== 'FINISHED' || completed.current || signalCurrent.current.highlight.length) return;
    completed.current = true;
    const beforeFinalScores: Record<string, number> = {};
    for (const record of current.current.history.slice(0, -1)) {
      if (record.winnerId) beforeFinalScores[record.winnerId] = (beforeFinalScores[record.winnerId] ?? 0) + record.gem;
    }
    const behindBeforeFinal = Object.values(beforeFinalScores).some((score) => score > (beforeFinalScores[human.id] ?? 0));
    props.onComplete({ ...getAuctionResult(current.current), profileDelta: {
      ...profile.current, auctionsPlayed: 1,
      bidBudgetTotal: (state.initialChips ?? 30) + (current.current.exchangeCount[human.id] ?? 0) * 10,
    }, metaFacts: { lowResourceComeback: getAuctionRanking(current.current)[0] === human.id
      && human.tempChips < 9 && behindBeforeFinal } });
    playSfx('win');
  }

  return <section className="main-plugin auction-plugin" aria-label="盲注竞拍正式主赛">
    <MatchRegion target="records"><div className="main-header"><div><span className="section-label">MAIN MATCH / BLIND AUCTION</span><h2>盲注竞拍</h2></div><b>第 {state.round} / 5 轮</b></div></MatchRegion>
    <MatchRegion target="records"><p className="main-help">拍品真值 10–50，每人各有一条私有真线索。全员支付暗标，最高唯一价获拍品真值积分；同价抵消。五轮积分相同按剩余筹码、再按参赛编号排序。</p></MatchRegion>
    <AuctionValuation data={publicView}/>
    <AuctionPanel data={buildAuctionDashboard(state)}/>
    <BehaviorLedger frame={buildAuctionLedgerFrame(state,human.id)} humanId={human.id}/>
    {props.difficulty === 'rookie' && <p className="main-notice">观摩提示：线索一定真实，但不足以确定真值。结合旧成交价判断；每个暗标都会支付，也要为后续拍品留筹码。</p>}
    <MatchRegion target="records"><div className="main-roster">{state.players.map((player) => <div key={player.id} className={`main-player ${player.isHuman ? 'human' : ''}`}>
      <PixelAvatar seed={player.avatarSeed} name={player.name} emotion={player.emotion} accent={getContestantPresentation(player.id).accent} />
      <b>{player.name}</b><span>{state.scores[player.id]} 分 · 筹码 {player.tempChips}</span><small>匹斯 ◇{player.pieces.length}</small>
      <small>{state.declarations[player.id] === undefined ? '尚未表态' : state.declarations[player.id] ? '公开：争夺' : '公开：保留'}{bidding && !player.isHuman ? ' · 已锁标' : ''}</small>
    </div>)}</div></MatchRegion>
    {props.m2Enabled && state.contracts.filter((contract) => !contract.isBroken && contract.dayCreated === state.day && contract.members.includes(human.id)
      && contract.tactical && activeTactic(contract, state.round, true)).map((contract) => <p className="main-notice" key={contract.id}>与{state.players.find((p) => contract.members.includes(p.id) && p.id !== human.id)?.name}的战术约定（前 {contract.tactical!.roundsCovered} 轮）：{contract.tactical!.type === 'auction_pressure'
        ? `${state.players.find((p) => p.id === contract.tactical!.targetId)?.name ?? '目标'}公开争夺且你有筹码时，双方都须出价至少 1。` : '对方公开争夺时，自己出价 0。'}</p>)}
    {props.m2Enabled && <TacticalSignals allies={signalAllies(state)} players={state.players} ui={signalUi} enabled={canSendSignal(state, signalUi)} onSignal={signal} onDismiss={() => {updateSignalUi({...signalCurrent.current, highlight: signalCurrent.current.highlight.slice(3)}); checkpoint(current.current);}} onDismissAll={() => {updateSignalUi({...signalCurrent.current, highlight: []}); checkpoint(current.current);}} />}

    {state.status === 'DECLARE' && <div className="main-controls"><h3>先公开你的争夺意图</h3><MatchRegion target="records"><p className="main-help">互不攻击契约约定：当盟友公开争夺时，自己应出价 0。你也可以违约，但会损害信任并累积仇恨。公开表态不锁定实际出价。</p></MatchRegion><div className="main-actions"><button data-game-tooltip={"blindAuction.interest"} className={`button ${wantsGem ? 'primary' : ''}`} aria-pressed={wantsGem} onClick={() => setWantsGem(true)}>本轮争夺</button><button data-game-tooltip={"blindAuction.interest"} className={`button ${!wantsGem ? 'primary' : ''}`} aria-pressed={!wantsGem} onClick={() => setWantsGem(false)}>本轮保留</button></div><button data-game-tooltip={"blindAuction.interest"} className="button primary" onClick={beginBidding}>公开表态，进入暗拍</button></div>}

    {bidding && <div className="main-controls"><h3>锁定你的暗标 · 剩余 {human.tempChips} 筹码</h3><MatchRegion target="records"><p className="main-help">你的暗标仍背向全桌；对手只能从自己的线索、表态、旧报价与旧账猜测。</p></MatchRegion><label className="season-field">本轮暗标<input data-game-tooltip={"blindAuction.bid"} className="main-number-input" aria-label="本轮暗标" type="number" min={0} max={human.tempChips} step={1} value={bidText} onChange={(event) => setBidText(event.target.value)} /></label><div className="main-actions">{[0, suggestedBid, human.tempChips].filter((value, index, all) => all.indexOf(value) === index).map((value) => <button data-game-tooltip={"blindAuction.bid"} className="button" key={value} onClick={() => {setBidText(String(value)); playSfx('click');}}>出价 {value}</button>)}</div><GameTooltip tooltip={"blindAuction.bid"} unavailable={(!validBid)?("当前步骤尚未完成，请核对本项的使用条件。"):undefined}><button className="button primary" disabled={!validBid} onClick={lock}>锁定暗标，等待揭晓</button></GameTooltip></div>}

    {['DECLARE', 'BIDDING'].includes(state.status) && <div className="main-privileges"><GameTooltip tooltip={"blindAuction.chips"} unavailable={(props.modifier?.disablePieceBurn || !canBurnAuctionPiece(state, human.id, 'CHIPS'))?((props.modifier?.disablePieceBurn)?"本轮词条禁止烧匹斯":"只能在暗标封存前兑换，本局最多2次，且需持有匹斯。"):undefined}><button className="button burn-button" disabled={props.modifier?.disablePieceBurn || !canBurnAuctionPiece(state, human.id, 'CHIPS')} onClick={() => burn('CHIPS')}>烧 1 匹斯 · +10 筹码（{state.exchangeCount[human.id] ?? 0}/2）</button></GameTooltip>{bidding && <><label className="season-field">窥视指定对手<select data-game-tooltip={"blindAuction.peek"} aria-label="竞拍窥视对手" value={peekTarget} onChange={(event) => setPeekTarget(event.target.value)}>{state.players.filter((player) => !player.isHuman).map((player) => <option key={player.id} value={player.id}>{player.name}</option>)}</select></label><GameTooltip tooltip={"blindAuction.peek"} unavailable={(props.modifier?.disablePieceBurn || !canBurnAuctionPiece(state, human.id, 'PEEK', peekTarget))?((props.modifier?.disablePieceBurn)?"本轮词条禁止烧匹斯":"只能在出价阶段、自己未封标时读取已封标对手，本局限一次。"):undefined}><button className="button burn-button" disabled={props.modifier?.disablePieceBurn || !canBurnAuctionPiece(state, human.id, 'PEEK', peekTarget)} onClick={() => burn('PEEK')}>烧 1 匹斯 · 窥视出价区间（{Number(state.peekUsed[human.id] ?? false)}/1）</button></GameTooltip></>}{state.peekInfo?.round === state.round && <p className="main-notice gold">{state.players.find((player) => player.id === state.peekInfo!.targetId)!.name}的本轮出价区间：{state.peekInfo.band}</p>}</div>}

    {state.status === 'AWAITING_REVEAL' && <div className="main-suspense" role="status"><h3>暗标封存，等待裁决…</h3><span className="reveal-progress" /></div>}
    {notice && <p className="main-notice" role="status">{notice}</p>}
    {last && state.status !== 'AWAITING_REVEAL' && <MatchRegion target="records"><details className="main-round-result v3-compact-report"><summary>第 {last.round} 轮：{last.winnerId ? `${state.players.find((player) => player.id === last.winnerId)!.name}获得 ${last.gem} 分` : '拍品流拍'} · 展开公开战报</summary><p className="main-help">真值 {last.trueValue ?? last.gem}。{last.winnerId && <>中标价 {last.bids[last.winnerId]}，{last.gem >= last.bids[last.winnerId] ? '赚' : '超付'} {Math.abs(last.gem - last.bids[last.winnerId])}。你的本轮净收益 {(last.profitByPlayer?.[human.id] ?? (last.winnerId === human.id ? last.gem : 0) - last.bids[human.id]) >= 0 ? '+' : ''}{last.profitByPlayer?.[human.id] ?? (last.winnerId === human.id ? last.gem : 0) - last.bids[human.id]}（收益用于复盘，排名按真值积分）。</>}公开出价：{state.players.map((player) => `${player.name} ${last.bids[player.id]}`).join(' / ')}。{last.cancelledBidLevels.length ? `撞车价位：${last.cancelledBidLevels.join('、')}。` : ''}</p></details></MatchRegion>}
    {state.status === 'ROUND_RESULT' && <button data-round-continue className="button primary" disabled={signalUi.highlight.length > 0} onClick={() => {if(current.current.status !== 'ROUND_RESULT' || signalCurrent.current.highlight.length)return; update(nextAuctionRound(current.current)); setWantsGem(true); setNotice(''); playSfx('click');}}>下一轮竞拍</button>}
    {state.status === 'FINISHED' && <section className="main-standings"><h3>五轮结束 · 你以 {state.scores[human.id]} 分排名第 {ranking.indexOf(human.id) + 1}</h3><MatchRegion target="records"><ol>{ranking.map((id) => {const player=state.players.find((entry) => entry.id === id)!; return <li key={id}><b>{player.name}</b><span>{state.scores[id]} 分 · 剩余 {player.tempChips} 筹码</span></li>;})}</ol><p className="main-help">首名获 2 匹斯及豁免，次名获 1 匹斯。淘汰资格会尊重赛前购买的豁免，具体名单在结算后确认。</p></MatchRegion><button className="button primary" disabled={signalUi.highlight.length > 0} onClick={submitResult}>确认竞拍成绩，进入提名</button></section>}
  </section>;
}
