import { useState } from 'react';
import { useSeasonStore } from '../store/useSeasonStore';
import { getSeasonMainGameId } from '../season/engine';
import { getMainPlugin } from '../minigames/registry';
import { getAvailableProposals, getPublicM2, canWaiveNegotiationDeposit } from './engine';
import { ROOMS, getBaseRoom, getRoomName } from './rooms';
import type { TacticalProposalType,FormulaOperator } from './types';
import type { AllianceContract } from '../types/game';
import { getWeakestSquadMember } from './engine';
import PixelAvatar from '../components/pixel/PixelAvatar';
import { getContestantPresentation } from '../data/npcs';
import { playSfx } from '../utils/sfx';
import './social.css';

export function DeveloperOptions() {
  const {season, setDeveloperSkipMain, startNightPreview, startEndingPreview} = useSeasonStore();
  return <details className="m2-developer"><summary>开发者选项</summary><label className="developer-skip"><input type="checkbox" checked={season.developerSkipMain} onChange={(event) => setDeveloperSkipMain(event.target.checked)} />开发者跳过正式主赛，使用 P1-A 排名调试面板（默认关闭）</label>{season.developerSkipMain && <><div className="p2-preview"><p>暗线验收会替换当前赛季；测试所得永久收集仍会保留。</p><button className="button" onClick={() => startNightPreview(true)}>P2 验收 · 隔离测试夜</button><button className="button" onClick={() => startNightPreview(false)}>P2 验收 · 常规测试夜</button></div><div className="p2-preview"><button className="button" onClick={() => startEndingPreview('NORMAL')}>P3 验收 · 常规结局</button><button className="button" onClick={() => startEndingPreview('OVERRIDE')}>模拟满足真结局条件 · 直达 Day 4</button></div></>}</details>;
}

const clamp = (value: number) => Math.max(0, Math.min(100, Math.round(value)));
const proposalNames: Record<TacticalProposalType, string> = {auction_yield: '互不抬价', auction_pressure: '联手抬价', vote_sync: '约定同投', vote_split: '分流保分', target_focus: '联合误导',commons_pact:'互不掠夺共筑',commons_trap:'诱敌共筑收割',mean_anchor:'高位锚定掩护',mean_split:'防撞数分流',horse_intel:'赛道情报互换',horse_pool:'联手坐庄',contact_guard:'互保接触',contact_isolate:'联合孤立',formula_share:'符号互补避让',formula_block:'封锁关键符号'};

export default function SocialPhase({selectedId, onSelect, debugUnlocked}: {selectedId: string; onSelect: (id: string) => void; debugUnlocked: boolean}) {
  const {season, visitRoom, listenRoom, roomAct, proposeTactic, respondNegotiation, poach, enterMain, purchaseImmunity} = useSeasonStore();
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
  if (!view) return null;
  const currentRoom = view.currentRoomId;
  const present = npcs.filter((player) => view.locations[player.id] === currentRoom);
  const target = present.find((player) => player.id === selectedId) ?? present[0];
  const targetId = target?.id ?? '';
  const pending = view.negotiations.find((entry) => entry.id === view.pendingNegotiationId);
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
  return <div className="m2-social-phase">
    <section className="m2-match-brief"><div><span className="section-label">TODAY / 规则预告</span><h2>《{plugin.name}》</h2></div><p>{plugin.ruleSummary ?? plugin.subtitle}</p><small>进入房间 1 AP · 定向互动／提案／旁听／策反各 1 AP · 回应反条件不额外消耗 AP</small></section>
    <section className="m2-radar" aria-label="五房间人员雷达">{ROOMS.map((room, index) => {
      const occupants = npcs.filter((player) => view.locations[player.id] === room.id);
      const anomalies = occupants.filter((player) => view.anomalies[player.id]);
      return <button key={room.id} className={`m2-room-card ${currentRoom === room.id ? 'active' : ''} ${anomalies.length ? 'anomalous' : ''}`}
        aria-label={`进入${room.name}，${occupants.length}人在场${anomalies.length ? '，异常聚集' : ''}，消耗1AP`} aria-pressed={currentRoom === room.id}
        disabled={season.actionPoints < 1 || currentRoom === room.id || Boolean(pending)} onClick={() => {visitRoom(room.id); onSelect(occupants[0]?.id ?? selectedId); setThirdId(''); playSfx('click');}}>
        <span className="m2-room-number">0{index + 1} / {occupants.length} 人</span><b>{room.name}</b><div className="m2-radar-portraits">{occupants.map((player) => <span key={player.id} title={player.name}><PixelAvatar seed={player.avatarSeed} emotion={player.emotion} name={player.name} accent={getContestantPresentation(player.id).accent} /><small>{player.name}</small></span>)}{!occupants.length && <small>空房</small>}</div>
        <span className="m2-room-alert">{anomalies.length ? '▴ 偏离作息 / 留意聚集' : '· 常态信号'}</span>
      </button>;
    })}</section>

    {!currentRoom ? <div className="m2-room-empty"><span>SELECT A ROOM</span><h3>先看谁离开了自己的座位。</h3><p>站位是公开线索，契约与真实计划仍然保密。选一张房间卡，花 1 AP 进入。</p></div> : <section className="season-section m2-room-interior" aria-label="当前房间">
      <header><div><span className="section-label">PRIVATE CHANNEL / 已进入</span><h2>{getRoomName(currentRoom)}</h2></div><span className="m2-room-stamp">AP {season.actionPoints}</span></header>
      <p className="season-copy">{ROOMS.find((room) => room.id === currentRoom)?.description}</p>
      <div className="m2-present-list">{present.map((player) => <button key={player.id} aria-pressed={targetId === player.id} onClick={() => {onSelect(player.id); setThirdId('');}}><PixelAvatar seed={player.avatarSeed} emotion={player.emotion} name={player.name} accent={getContestantPresentation(player.id).accent} /><b>{player.name}</b><small>◇{player.pieces.length} · 常驻{getRoomName(getBaseRoom(player))}</small></button>)}</div>
      {!present.length && <p className="season-copy">没有人在这里。监控灯还亮着。</p>}
      <button className="button m2-listen" disabled={season.actionPoints < 1 || Boolean(pending) || view.listenedRoomIds.includes(currentRoom) || !present.length} onClick={listenRoom}>{view.listenedRoomIds.includes(currentRoom) ? '本房间已旁听' : '旁听／打探同房密约 · 1 AP'}</button>

      {target && <><div className="m2-talk-heading"><h3>与 {target.name} 的战术谈判</h3><small>对你：信任 {season.relationships[targetId]?.[human.id]?.trust ?? 0} / 仇恨 {season.relationships[targetId]?.[human.id]?.grudge ?? 0}</small></div><div className="m2-proposals">{available.map((option) => <button key={option.type} aria-pressed={chosenProposal?.type === option.type} onClick={() => setProposalType(option.type)} disabled={Boolean(pending)}><b>{option.title}</b><span>{option.description}</span></button>)}</div>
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

      <details className="m2-basic-social"><summary>定向交涉与资源交易</summary><p className="season-note">只可与当前房间在场者交涉。原有打探、交易、假情报和秘密契约仍有效。</p><div className="m2-terms"><label>基础契约<select aria-label="基础交涉契约" value={basicScope} onChange={(event) => setBasicScope(event.target.value as AllianceContract['scope'])}><option value="NO_ATTACK">互不攻击</option><option value="COOP_VOTE">联合投票</option><option value="SHARE_INFO">共享情报</option></select></label><label>流言指向<select aria-label="流言指向" value={rumorTarget ?? ''} onChange={(event) => setRumorTargetId(event.target.value)}>{npcs.filter((player) => player.id !== targetId).map((player) => <option key={player.id} value={player.id}>{player.name}</option>)}</select></label></div><div className="social-actions"><button className="social-action" disabled={!canInteract} onClick={() => roomAct({kind: 'PROBE', targetId, paid: false})}><b>打探对手意图 · 1 AP</b></button><button className="social-action" disabled={!canInteract || human.pieces.length < 1} onClick={() => roomAct({kind: 'PROBE', targetId, paid: true})}><b>付费打探 · 1 AP / ◇1</b></button><button className="social-action" disabled={!canInteract} onClick={() => roomAct({kind: 'ALLIANCE', targetId, scope: basicScope})}><b>发起所选结盟 · 1 AP</b></button><button className="social-action" disabled={!canInteract || human.pieces.length < 1} onClick={() => roomAct({kind: 'TRADE', targetId, direction: 'GIVE', scope: basicScope})}><b>赠送匹斯 · 1 AP / ◇1</b></button><button className="social-action" disabled={!canInteract || (target?.pieces.length ?? 0) < 1} onClick={() => roomAct({kind: 'TRADE', targetId, direction: 'REQUEST', scope: basicScope})}><b>索要匹斯 · 1 AP</b></button><button className="social-action" disabled={!canInteract || !rumorTarget} onClick={() => roomAct({kind: 'RUMOR', targetId, rumorTargetId: rumorTarget!})}><b>散播针对 {rumorTarget ? label(rumorTarget) : '对手'} 的假情报 · 1 AP</b></button></div></details>
    </section>}

    <section className="m2-squads" aria-label="本轮临时小队"><h2>本轮临时小队 <small>忠诚／疑心为公开关系推断</small></h2>{view.playerSquad ? <article className="m2-squad player"><span className="section-label">OUR PACT / {proposalNames[view.playerSquad.goal]}{view.playerSquad.operator?` · ${view.playerSquad.operator}`:''}{view.playerSquad.trackIndex!==undefined?` · ${view.playerSquad.trackIndex+1}号赛道`:''}</span><div>{view.playerSquad.members.map((id) => {
      const player = season.players.find((entry) => entry.id === id)!;
      const relation = season.relationships[id]?.[human.id];
      const suspicion = id === human.id ? 0 : clamp(50 - (relation?.trust ?? 0) * .45 + (relation?.grudge ?? 0) * .3);
      return <span className="m2-squad-member" key={id}><PixelAvatar seed={player.avatarSeed} emotion={player.emotion} name={player.name} accent={getContestantPresentation(id).accent} /><b>{player.name}</b><small>忠诚 {clamp(player.personality.loyalty * 100)} · 疑心 {suspicion}</small><i className={suspicion >= 60 ? 'warning' : ''} /></span>;
    })}</div></article> : <p className="season-copy">尚未立契。达成战术协议后，2–3 名成员会在此显示。</p>}
      {view.npcSquads.map((squad) => <article className="m2-squad" key={squad.id}><span className="section-label">REVEALED / 已侦察同盟 · {getRoomName(squad.roomId)}</span><h3>{squad.members.map(label).join(' / ')}</h3><p>{proposalNames[squad.goal]}{squad.targetId ? ` · 针对 ${label(squad.targetId)}` : ''} · 薄弱成员：{label(getWeakestSquadMember(season, squad.id) ?? squad.members[0]!)}</p><div className="m2-poach-actions">{squad.members.filter((id) => present.some((player) => player.id === id) && getWeakestSquadMember(season, squad.id) === id).map((id) => <div key={id}><small>{label(id)} · ◇{season.players.find((player) => player.id === id)!.pieces.length}</small><button className="button" disabled={season.actionPoints < 1 || human.pieces.length < 1 || Boolean(pending) || view.poachedIds.includes(id)} onClick={() => poach({squadId:squad.id,targetId:id,offer:'piece'})}>秘密策反 · 1 AP / ◇1</button><button className="text-button" disabled={season.actionPoints < 1 || !human.hasImmunity || Boolean(pending) || view.poachedIds.includes(id)} onClick={() => poach({squadId:squad.id,targetId:id,offer:'immunity'})}>以豁免保障作不提名承诺 · 1 AP</button></div>)}</div></article>)}
      {!view.npcSquads.length && <p className="season-note">尚未掌握敌对小队。进入异常聚集房间，再旁听或打探。</p>}
    </section>
    <div className="immunity-purchase"><div><b>本轮淘汰赛豁免</b><p>2 匹斯，次日失效。谈判中的不提名承诺不会直接赋予系统豁免。</p></div><button className="button burn-button" disabled={human.pieces.length < 2 || human.hasImmunity || Boolean(pending)} onClick={purchaseImmunity}>{human.hasImmunity ? '已获得豁免' : '购买豁免 · ◇2'}</button></div>
    {debugUnlocked && <DeveloperOptions />}
    <button className="button primary stage-button" disabled={Boolean(pending)} onClick={enterMain}>{season.developerSkipMain ? '结束密谋，进入主赛调试' : `结束密谋，进入${plugin.name}`}</button>
  </div>;
}
