import {setAiTimeout,clearAiTimeout} from '../tempo/timers';
import { useEffect, useRef, useState } from 'react';
import { cardColor, getPublicView, type CardColor, type CardValue } from '../minigames/blackAndWhite/engine';
import type { EmotionState } from '../types/game';
import { playSfx } from '../utils/sfx';
import { getOverrideCost, getOverridePurchaseError, type OverrideBattleState, type OverrideRule } from './engine';
import type { MirrorModel } from './mirror';
import MirrorPortrait from './MirrorPortrait';
import './override.css';

export interface OverrideBattleViewProps {
  battle: OverrideBattleState;
  model: MirrorModel;
  developerMode: boolean;
  decisionLog?: string[];
  onPurchase: (rule: OverrideRule) => void;
  onPlay: (card: CardValue) => void;
  onBossPlay: () => void;
  onReveal: () => void;
  onAdvance: () => void;
  onTiebreak: () => void;
  onRestart: () => void;
  day?: number;
}

const RULES: { kind: OverrideRule; name: string; instruction: string; command: string }[] = [
  { kind: 'INVERT', name: '大小反转', instruction: '数字更小者获胜。相同数字仍平局。', command: 'COMPARE <' },
  { kind: 'INTERFERENCE', name: '信号干扰', instruction: '停用画像反制，以均匀噪声重新锁牌。', command: 'MODEL / NULL' },
  { kind: 'DOUBLE', name: '强制双倍', instruction: '本回合胜者获得 2 分。平局不加分。', command: 'REWARD ×2' },
];
const ruleName = (rule: OverrideRule) => RULES.find((entry) => entry.kind === rule)!.name;
const colorName = (color: CardColor) => color === 'black' ? '黑' : '白';
const percent = (value: number) => `${Math.round(Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0)) * 100)}%`;

function SealedCard({ color, ownValue, label }: { color: CardColor | null; ownValue?: CardValue | null; label: string }) {
  return <div className={`ov-sealed-card ${color ?? 'empty'}`} aria-label={`${label}：${color ? `${colorName(color)}牌${ownValue === null || ownValue === undefined ? '，点数封存' : `，${ownValue}`}` : '尚未扣牌'}`}>
    <small>{color ? colorName(color) : 'NULL'}</small>
    <b>{color ? ownValue ?? '▧' : '+'}</b>
    <span>{color ? ownValue === null || ownValue === undefined ? '点数封存' : '你的已扣牌' : '等待信号'}</span>
  </div>;
}

/** Timers never decide an outcome. The host checks the battle id and revision for every command. */
export default function OverrideBattleView({ battle, model, developerMode, decisionLog = [],
  onPurchase, onPlay, onBossPlay, onReveal, onAdvance, onTiebreak, onRestart, day = 4 }: OverrideBattleViewProps) {
  const { match } = battle;
  const visible = getPublicView(match);
  const [selected, setSelected] = useState<CardValue | null>(null);
  const [drawing, setDrawing] = useState(false);
  const [pulse, setPulse] = useState<OverrideRule | null>(null);
  const drawingLock = useRef(false);
  const commandLock = useRef<number | null>(null);
  const callbacks = useRef({ onBossPlay, onReveal, onTiebreak });
  callbacks.current = { onBossPlay, onReveal, onTiebreak };
  const humanTurn = match.status === 'PLAYING' && match.turn === 'human';
  const overtime = match.status === 'TIEBREAK' || match.tiebreakCount > 0;
  const last = visible.history.at(-1);
  const lastDraw = visible.tiebreakHistory.at(-1);
  const finished = match.status === 'FINISHED';
  const busy = drawing || match.status === 'AWAITING_REVEAL';
  const deficit = match.scores.ai - match.scores.human;
  const emotion: EmotionState = finished ? match.winner === 'human' ? 'tilt' : 'smirk'
    : battle.activeRules.includes('INTERFERENCE') ? 'tilt' : deficit < -1 ? 'sweat' : deficit > 1 ? 'smirk' : 'calm';

  useEffect(() => {
    commandLock.current = null;
    if (match.status !== 'PLAYING' || match.turn !== 'ai') return;
    const command = callbacks.current.onBossPlay;
    const timer = setAiTimeout(() => { command(); playSfx('card'); }, 650);
    return () => clearAiTimeout(timer);
  }, [battle.id, battle.revision, match.status, match.turn]);

  useEffect(() => {
    if (match.status !== 'AWAITING_REVEAL') return;
    const command = callbacks.current.onReveal;
    const timer = setAiTimeout(() => { command(); playSfx('reveal'); }, 800);
    return () => clearAiTimeout(timer);
  }, [battle.id, battle.revision, match.status]);

  useEffect(() => {
    if (!pulse) return;
    const timer = setAiTimeout(() => setPulse(null), 450, 'transition');
    return () => clearAiTimeout(timer);
  }, [pulse]);

  useEffect(() => {
    if (!drawing) return;
    const command = callbacks.current.onTiebreak;
    const timer = setAiTimeout(() => {
      command();
      drawingLock.current = false; setDrawing(false); playSfx('reveal');
    }, 800);
    return () => clearAiTimeout(timer);
  }, [drawing, battle.id]);

  function buy(rule: OverrideRule) {
    if (drawing || getOverridePurchaseError(battle, rule)) return;
    onPurchase(rule); setPulse(rule); playSfx('override');
  }

  function lock() {
    if (!humanTurn || selected === null || !visible.ownHand.includes(selected) || commandLock.current === battle.revision) return;
    commandLock.current = battle.revision;
    onPlay(selected); setSelected(null); playSfx('card');
  }

  const status = drawing ? '抽牌信号封存中…' : match.status === 'AWAITING_REVEAL' ? '覆写规则执行中…'
    : finished ? match.winner === 'human' ? '镜像已断开。' : '覆写请求被驳回。'
      : match.status === 'TIEBREAK' ? '九轮同分 · 独立抽牌加赛'
        : match.status === 'ROUND_RESULT' ? last?.winner ? last.winner === 'human' ? '本回合，你得分。' : '本回合，镜像得分。' : '同值平局，无人得分。'
          : humanTurn ? '轮到你出牌。' : '镜像正在运算。';
  const activeText = `${battle.activeRules.includes('INVERT') ? '小者胜' : '大者胜'} / ${battle.activeRules.includes('DOUBLE') ? '胜者 +2 分' : '胜者 +1 分'} / ${battle.activeRules.includes('INTERFERENCE') ? '画像反制已屏蔽' : '画像模型在线'}`;
  const humanColor = overtime ? drawing ? null : lastDraw?.colors.human ?? null : visible.ownCommitted === null ? null : cardColor(visible.ownCommitted);
  const aiColor = overtime ? drawing ? null : lastDraw?.colors.ai ?? null : visible.opponentCommittedColor;
  const surchargeRound = battle.selfCheck?.surchargeRound;
  const selfCheckMessage = surchargeRound != null
    ? surchargeRound > match.round
      ? `镜像落后达 2 分，触发一次系统自检：第 ${surchargeRound} 回合所有覆写消耗 +1 匹斯，仅持续一回合。`
      : '系统自检防护生效：本回合所有覆写消耗 +1 匹斯，结算后恢复。'
    : null;
  const sampledReadings=model.crossGame?.games.filter(game=>game.ready).sort((a,b)=>b.samples-a.samples).slice(0,3).map(game=>`《${game.name}》：${game.reading}`)??[];
  const visibleLogs=model.crossGame?[model.logs[0]!,...(sampledReadings.length?sampledReadings:model.logs.slice(-3)),...decisionLog].slice(-7):[...model.logs,...decisionLog].slice(-7);

  return <div className={`override-battle ${pulse ? 'ov-command-pulse' : ''}`} aria-label={`Day ${day} 镜像覆写战`}>
    <aside className="ov-observer">
      <div className="ov-monitor-label"><span>OBSERVATION UNIT</span><span>● LIVE</span></div>
      <div className={`ov-portrait-room ov-emotion-${emotion}`}><MirrorPortrait emotion={emotion} /><span className="ov-feed-id">CAM_00 / SIGNAL CORRUPTED</span></div>
      <div className="ov-boss-identity"><span>HOSTILE MODEL // 00</span><h2>MIRROR</h2><p>镜像观测单元 <b>{emotion === 'calm' ? '扫描' : emotion === 'smirk' ? '锁定' : emotion === 'sweat' ? '过载' : '失稳'}</b></p></div>
      <dl className="ov-model-stats"><div><dt>反制理性</dt><dd>{model.personality.logic.toFixed(2)}</dd></div><div><dt>压力阈值</dt><dd>{model.personality.risk.toFixed(2)}</dd></div></dl>
      <section className="ov-reading-log" aria-label="镜像读心日志"><div className="section-label">MINDREAD / 镜像读心日志</div><p className="ov-model-source">{developerMode ? '开发者直达 / 高压基准模型' : model.fallback ? '观测不足 / 执行高压预案' : `历史样本 ${model.sampleCount} / 历次参赛记录`}</p><div role="log" aria-live="polite">{visibleLogs.map((line, index) => <p key={`${index}-${line}`}><span>{String(index + 1).padStart(2, '0')}</span>{line}</p>)}</div>{model.crossGame&&<details className="ov-crossgame-readings"><summary>全14款画像来源 · {model.crossGame.coveredGames}款已采样</summary><p>只使用跨周目真实行为，未达采样门槛的玩法回退基准。</p>{model.crossGame.games.map(game=><p key={game.id}><b>《{game.name}》</b> {game.reading}</p>)}</details>}</section>
      <div className="ov-model-rates"><span>加注激进度 <b>{percent(model.aggression)}</b></span><span>诈唬率 <b>{percent(model.bluffRate)}</b></span><span>违约率 <b>{percent(model.betrayalRate)}</b></span></div>
    </aside>

    <section className="ov-workspace">
      <header className="ov-heading"><div><span className="section-label">DAY {String(day).padStart(2, '0')} / SYSTEM OVERRIDE</span><h1>系统覆写战</h1><p>黑与白 / 最后一条未授权指令</p></div><span className="ov-round">{overtime ? `加赛 ${match.tiebreakCount + (finished ? 0 : 1)}` : `ROUND ${String(match.round).padStart(2, '0')} / 09`}</span></header>
      <section className="ov-rule-console" aria-label="系统规则覆写栏"><div className="ov-rule-title"><h2>系统规则覆写栏</h2><span>◇ {battle.pieces.length} 匹斯可用</span></div><p className="ov-current-rules" aria-live="polite">{activeText}</p>{selfCheckMessage && <p className="ov-self-check" role="status" aria-label="系统自检">{selfCheckMessage}</p>}<div className="ov-rule-grid">{RULES.map((rule) => {
        const error = drawing ? '抽牌已锁定，当前不能覆写。' : getOverridePurchaseError(battle, rule.kind);
        const active = battle.activeRules.includes(rule.kind);
        const cost = getOverrideCost(battle, rule.kind);
        return <div key={rule.kind} className={`ov-rule ${active ? 'ov-rule-active' : ''}`}><span className="game-tooltip-anchor" tabIndex={Boolean(error)?0:undefined} data-game-tooltip={`override.${rule.kind}`} data-tooltip-unavailable={Boolean(error)?(error??'当前无法覆写'):undefined}><button disabled={Boolean(error)} style={Boolean(error)?{pointerEvents:'none'}:undefined} aria-label={`${rule.name} · ${cost} 匹斯`} aria-pressed={active} data-game-tooltip={`override.${rule.kind}`} onClick={() => buy(rule.kind)}><small>{rule.command}</small><b>{rule.name}</b><span>{active ? '指令已写入' : `消耗 ${cost} 匹斯`}</span></button></span><p>{active ? '本回合已付费，不可重复购买。' : error ?? rule.instruction}</p></div>;
      })}</div><p className="ov-rule-scope">仅对本回合生效，可叠加不同指令；每种每回合只扣一次。平局不加分，结算后全部复原。加赛每次重新抽牌，上一回合的覆写不会带入。{battle.selfCheck && (battle.selfCheck.triggered ? surchargeRound == null ? ' 本局系统自检已结束，不会再次加价。' : '' : ' 镜像首次落后达 2 分时，将对下一回合进行一次加价自检。')}</p></section>

      <div className="ov-scoreboard" aria-label={`比分，你 ${match.scores.human}，镜像 ${match.scores.ai}`}><div><span>你 / SUBJECT 06</span><b>{match.scores.human}</b></div><p>FIRST TO <strong>5</strong><span>或九轮后领先</span></p><div><span>MIRROR / UNIT 00</span><b>{match.scores.ai}</b></div></div>
      <section className={`ov-card-table ${busy ? 'ov-table-busy' : ''}`} aria-label="覆写战牌桌"><div className="ov-table-pair"><div><span>你的{overtime ? '抽牌' : '扣牌'} · {match.leader === 'human' ? '先手' : '后手'}</span><SealedCard color={humanColor} ownValue={overtime ? undefined : visible.ownCommitted} label="你的牌" /></div><b className="ov-versus">VS</b><div><span>镜像{overtime ? '抽牌' : '扣牌'} · {match.leader === 'ai' ? '先手' : '后手'}</span><SealedCard color={aiColor} label="镜像的牌" /></div></div><div className="ov-status" aria-live="polite"><h2>{status}</h2><p>{busy ? '密封信息判定中，请等待裁决。' : humanTurn ? match.leader === 'human' ? '先手只公开颜色。覆写不读取镜像的隐藏点数。' : `镜像已扣下${aiColor ? colorName(aiColor) : ''}牌。根据颜色选择你的回应。` : match.status === 'TIEBREAK' ? '从各自完整 0–8 牌池独立抽牌；相同则重抽。' : '双方点数保持封存，公开颜色、胜负与累计比分。'}</p></div></section>

      {!overtime && !finished && <section className="ov-hand"><div className="ov-hand-heading"><span>YOUR HAND / 你的手牌</span><span>剩余 {visible.ownHand.length} / 9</span></div><div className="ov-hand-grid" role="group" aria-label="覆写战选择手牌">{Array.from({ length: 9 }, (_, index) => {
        const value = index as CardValue;
        const used = !visible.ownHand.includes(value);
        return <button key={value} className={`ov-hand-card ${cardColor(value)} ${used ? 'ov-used' : ''} ${selected === value ? 'ov-selected' : ''}`} disabled={used || !humanTurn} aria-label={`覆写手牌 ${value}`} aria-pressed={selected === value} onClick={() => { setSelected(value); playSfx('click'); }}><span>{colorName(cardColor(value))}</span><b>{value}</b><small>{used ? '已用' : selected === value ? '已选' : '可用'}</small></button>;
      })}</div><p className="ov-hand-key">奇数为黑，偶数为白。每张仅用一次。镜像只能观察公开颜色。</p></section>}

      <div className="ov-action-area">{humanTurn && <button className="button primary ov-primary-action" disabled={selected === null} onClick={lock}>锁定覆写手牌</button>}{match.status === 'ROUND_RESULT' && <button className="button primary ov-primary-action" onClick={() => { if (commandLock.current === battle.revision) return; commandLock.current = battle.revision; setSelected(null); onAdvance(); playSfx('click'); }}>进入下一覆写回合</button>}{match.status === 'TIEBREAK' && <button className="button primary ov-primary-action" disabled={drawing} onClick={() => { if (drawingLock.current) return; drawingLock.current = true; setDrawing(true); playSfx('card'); }}>{drawing ? '抽牌判定中…' : '锁定加赛规则并抽牌'}</button>}{finished && <button className="button primary ov-primary-action" onClick={onRestart}>开启新周目</button>}</div>
      <section className="ov-public-log" aria-label="覆写战公开记录"><span className="section-label">PUBLIC RECORD / 规则执行记录</span>{visible.history.slice(-5).map((record) => {
        const rules = battle.purchases.filter((entry) => !entry.overtime && entry.round === record.round).map((entry) => ruleName(entry.kind));
        return <p key={record.round}><span>R{String(record.round).padStart(2, '0')}</span>你·{colorName(record.colors.human)} / 镜像·{colorName(record.colors.ai)}<b>{record.winner ? record.winner === 'human' ? '你得分' : '镜像得分' : '平局'} · {record.scores.human}:{record.scores.ai}</b>{rules.length > 0 && <small>已执行：{rules.join(' / ')}</small>}</p>;
      })}{visible.tiebreakCount > 0 && <p><span>EXT</span>独立抽牌已进行 {visible.tiebreakCount} 次{lastDraw?.winner ? `，${lastDraw.winner === 'human' ? '你' : '镜像'}获胜。` : '，上次相同，重新抽牌。'}</p>}</section>
      {developerMode && <details className="ov-dev-notes"><summary>开发者公开规则提示</summary><p>反转时小牌更有利；双倍能将单次胜利变为 2 分；干扰会让镜像在合法手牌中均匀抽样。这里不会显示镜像隐藏点数，也不会改写真实胜负。</p></details>}
    </section>
  </div>;
}
