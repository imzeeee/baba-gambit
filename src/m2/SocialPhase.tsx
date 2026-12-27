import {useExplorePreferences} from '../coldroom/preferences';
import MysterySocialPanel, {hasMysteryOffers} from '../narrative/MysterySocialPanel';
import {SeasonLocation} from '../v50/SeasonLocation';
import {ChefBadges,SeasonSeedShare} from '../season/ChallengeHud';
import {modifierTooltipId} from '../data/tooltips/global';
import {IngredientBanterSlot} from '../story/BanterContext';
import QualityIdentity from '../story/QualityIdentity';
import RuntimeBoundary from '../v40/RuntimeBoundary';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useSeasonStore } from '../store/useSeasonStore';
import { getSeasonMainGameId } from '../season/engine';
import { getMainPlugin } from '../v40/registry';
import { getAvailableProposals, getPublicM2, canWaiveNegotiationDeposit } from './engine';
import { ROOMS, getBaseRoom, getRoomName } from './rooms';
import type { TacticalProposalType,FormulaOperator } from './types';
import type { AllianceContract } from '../types/game';
import { getWeakestSquadMember } from './engine';
import PixelAvatar from '../components/pixel/PixelAvatar';
import { getContestantPresentation } from '../data/npcs';
import { playSfx } from '../utils/sfx';
import { getVisibleContracts } from '../ai/relationships';
import {publicPactStatus,publicRelationshipReadout} from '../v34m2/publicPacts';
import { backgroundId } from '../v32/backgrounds';
import { memoryReminder } from '../v3/psychology/decision';
import { useMindReading } from '../v3/psychology/context';
import { readCampaignIntrigue } from '../v3/intrigue/campaign';
import IntelInventory from '../v3/intrigue/IntelInventory';
import Rulebook from '../v3/intrigue/RulebookPanel';
import BehaviorLedger from '../v3/BehaviorLedger';
import AudioSettings from '../v3/presentation/AudioSettings';
import BattleDrawer from '../v31/BattleDrawer';
import QuickLookPanel from '../v31/QuickLookPanel';
import { requestTableNavigation } from '../v31/focusState';
import './social.css';
import '../v33/socialFocus.css';

export function DeveloperOptions() {
  const {season, setDeveloperSkipMain, startNightPreview, startEndingPreview} = useSeasonStore();
  return <details className="m2-developer"><summary>开发者选项</summary><label className="developer-skip"><input type="checkbox" checked={season.developerSkipMain} onChange={(event) => setDeveloperSkipMain(event.target.checked)} />开发者跳过正式主赛，使用 P1-A 排名调试面板（默认关闭）</label>{season.developerSkipMain && <><div className="p2-preview"><p>暗线验收会替换当前赛季；测试所得永久收集仍会保留。</p><button className="button" onClick={() => startNightPreview(true)}>P2 验收 · 隔离测试夜</button><button className="button" onClick={() => startNightPreview(false)}>P2 验收 · 常规测试夜</button></div><div className="p2-preview"><button className="button" onClick={() => startEndingPreview('NORMAL')}>P3 验收 · 常规结局</button><button className="button" onClick={() => startEndingPreview('OVERRIDE')}>模拟满足真结局条件 · 直达 Day 4</button></div></>}</details>;
}

/** Open the reused disclosure once its drawer mounts; its original handlers remain authoritative. */
function ExpandedDrawerContent({children}: {children: ReactNode}) {
  const element = useRef<HTMLDivElement>(null);
  useEffect(() => { const details = element.current?.querySelector('details'); if (details) details.open = true; }, []);
  return <div ref={element}>{children}</div>;
}

const proposalNames: Record<TacticalProposalType, string> = {auction_yield: '互不抬价', auction_pressure: '联手抬价', vote_sync: '约定同投', vote_split: '分流保分', target_focus: '联合误导',commons_pact:'互不掠夺共筑',commons_trap:'诱敌共筑收割',mean_anchor:'高位锚定掩护',mean_split:'防撞数分流',horse_intel:'赛道情报互换',horse_pool:'联手坐庄',contact_guard:'互保接触',contact_isolate:'联合孤立',formula_share:'符号互补避让',formula_block:'封锁关键符号',unique_escort:'低位卡位护航',unique_collision:'约定同出一号',time_yield:'轮次让标保秒',time_pressure:'压制胜点领先者',audit_verify:'交叉核查协议',audit_mislead:'联合证词误导',smuggle_cover:'互保放行',smuggle_tip:'区间互换',heavy_safe:'低载互保',heavy_delay:'逆序过牌配合'};

function SocialPhaseBody({selectedId, onSelect, debugUnlocked}: {selectedId: string; onSelect: (id: string) => void; debugUnlocked: boolean}) {
  const {season, visitRoom, listenRoom, roomAct, proposeTactic, respondNegotiation, poach, enterMain, purchaseImmunity, redeemCard, error, loadEpoch} = useSeasonStore();
  const view = getPublicM2(season);
  const human = season.players.find((player) => player.isHuman)!;
  const npcs = season.players.filter((player) => player.isAlive && !player.isHuman);
  const available = getAvailableProposals(season);
  const [proposalType, setProposalType] = useState<TacticalProposalType>(available[0]?.type ?? 'auction_yield');
  const [thirdId, setThirdId] = useState('');
  const [focusId, setFocusId] = useState('');
  const [side, setSide] = useState<'A'|'B'>('A');
  const [rounds, setRounds] = useState(2);
  const [trackIndex,setTrackIndex]=useState(0);
  const [operator,setOperator]=useState<FormulaOperator>('+');
  const [offerDeposit, setOfferDeposit] = useState(false);
  const [basicScope, setBasicScope] = useState<AllianceContract['scope']>('NO_ATTACK');
  const [rumorTargetId, setRumorTargetId] = useState('');
  const [intelSelection, setIntelSelection] = useState('');
  const [drawer, setDrawer] = useState<'quicklook'|'ledger'|'records'|'settings'|'negotiation'|'intel'|'memory'|null>(null);
  const mind = useMindReading();
  useEffect(() => {
    if (view?.pendingNegotiationId) setDrawer('negotiation');
  }, [view?.pendingNegotiationId, loadEpoch]);
  if (!view) return null;
  const currentRoom = view.currentRoomId;
  const present = npcs.filter((player) => view.locations[player.id] === currentRoom);
  const pending = view.negotiations.find((entry) => entry.id === view.pendingNegotiationId);
  const target = present.find((player) => player.id === (pending?.targetId ?? selectedId)) ?? present[0];
  const targetId = target?.id ?? '';
  const latest = view.negotiations.at(-1);
  const chosenProposal = available.find((entry) => entry.type === proposalType) ?? available[0];
  const selectedThird = present.some((player) => player.id === thirdId && player.id !== targetId) ? thirdId : '';
  const focused = npcs.some((player) => player.id === focusId && player.id !== targetId && player.id !== selectedThird) ? focusId
    : npcs.find((player) => player.id !== targetId && player.id !== selectedThird)?.id;
  const plugin = getMainPlugin(getSeasonMainGameId(season));
  const template=plugin.proposalTemplates?.find(entry=>entry.type===chosenProposal?.type);
  const chosenOperator=template?.operatorOptions?.includes(operator)?operator:template?.operatorOptions?.[0]??'+';
  const canInteract = Boolean(target && season.actionPoints > 0 && !pending);
  const rumorTarget = npcs.find((player) => player.id === rumorTargetId && player.id !== targetId)?.id ?? npcs.find((player) => player.id !== targetId)?.id;
  const label = (id: string) => season.players.find((player) => player.id === id)?.name ?? id;
  const submit = () => {
    if (!target || !chosenProposal) return;
    proposeTactic({type: chosenProposal.type, targetIds: [targetId, ...(selectedThird ? [selectedThird] : [])],
      depositPieces: offerDeposit ? 1 : 0, roundsCovered: rounds,
      ...(template?.requiresTarget ? {targetId: focused} : {}), ...(template?.requiresTrack?{trackIndex}:{}), ...(template?.requiresOperator?{operator:chosenOperator}:{}), assignedSide: side});
    playSfx('click');
  };
  const contracts = getVisibleContracts(season.contracts, human.id).filter(contract => contract.dayCreated === season.day);
  const relationReadout = (id:string) => publicRelationshipReadout(season.relationships,season.contracts,id,human.id);
  const intel = readCampaignIntrigue(season.intrigue).intel;
  const heldIntel = intel.chips.filter(chip => !chip.consumed);
  const memory = target ? memoryReminder(target, human.id) : '';
  const publicNotes = mind.notes.filter(note => note.actorId === targetId);
  const publicClues = mind.clues.filter(clue => clue.actorId === targetId);
  const cards = season.blackBoxCards ?? [];
  const clue = season.background?.clues?.find(entry => entry.day === season.day);
  const scopes = {NO_ATTACK: '互不攻击', COOP_VOTE: '联合投票', SHARE_INFO: '共享情报'};
  const emotions = {calm: '冷静', smirk: '得意', sweat: '紧张', tilt: '上头'};
  const mainTitle = season.developerSkipMain ? '进入今日主赛 · 主赛调试' : `进入今日主赛 · ${plugin.name}`;
  return <div className="m2-social-phase social-focus-frame">
    <header className="social-focus-header">
      <div className="social-focus-identity"><span className="section-label">DAY {season.day} / 赛前社交</span><h1>赛前密谋 <small>《{plugin.name}》</small></h1></div>
      <div className="social-focus-balances"><ChefBadges/><QualityIdentity value={season.background??human.background} compact/><span data-game-tooltip="hud.ap" tabIndex={0} aria-label={`行动点 ${season.actionPoints}`}><b>AP {season.actionPoints}</b></span><button data-game-tooltip="hud.pieces" onClick={() => requestTableNavigation('pieces')} aria-label="查看匹斯"><b>◇{human.pieces.length}</b></button><span className="social-modifier" data-game-tooltip={modifierTooltipId(season.activeModifier?.id)} tabIndex={0}>{season.activeModifier?.name ?? '标准规则'}</span></div>
      <button className="button primary social-enter-main" data-social-enter-main disabled={Boolean(pending)} onClick={enterMain}>{mainTitle}</button>
      <nav className="social-focus-tools" aria-label="赛前社交工具">{season.coldroom&&<button data-coldroom-switch onClick={()=>useExplorePreferences.getState().setView('roam')}>漫游冷库</button>}
        <button data-game-tooltip="hud.quicklook" onClick={() => setDrawer('quicklook')}>10秒速览</button>
        <Rulebook gameId={plugin.id} backgroundId={backgroundId(season.players)} modifier={season.activeModifier} state={season.intrigue?.book} onChange={book => useSeasonStore.getState().markRulebook(book, loadEpoch)}/>
        <button data-game-tooltip="hud.ledger" onClick={() => setDrawer('ledger')}>行为履历</button><button onClick={() => requestTableNavigation('archives')}>黑箱档案</button><button onClick={() => setDrawer('records')}>行动记录</button>
      </nav>
    </header>
    {error && <p className="season-error social-focus-error" role="alert">{error}</p>}
    <div className="social-focus-layout">
      <aside className="social-focus-radar" aria-label="房间与人员分布">
        <SeasonLocation season={season}/>
        <header className="social-column-heading"><span className="section-label">ROOM RADAR</span><h2>五房间雷达</h2><small>移动 1 AP · 异常聚集以金色标记</small></header>
    <section className="m2-radar" aria-label="五房间人员雷达">{ROOMS.map((room, index) => {
      const occupants = npcs.filter((player) => view.locations[player.id] === room.id);
      const anomalies = occupants.filter((player) => view.anomalies[player.id]);
      const hasAuditorClue = clue?.roomId === room.id;
      return <span key={room.id} className="game-tooltip-anchor game-tooltip-room" tabIndex={season.actionPoints<1||currentRoom===room.id||Boolean(pending)?0:undefined} data-game-tooltip="social.room" data-tooltip-unavailable={pending?'请先回应当前反条件':currentRoom===room.id?'已经在此房间':season.actionPoints<1?'行动点不足':undefined}><button style={season.actionPoints<1||currentRoom===room.id||Boolean(pending)?{pointerEvents:'none'}:undefined} data-auditor-clue={hasAuditorClue || undefined} className={`m2-room-card ${currentRoom === room.id ? 'active' : ''} ${anomalies.length ? 'anomalous' : ''}`}
        aria-label={`进入${room.name}，${occupants.length}人在场${anomalies.length ? '，异常聚集' : ''}${hasAuditorClue ? '，异常流水线索' : ''}，消耗1AP`} aria-pressed={currentRoom === room.id}
        disabled={season.actionPoints < 1 || currentRoom === room.id || Boolean(pending)} onClick={() => {visitRoom(room.id); onSelect(occupants[0]?.id ?? selectedId); setThirdId(''); playSfx('click');}}>
        <span className="m2-room-number">0{index + 1} / {occupants.length} 人</span><b>{room.name}</b><div className="m2-radar-portraits">{occupants.map((player) => <span key={player.id} aria-label={player.name} data-auditor-clue-actor={clue?.actorIds.includes(player.id) || undefined}><PixelAvatar seed={player.avatarSeed} emotion={player.emotion} name={player.name} accent={getContestantPresentation(player.id).accent} /><small>{player.name}</small></span>)}{!occupants.length && <small>空房</small>}</div>
        <span className="m2-room-alert" data-game-tooltip={hasAuditorClue?'social.auditor':'social.anomaly'}>{hasAuditorClue && <b className="social-auditor-badge" data-game-tooltip="social.auditor" tabIndex={0}>异常流水</b>}{anomalies.length ? '▴ 偏离作息 / 留意聚集' : '· 常态信号'}</span>
      </button></span>;
    })}</section>

        <p className="social-room-help">站位是公开线索，契约与真实计划仍然保密。</p>
      </aside>
      <main className="social-focus-interaction" aria-label="当前社交互动">
        <section className="m2-match-brief"><div><span className="section-label">TODAY / 规则预告</span><h2>《{plugin.name}》</h2></div><p>{plugin.ruleSummary ?? plugin.subtitle}</p><small>进入房间 1 AP · 定向互动／提案／旁听／策反各 1 AP · 回应反条件不额外消耗 AP</small></section>
        {!currentRoom ? <div className="m2-room-empty"><span>SELECT A ROOM</span><h3>先看谁离开了自己的座位。</h3><p>站位是公开线索，契约与真实计划仍然保密。选一张房间卡，花 1 AP 进入。</p></div> : <section className="season-section m2-room-interior" aria-label="当前房间">
          <header><div><span className="section-label">PRIVATE CHANNEL / 已进入</span><h2>{getRoomName(currentRoom)}</h2></div><span className="m2-room-stamp">AP {season.actionPoints}</span></header>
          <p className="season-copy social-room-description">{ROOMS.find(room => room.id === currentRoom)?.description}</p>
          <div className="m2-present-list">{present.map(player => <button key={player.id} aria-pressed={targetId === player.id} onClick={() => {onSelect(player.id); setThirdId('');}}><PixelAvatar seed={player.avatarSeed} emotion={player.emotion} name={player.name} accent={getContestantPresentation(player.id).accent}/><b>{player.name}</b><small>◇{player.pieces.length} · 常驻{getRoomName(getBaseRoom(player))}</small></button>)}</div>
          {!present.length && <p className="season-copy">没有人在这里。监控灯还亮着。</p>}
          {target && <div className="social-target-card"><PixelAvatar seed={target.avatarSeed} emotion={target.emotion} name={target.name} accent={getContestantPresentation(target.id).accent}/><div className="m2-talk-heading"><span className="section-label social-target-signals"><span>当前交涉对象 · {emotions[target.emotion]}</span><span data-game-tooltip="social.memory" tabIndex={0}>记忆：{memory ? '有已知互动' : '暂无公开记录'}</span></span><h3>与 {target.name} 的战术谈判</h3><small>对你：信任 {relationReadout(targetId).trust} / 仇恨 {relationReadout(targetId).grudge}</small></div><button className="text-button" onClick={() => setDrawer('memory')}>公开记忆</button></div>}
          <div className="social-core-actions" data-core-actions>
            <span className="game-tooltip-anchor" tabIndex={season.actionPoints < 1 || Boolean(pending) || view.listenedRoomIds.includes(currentRoom) || !present.length?0:undefined} data-game-tooltip="social.listen" data-tooltip-unavailable={season.actionPoints < 1 || Boolean(pending) || view.listenedRoomIds.includes(currentRoom) || !present.length?(view.listenedRoomIds.includes(currentRoom)?'本房间本轮已经旁听':!present.length?'房间无人，不能旁听':(pending?'请先回应当前反条件':season.actionPoints<1?'赛前行动力不足':'需选择当前房间内的存活对象')):undefined}><button className="button m2-listen" disabled={season.actionPoints < 1 || Boolean(pending) || view.listenedRoomIds.includes(currentRoom) || !present.length} style={season.actionPoints < 1 || Boolean(pending) || view.listenedRoomIds.includes(currentRoom) || !present.length?{pointerEvents:'none'}:undefined} onClick={listenRoom}>{view.listenedRoomIds.includes(currentRoom) ? '本房间已旁听' : '旁听／打探同房密约 · 1 AP'}</button></span>
            <span className="game-tooltip-anchor" tabIndex={!target?0:undefined} data-game-tooltip="social.negotiate" data-tooltip-unavailable={!target?('请先选择当前房间的交涉对象'):undefined}><button className="button primary social-proposal-trigger" disabled={!target} style={!target?{pointerEvents:'none'}:undefined} onClick={() => setDrawer('negotiation')}>{pending ? '回应反条件 · 不额外消耗 AP' : hasMysteryOffers(season) ? '战术提案与条款 · 场外' : '战术提案与条款'}</button></span>
<div className="social-actions"><span className="game-tooltip-anchor" tabIndex={!canInteract?0:undefined} data-game-tooltip="social.probe" data-tooltip-unavailable={!canInteract?(pending?'请先回应当前反条件':season.actionPoints<1?'赛前行动力不足':'需选择当前房间内的存活对象'):undefined}><button className="social-action" disabled={!canInteract} style={!canInteract?{pointerEvents:'none'}:undefined} onClick={() => roomAct({kind: 'PROBE', targetId, paid: false})}><b>打探对手意图 · 1 AP</b></button></span><span className="game-tooltip-anchor" tabIndex={!canInteract || human.pieces.length < 1?0:undefined} data-game-tooltip="social.paidProbe" data-tooltip-unavailable={!canInteract || human.pieces.length < 1?(human.pieces.length<1?'付费打探需要1枚匹斯':(pending?'请先回应当前反条件':season.actionPoints<1?'赛前行动力不足':'需选择当前房间内的存活对象')):undefined}><button className="social-action" disabled={!canInteract || human.pieces.length < 1} style={!canInteract || human.pieces.length < 1?{pointerEvents:'none'}:undefined} onClick={() => roomAct({kind: 'PROBE', targetId, paid: true})}><b>付费打探 · 1 AP / ◇1</b></button></span><span className="game-tooltip-anchor" tabIndex={!canInteract?0:undefined} data-game-tooltip="social.alliance" data-tooltip-unavailable={!canInteract?(pending?'请先回应当前反条件':season.actionPoints<1?'赛前行动力不足':'需选择当前房间内的存活对象'):undefined}><button className="social-action" disabled={!canInteract} style={!canInteract?{pointerEvents:'none'}:undefined} onClick={() => roomAct({kind: 'ALLIANCE', targetId, scope: basicScope})}><b>发起所选结盟 · 1 AP</b></button></span><span className="game-tooltip-anchor" tabIndex={!canInteract || human.pieces.length < 1?0:undefined} data-game-tooltip="social.give" data-tooltip-unavailable={!canInteract || human.pieces.length < 1?(human.pieces.length<1?'没有可赠出的匹斯':(pending?'请先回应当前反条件':season.actionPoints<1?'赛前行动力不足':'需选择当前房间内的存活对象')):undefined}><button className="social-action" disabled={!canInteract || human.pieces.length < 1} style={!canInteract || human.pieces.length < 1?{pointerEvents:'none'}:undefined} onClick={() => roomAct({kind: 'TRADE', targetId, direction: 'GIVE', scope: basicScope})}><b>赠送匹斯 · 1 AP / ◇1</b></button></span><span className="game-tooltip-anchor" tabIndex={!canInteract || (target?.pieces.length ?? 0) < 1?0:undefined} data-game-tooltip="social.request" data-tooltip-unavailable={!canInteract || (target?.pieces.length ?? 0) < 1?((target?.pieces.length??0)<1?'对方没有可交易的匹斯':(pending?'请先回应当前反条件':season.actionPoints<1?'赛前行动力不足':'需选择当前房间内的存活对象')):undefined}><button className="social-action" disabled={!canInteract || (target?.pieces.length ?? 0) < 1} style={!canInteract || (target?.pieces.length ?? 0) < 1?{pointerEvents:'none'}:undefined} onClick={() => roomAct({kind: 'TRADE', targetId, direction: 'REQUEST', scope: basicScope})}><b>索要匹斯 · 1 AP</b></button></span><span className="game-tooltip-anchor" tabIndex={!canInteract || !rumorTarget?0:undefined} data-game-tooltip="social.rumor" data-tooltip-unavailable={!canInteract || !rumorTarget?(pending?'请先回应当前反条件':season.actionPoints<1?'赛前行动力不足':'需选择当前房间内的存活对象'):undefined}><button className="social-action" disabled={!canInteract || !rumorTarget} style={!canInteract || !rumorTarget?{pointerEvents:'none'}:undefined} onClick={() => roomAct({kind: 'RUMOR', targetId, rumorTargetId: rumorTarget!})}><b>散播针对 {rumorTarget ? label(rumorTarget) : '对手'} 的假情报 · 1 AP</b></button></span></div>
          </div>
          {latest && <button className={`social-last-response ${latest.outcome.status}`} onClick={() => setDrawer('negotiation')} aria-label="查看战术谈判反馈"><span>{latest.state === 'signed' ? '已立契' : latest.state === 'walked' ? '谈判终止' : latest.outcome.status === 'countered' ? '对方反条件' : '立场回复'}</span><p>“{latest.outcome.dialogueLine.length > 52 ? `${latest.outcome.dialogueLine.slice(0, 52)}…` : latest.outcome.dialogueLine}”</p><small>查看谈判详情 →</small></button>}
          <p className="social-action-hint">{pending ? '请先回应反条件，再继续本轮行动。' : season.actionPoints < 1 ? '行动点已用尽，可以结束密谋进入主赛。' : '只可与当前房间在场者交涉。原有打探、交易、假情报和秘密契约仍有效。'}</p>
        </section>}
        {season.config?.difficulty === 'rookie' && <p className="v2-rookie-hint">菜鸟提示：先看资源与公开信息，再作决定。密谋可以提前结束；购买豁免仍须保留两名淘汰赛候选。</p>}
      </main>
      <aside className="social-focus-sidebar" aria-label="小队契约与情报">
        <IngredientBanterSlot/>
        <header className="social-column-heading"><span className="section-label">PACT / INTEL</span><h2>盟约与筹码</h2></header>
        <nav className="social-focus-utilities" aria-label="赛季管理"><button onClick={() => setDrawer('settings')}>音效/设置</button><button onClick={() => requestTableNavigation('save')}>存档</button><button onClick={() => requestTableNavigation('menu')}>主菜单</button><button className="version-trigger social-version" data-version-trigger aria-label="版本 v5.1.1">5.1.1</button></nav>
        <section className="social-recent-records" aria-label="最近行动回执"><header><h2>最近行动</h2><button className="text-button" onClick={() => setDrawer('records')}>完整记录 →</button></header><ol>{season.log.slice(-3).map((line, index) => <li key={`${index}-${line}`}><button data-game-tooltip="social.records" onClick={() => setDrawer('records')}>{line.length > 22 ? `${line.slice(0, 22)}…` : line}</button></li>)}</ol></section>
    <section className="m2-squads" aria-label="本轮临时小队"><h2>本轮临时小队 <small>仅列已掌握小队与对你的公开关系</small></h2>{view.playerSquad ? <article className="m2-squad player"><span className="section-label">OUR PACT / {proposalNames[view.playerSquad.goal]}{view.playerSquad.operator?` · ${view.playerSquad.operator}`:''}{view.playerSquad.trackIndex!==undefined?` · ${view.playerSquad.trackIndex+1}号赛道`:''}</span><div>{view.playerSquad.members.map((id) => {
      const player = season.players.find((entry) => entry.id === id)!;
      const relation = relationReadout(id);
      return <span className="m2-squad-member" key={id}><PixelAvatar seed={player.avatarSeed} emotion={player.emotion} name={player.name} accent={getContestantPresentation(id).accent} /><b>{player.name}</b><small>{id === human.id ? '你的席位' : `对你：信任 ${relation?.trust ?? 0} / 仇恨 ${relation?.grudge ?? 0}`}</small></span>;
    })}</div></article> : <p className="season-copy">尚未立契。达成战术协议后，2–3 名成员会在此显示。</p>}
      {view.npcSquads.map((squad) => <details className="social-discovered-squad" key={squad.id}><summary>已侦察同盟 · {squad.members.map(label).join(' / ')}<small>{getRoomName(squad.roomId)} · 查看与策反</small></summary><article className="m2-squad"><span className="section-label">REVEALED / 已侦察同盟 · {getRoomName(squad.roomId)}</span><h3>{squad.members.map(label).join(' / ')}</h3><p>{proposalNames[squad.goal]}{squad.targetId ? ` · 针对 ${label(squad.targetId)}` : ''} · 薄弱成员：{label(getWeakestSquadMember(season, squad.id) ?? squad.members[0]!)}</p><div className="m2-poach-actions">{squad.members.filter((id) => present.some((player) => player.id === id) && getWeakestSquadMember(season, squad.id) === id).map((id) => <div key={id}><small>{label(id)} · ◇{season.players.find((player) => player.id === id)!.pieces.length}</small><span className="game-tooltip-anchor" tabIndex={season.actionPoints < 1 || human.pieces.length < 1 || Boolean(pending) || view.poachedIds.includes(id)?0:undefined} data-game-tooltip="social.poach" data-tooltip-unavailable={season.actionPoints < 1 || human.pieces.length < 1 || Boolean(pending) || view.poachedIds.includes(id)?(view.poachedIds.includes(id)?'本轮已向该成员策反':human.pieces.length<1?'匹斯保证金不足':(pending?'请先回应当前反条件':season.actionPoints<1?'赛前行动力不足':'需选择当前房间内的存活对象')):undefined}><button className="button" disabled={season.actionPoints < 1 || human.pieces.length < 1 || Boolean(pending) || view.poachedIds.includes(id)} style={season.actionPoints < 1 || human.pieces.length < 1 || Boolean(pending) || view.poachedIds.includes(id)?{pointerEvents:'none'}:undefined} onClick={() => poach({squadId:squad.id,targetId:id,offer:'piece'})}>秘密策反 · 1 AP / ◇1</button></span><span className="game-tooltip-anchor" tabIndex={season.actionPoints < 1 || !human.hasImmunity || Boolean(pending) || view.poachedIds.includes(id)?0:undefined} data-game-tooltip="social.poach" data-tooltip-unavailable={season.actionPoints < 1 || !human.hasImmunity || Boolean(pending) || view.poachedIds.includes(id)?(!human.hasImmunity?'必须先获得本轮豁免':view.poachedIds.includes(id)?'本轮已向该成员策反':(pending?'请先回应当前反条件':season.actionPoints<1?'赛前行动力不足':'需选择当前房间内的存活对象')):undefined}><button className="text-button" disabled={season.actionPoints < 1 || !human.hasImmunity || Boolean(pending) || view.poachedIds.includes(id)} style={season.actionPoints < 1 || !human.hasImmunity || Boolean(pending) || view.poachedIds.includes(id)?{pointerEvents:'none'}:undefined} onClick={() => poach({squadId:squad.id,targetId:id,offer:'immunity'})}>以豁免保障作不提名承诺 · 1 AP</button></span></div>)}</div></article></details>)}
      {!view.npcSquads.length && <p className="season-note">尚未掌握敌对小队。进入异常聚集房间，再旁听或打探。</p>}
    </section>
        <section className="social-contracts" data-game-tooltip="social.alliance" tabIndex={0}><h2>与你的今日契约 <small>{contracts.length} 份</small></h2>{contracts.length ? contracts.map(contract => <p key={contract.id}><b>{contract.members.filter(id => id !== human.id).map(label).join(' / ')}</b><span>{scopes[contract.scope]} · {publicPactStatus(contract,season.contracts)}</span></p>) : <p className="season-note">尚无今日契约。</p>}</section>
        <section className="social-intel-shortcuts"><h2>情报筹码 <small>{heldIntel.length} 张可用</small></h2>{heldIntel.length ? <ul>{heldIntel.map(chip => <li key={chip.id}><button data-game-tooltip="intel.inventory" className="social-intel-shortcut" onClick={() => {setIntelSelection(chip.id); setDrawer('intel');}}><b>{label(chip.targetActorId)}</b><span>{chip.title}</span><small>→</small></button></li>)}</ul> : <p className="season-note">尚无筹码。旁听与交涉可获得软肋档案。</p>}<button className="button" onClick={() => {setIntelSelection(''); setDrawer('intel');}}>情报筹码 · {heldIntel.length} 张可用 / {intel.chips.length} 份秘密</button></section>
        {season.background?.active && <details className="social-secondary"><summary>入库履历{clue ? ' · 今日异常流水' : ''}</summary><section className="social-case-clue"><h2>入库履历</h2><QualityIdentity value={season.background}/><p aria-label="入库目标">NO.09 黄皮土豆｜争取免烹金牌，别被送上传送带。</p>{clue && <p aria-label="异常流水线索">{clue.text}</p>}</section></details>}
        <details className="social-secondary"><summary data-game-tooltip="hud.immunity">本轮淘汰赛豁免 · {human.hasImmunity ? '已获得' : '◇2'}</summary><div className="immunity-purchase"><div><b>本轮淘汰赛豁免</b><p>2 匹斯，次日失效。谈判中的不提名承诺不会直接赋予系统豁免。</p></div><span className="game-tooltip-anchor" tabIndex={human.pieces.length < 2 || human.hasImmunity || Boolean(pending)?0:undefined} data-game-tooltip="hud.immunity" data-tooltip-unavailable={human.pieces.length < 2 || human.hasImmunity || Boolean(pending)?(human.hasImmunity?'已获得本轮豁免':human.pieces.length<2?'购买需要2枚匹斯':'请先回应谈判反条件'):undefined}><button className="button burn-button" disabled={human.pieces.length < 2 || human.hasImmunity || Boolean(pending)} style={human.pieces.length < 2 || human.hasImmunity || Boolean(pending)?{pointerEvents:'none'}:undefined} onClick={purchaseImmunity}>{human.hasImmunity ? '已获得豁免' : '购买豁免 · ◇2'}</button></span></div></details>
        {cards.length > 0 && <details className="social-secondary"><summary data-game-tooltip="blackbox.resource">黑箱底牌 · {cards.filter(card => !card.isUsed).length} 张可用</summary><section className="blackbox-card-panel" aria-label="黑箱底牌栏"><h2>黑箱底牌 <small>{cards.filter(card => !card.isUsed).length} 张可用</small></h2>{cards.map(card => <div key={card.id}><span><b>资源补给</b><small>备战时兑换 2 枚匹斯，可带入下一场主赛或淘汰赛。</small></span><span className="game-tooltip-anchor" tabIndex={card.isUsed || !human.isAlive?0:undefined} data-game-tooltip="blackbox.resource" data-tooltip-unavailable={card.isUsed || !human.isAlive?(card.isUsed?'此张底牌已经兑现':'仅存活参赛者可使用底牌'):undefined}><button className="button burn-button" disabled={card.isUsed || !human.isAlive} style={card.isUsed || !human.isAlive?{pointerEvents:'none'}:undefined} onClick={() => {redeemCard(card.id); playSfx('chip');}}>{card.isUsed ? '已兑现' : '兑现 · +2 匹斯'}</button></span></div>)}</section></details>}
      </aside>
    </div>
    <QuickLookPanel gameId={plugin.id} matchId={season.mainMatchId || `social-${season.day}`} scopeId={season.sessionId} open={drawer === 'quicklook'} onClose={() => setDrawer(null)}/>
    <BattleDrawer open={drawer === 'negotiation'} title="战术谈判与条款" kind="tactics" className="social-negotiation-overlay" onClose={() => setDrawer(null)}>
      {target && !pending && <><div className="m2-talk-heading"><h3>与 {target.name} 的战术谈判</h3><small>对你：信任 {relationReadout(targetId).trust} / 仇恨 {relationReadout(targetId).grudge}</small></div>
      <MysterySocialPanel season={season} targetId={targetId}/>
<div className="m2-proposals">{available.map((option) => <button key={option.type} aria-pressed={chosenProposal?.type === option.type} onClick={() => setProposalType(option.type)} disabled={Boolean(pending)}><b>{option.title}</b><span>{option.description}</span></button>)}</div>
        <div className="m2-terms"><label>协作范围<select aria-label="战术覆盖轮数" value={rounds} disabled={Boolean(pending)} onChange={(event) => setRounds(Number(event.target.value))}>{(plugin.id==='commonsPlunder'?[1,2,3,5,6]:[1,2,3,5]).map((number) => <option key={number} value={number}>前 {number} 轮</option>)}</select></label>
          <label>追加小队成员<select aria-label="追加小队成员" value={selectedThird} disabled={Boolean(pending)} onChange={(event) => setThirdId(event.target.value)}><option value="">先谈两人协议</option>{present.filter((player) => player.id !== targetId).map((player) => <option key={player.id} value={player.id}>{player.name}</option>)}</select></label>
          {(chosenProposal?.type === 'vote_sync' || chosenProposal?.type === 'vote_split') && <label>约定基准阵营<select aria-label="战术约定阵营" value={side} disabled={Boolean(pending)} onChange={(event) => setSide(event.target.value as 'A'|'B')}><option>A</option><option>B</option></select></label>}
          {template?.requiresTarget && <label>做局对象<select aria-label="战术针对对象" value={focused ?? ''} disabled={Boolean(pending)} onChange={(event) => setFocusId(event.target.value)}>{npcs.filter((player) => player.id !== targetId && player.id !== selectedThird).map((player) => <option key={player.id} value={player.id}>{player.name}</option>)}</select></label>}
          {template?.requiresTrack && <label>共推赛道<select aria-label="战术共推赛道" value={trackIndex} disabled={Boolean(pending)} onChange={(event)=>setTrackIndex(Number(event.target.value))}>{[0,1,2,3].map(index=><option key={index} value={index}>第 {index+1} 赛道</option>)}</select></label>}{template?.requiresOperator && <label>保留运算符<select aria-label="战术保留运算符" value={chosenOperator} disabled={Boolean(pending)} onChange={(event)=>setOperator(event.target.value as FormulaOperator)}>{template.operatorOptions?.map(op=><option key={op} value={op}>{op}</option>)}</select></label>}<label className="m2-deposit"><input type="checkbox" checked={offerDeposit} disabled={Boolean(pending) || human.pieces.length < 1} onChange={(event) => setOfferDeposit(event.target.checked)} />主动支付 1 匹斯保证金</label></div>
        <button className="button primary" disabled={!canInteract || !chosenProposal || offerDeposit && human.pieces.length < 1} onClick={submit}>提出战术条件 · 1 AP</button>
            </>}
      {latest && <section className={`m2-negotiation ${latest.outcome.status}`} aria-label="战术谈判反馈"><span className="section-label">{latest.state === 'signed' ? 'PACT SIGNED / 已立契' : latest.state === 'walked' ? 'TALKS ENDED / 谈判终止' : latest.outcome.status === 'countered' ? 'COUNTER OFFER / 对方反条件' : 'RESPONSE / 立场回复'}</span><div><PixelAvatar seed={season.players.find((player) => player.id === latest.targetId)!.avatarSeed} emotion={latest.outcome.expression} name={label(latest.targetId)} accent={getContestantPresentation(latest.targetId).accent} /><p>“{latest.outcome.dialogueLine}”</p></div>
        {pending?.outcome.counterProposal && <><p className="m2-counter-terms">反条件：保证金 {pending.outcome.counterProposal.depositPieces} 匹斯 · 前 {pending.outcome.counterProposal.roundsCovered} 轮 · 成员 {['human', ...pending.outcome.counterProposal.targetIds].map(label).join(' / ')}</p><div className="m2-counter-actions"><button className="button primary" disabled={!canWaiveNegotiationDeposit(season,pending)&&human.pieces.length < pending.outcome.counterProposal.depositPieces} onClick={() => respondNegotiation('accept')}>接受反条件，成交{canWaiveNegotiationDeposit(season,pending)&&' · 本季保证金首免'}</button><button className="button" disabled={pending.attempts >= 1} onClick={() => respondNegotiation('raise')}>加码／还价</button><button className="text-button" onClick={() => respondNegotiation('walk')}>掀桌离场，终止谈判</button></div></>}
      </section>}

      <section className="m2-basic-social"><h3>定向交涉与资源交易</h3><p className="season-note">只可与当前房间在场者交涉。原有打探、交易、假情报和秘密契约仍有效。</p>
<div className="m2-terms"><label>基础契约<select aria-label="基础交涉契约" value={basicScope} onChange={(event) => setBasicScope(event.target.value as AllianceContract['scope'])}><option value="NO_ATTACK">互不攻击</option><option value="COOP_VOTE">联合投票</option><option value="SHARE_INFO">共享情报</option></select></label><label>流言指向<select aria-label="流言指向" value={rumorTarget ?? ''} onChange={(event) => setRumorTargetId(event.target.value)}>{npcs.filter((player) => player.id !== targetId).map((player) => <option key={player.id} value={player.id}>{player.name}</option>)}</select></label></div>      <p className="season-note">返回当前房间，点击中央行动按钮执行所选契约或散播流言。</p></section>
      {error && <p className="season-error" role="alert">{error}</p>}
    </BattleDrawer>
    <BattleDrawer open={drawer === 'intel'} title="情报筹码与行动" className="social-intel-overlay" onClose={() => setDrawer(null)}><ExpandedDrawerContent><IntelInventory initialSelection={intelSelection} season={season} onUse={action => useSeasonStore.getState().useIntel(action)}/></ExpandedDrawerContent>{error && <p className="season-error" role="alert">{error}</p>}</BattleDrawer>
    <BattleDrawer open={drawer === 'ledger'} title="行为履历" kind="ledger" onClose={() => setDrawer(null)}><ExpandedDrawerContent><BehaviorLedger/></ExpandedDrawerContent></BattleDrawer>
    <BattleDrawer open={drawer === 'records'} title="行动记录" kind="records" onClose={() => setDrawer(null)}><section className="social-action-records" aria-label="赛季公开记录"><p className="season-note">按发生顺序记录已公开的赛季行动。</p><div role="log">{season.log.map((line, index) => <p key={`${index}-${line}`}>{line}</p>)}</div></section></BattleDrawer>
    <BattleDrawer open={drawer === 'memory'} title={`${target?.name ?? '交涉对象'} · 公开记忆`} className="social-memory-overlay" onClose={() => setDrawer(null)}><section className="social-public-memory" aria-label="公开记忆与观察"><h3>对你的公开关系</h3><p>信任 {relationReadout(targetId).trust} / 仇恨 {relationReadout(targetId).grudge}</p><h3>互动记忆摘要</h3><p>{memory || '尚无可引用的互动记忆。'}</p>{publicNotes.map(note => <article key={note.id}><h3>{note.title}</h3><p>{note.text}</p></article>)}{publicClues.map(entry => <article key={entry.id}><h3>Day {entry.day} · R{entry.round} · 已获得线索</h3><p>{entry.physicalTell}</p><p>{entry.behavioralHint}</p>{entry.reply && <p>“{entry.reply}”</p>}</article>)}</section></BattleDrawer>
    <BattleDrawer open={drawer === 'settings'} title="音效/设置" kind="settings" onClose={() => setDrawer(null)}><AudioSettings embedded withMaster/><SeasonSeedShare/>{debugUnlocked && <DeveloperOptions/>}</BattleDrawer>
  </div>;
}

export default function SocialPhase(props:Parameters<typeof SocialPhaseBody>[0]){const season=useSeasonStore(s=>s.season);return <RuntimeBoundary gameId={getSeasonMainGameId(season)}><SocialPhaseBody {...props}/></RuntimeBoundary>;}
