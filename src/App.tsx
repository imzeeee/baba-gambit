import { useEffect, useState } from 'react';
import BlackAndWhiteView from './minigames/blackAndWhite/View';
import { useGameStore } from './store/useGameStore';
import { useSeasonStore } from './store/useSeasonStore';
import SeasonView from './components/social/SeasonView';
import { getMainGameTitle } from './minigames/schedule';
import { useMetaStore } from './store/useMetaStore';
import PieceTrayModal from './meta/PieceTrayModal';
import ArchiveReader from './meta/ArchiveReader';
import EraseSaveDialog from './release/EraseSaveDialog';
import { debugEnabledFromSearch, registerVersionClick, type DebugUnlockState } from './release/debug';
import { usePreferencesStore } from './store/usePreferencesStore';
import type { MinigameResult } from './types/minigame';
import './meta/meta.css';
import { playSfx, setSoundEnabled, unlockAudio } from './utils/sfx';

function RuleDialog({ close, showHiddenRules }: { close: () => void; showHiddenRules: boolean }) {
  return (
    <div className="modal-backdrop" onClick={close}>
      <section className="rule-dialog panel" role="dialog" aria-modal="true" aria-labelledby="rules-title" onClick={(event) => event.stopPropagation()}>
        <div className="section-label">PROTOCOL / 规则档案</div>
        <h2 id="rules-title">黑箱实验协议</h2>
        <p className="muted">第 1、3 天进行盲注竞拍：每人 30 临时筹码，五轮宝石分值 2 / 3 / 4 / 5 / 6；全员出价均扣除，最高唯一出价赢宝石，同价逐档抵消。按积分、剩余筹码、编号排名。烧 1 匹斯换 10 筹码（每场最多 2 次），或偷看一名对手本轮已锁出价区间（每场 1 次）。</p>
        <p className="muted">第 2 天进行少数决：先公开表态，再匿名投票；严格少数方晋级，多数方只退出本场主赛。平票或空边重投一次，再次僵持按匹斯少者、编号移除一人，直到剩余不超过 2 人。每人每场可烧 1 匹斯加入一张幽灵票。实际胜者和垫底者会进入赛季结算，只有《黑与白》败者永久淘汰。</p>
        <h3>淘汰赛 · 黑与白</h3>
        <ol>
          <li>双方各持 <b>0–8</b> 九张牌，用过即弃。奇数为黑，偶数为白。</li>
          <li>先手先扣牌，后手看到颜色后出牌。数字大的一方得 1 分，并成为下一回合先手；平局不得分，先手不变。</li>
          <li>开牌只公布颜色与胜负，具体数字始终隐藏。先拿 <b>5 分</b>，或九回合后分数较高者获胜。</li>
          <li>九回合同分时，双方从重新洗好的 0–8 牌池各抽一张，数字大者胜；平局则重新抽牌，直到分出胜负。</li>
          <li>己方出牌前可烧 <b>1 枚匹斯</b>透视，每局限一次。后手看对方已扣牌的精确点数；先手只看对方剩余牌池最大点数。</li>
          <li>败者被淘汰，剩余匹斯全部交给胜者。黑与白不使用临时筹码。</li>
        </ol>
        <p className="muted">标准开局双方 0 匹斯。“特权练习”为独立演练，双方各发 1 枚测试匹斯。练习不计入赛季。</p>
        {showHiddenRules && <><h3>Day 4 · 系统规则覆写</h3><p className="muted">集齐四档案、在鉴赏盘闭合四残片电路，并持密钥晋级和赢得第 3 天决赛，将进入隐藏覆写战。出牌前可花 2 匹斯使小数字胜出、花 1 匹斯令镜像随机出牌，或花 2 匹斯让本回合胜者得 2 分。每种每回合仅一次，平局不得分，结算后恢复。镜像首次落后 2 分时自检，下回合每种覆写费用增加 1 枚。加赛可反转或双倍，独立随机抽牌无需信号干扰。</p></>}
        <button className="button primary" autoFocus onClick={close}>已读协议</button>
      </section>
    </div>
  );
}

export default function App() {
  const { session, mode, day, players, startDuel, burnPiece, completeDuel } = useGameStore();
  const { season, restart, inspectPiece } = useSeasonStore();
  const unlockedArchives = useMetaStore((state) => state.unlockedArchives);
  const trueEndingUnlocked = useMetaStore((state) => state.trueEndingUnlocked);
  const [workspace, setWorkspace] = useState<'season' | 'duel'>('season');
  const [rulesOpen, setRulesOpen] = useState(false);
  const sound = usePreferencesStore((state) => state.soundEnabled);
  const [debugState, setDebugState] = useState<DebugUnlockState>(() => ({count: 0, lastClickAt: null,
    unlocked: debugEnabledFromSearch(typeof window === 'undefined' ? '' : window.location.search)}));
  const debugUnlocked = debugState.unlocked;
  const [resetOpen, setResetOpen] = useState(false);
  const [piecesOpen, setPiecesOpen] = useState(false);
  const [archivesOpen, setArchivesOpen] = useState(false);
  const [eraseOpen, setEraseOpen] = useState(false);
  useEffect(() => { setSoundEnabled(sound); }, [sound]);
  const human = (workspace === 'season' ? season.players : players).find((player) => player.isHuman)!;
  const phaseLabels = {
    TITLE: '等待开始', PRE_MATCH_SOCIAL: '赛前密谋 / SOCIAL', MAIN_MATCH: '主赛 / MAIN MATCH',
    ELIMINATION_PICK: '指定对手 / NOMINATION', DEATH_MATCH: '淘汰赛 / DEATH MATCH',
    NIGHT_SHIFT: '夜间战报 / NIGHT SHIFT', SEASON_END: '赛季结束 / CLOSED', OVERRIDE: '系统覆写日 / OVERRIDE', DAY6_OVERRIDE: '协议覆写',
  };
  const activePhaseLabel = workspace === 'duel' ? '淘汰赛 / DEATH MATCH'
    : season.phase === 'DEATH_MATCH' && season.finalStage !== 'NONE'
      ? season.finalStage === 'SEMIFINAL' ? '三人决赛 / 半决赛' : '最终冠军决赛'
      : season.phase === 'MAIN_MATCH' ? `${season.developerSkipMain ? '主赛调试' : getMainGameTitle(season.day)} / MAIN MATCH` : phaseLabels[season.phase];

  useEffect(() => {
    if (!rulesOpen && !resetOpen && !piecesOpen && !archivesOpen) return;
    const previous = document.activeElement as HTMLElement | null;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
    const controls = dialog?.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], [tabindex="0"]');
    controls?.[0]?.focus();
    const trapFocus = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;
      const currentControls = dialog?.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], [tabindex="0"]');
      if (!currentControls?.length) return;
      const first = currentControls[0];
      const last = currentControls[currentControls.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', trapFocus);
    return () => { document.removeEventListener('keydown', trapFocus); document.body.style.overflow = oldOverflow; previous?.focus(); };
  }, [rulesOpen, resetOpen, piecesOpen, archivesOpen]);

  const completeStandalone = (result: MinigameResult) => {
    const before = useGameStore.getState();
    if (before.session !== session || before.result) return;
    completeDuel(result);
    if (useGameStore.getState().result === result) useMetaStore.getState().recordProfile({
      ...result.profileDelta, piecesBurned: result.playerStatsDelta.piecesBurned,
    }, `standalone-${session}-${Date.now()}-profile`);
  };

  const toggleSound = async () => {
    const enabled = !sound;
    usePreferencesStore.getState().setSoundEnabled(enabled);
    setSoundEnabled(enabled);
    if (enabled) { await unlockAudio(); playSfx('click'); }
  };

  const eraseAllSaves = () => {
    useMetaStore.getState().resetAllProgress();
    usePreferencesStore.getState().resetPreferences();
    restart(); startDuel('standard'); setWorkspace('season');
    setEraseOpen(false); setResetOpen(false); setRulesOpen(false); setPiecesOpen(false); setArchivesOpen(false);
    setDebugState({count: 0, lastClickAt: null, unlocked: debugEnabledFromSearch(window.location.search)});
    setSoundEnabled(true);
  };

  return (
    <div className="app-shell" onPointerDown={(event) => {
      if (sound) void unlockAudio();
      if (!(event.target as HTMLElement).closest('.version-trigger')) setDebugState((state) => state.count && !state.unlocked ? {...state, count: 0, lastClickAt: null} : state);
    }} onKeyDown={(event) => {
      if (sound) void unlockAudio();
      if (event.key === 'Escape') { setRulesOpen(false); setResetOpen(false); setPiecesOpen(false); setArchivesOpen(false); setEraseOpen(false); }
    }}>
      <header className="masthead">
        <a className="brand" href="./" aria-label="黑箱协议首页"><span className="brand-icon" aria-hidden="true"><i /><i /></span><span>BLACKBOX<span className="brand-sub">黑箱协议 / 生存博弈</span></span></a>
        <div className="system-ident"><span className="live-dot" /> 本地实验舱 <span className="muted">//</span> {workspace === 'season' ? '赛季流程' : '独立对决'}</div>
        <nav className="header-actions" aria-label="游戏设置">
          <button className="text-button archive-entry" onClick={() => { setArchivesOpen(true); playSfx('click'); }}>黑箱档案 {unlockedArchives.length}/4</button>
          {trueEndingUnlocked && <span className="permanent-badge" title="已获得永久真结局徽章" aria-label="永久徽章：打破黑箱">◇ 打破黑箱</span>}
          <button className="text-button" onClick={() => { setRulesOpen(true); playSfx('click'); }}>规则说明 <span aria-hidden="true">?</span></button>
          <button className={`text-button ${sound ? 'sound-on' : ''}`} onClick={() => void toggleSound()} aria-pressed={sound}>音效 {sound ? '开' : '关'} <span aria-hidden="true">{sound ? '♪' : '×'}</span></button>
        </nav>
      </header>
      <aside className="narrow-screen-note" aria-label="窄屏游玩提示"><b>▣ 窄幅信号接入</b><span>建议横屏或使用更宽的屏幕查看完整控制台。你也可以继续向下滚动游玩。</span></aside>

      <main className={`console ${workspace === 'season' ? 'season-console' : ''}`}>
        <div className="protocol-bar">
          <div className="protocol-day"><span className="muted">DAY</span> {String(workspace === 'season' ? season.day : day).padStart(2, '0')} <span className="mode-tag">{workspace === 'season' ? '三日赛季' : mode === 'practice' ? '特权练习' : '标准对决'}</span></div>
          <div className="phase-track"><span className="phase-line" /><span className="active-phase">{activePhaseLabel}</span><span className="phase-line" /></div>
          <button className={`piece-balance piece-tray-entry ${human.pieces.some((piece) => piece.glyphId !== 'NONE') ? 'has-glyph' : ''}`} aria-label={`鉴赏匹斯，余额 ${human.pieces.length}`} onClick={() => { setPiecesOpen(true); playSfx('chip'); }}><span className="piece-icon" aria-hidden="true">◇</span> 匹斯 <b>{String(human.pieces.length).padStart(2, '0')}</b></button>
        </div>

        {workspace === 'season' ? <SeasonView key={season.sessionId} debugUnlocked={debugUnlocked} onRestart={() => setResetOpen(true)} /> : <BlackAndWhiteView key={session} players={players} contracts={[]} day={day} onBurnPiece={burnPiece} onComplete={completeStandalone} onRestart={() => setResetOpen(true)} practice={mode === 'practice'} />}

        <footer className="console-footer"><span><span className="live-dot" /> 全程本地运行 <span className="footer-divider">/</span> 无需联网</span><span className="release-version">BLACK BOX PROTOCOL <span className="footer-divider">/</span> <button className="version-trigger" aria-label="版本 v1.0" onClick={() => setDebugState((state) => registerVersionClick(state, Date.now()))}>v1.0</button>{debugUnlocked && <small role="status">调试已解锁</small>}</span></footer>
      </main>
      <div className="below-console"><span>九张牌。一个生还者。</span><button className="text-button" onClick={() => setResetOpen(true)}>重新设置对局 <span aria-hidden="true">↻</span></button></div>

      {rulesOpen && <RuleDialog close={() => setRulesOpen(false)} showHiddenRules={debugUnlocked || trueEndingUnlocked || season.day >= 4} />}
      {piecesOpen && <PieceTrayModal pieces={human.pieces} onClose={() => setPiecesOpen(false)} onPieceChange={(piece) => {
        if (workspace === 'season') inspectPiece(piece.id);
        else useGameStore.setState((state) => ({ players: state.players.map((player) => player.isHuman ? {
          ...player, pieces: player.pieces.map((entry) => entry.id === piece.id ? piece : entry),
        } : player) }));
      }} />}
      {archivesOpen && <ArchiveReader onClose={() => setArchivesOpen(false)} onResetAll={() => {setArchivesOpen(false); setEraseOpen(true);}} />}
      {eraseOpen && <EraseSaveDialog onCancel={() => setEraseOpen(false)} onConfirm={eraseAllSaves} />}
      {resetOpen && <div className="modal-backdrop" onClick={() => setResetOpen(false)}><section className="rule-dialog setup-dialog panel" role="dialog" aria-modal="true" aria-labelledby="setup-title" onClick={(event) => event.stopPropagation()}>
        <div className="section-label">NEW SESSION / 重置对局</div><h2 id="setup-title">再次进入黑箱</h2><p className="muted">选择配置将重新开始所选模式。新赛季默认进入正式主赛。</p>
        <button autoFocus className="mode-button" onClick={() => { restart(); setWorkspace('season'); setResetOpen(false); playSfx('click'); }}><b>三日赛季 <span>6 人</span></b><small>全员 0 匹斯，正式主赛、淘汰赛与夜间探索。保留本机收集、档案及徽章。</small></button>
        <button className="mode-button" onClick={() => { startDuel('standard'); setWorkspace('duel'); setResetOpen(false); playSfx('click'); }}><b>标准对决 <span>0 匹斯</span></b><small>保留 P0 单场《黑与白》，独立于赛季。</small></button>
        <button className="mode-button practice-button" onClick={() => { startDuel('practice'); setWorkspace('duel'); setResetOpen(false); playSfx('chip'); }}><b>特权练习 <span>1 匹斯 / 人</span></b><small>独立演练，测试烧匹斯透视与战利品结算。</small></button>
        <button className="text-button cancel-button" onClick={() => setResetOpen(false)}>返回当前对决</button>
      </section></div>}
    </div>
  );
}
