import {fateNames} from '../narrative/finale';
import {ChefBadges,SeasonSeedShare} from '../season/ChallengeHud';
import QualityIdentity from '../story/QualityIdentity';
import { archivedMystery } from '../story/mysteryEndings';
import { useMetaStore } from '../store/useMetaStore';
import { useSeasonStore } from '../store/useSeasonStore';
import type { PlayerProfile } from '../types/meta';
import { isCircuitClosed } from '../meta/pieces';
import { playSfx } from '../utils/sfx';
import EndingCG from '../v3/presentation/EndingCG';
import {usePreferencesStore} from '../store/usePreferencesStore';
import './ending.css';

function StatsCard({ profile, title }: { profile: Partial<PlayerProfile>; title: string }) {
  const percentage = (a = 0, b = 0) => b > 0 ? `${Math.round(Math.min(1, a / b) * 100)}%` : '暂无样本';
  const data = [
    ['赛季结束', profile.seasonsPlayed ?? 0], ['竞拍场次 / 出价', `${profile.auctionsPlayed ?? 0} / ${profile.bidsPlaced ?? 0}`],
    ['竞拍筹码支出 / 预算', `${profile.bidChipsSpent ?? 0} / ${profile.bidBudgetTotal ?? 0}`],
    ['平均加注激进度', percentage(profile.bidAggressionTotal, profile.bidsPlaced)],
    ['诈唬率', percentage(profile.bluffsAttempted, profile.bluffOpportunities)],
    ['违约 / 契约', `${profile.betrayalsCommitted ?? 0} / ${profile.agreementsMade ?? 0}`],
    ['违约率', percentage(profile.betrayalsCommitted, profile.agreementsMade)],
    ['实际出牌', profile.cardsPlayed ?? 0],
    ['高牌使用', `${profile.highCardsPlayed ?? 0} / ${profile.cardsPlayed ?? 0}`],
    ['黑牌 / 颜色采样', `${profile.blackCardsPlayed ?? 0} / ${profile.colorCardsObserved ?? 0}`],
    ['残局黑牌', `${profile.lateBlackCardsPlayed ?? 0} / ${profile.lateCardsPlayed ?? 0}`],
    ...((profile.commonsRounds??0)>0 ? [['公地轮数 / 掠夺', `${profile.commonsRounds} / ${profile.commonsRaids??0}`],['共筑违约率',percentage(profile.commonsBetrayals,profile.commonsPacts)]] : []),
    ...((profile.meanGuesses??0)>0 ? [['均数提交 / 精准命中',`${profile.meanGuesses} / ${profile.meanExactHits??0}`]] : []),
    ...((profile.pokerHands??0)>0 ? [['扑克手数',profile.pokerHands!],['扑克弃牌率',percentage(profile.pokerFolds,profile.pokerHands)],['扑克诈唬率',percentage(profile.pokerBluffs,profile.pokerHands)]] : []),
    ...((profile.cipherGuesses??0)>0 ? [['密码猜测 / 解出',`${profile.cipherGuesses} / ${profile.cipherSolved??0}`]] : []),
    ...((profile.horseTrades??0)+(profile.horsePacts??0)+(profile.horseIntelPeeks??0)>0 ? [['暗股交易 / 砸盘',`${profile.horseTrades??0} / ${profile.horseDumps??0}`],['暗股违约率',percentage(profile.horseBetrayals,profile.horsePacts)]] : []),
    ...((profile.contactRounds??0)>0 ? [['接触轮次 / 接触成功',`${profile.contactRounds} / ${profile.contactAccepted??0}`],['带毒违约率',percentage(profile.contactInfectedBetrayals,profile.contactPacts)]] : []),
    ...((profile.rpsRounds??0)>0 ? [['猜拳轮次 / 封锁',`${profile.rpsRounds} / ${profile.rpsLocks??0}`],['石头 / 剪刀 / 布',`${profile.rpsRock??0} / ${profile.rpsScissors??0} / ${profile.rpsPaper??0}`]] : []),
    ...((profile.diceCalls??0)>0 ? [['骰盅叫价 / 质疑',`${profile.diceCalls} / ${profile.diceChallenges??0}`],['骰盅质疑命中',percentage(profile.diceChallengeWins,profile.diceChallenges)],['骰盅诈唬率',percentage(profile.diceBluffs,profile.diceCalls)]] : []),
    ...((profile.formulaRounds??0)>0 ? [['公式轮次 / 精确命中',`${profile.formulaRounds} / ${profile.formulaExactHits??0}`],['公式出价 / 筹码',`${profile.formulaBids??0} / ${profile.formulaBidSpent??0}`],['公式违约率',percentage(profile.formulaBetrayals,profile.formulaPacts)]] : []),
    ...((profile.shogiMoves??0)>0 ? [['将棋落子 / 吃子 / 打入',`${profile.shogiMoves} / ${profile.shogiCaptures??0} / ${profile.shogiDrops??0}`],['将棋悔棋 / 安全突入',`${profile.shogiUndos??0} / ${profile.shogiTryWins??0}`]] : []),
    ...((profile.flipMoves??0)>0 ? [['翻色落子 / 翻牌',`${profile.flipMoves} / ${profile.flipCaptured??0}`],['角落占位 / 透视',`${profile.flipCornerMoves??0} / ${profile.flipPeeks??0}`]] : []),
    ['诈唬 / 机会', `${profile.bluffsAttempted ?? 0} / ${profile.bluffOpportunities ?? 0}`],
    ['投票 / 公开表态', `${profile.votesCast ?? 0} / ${profile.declarationsMade ?? 0}`], ['消耗匹斯', profile.piecesBurned ?? 0],
  ];
  return <section className="ending-stats"><h3>{title}</h3><dl>{data.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></section>;
}

export default function SeasonEnding() {
  const reducedMotion=usePreferencesStore(s=>s.reducedMotion);
  const { season, restart } = useSeasonStore();
  const meta = useMetaStore();
  const human = season.players.find((player) => player.isHuman)!;
  const champion = season.players.find((player) => player.id === season.championId);
  const isTrue = season.ending === 'TRUE';
  const mirrorDefeat = season.ending === 'MIRROR_DEFEAT';
  const victory = human.isAlive && season.championId === human.id;
  const fate=season.fate;
  const receipt = fate ? {
    nodeId:'fate-'+fate.ending,id:fate.ending==='B'?'mystery_inspector':'fate-'+fate.ending,
    title:'暗局 '+fate.ending+' · '+fateNames[fate.ending],
    notice:fate.zone+' · '+(fate.ending==='B'?'风口收条已签。九号留任贴签。':('封秤首位 '+season.players.find(p=>p.id===fate.topId)?.name+' · '+fate.topPcs+' PCS。'+
      (fate.ending==='A'?'九号送往六号桌。':'东门退筐单 · 九号'+(fate.allies.length?'及'+fate.allies.length+' 位同伴':'')+'。')))
  } : season.coldroom ? archivedMystery(season.storyState?.unlockedStoryNodes) : undefined;
  const content=<section className={`season-ending-screen ${isTrue ? 'true-ending' : ''}`} data-mystery-ending={receipt?.nodeId}>
    <span className="section-label">{receipt ? 'B1 / 冷库暗局回执' : isTrue ? 'UNBOUND / 观测终止' : mirrorDefeat ? 'OVERRIDE REJECTED / 循环仍在' : 'SEASON CLOSED / 观测完成'}</span>
    {isTrue && <div className="true-ending-seal" aria-label="永久徽章：打破黑箱">◇<span>FREE VARIABLE</span></div>}
    <h1>{receipt ? receipt.title : isTrue ? '打破黑箱' : mirrorDefeat ? '覆写未遂' : victory ? '完美受试者' : '本轮观测结束'}</h1>
    <p className="ending-intro">{receipt ? receipt.notice : season.coldroom?(isTrue?'观测单元已停机。筛选室底账与永久徽章继续留存。':victory?'NO.09，筛选完成。本季匹斯已结清。':'筛选不合格。正在送往风味处理。'):isTrue ? '镜像观测单元已停机。黑箱底账导出完成，前07号老周的失踪记录已恢复。'
      : mirrorDefeat ? '覆写未完成。常规赛冠军与清算回执有效，黑箱底账仍处于封存状态。'
      : victory ? '标的¥2,400,000连带担保已核销。离场回执已签发，带缺口的金属币仍在陈砚口袋里。'
      : `第 ${season.day} 天参赛终止。已取得的账页、暗纹与档案继续归档。`}</p>
    <ChefBadges/><SeasonSeedShare/><div className="ending-summary"><QualityIdentity value={season.background??human.background}/>{receipt?.id==='mystery_inspector'?<span>终局登记 <b>已转岗</b></span>:<span>赛季冠军 <b>{champion?.name ?? '尚未决出'}</b></span>}<span>本局匹斯 <b>◇ {human.pieces.length}</b></span>
      {season.mirrorScores && <span>覆写战比分 <b>{season.mirrorScores.human} : {season.mirrorScores.ai}</b></span>}</div>
    <div className="ending-progress"><span>黑箱档案 <b>{meta.unlockedArchives.length} / 4</b></span><span>暗纹拓印 <b>{meta.imprints.length} / 4</b></span><span>覆写密钥 <b>{isCircuitClosed(meta.puzzleSlots) ? '电路闭合' : '等待拼合'}</b></span><span>永久徽章 <b>{meta.trueEndingUnlocked ? '打破黑箱 · 已获得' : '尚未获得'}</b></span></div>
    {receipt ? <p className="ending-hint">{fate?'冷库档案 · 总平面蓝图 · 按下结局章回看。':'冷库档案 · 筛选回执 · 冷库暗局可回放本幕。'}</p> : !isTrue && <p className="ending-hint">第 {season.config?.days ?? 3} 天决赛前，核对四份黑箱档案并闭合四残片电路；取得冠军后，继续追查清算所底账。</p>}
    <div className="ending-stats-grid"><StatsCard title="本局战报" profile={season.runProfile ?? {}} /><StatsCard title="跨周目生涯" profile={meta.playerProfile} /></div>
    <details className="ending-event-log"><summary>查看完整本局记录（{season.log.length} 条）</summary><ol>{season.log.map((line, index) => <li key={index}>{line}</li>)}</ol></details>
    {season.developerOverridePreview && <p className="ending-hint">开发者测试赛季：测试资源不代表正常开局，实际出牌与覆写结果已按规则结算。</p>}
    <button className="button primary new-cycle-button" onClick={() => { restart(); playSfx('click'); }}>开启新周目 · 保留档案与徽章</button>
  </section>;
  return !season.coldroom&&!season.config?.skipStory&&season.config?.playMode!=='pure'&&(isTrue||mirrorDefeat||victory)?<EndingCG modern={true} kind={isTrue?'TRUE':mirrorDefeat?'MIRROR_DEFEAT':'NORMAL'} reducedMotion={reducedMotion} story={season.presentation?.comic} facts={{pieces:human.pieces.length,survivors:season.players.filter(p=>p.isAlive).length,alive:human.isAlive}} onStoryChange={story=>useSeasonStore.getState().checkpointComic(story,useSeasonStore.getState().loadEpoch)}>{content}</EndingCG>:content;
}
