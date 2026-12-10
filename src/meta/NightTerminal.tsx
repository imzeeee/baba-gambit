import { useEffect, useRef, useState } from 'react';
import { createSeededRng } from '../utils/rng';
import { playSfx } from '../utils/sfx';
import {requestAmbientMoment} from '../v3/presentation/atmosphere';
import type { NightTerminalSnapshot } from '../v2/nightRuntime';
export { readNightRuntime, type NightTerminalSnapshot } from '../v2/nightRuntime';
import {
  checkOverrideCode, createLightsOutGame, createMastermindGame, pressLight,
  solveLightsOut, submitMastermindGuess, terminalHasExpired, terminalSecondsRemaining,
  type LightsOutGame, type MastermindGame,
} from './puzzles';

export interface NightTerminalProps {
  open: boolean;
  code: string;
  detained: boolean;
  attemptId: string;
  deadlineAt: number | null;
  isClaimed: boolean;
  isFailed: boolean;
  onClose: () => void;
  onSuccess: (attemptId: string) => boolean;
  onFailure: (attemptId: string) => void;
  developerMode?: boolean;
  rngSeed?: number;
  runtime?: NightTerminalSnapshot;
  onRuntimeChange?: (snapshot: NightTerminalSnapshot) => void;
}

const SYMBOLS = ['◆', '●', '■', '▲', '✚', '◇'] as const;
type Challenge = LightsOutGame | MastermindGame;
/** The host keeps this component mounted per attemptId so closing the window never resets the lock. */
export default function NightTerminal({
  open, code, detained, attemptId, deadlineAt, isClaimed, isFailed, onClose, onSuccess, onFailure, developerMode = false,
  rngSeed, runtime, onRuntimeChange,
}: NightTerminalProps) {
  const [codeInput, setCodeInput] = useState(runtime?.codeInput ?? '');
  const [unlocked, setUnlocked] = useState(runtime?.unlocked ?? false);
  const [challenge, setChallenge] = useState<Challenge | null>(runtime?.challenge ?? null);
  const latest = useRef(challenge);
  const [guess, setGuess] = useState(runtime?.guess ?? [0, 1, 2, 3]);
  const [notice, setNotice] = useState(runtime?.notice ?? '');
  const [hintVisible, setHintVisible] = useState(runtime?.hintVisible ?? false);
  const checkpoint = useRef(onRuntimeChange);
  checkpoint.current = onRuntimeChange;
  useEffect(() => { checkpoint.current?.({codeInput, unlocked, challenge, guess, notice, hintVisible}); }, [codeInput, unlocked, challenge, guess, notice, hintVisible]);
  const [now, setNow] = useState(() => Date.now());
  const failedRef = useRef(false);
  const claimedRef = useRef(false);
  const dialogRef = useRef<HTMLElement>(null);
  const expired = terminalHasExpired(deadlineAt, now);
  const seconds = terminalSecondsRemaining(deadlineAt, now);
  const blocked = isFailed || expired || failedRef.current;
  const solved = challenge?.status === 'WON';
  const alarmSecond=useRef<number|null>(null);
  useEffect(()=>{if(open)requestAmbientMoment(`${attemptId}:terminal`,'night_shadow',5000);},[open,attemptId]);
  useEffect(()=>{if(!open||blocked||isClaimed||seconds===null||seconds<1||seconds>10||alarmSecond.current===seconds)return;alarmSecond.current=seconds;playSfx('countdown');},[open,blocked,isClaimed,seconds]);

  function failAttempt() {
    if (failedRef.current || isClaimed || claimedRef.current) return;
    failedRef.current = true;
    onFailure(attemptId);
    playSfx('error');
  }

  function canOperate(): boolean {
    const timestamp = Date.now();
    setNow(timestamp);
    if (isClaimed || claimedRef.current || isFailed || failedRef.current) return false;
    if (terminalHasExpired(deadlineAt, timestamp)) { failAttempt(); return false; }
    return true;
  }

  useEffect(() => {
    if (deadlineAt === null || isClaimed || isFailed) return;
    const tick = () => {
      const timestamp = Date.now();
      setNow(timestamp);
      if (terminalHasExpired(deadlineAt, timestamp) && !failedRef.current && !claimedRef.current) {
        failedRef.current = true;
        onFailure(attemptId);
      }
    };
    tick();
    const timer = window.setInterval(tick, 250);
    return () => window.clearInterval(timer);
  }, [deadlineAt, isClaimed, isFailed, onFailure, attemptId]);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialogRef.current?.querySelector<HTMLElement>('input, button, select')?.focus();
    const handleKeys = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); onClose(); return; }
      if (event.key !== 'Tab') return;
      const controls = dialogRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled)');
      if (!controls?.length) return;
      const first = controls[0]!;
      const last = controls[controls.length - 1]!;
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', handleKeys);
    return () => {
      document.removeEventListener('keydown', handleKeys);
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, [open, onClose]);

  function unlock() {
    if (!canOperate() || unlocked) return;
    if (!checkOverrideCode(codeInput, code)) { setNotice('访问拒绝：覆写码不匹配。请检查匹斯电路。'); playSfx('error'); return; }
    setUnlocked(true); setNotice('访问已授权。选择一条逻辑锁线路，选定后不能更换。'); playSfx('chip');
  }

  function selectChallenge(kind: Challenge['kind']) {
    if (!canOperate() || !unlocked || latest.current) return;
    const rng = createSeededRng(`${rngSeed ?? attemptId}-${kind}`);
    const selected = kind === 'LIGHTS_OUT' ? createLightsOutGame(rng) : createMastermindGame(rng);
    latest.current = selected; setChallenge(selected); setNotice(''); playSfx('click');
  }

  function pressCell(index: number) {
    const current = latest.current;
    if (!canOperate() || current?.kind !== 'LIGHTS_OUT' || current.status !== 'PLAYING') return;
    const next = pressLight(current, index);
    latest.current = next; setChallenge(next); setNotice(''); playSfx('click');
    if (next.status === 'LOST') failAttempt();
    else if (next.status === 'WON') playSfx('reveal');
  }

  function submitGuess() {
    const current = latest.current;
    if (!canOperate() || current?.kind !== 'MASTERMIND' || current.status !== 'PLAYING') return;
    try {
      const next = submitMastermindGuess(current, guess);
      latest.current = next; setChallenge(next); setNotice(''); playSfx('card');
      if (next.status === 'LOST') failAttempt();
      else if (next.status === 'WON') playSfx('reveal');
    } catch (error) { setNotice(error instanceof Error ? error.message : '猜测未能提交。'); playSfx('error'); }
  }

  function claim() {
    if (!canOperate() || latest.current?.status !== 'WON') return;
    claimedRef.current = true;
    if (onSuccess(attemptId)) { setNotice('档案传输完成。黑箱底牌已收入本局。'); playSfx('win'); }
    else { setNotice('此次奖励请求未被接受，请返回夜间战报确认状态。'); playSfx('error'); }
  }

  if (!open) return null;
  return <div className="meta-modal terminal-backdrop" onClick={onClose}>
    <section ref={dialogRef} className="crt-terminal" role="dialog" aria-modal="true" aria-labelledby="terminal-title" onClick={(event) => event.stopPropagation()}>
      <header className="terminal-header"><div><span className="section-label">MAINTENANCE / 未授权检修通道</span><h2 id="terminal-title">BLACKBOX 内核终端</h2></div><button className="text-button" onClick={onClose} aria-label="关闭夜间终端">关闭</button></header>
      <div className="terminal-console">
        <div className="terminal-status"><span>{detained ? '隔离室直连 / 无警报倒计时' : '监控安全警报'}</span><b role="timer" aria-label="终端安全警报剩余时间">{seconds === null ? '∞' : `${String(seconds).padStart(2, '0')}s`}</b></div>
        <p className="terminal-notice">关闭窗口不会重置本夜倒计时、步数或挑战。每晚只能领取一次奖励。</p>
        {detained && <p className="terminal-notice">前任留下的字迹：“交叉开关只影响本格与上下左右；同一开关按两次会互相抵消。密码门四符号不重复，先依据 Bull 固定位置，再用 Cow 排除位置。”</p>}

        {isClaimed ? <div className="terminal-notice success" role="status"><h3>传输完成 / ARCHIVE RECEIVED</h3><p>本夜档案与黑箱底牌已领取。可以返回夜间战报。</p></div>
          : blocked ? <div className="terminal-notice error" role="alert"><h3>线路已封锁</h3><p>{expired ? '安全警报已触发。' : '挑战次数或步数已用尽。'} 本夜不能重新挑战或领取奖励。</p></div>
          : !unlocked ? <section>
            <p className="terminal-notice">请输入由 2×2 匹斯电路闭合得到的四位覆写码。</p>
            <form className="terminal-actions" onSubmit={(event) => { event.preventDefault(); unlock(); }}><label>终端覆写码<input aria-label="终端覆写码" autoComplete="off" spellCheck={false} maxLength={4} value={codeInput} onChange={(event) => setCodeInput(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4))} /></label><button className="button primary" type="submit" disabled={codeInput.length !== 4}>验证覆写码</button></form>
            {developerMode && <button className="text-button" onClick={() => setCodeInput(code)}>开发者：填入当前测试码</button>}
          </section> : !challenge ? <section>
            <h3>选择地下室加密挑战</h3><p className="terminal-notice">选择后本夜锁定这条线路，失败不能通过切换谜题重试。</p><div className="terminal-actions"><button className="button" onClick={() => selectChallenge('LIGHTS_OUT')}>像素熄灯阵 · 8 步</button><button className="button" onClick={() => selectChallenge('MASTERMIND')}>规则密码门 · 6 次</button></div>
          </section> : <section>
            <div className="terminal-puzzle-heading"><h3>{challenge.kind === 'LIGHTS_OUT' ? '3×3 像素熄灯阵' : '四位符号密码门'}</h3><span>{challenge.kind === 'LIGHTS_OUT' ? `剩余 ${challenge.maxSteps - challenge.stepsUsed} 步` : `剩余 ${challenge.maxAttempts - challenge.attempts.length} 次`}</span></div>
            {challenge.kind === 'LIGHTS_OUT' ? <><p className="terminal-notice">点击一格，翻转自身及上下左右。八步以内关闭所有亮格。</p><div className="lights-grid" role="group" aria-label="三乘三像素熄灯阵" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, maxWidth: 270, margin: '22px auto' }}>{challenge.board.map((lit, index) => <button key={index} className={`light-cell ${lit ? 'lit' : 'dark'}`} disabled={challenge.status !== 'PLAYING'} aria-pressed={lit} aria-label={`熄灯格 ${index + 1}，${lit ? '亮' : '灭'}`} onClick={() => pressCell(index)} style={{ aspectRatio: '1', minHeight: 64, background: lit ? 'var(--riso-yellow)' : 'var(--paper-recess)', border: '2px solid var(--ink)', color: 'var(--ink)', boxShadow: lit ? 'inset 0 0 0 2px var(--paper-card)' : 'none' }}>{lit ? '■' : '·'}</button>)}</div></>
              : <><p className="terminal-notice">从六种符号中选择四个不重复符号。Bull 为符号与位置均正确；Cow 为符号正确但位置错误。</p><div className="mastermind-row">{guess.map((symbol, index) => <label key={index}>第 {index + 1} 位<select aria-label={`密码第 ${index + 1} 位`} disabled={challenge.status !== 'PLAYING'} value={symbol} onChange={(event) => setGuess((previous) => previous.map((entry, slot) => slot === index ? Number(event.target.value) : entry))}>{SYMBOLS.map((glyph, value) => <option key={value} value={value}>{glyph}</option>)}</select></label>)}</div><button className="button primary" disabled={challenge.status !== 'PLAYING' || new Set(guess).size !== 4} onClick={submitGuess}>提交符号排列</button>{new Set(guess).size !== 4 && <p className="terminal-notice">四个位点不能使用重复符号。</p>}<ol className="terminal-guess-history" aria-label="密码门推理记录">{challenge.attempts.map((attempt, index) => <li key={index}>第 {index + 1} 次：{attempt.guess.map((symbol) => SYMBOLS[symbol]).join(' ')} <b>Bull {attempt.bulls} / Cow {attempt.cows}</b></li>)}</ol></>}
            {developerMode && <><button className="text-button" onClick={() => setHintVisible(!hintVisible)}>{hintVisible ? '隐藏开发者解题提示' : '开发者：显示解题提示'}</button>{hintVisible && <p className="terminal-notice">{challenge.kind === 'LIGHTS_OUT' ? `当前最短解（格号）：${solveLightsOut(challenge.board)?.map((index) => index + 1).join(' → ') || '已全灭'}。仍需实际点击格子，不能跳过判定。` : `测试密码：${challenge.secret.map((symbol) => SYMBOLS[symbol]).join(' ')}。仍需实际提交。`}</p>}</>}
            {solved && <div className="terminal-notice success"><h3>逻辑锁已解除。</h3><p>确认领取黑箱底牌与一份永久档案；普通夜晚领奖前警报仍会计时。</p><button className="button primary" onClick={claim} disabled={claimedRef.current}>领取底牌与档案</button></div>}
          </section>}
        {notice && <p className="terminal-notice" role="status">{notice}</p>}
      </div>
    </section>
  </div>;
}
