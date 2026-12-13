import {setAiTimeout,clearAiTimeout} from '../../tempo/timers';
import GameTooltip from '../../components/GameTooltip';
import { useEffect, useRef, useState } from 'react';
import PixelAvatar from '../../components/pixel/PixelAvatar';
import { getContestantPresentation } from '../../data/npcs';
import type { EmotionState } from '../../types/game';
import type { MinigamePluginProps } from '../../types/minigame';
import { playSfx } from '../../utils/sfx';
import { chooseCard } from './ai';
import { createTrackedRng } from '../../v2/random';
import { acceptedRuntime, validateBlackWhiteRuntime } from '../../v2/pluginRuntime';
import {BlackWhiteDashboard} from '../../v3/DeathPanels';
import {buildBlackWhiteDashboard,buildBlackWhiteLedgerFrame} from '../../v3/deathAdapters';
import BehaviorLedger from '../../v3/BehaviorLedger';
import {useRevealGate} from '../../v3/presentation/revealGate';
import {MatchRegion} from '../../v31/BattleDock';
import {
  advanceRound, buildAiObservation, canPeek, createMatch, getPublicView, lockCard,
  peekOpponent, resolveRound, resolveTiebreak,
  type BlackAndWhiteState, type CardColor, type CardValue,
} from './engine';

interface ViewProps extends MinigamePluginProps {
  onRestart?: () => void;
  /** A season host can return to its results screen instead of resetting a standalone duel. */
  onContinue?: () => void;
  continueLabel?: string;
  practice?: boolean;
}

const colorOf = (card: number) => card % 2 ? 'black' : 'white';
const colorLabel = (card: number) => card % 2 ? '黑' : '白';

type DuelDialogue = Record<EmotionState | 'victory' | 'defeat', string>;
const DIALOGUE: Record<string, DuelDialogue> = {
  'lin-mo': {
    calm: '每张牌都有机会成本。你的选择呢？',
    smirk: '这一次，期望值站在我这边。',
    sweat: '偏差仍在容许范围内。继续。',
    tilt: '样本不够。现在放弃并不理性。',
    victory: '概率从不承诺照顾任何人。',
    defeat: '记录这次偏差。我会重新计算。',
  },
  'lu-xiao': {
    calm: '数字会骗人。胆量不会。来一局？',
    smirk: '你以为你看到了答案？那只是牌背。',
    sweat: '只差一张。下一手，你敢继续吗？',
    tilt: '只差一张。下一手，你敢继续吗？',
    victory: '别紧张。这里的每个人，都有输的时候。',
    defeat: '……这次，算你看穿了我。',
  },
  'su-wan': {
    calm: '颜色是公开的。诚意就未必了。',
    smirk: '谢谢你，把机会留给了我。',
    sweat: '先看这轮落下哪张牌。',
    tilt: '这笔账，我记下了。',
    victory: '合作愉快。可惜只有我能离开。',
    defeat: '你比传闻中更难说服。',
  },
  'chen-yu': {
    calm: '按规则出牌。这是我们共同的底线。',
    smirk: '本回合的判定没有争议。',
    sweat: '一次失分，不构成放弃的理由。',
    tilt: '失信的代价，我们会算清楚。',
    victory: '协议已执行。胜负到此为止。',
    defeat: '我接受规则内的结果。',
  },
  'xia-zhi': {
    calm: '选牌之前，你的表情已经动了。',
    smirk: '有趣。你刚才的停顿说明了什么？',
    sweat: '没关系，意外也是一种线索。',
    tilt: '如果都按常理走，就太无聊了。',
    victory: '猜中了结果，却未必猜中了我。',
    defeat: '这次实验的结论，出乎意料。',
  },
};
const DEFAULT_DIALOGUE: DuelDialogue = {
  calm: '只能看见颜色。你会如何选择？',
  smirk: '下一张牌，也许会改变局面。',
  sweat: '胜负还没结束。',
  tilt: '这一次，我不会退让。',
  victory: '对决已经结束。',
  defeat: '这一次，是你赢了。',
};

function CardBack({ color, ownValue, peek, overtime = false }: {
  color: CardColor | null;
  ownValue?: CardValue | null;
  peek?: number;
  overtime?: boolean;
}) {
  const revealed = ownValue ?? peek;
  return (
    <div className={`table-card ${color === null ? 'empty-card' : color} ${revealed !== undefined ? 'known-card' : ''}`}>
      {color === null ? (
        <>
          <span className="card-corner" />
          <span className="empty-card-symbol">+</span>
          <span className="card-slot-label">{overtime ? '等待抽牌' : '等待扣牌'}</span>
        </>
      ) : (
        <>
          <span className="card-corner">{color === 'black' ? '黑' : '白'}</span>
          {revealed !== undefined
            ? <span className="card-number">{revealed}</span>
            : <span className="card-sigil" aria-hidden="true"><i /><i /><i /></span>}
          <span className="card-slot-label">{
            ownValue !== undefined && ownValue !== null ? '已锁定'
              : peek !== undefined ? '透视信号' : '点数隐藏'
          }</span>
        </>
      )}
    </div>
  );
}

/** The host passes only the two active duel participants, one of whom is human. */
export default function BlackAndWhiteView({
  players, day, onBurnPiece, onComplete, onRestart, onContinue, continueLabel, practice,
  matchId = 'blackAndWhite-practice', difficulty, rngSeed, profileSnapshot, runtime, onRuntimeChange, modifier,
}: ViewProps) {
  const gate=useRevealGate();
  const human = players.find((player) => player.isHuman)!;
  const opponent = players.find((player) => !player.isHuman)!;
  const presentation = getContestantPresentation(opponent.id);
  const [saved] = useState(() => acceptedRuntime(runtime, 'blackAndWhite', matchId, validateBlackWhiteRuntime));
  const [random] = useState(() => createTrackedRng(rngSeed ?? 0, saved?.rngStep ?? 0));
  const rng = rngSeed === undefined ? undefined : random.next;
  const [match, setMatch] = useState<BlackAndWhiteState>(() => saved ? structuredClone(saved.state) as BlackAndWhiteState : createMatch('human'));
  const latest = useRef(match);
  const completed = useRef(false);
  const profile = useRef({ cardsPlayed: 0, highCardsPlayed: 0, bluffOpportunities: 0, bluffsAttempted: 0,
    blackCardsPlayed: 0, colorCardsObserved: 0, lateCardsPlayed: 0, lateBlackCardsPlayed: 0, ...saved?.profileDelta });
  const drawingLock = useRef(false);
  const [selected, setSelected] = useState<CardValue | null>(null);
  const [notice, setNotice] = useState('');
  const [drawing, setDrawing] = useState(false);

  function update(next: BlackAndWhiteState) {
    latest.current = next;
    checkpoint(next);
    setMatch(next);
  }
  function checkpoint(next: BlackAndWhiteState) { onRuntimeChange?.({pluginId: 'blackAndWhite', matchId, state: next, rngStep: random.getStep(), profileDelta: {...profile.current},ui:{...saved?.ui,participantIds:[human.id,opponent.id]}}); }
  useEffect(() => { checkpoint(latest.current); }, []);

  useEffect(() => {
    if (match.status !== 'PLAYING' || match.turn !== 'ai') return;
    const timer = setAiTimeout(() => {
      const current = latest.current;
      if (current !== match) return;
      const decision = chooseCard(buildAiObservation(current), opponent, day, rng, difficulty, profileSnapshot);
      update(lockCard(current, 'ai', decision.card));
      playSfx('card');
    }, 650);
    return () => clearAiTimeout(timer);
  }, [match, opponent, day]);

  useEffect(() => {
    if (match.status !== 'AWAITING_REVEAL') return;
    return gate.defer(`${matchId}:bw:${match.round}:reveal`,'黑白牌已封存，等待亮牌',() => {
      if (latest.current !== match) return;
      const next = resolveRound(match);
      update(next);
      const record = next.history.at(-1);
      playSfx(next.status === 'FINISHED' ? next.winner === 'human' ? 'win' : 'lose' : 'reveal');
      setNotice(
        next.status === 'FINISHED' ? '对决已结算。剩余匹斯全部归胜者所有。'
          : next.status === 'TIEBREAK' ? '九回合同分。请进行抽牌加赛。'
            : record?.winner === 'human' ? '你拿下了这一分。下一回合，由你先手。'
              : record?.winner === 'ai' ? `${opponent.name}得分。下一回合，对方先扣牌。`
                : '平局。双方不得分，先手保持不变。',
      );
    });
  }, [match, opponent.name]);

  useEffect(() => {
    if (match.status !== 'FINISHED' || completed.current || !match.winner) return;
    completed.current = true;
    const winner = match.winner === 'human' ? human : opponent;
    const loser = match.winner === 'human' ? opponent : human;
    onComplete({
      profileDelta: { ...profile.current },
      winnerIds: [winner.id],
      loserId: loser.id,
      pieceRewards: {},
      playerStatsDelta: {
        bluffsAttempted: 0, bluffsCaught: 0, betrayalsCommitted: 0,
        piecesBurned: Number(match.peekUsed.human),
      },
      summaryLog: [
        `${winner.name}赢下黑与白，${loser.name}被淘汰。`,
        `胜者收缴败者剩余的 ${loser.pieces.length} 枚匹斯。`,
      ],
    });
  }, [match, human, opponent, onComplete]);

  const humanTurn = match.status === 'PLAYING' && match.turn === 'human';
  const visible = getPublicView(match, 'human');
  const revealing = match.status === 'AWAITING_REVEAL';
  const finished = match.status === 'FINISHED';
  const lastRound = match.history.at(-1);
  const npcTilted = opponent.isTilted || (day >= 2 && opponent.pieces.length === 0);
  const emotion: EmotionState = finished ? match.winner === 'ai' ? 'smirk' : 'tilt'
    : lastRound?.winner === 'human' ? npcTilted ? 'tilt' : 'sweat'
      : lastRound?.winner === 'ai' ? 'smirk' : npcTilted ? 'tilt' : 'calm';
  const overtime = match.status === 'TIEBREAK' || match.tiebreakCount > 0;
  const lastDraw = match.tiebreakHistory.at(-1);
  const peek = visible.peekInfo;
  const activePeek = !overtime && peek?.round === match.round ? peek : null;
  const canBurn = !modifier?.disablePieceBurn && canPeek(match, 'human') && human.pieces.length > 0;
  const roundLabel = overtime
    ? `加赛第 ${match.tiebreakCount + (drawing ? 1 : 0) || 1} 次`
    : `第 ${String(match.round).padStart(2, '0')} 回合`;

  function playCard() {
    const current = latest.current;
    if (selected === null || current.status !== 'PLAYING' || current.turn !== 'human') return;
    const next = lockCard(current, 'human', selected);
    profile.current.cardsPlayed++;
    profile.current.colorCardsObserved++;
    if (selected >= 7) profile.current.highCardsPlayed++;
    if (selected % 2 === 1) profile.current.blackCardsPlayed++;
    if (current.round >= 7) {
      profile.current.lateCardsPlayed++;
      if (selected % 2 === 1) profile.current.lateBlackCardsPlayed++;
    }
    if (current.leader === 'human') {
      profile.current.bluffOpportunities++;
      if (selected <= 1) profile.current.bluffsAttempted++;
    }
    update(next);
    setSelected(null);
    setNotice('');
    playSfx('card');
  }

  function burnPiece() {
    const current = latest.current;
    if (!canPeek(current, 'human')) return;
    if (!onBurnPiece(human.id, 'BLACK_AND_WHITE_PEEK')) {
      setNotice('匹斯不足，无法建立透视信号。');
      playSfx('error');
      return;
    }
    update(peekOpponent(current, 'human').state);
    playSfx('chip');
    setNotice('1 枚匹斯已烧毁。透视信号只对本回合有效。');
  }

  function nextRound() {
    if (latest.current.status !== 'ROUND_RESULT') return;
    update(advanceRound(latest.current));
    setSelected(null);
    setNotice('');
    playSfx('click');
  }

  function tiebreak() {
    if (latest.current.status !== 'TIEBREAK' || drawingLock.current) return;
    // Lock synchronously, even if several clicks occur before React renders the disabled button.
    drawingLock.current = true;
    setDrawing(true);
    playSfx('card');
  }

  useEffect(() => {
    if (!drawing) return;
    return gate.defer(`${matchId}:bw:draw:${latest.current.tiebreakCount}`,'加赛抽牌即将揭晓',() => {
      const current = latest.current;
      if (current.status !== 'TIEBREAK') {
        drawingLock.current = false;
        setDrawing(false);
        return;
      }
      const next = resolveTiebreak(current, rng);
      update(next);
      drawingLock.current = false;
      setDrawing(false);
      playSfx(next.status === 'FINISHED' ? next.winner === 'human' ? 'win' : 'lose' : 'reveal');
      setNotice(next.status === 'FINISHED'
        ? '加赛已判定。胜负已写入协议。' : '加赛平局。重新洗牌，再抽一次。');
    });
  }, [drawing]);

  const statusTitle = drawing ? '抽牌判定中'
    : revealing ? '胜负判定中'
      : finished ? match.winner === 'human' ? '你，存活。' : '实验结束。'
        : match.status === 'TIEBREAK' ? '同分 · 最后一张命运'
          : match.status === 'ROUND_RESULT'
            ? lastRound?.winner === 'human' ? '本回合，你赢。'
              : lastRound?.winner === 'ai' ? `本回合，${opponent.name}赢。` : '平局。无人得分。'
            : humanTurn ? '轮到你出牌' : `${opponent.name}正在扣牌`;
  const statusDetail = finished
    ? match.winner === 'human' ? '对手被淘汰。剩余匹斯已转入你的名下。' : '你被淘汰。剩余匹斯已由对手收缴。'
    : revealing || drawing ? '信号已锁定。等待协议裁决……'
      : match.status === 'TIEBREAK' ? '各从完整牌池随机抽一张，平局则重抽。'
        : humanTurn ? match.leader === 'human' ? '你是先手。对方只能看到你的牌色。'
          : `你是后手。对方已扣下${visible.opponentCommittedColor === 'black' ? '黑' : '白'}牌。`
          : match.status === 'ROUND_RESULT' ? '双方具体点数保持隐藏。' : '观察对手的颜色，推测隐藏的数字。';
  const dialoguePool = DIALOGUE[opponent.id] ?? DEFAULT_DIALOGUE;
  const dialogue = `“${dialoguePool[finished ? match.winner === 'ai' ? 'victory' : 'defeat' : emotion]}”`;
  const humanCardColor = overtime
    ? drawing ? null : lastDraw?.colors.human ?? null
    : visible.ownCommitted === null ? null : colorOf(visible.ownCommitted);
  const opponentCardColor = overtime
    ? drawing ? null : lastDraw?.colors.ai ?? null
    : visible.opponentCommittedColor;
  const emptyBalanceHint = practice ? '匹斯已用尽。每局透视最多使用一次。'
    : day === 1 ? '首日 0 匹斯起跑。可从主菜单的全游戏练习室开启特权练习。'
      : '你当前没有匹斯。此局无法使用透视。';

  return (
    <div className="duel-layout bw-focus-layout">
      <MatchRegion target="records"><aside className="observer-panel">
        <div className="monitor-label">
          <span>CAM_{opponent.codename} / 对手观察</span><span className="rec"><i /> REC</span>
        </div>
        <div className={`portrait-room emotion-${emotion}`}>
          <div className="room-grid" /><div className="room-light" /><div className="room-ring" />
          <div className="monitor-corner top-left" /><div className="monitor-corner top-right" />
          <div className="monitor-corner bottom-left" /><div className="monitor-corner bottom-right" />
          <div className="subject-id">SUBJECT<br /><b>{opponent.codename}</b></div>
          <PixelAvatar seed={opponent.avatarSeed} emotion={emotion} name={opponent.name}
            speaking={humanTurn} className="npc-portrait" accent={presentation.accent} />
          <span className="portrait-watermark">BLACKBOX / LIVE FEED</span>
          <div className="portrait-scanlines" />
        </div>
        <div className="subject-profile">
          <div className="subject-heading">
            <div>
              <span className="subject-code">#{opponent.codename} · {presentation.archetype}</span>
              <h2>{opponent.name}</h2>
            </div>
            <span className={`emotion-badge ${emotion}`}>
              {emotion === 'calm' ? '冷静' : emotion === 'smirk' ? '得意' : emotion === 'sweat' ? '紧张' : '上头'}
            </span>
          </div>
          <div className="subject-meta">
            <span>{opponent.roleTitle}</span><span className="gold">◇ {opponent.pieces.length} 匹斯</span>
          </div>
          <div className="trait-bars">
            <div><span>理性</span><i><b style={{ width: `${opponent.personality.logic * 100}%` }} /></i><small>{opponent.personality.logic.toFixed(2)}</small></div>
            <div><span>风险</span><i><b style={{ width: `${opponent.personality.risk * 100}%` }} /></i><small>{opponent.personality.risk.toFixed(2)}</small></div>
          </div>
        </div>
        <div className="dialogue-box">
          <span className="dialogue-speaker">{opponent.name} <span>// PRIVATE CHANNEL</span></span>
          <p key={dialogue}>{dialogue}</p>
        </div>
        <details className="v3-bw-log"><summary>精简公开战报 · {match.history.length} 轮</summary><section className="event-log" aria-label="对局记录">
          <div className="section-label">EVENT LOG <span>/ 公开记录</span></div>
          <div className="log-content">
            <p className="log-initial"><span>SYS</span> 双方牌池已发放。点数不公开。</p>
            {match.history.slice(-4).map((record) => (
              <p key={record.round}>
                <span>R{String(record.round).padStart(2, '0')}</span>
                你·{record.colors.human === 'black' ? '黑' : '白'} / {opponent.name}·{record.colors.ai === 'black' ? '黑' : '白'}
                <b className={record.winner === 'human' ? 'teal' : ''}>
                  {record.winner === 'human' ? '你得分' : record.winner === 'ai' ? `${opponent.name}得分` : '平局'}
                </b>
              </p>
            ))}
            {match.tiebreakCount > 0 && <p><span>EXT</span> 已进行 {match.tiebreakCount} 次抽牌加赛</p>}
          </div>
        </section></details>
      </aside></MatchRegion>

      <section className="game-panel bw-focus-game" aria-label="黑与白对局">
        <MatchRegion target="records"><div className="game-heading">
          <div>
            <div className="section-label">ELIMINATION GAME / 01</div>
            <h1>黑<span className="title-amp">与</span>白<span className="game-title-en">BLACK & WHITE</span></h1>
          </div>
          <div className="round-counter">
            <span>{roundLabel}</span>
            <div className="round-pips">{Array.from({ length: 9 }, (_, index) => (
              <i key={index} className={index < match.history.length ? 'played' : index === match.round - 1 && !finished ? 'current' : ''} />
            ))}</div>
          </div>
        </div></MatchRegion>
        <BlackWhiteDashboard data={buildBlackWhiteDashboard(match)}/><BehaviorLedger frame={buildBlackWhiteLedgerFrame(match,players,matchId)}/>
        <MatchRegion target="records"><div className="scoreboard">
          <div className="score-side human-score">
            <span className="score-name">你 <small>#{human.codename}</small></span><b>{match.scores.human}</b>
            <div className="score-dots">{Array.from({ length: 5 }, (_, index) => <i key={index} className={index < match.scores.human ? 'filled' : ''} />)}</div>
          </div>
          <div className="score-center"><span>FIRST TO</span><b>5</b><small>分</small></div>
          <div className="score-side ai-score">
            <span className="score-name">{opponent.name} <small>#{opponent.codename}</small></span><b>{match.scores.ai}</b>
            <div className="score-dots">{Array.from({ length: 5 }, (_, index) => <i key={index} className={index < match.scores.ai ? 'filled' : ''} />)}</div>
          </div>
        </div></MatchRegion>

        <div className={`card-table ${revealing || drawing ? 'is-revealing' : ''} ${match.status === 'ROUND_RESULT' || finished ? 'is-result' : ''}`}>
          <span className="table-caption">SEALED INFORMATION / 密封信息</span>
          <div className="table-cards">
            <div className="card-position">
              <span className={`seat-label ${match.leader === 'human' ? 'is-leader' : ''}`}>
                你的{overtime ? '抽牌' : '扣牌'} <small>{overtime ? '加赛' : match.leader === 'human' ? '先手' : '后手'}</small>
              </span>
              <CardBack color={humanCardColor} ownValue={overtime ? undefined : visible.ownCommitted} overtime={overtime} />
            </div>
            <div className="table-versus"><span /><b>VS</b><span /></div>
            <div className="card-position">
              <span className={`seat-label ${match.leader === 'ai' ? 'is-leader' : ''}`}>
                {opponent.name}的{overtime ? '抽牌' : '扣牌'} <small>{overtime ? '加赛' : match.leader === 'ai' ? '先手' : '后手'}</small>
              </span>
              <CardBack color={opponentCardColor}
                peek={activePeek?.kind === 'committed' ? activePeek.value : undefined} overtime={overtime} />
            </div>
          </div>
          <div className={`round-message ${revealing || drawing ? 'suspense-message' : ''}`} aria-live="polite" aria-atomic="true">
            <h2>{statusTitle}<span className="loading-dots">{revealing || drawing ? '…' : ''}</span></h2>
            <p>{statusDetail}</p>{(revealing || drawing) && <span className="reveal-progress" />}
          </div>
        </div>

        <div className="hand-section">
          <div className="hand-header"><span>你的手牌 <small>YOUR HAND</small></span><span className="muted">剩余 <b>{visible.ownHand.length}</b> / 9</span></div>
          <div className="hand-cards" role="group" aria-label="选择手牌">
            {Array.from({ length: 9 }, (_, value) => {
              const used = !visible.ownHand.includes(value as CardValue);
              return (
                <GameTooltip key={value} tooltip={"blackAndWhite.card"} unavailable={(used || !humanTurn)?((!humanTurn)?"仅限己方行动回合":"先选择一张尚未消耗的牌，再确认封存。"):undefined}><button key={value} className={`hand-card ${colorOf(value)} ${used ? 'used' : ''} ${selected === value ? 'selected' : ''}`}
                  disabled={used || !humanTurn} aria-label={`${value}，${colorLabel(value)}牌${used ? '，已使用' : ''}`}
                  aria-pressed={selected === value} onClick={() => { setSelected(value as CardValue); playSfx('click'); }}>
                  <span className="mini-card-color">{colorLabel(value)}</span><b>{value}</b>
                  <span className="card-under-label">{used ? '已用' : selected === value ? '已选' : '可用'}</span>
                </button></GameTooltip>
              );
            })}
          </div>
          <div className="hand-key"><span><i className="black-key" /> 奇数 · 黑牌</span><span><i className="white-key" /> 偶数 · 白牌</span><span>用过即弃 · 点数保密</span></div>
        </div>

        <div className="action-area" data-core-actions="blackAndWhite">
          <div className="action-buttons">
            <GameTooltip tooltip={"blackAndWhite.burn"} unavailable={(!canBurn || drawing)?("匹斯不足、已用过每局一次透视，或当前不在合法出牌窗口。"):undefined}><button className="button burn-button" disabled={!canBurn || drawing} onClick={burnPiece}>
              <span aria-hidden="true">◇</span> {match.peekUsed.human ? '本局透视已使用' : '烧匹斯 · 透视'}<small>−1</small>
            </button></GameTooltip>
            {finished ? (
              <button className="button primary" onClick={onContinue ?? onRestart}>
                {onContinue ? continueLabel ?? '继续赛季' : '再来一局'} <span aria-hidden="true">↻</span>
              </button>
            ) : match.status === 'TIEBREAK' ? (
              <GameTooltip tooltip={"blackAndWhite.tie"} unavailable={(drawing)?("加赛牌正在判定，请等待本次揭晓。"):undefined}><button className="button primary" disabled={drawing} onClick={tiebreak}>{drawing ? '正在抽牌…' : '抽牌加赛'}</button></GameTooltip>
            ) : match.status === 'ROUND_RESULT' ? (
              <button className="button primary" data-round-continue="true" onClick={nextRound}>下一回合 <span aria-hidden="true">+</span></button>
            ) : (
              <GameTooltip tooltip={"blackAndWhite.card"} unavailable={(!humanTurn || selected === null)?((!humanTurn)?"仅限己方行动回合":"先选择一张尚未消耗的牌，再确认封存。"):undefined}><button className="button primary" disabled={!humanTurn || selected === null} onClick={playCard}>
                {revealing ? '正在判定…' : humanTurn ? selected === null ? '请选择一张牌' : `锁定 ${selected} · ${colorLabel(selected)}牌` : '等待对手…'}
                <span className="lock-icon" aria-hidden="true">▣</span>
              </button></GameTooltip>
            )}
          </div>
          <div className="action-hint" aria-live="polite">
            {activePeek ? (
              <span className="gold">{activePeek.kind === 'committed'
                ? `透视：${opponent.name}本回合扣下 ${activePeek.value}。`
                : `透视：${opponent.name}当前剩余最大牌为 ${activePeek.value}，并非本回合必出。`}</span>
            ) : notice || (difficulty === 'rookie' && humanTurn ? '观摩提示：只能从颜色推断点数；高牌较稳，但用过就不能再用。' : human.pieces.length === 0 && !match.peekUsed.human ? emptyBalanceHint
              : match.peekUsed.human ? '每局一次透视已使用。'
                : match.leader === 'human' ? '先手透视：查看对手剩余最大牌。' : '后手透视：查看对手本回合精确点数。')}
          </div>
        </div>
      </section>
    </div>
  );
}
