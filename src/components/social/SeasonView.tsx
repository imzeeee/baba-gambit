import {eveWindow,eveOptions,finalGiftWindow} from '../../narrative/finale';
const LastEve=lazy(()=>import('../../narrative/LastEve'));
import {isFinalEve,isMysteryRun} from '../../narrative/coldroomMystery';
import {withJudasTactics} from '../../narrative/judasAi';
import {lazy,Suspense} from 'react';
import {useExplorePreferences} from '../../coldroom/preferences';
const ColdroomExploreView=lazy(()=>import('../../coldroom/ColdroomExploreView'));
import {chefAiDifficulty} from '../../season/chefModifiers';
import QualityIdentity from '../../story/QualityIdentity';
import RuntimeBoundary from '../../v40/RuntimeBoundary';
import { useEffect, useRef, useState } from 'react';
import { getVisibleContracts } from '../../ai/relationships';
import {publicPactStatus,publicRelationshipReadout} from '../../v34m2/publicPacts';
import { getEligibleOpponents, getSeasonMainGameId, getSeasonMainGameTitle, getSeasonDays, getSeasonActionPoints } from '../../season/engine';
import { getContestantPresentation } from '../../data/npcs';
import { getMainPlugin, getDeathPlugin } from '../../v40/registry';
import NightTerminal, { readNightRuntime } from '../../meta/NightTerminal';
import { deriveRngSeed } from '../../v2/random';
import OverrideFlow from '../../override/OverrideFlow';
import SeasonEnding from '../../override/SeasonEnding';
import { canEnterNightTerminal, getNightToken } from '../../meta/seasonMeta';
import { useMetaStore } from '../../store/useMetaStore';
import { useSeasonStore } from '../../store/useSeasonStore';
import type { AllianceContract, Player } from '../../types/game';
import { playSfx } from '../../utils/sfx';
import PixelAvatar from '../pixel/PixelAvatar';
import SocialPhase from '../../m2/SocialPhase';
import ModifierBanner from '../../m6/ModifierBanner';
import type {DeathMatchInitContext,MainMatchInitContext} from '../../v2/pluginTypes';
import BehaviorLedger from '../../v3/BehaviorLedger';
import SeasonReview from '../../v3/SeasonReview';
import PsychMatchHost from '../../v3/psychology/PsychMatchHost';
import IntelInventory from '../../v3/intrigue/IntelInventory';
import Rulebook from '../../v3/intrigue/RulebookPanel';
import {scheduleReveal} from '../../v3/presentation/reveal';
import {backgroundId} from '../../v32/backgrounds';
import PhaseFrame from '../../v33/PhaseFrame';
import {SeasonLocation} from '../../v50/SeasonLocation';
import DeathGameSelection from './DeathGameSelection';
import './season.css';
import '../../minigames/mainMatch.css';
import './deathSelection.css';

const scopes: Record<AllianceContract['scope'], string> = {
  NO_ATTACK: '互不攻击', COOP_VOTE: '联合投票', SHARE_INFO: '共享情报',
};
const emotions = { calm: '冷静', smirk: '得意', sweat: '紧张', tilt: '上头' };

function ContestantCard({ player, selected, onSelect }: { player: Player; selected: boolean; onSelect: () => void }) {
  const appearance = getContestantPresentation(player.id);
  return <button className={`contestant-card ${selected ? 'selected' : ''} ${!player.isAlive ? 'eliminated' : ''}`} onClick={onSelect} aria-pressed={selected}>
    <PixelAvatar seed={player.avatarSeed} emotion={player.emotion} name={player.name} accent={appearance.accent} className="roster-avatar" />
    <span className="roster-identity"><b>{player.name}<small>#{player.codename}</small></b><span data-game-tooltip={!player.isAlive?'hud.eliminated':player.hasImmunity?'hud.immunity':player.isDetained?'hud.detained':'hud.alive'} tabIndex={0}>{!player.isAlive ? '已淘汰' : player.hasImmunity ? '本轮豁免' : player.isDetained ? '隔离候选' : '存活'}</span></span>
    <span className="roster-pieces">◇ {player.pieces.length}</span>
  </button>;
}

function NpcDuelBody() {
  const { season, simulateDuel } = useSeasonStore();
  const [pending, setPending] = useState(false);
  useEffect(() => {
    if (!pending) return;
    const cancel = scheduleReveal(`${season.sessionId}:npc-duel:${season.duelId}`,() => {
      simulateDuel(season.sessionId, season.duelId);
      setPending(false);
      playSfx('reveal');
    }, {owner:`${season.sessionId}:npc-duel:${season.duelId}`,label:'淘汰裁决即将揭晓'});
    return cancel;
  }, [pending, season.sessionId, season.duelId, simulateDuel]);
  const pair = season.eliminationPair!.map((id) => season.players.find((player) => player.id === id)!);
  return <section className="npc-duel season-section">
    <span className="section-label">DEATH MATCH / 旁观席</span>
    <h2>{season.finalStage === 'NONE' ? '今夜，你在安全席。' : season.finalStage === 'SEMIFINAL' ? '三人决赛 · 半决赛' : '冠军决赛'}</h2>
    <div className="npc-pair">{pair.map((player) => <div key={player.id}><PixelAvatar seed={player.avatarSeed} name={player.name} emotion={player.emotion} accent={getContestantPresentation(player.id).accent} /><h3>{player.name}</h3><p>◇ {player.pieces.length} 匹斯</p></div>)}</div>
    <p className="season-copy">双方使用《{getDeathPlugin(season.deathGameId ?? 'blackAndWhite').name}》的完整规则和各自的判断。你无需代替他们出牌。</p><Rulebook gameId={season.deathGameId??'blackAndWhite'} modifier={season.activeModifier} state={season.intrigue?.book} onChange={book=>useSeasonStore.getState().markRulebook(book,useSeasonStore.getState().loadEpoch)}/>
    <button className="button primary" disabled={pending} onClick={() => setPending(true)}>{pending ? '封存数字，等待裁决…' : '演算这场对决'}</button>
  </section>;
}

function NpcDuel(){const id=useSeasonStore(s=>s.season.deathGameId??'blackAndWhite');return <RuntimeBoundary gameId={id}><NpcDuelBody/></RuntimeBoundary>;}

export default function SeasonView({ debugUnlocked = false }: { onRestart?: () => void; debugUnlocked?: boolean }) {
  const { season, error, act, purchaseImmunity, enterMain, simulateMain, nominate, burn, complete, advance, setDeveloperSkipMain, completeMain, burnMain,
    nightAttempts, beginTerminal, failTerminal, claimTerminal, redeemCard, startNightPreview, startEndingPreview,
    runtimeSnapshots, nightRuntimes, checkpointRuntime, checkpointNight, loadEpoch, chooseDeath, recordTableSignal, debugSession } = useSeasonStore();
  const exploreView=useExplorePreferences(state=>state.view);
  const overrideCode = useMetaStore((state) => state.overrideCode);
  const [nightWalk,setNightWalk]=useState(false);
  const [eveOpen,setEveOpen]=useState(false);
  const council=!debugSession&&eveWindow(season);
  const lastScale=!debugSession&&finalGiftWindow(season);
  const [terminalOpen, setTerminalOpen] = useState(false);
  useEffect(() => { setTerminalOpen(false);setNightWalk(false);setEveOpen(false); }, [season.sessionId, season.day, season.phase]);
  const [selectedId, setSelectedId] = useState('lin-mo');
  const [scope, setScope] = useState<AllianceContract['scope']>('NO_ATTACK');
  const [rumorId, setRumorId] = useState('su-wan');
  const [manualLoser, setManualLoser] = useState('');
  const [pickedOpponent, setPickedOpponent] = useState('');
  const [showMatrix, setShowMatrix] = useState(false);
  const workspaceRef = useRef<HTMLElement>(null);
  useEffect(() => { workspaceRef.current?.scrollTo(0, 0); }, [season.day, season.phase]);
  const human = season.players.find((player) => player.isHuman)!;
  const selected = season.players.find((player) => player.id === selectedId) ?? season.players.find((player) => !player.isHuman)!;
  const appearance = getContestantPresentation(selected.id);
  const otherNpcs = season.players.filter((player) => !player.isHuman && player.isAlive && player.id !== selected.id);
  const visibleContracts = getVisibleContracts(season.contracts, human.id);
  const relationReadout = (id:string) => publicRelationshipReadout(season.relationships,season.contracts,id,human.id);
  const alive = season.players.filter((player) => player.isAlive);
  const canAct = season.phase === 'PRE_MATCH_SOCIAL' && selected.isAlive && !selected.isHuman && season.actionPoints > 0;
  const relation = relationReadout(selected.id);
  const nominationTargets = season.phase === 'ELIMINATION_PICK' ? getEligibleOpponents(season) : [];
  const bottom = season.players.find((player) => player.id === season.mainResult?.loserId);
  const isHumanDuel = season.phase === 'DEATH_MATCH' && season.eliminationPair?.includes(human.id);
  const isNight = season.phase === 'NIGHT_SHIFT';
  const terminalAttempt = isNight ? nightAttempts[getNightToken(season)] : undefined;
  const cards = season.blackBoxCards ?? [];
  const canRedeem = ['PRE_MATCH_SOCIAL', 'ELIMINATION_PICK', 'NIGHT_SHIFT'].includes(season.phase) && human.isAlive;

  if(lastScale&&eveOpen&&!terminalOpen)return <Suspense fallback={<p>秤盘归零…</p>}>
    <LastEve season={season} onAction={action=>action.type==='seal'?advance():useSeasonStore.getState().decideEve(action,loadEpoch)} onBack={()=>setEveOpen(false)}/>
  </Suspense>;
  if(council&&(eveOpen||eveOptions(season).deal)&&!terminalOpen)return <Suspense fallback={<p>把箱盖掀开一点…</p>}>
    <LastEve season={season} onAction={action=>useSeasonStore.getState().decideEve(action,loadEpoch)} onBack={()=>setEveOpen(false)}/>
  </Suspense>;
  if(isNight&&nightWalk&&isMysteryRun(season))return <Suspense fallback={<p>正在推开冷库门…</p>}><ColdroomExploreView key={loadEpoch} onClose={()=>setNightWalk(false)}/></Suspense>;
  if (season.phase === 'OVERRIDE') return <OverrideFlow />;
  if (season.phase === 'SEASON_END') return <section className="release-ending-frame"><SeasonLocation season={season}/><SeasonEnding /><details className="release-ending-records"><summary>公开履历与战场回看</summary><div><BehaviorLedger /><SeasonReview season={season} runtimes={runtimeSnapshots}/></div></details></section>;
  const mainId = getSeasonMainGameId(season);
  const MainMatch = getMainPlugin(mainId).View;
  const DeathMatch = getDeathPlugin(season.deathGameId ?? 'blackAndWhite').View;
  const finalDay = getSeasonDays(season);
  const mainTitle = getSeasonMainGameTitle(season);
  const duelToken = `${season.sessionId}-duel-${season.duelId}`;
  const currentEpoch = () => useSeasonStore.getState().loadEpoch === loadEpoch;
  const mainContext:MainMatchInitContext={players:withJudasTactics(season,alive,debugSession),contracts:season.contracts,relationships:season.relationships,socialSignals:season.socialSignals,day:season.day,matchId:season.mainMatchId,difficulty:chefAiDifficulty(season.config),rngSeed:deriveRngSeed(season.rngSeed??1,`main-${season.day}`),modifier:season.activeModifier,profileSnapshot:season.profileSnapshot,m2Enabled:Boolean(season.m2)};
  const mainPlugin=getMainPlugin(mainId);
  const mountedMain=season.phase==='MAIN_MATCH'&&mainContext.modifier&&mainPlugin.onModifierMount?mainPlugin.onModifierMount(mainContext,mainContext.modifier):mainContext;

  if (season.phase === 'PRE_MATCH_SOCIAL' && season.m2 && season.coldroom && exploreView==='roam') return <Suspense fallback={<p>正在推开冷库门…</p>}><ColdroomExploreView key={`${season.sessionId}:${loadEpoch}`}/></Suspense>;
  if (season.phase === 'PRE_MATCH_SOCIAL' && season.m2) return <SocialPhase selectedId={selectedId} onSelect={setSelectedId} debugUnlocked={debugUnlocked} />;

  if (isHumanDuel) {
    const plugin=getDeathPlugin(season.deathGameId??'blackAndWhite');
    const pair=season.players.filter(p=>season.eliminationPair!.includes(p.id));
    const context:DeathMatchInitContext={players:withJudasTactics(season,pair,debugSession),contracts:visibleContracts,day:season.day,matchId:duelToken,difficulty:chefAiDifficulty(season.config),rngSeed:deriveRngSeed(season.rngSeed??1,`death-${season.duelId}`),profileSnapshot:season.profileSnapshot,modifier:season.activeModifier};
    const mounted=context.modifier&&plugin.onModifierMount?plugin.onModifierMount(context,context.modifier):context;
    return <><ModifierBanner modifier={mounted.modifier}/><PsychMatchHost key={`${duelToken}-${loadEpoch}`} gameId={plugin.id} matchId={duelToken} scopeId={season.sessionId} players={mounted.players} day={season.day} seed={mounted.rngSeed??1} difficulty={chefAiDifficulty(season.config)} relationships={season.relationships} modifier={season.activeModifier} book={season.intrigue?.book} runtime={runtimeSnapshots[duelToken]} onCheckpoint={runtime=>checkpointRuntime(runtime,loadEpoch)}>{binding=><DeathMatch
      key={binding.mountKey}
      {...mounted} players={binding.players} runtime={binding.runtime}
      onRuntimeChange={binding.onRuntimeChange}
      onBurnPiece={(playerId, reason) => currentEpoch() && burn(playerId, reason, season.sessionId, season.duelId)}
      onComplete={(result) => {if (currentEpoch()) complete(result, season.sessionId, season.duelId);}}
    />}</PsychMatchHost></>;
  }


  const nightMonitor = <div className="night-monitor">
        <span className="night-cam">NIGHT_CAM / {human.isDetained ? '隔离室' : '监控暗房'}</span>
        <PixelAvatar seed={human.avatarSeed} emotion={human.isDetained ? 'sweat' : 'calm'} name="你" accent="var(--riso-blue)" className="night-portrait" />
        <span className="night-monitor-caption">{human.isDetained ? '室内线路未接入安全警报。墙上似乎有旧字迹。' : '熄灯后，监控仍在记录。'}</span>
        {canEnterNightTerminal(season) && <button className="night-signal" aria-label={human.isDetained ? '查看隔离室异常信号' : '检查异常监控红灯'} data-game-tooltip="night.signal" onClick={() => {
          const attempt = beginTerminal(); if (attempt) { setTerminalOpen(true); playSfx('click'); }
        }}><i /> REC</button>}
      </div>;
  const nightTerminal = terminalAttempt && <NightTerminal key={terminalAttempt.id} open={terminalOpen} code={overrideCode} detained={terminalAttempt.detained}
        attemptId={terminalAttempt.id} deadlineAt={terminalAttempt.deadlineAt} isClaimed={terminalAttempt.status === 'CLAIMED'}
        isFailed={terminalAttempt.status === 'FAILED'} onClose={() => setTerminalOpen(false)} onFailure={(id) => {if(currentEpoch()) failTerminal(id);}}
        onSuccess={(id) => currentEpoch() && claimTerminal(id)} developerMode={season.developerSkipMain}
        rngSeed={deriveRngSeed(season.rngSeed ?? 1, `night-${season.day}`)} runtime={readNightRuntime(nightRuntimes[terminalAttempt.id])}
        onRuntimeChange={(runtime) => checkpointNight(terminalAttempt.id, runtime, loadEpoch)} />;
  const focusPhase = ['ELIMINATION_PICK','DEATH_MATCH_SELECT','NIGHT_SHIFT','DEATH_MATCH'].includes(season.phase);
  if (focusPhase) {
    const title = season.phase==='ELIMINATION_PICK'?'指定淘汰赛对手':season.phase==='DEATH_MATCH_SELECT'?'钦点淘汰赛项目':season.phase==='NIGHT_SHIFT'?'夜间战报':'淘汰赛旁观席';
    const phaseNames = {ELIMINATION_PICK:'NOMINATION / 主赛结算',DEATH_MATCH_SELECT:'GAME SELECTION / 淘汰赛钦点',NIGHT_SHIFT:'NIGHT SHIFT / 休整记录',DEATH_MATCH:'DEATH MATCH / 旁观席'};
    const pair = season.eliminationPair?.map(id=>season.players.find(player=>player.id===id)!).filter(Boolean)??[];
    return <PhaseFrame phase={season.phase} title={title} eyebrow={phaseNames[season.phase as keyof typeof phaseNames]} day={season.day} finalDay={finalDay} alive={alive.length} pieces={human.pieces.length} ap={season.actionPoints} detained={isNight&&human.isDetained}
      location={<SeasonLocation season={season}/>}
      aside={<>
        {season.phase==='ELIMINATION_PICK'?<><span className="section-label">MAIN MATCH / 原始排名</span>{season.mainResult && <div className="ranking-list">{season.mainResult.rankingIds.map((id, index) => {const player = season.players.find((entry) => entry.id === id)!; return <div key={id}><span>{index + 1}</span><b>{player.name}</b><small data-game-tooltip={player.hasImmunity?'hud.immunity':id===bottom?.id?'hud.elimination':player.isDetained?'hud.detained':'hud.alive'} tabIndex={0}>{player.hasImmunity ? '豁免' : id === bottom?.id ? '强制淘汰赛' : player.isDetained ? '隔离候选' : '安全'}</small><span className="gold">◇{player.pieces.length}</span></div>;})}</div>}</>:isNight?<>{nightMonitor}<p className="phase-focus-rule-note" data-game-tooltip={human.isDetained?'hud.detained':'night.signal'} tabIndex={0}>{human.isDetained?'隔离候选 · 次日行动点减少 1。':'夜间休整 · 匹斯与档案保留至次日。'}</p></>:<><span className="section-label">DUEL SUBJECTS / 淘汰赛名单</span><div className="phase-focus-player-list">{pair.map(player=><div key={player.id}><PixelAvatar seed={player.avatarSeed} emotion={player.emotion} name={player.name} isNominated/><b>{player.name}<small> #{player.isHuman?'09':player.codename}</small></b><span>◇ {player.pieces.length}</span></div>)}</div><p className="phase-focus-rule-note">{season.phase==='DEATH_MATCH_SELECT'?`本轮列示 ${season.deathCandidates?.length??0} 款候选。NO.09 参战可自行选局，安全免战时由双方自行决定。`:'本场对手已经锁定。使用完整规则与各自的判断进行裁决。'}</p></>}
        {season.background?.active&&<p className="season-copy social-quality-label" aria-label="入库履历"><QualityIdentity value={season.background}/>NO.09 黄皮土豆｜争取免烹金牌，别被送上传送带。</p>}
      </>}
      drawers={[
        {id:'ledger',label:'行为履历',content:<BehaviorLedger/>},
        {id:'records',label:'公开战报与回看',content:<><section className="season-log" aria-label="赛季公开记录"><div role="log">{season.log.map((line,index)=><p key={index}>{line}</p>)}</div></section>{season.lastDuelResult&&<section aria-label="淘汰赛逐轮战报"><h3>最近一场淘汰赛</h3>{season.lastDuelResult.summaryLog.map((line,index)=><p className="report-line" key={index}>{line}</p>)}</section>}<SeasonReview season={season} runtimes={runtimeSnapshots}/></>},
        {id:'relationships',label:'关系与秘密契约',content:<><div className="roster-grid">{season.players.map(player=><ContestantCard key={player.id} player={player} selected={selected.id===player.id} onSelect={()=>setSelectedId(player.id)}/>)}</div><div className="season-observer"><PixelAvatar seed={selected.avatarSeed} emotion={selected.emotion} name={selected.name} accent={appearance.accent} className="social-portrait"/><div><small>#{selected.isHuman?'09':selected.codename} / {appearance.archetype}</small><h2>{selected.name}</h2><p>{selected.debtLabel??selected.roleTitle}</p><span className={`emotion-badge ${selected.emotion}`}>{emotions[selected.emotion]}</span></div></div><div className="personality-grid">{([['logic','理性'],['risk','风险'],['loyalty','忠诚'],['vengeance','记仇']] as const).map(([key,label])=><span key={key}>{label}<b>{selected.personality[key].toFixed(2)}</b></span>)}</div><section className="relationship-panel"><p className="season-note">以下为对你的定向关系；其他人之间的秘密契约及未执行的背叛计划不公开。</p><table><caption>参赛者对你的关系</caption><thead><tr><th scope="col">参赛者</th><th scope="col">信任</th><th scope="col">仇恨</th><th scope="col">与你的今日契约</th></tr></thead><tbody>{season.players.filter(player=>!player.isHuman).map(player=>{const edge=relationReadout(player.id);return <tr key={player.id}><th scope="row">{player.name}</th><td>{edge.trust}</td><td>{edge.grudge}</td><td>{visibleContracts.filter(contract=>contract.members.includes(player.id)&&contract.dayCreated===season.day).map(contract=>`${scopes[contract.scope]}（${publicPactStatus(contract,season.contracts)}）`).join('、')||'无'}</td></tr>;})}</tbody></table></section></>},
        ...(cards.length?[{id:'cards',label:`黑箱底牌 · ${cards.filter(card=>!card.isUsed).length}`,content:<section className="blackbox-card-panel" aria-label="黑箱底牌栏"><h2>黑箱底牌 <small>{cards.filter(card=>!card.isUsed).length} 张可用</small></h2>{cards.map(card=><div key={card.id}><span><b>资源补给</b><small>备战时兑换 2 枚匹斯，可带入下一场主赛或淘汰赛。</small></span><span className="game-tooltip-anchor" tabIndex={card.isUsed||!canRedeem?0:undefined} data-game-tooltip="blackbox.resource" data-tooltip-unavailable={card.isUsed||!canRedeem?(card.isUsed?'此张底牌已经兑现':'当前阶段或存活状态不允许兑现'):undefined}><button className="button burn-button" disabled={card.isUsed||!canRedeem} style={card.isUsed||!canRedeem?{pointerEvents:'none'}:undefined} onClick={()=>{redeemCard(card.id);playSfx('chip');}}>{card.isUsed?'已兑现':'兑现 · +2 匹斯'}</button></span></div>)}</section>}]:[]),
      ]} terminal={nightTerminal}>
      {error&&<p className="season-error" role="alert">{error}</p>}
      {season.phase==='DEATH_MATCH'&&<ModifierBanner modifier={season.activeModifier}/>}
      {season.config?.difficulty==='rookie'&&<p className="season-note">菜鸟提示：先看资源与公开信息，再作决定。购买豁免仍须保留两名淘汰赛候选。</p>}
      {season.phase === 'ELIMINATION_PICK' && <section className="season-section">
        <h2>{bottom?.name}必须进入淘汰赛。</h2><p className="season-copy">从存活且无本轮豁免的参赛者中指定一名对手。互不攻击契约会影响对手的选择，违约将损害信任并积累仇恨。</p>
        {season.mainResult?.gameId && <p className="season-note">以下保留主赛原始排名。购买的豁免优先，垫底者有豁免时，淘汰资格按排名向前顺延。</p>}

        {bottom?.isHuman ? <><label className="season-field">指定对手<select aria-label="淘汰赛对手" value={nominationTargets.some((player) => player.id === pickedOpponent) ? pickedOpponent : nominationTargets[0]?.id ?? ''} onChange={(event) => setPickedOpponent(event.target.value)}>{nominationTargets.map((player) => <option key={player.id} value={player.id}>{player.name} · ◇{player.pieces.length}</option>)}</select></label><button className="button primary stage-button" disabled={!nominationTargets.length} onClick={() => nominate(nominationTargets.some((player) => player.id === pickedOpponent) ? pickedOpponent : nominationTargets[0]?.id)}>锁定对手，进入项目钦点</button></> : <><p className="season-note">{bottom?.name}将依据性格、信任、仇恨与契约作出选择。</p><button className="button primary stage-button" onClick={() => nominate()}>让 {bottom?.name} 指定对手</button></>}
      </section>}

      {season.phase === 'DEATH_MATCH' && <NpcDuel key={`${season.sessionId}-${season.duelId}`} />}
      {season.phase === 'DEATH_MATCH_SELECT' && <DeathGameSelection key={`${season.sessionId}:${season.duelId}:${loadEpoch}`} season={season} onChoose={chooseDeath}/>}

      {season.phase === 'NIGHT_SHIFT' && <section className="season-section night-report"><span className="section-label">NIGHT SHIFT / 今日结算</span><h2>{human.isDetained ? '夜间隔离室' : '灯灭以后。'}</h2><p className="season-copy">淘汰结果已确认，败者全部未烧匹斯已转给胜者。{human.isDetained ? '隔离的代价是明天少一个行动点。这里的监控线路，却有些不同。' : '你可以检查手中的匹斯，也可以留意监控窗角落的异常。'}</p>{season.lastDuelResult?.summaryLog.slice(-1).map((line, index) => <p className="report-line" key={index}>{line}</p>)}<div className="survivor-summary"><b>{alive.length}</b><span>人存活</span><b>{alive.reduce((sum, player) => sum + player.pieces.length, 0)}</b><span>枚匹斯留在场上</span></div><p className="season-note">{season.day === finalDay ? season.finalStage === 'SEMIFINAL' ? '半决赛已结束，下一场决定最终冠军。' : `${finalDay} 天常规赛结束，剩余三人。匹斯最多者轮空，其余两人打半决赛；同分按参赛编号确定轮空者。` : human.isDetained ? `次日行动点减为 ${getSeasonActionPoints(season) - 1}。` : `下一密谋期恢复 ${getSeasonActionPoints(season)} AP。`}</p><div className="mystery-night-actions">{isMysteryRun(season)&&<button type="button" className="button" data-night-roam onClick={()=>setNightWalk(true)}>{(council||isFinalEve(season))?"回冷库复查":"夜巡冷库"}</button>}<button className="button primary stage-button" data-open-eve={council||lastScale?'true':undefined} onClick={council||lastScale?()=>setEveOpen(true):advance}>{lastScale?'封秤 · 进入决赛':council?'终局前夜 · 回纸箱':season.finalStage === 'SEMIFINAL' ? '进入最终决赛' : season.day === finalDay ? '进入三人决赛签' : `休整完毕，进入第 ${season.day + 1} 天`}</button></div></section>}

    </PhaseFrame>;
  }

  return <div className={`season-layout ${isNight ? 'night-mode' : ''} ${isNight && human.isDetained ? 'isolation-mode' : ''}`}>
    <aside className="season-sidebar">
      <div className="section-label">SUBJECTS / 存活 {alive.length} / {season.players.length}</div>
      <div className="roster-grid">{season.players.map((player) => <ContestantCard key={player.id} player={player} selected={selected.id === player.id} onSelect={() => setSelectedId(player.id)} />)}</div>
      {isNight ? nightMonitor : <div className="season-observer">
        <PixelAvatar seed={selected.avatarSeed} emotion={selected.emotion} name={selected.name} accent={appearance.accent} className="social-portrait" />
        <div><small>#{selected.isHuman?'09':selected.codename} / {appearance.archetype}</small><h2>{selected.name}</h2><p>{selected.debtLabel ?? selected.roleTitle}</p><span className={`emotion-badge ${selected.emotion}`}>{emotions[selected.emotion]}</span></div>
      </div>}
      <div className="personality-grid">{([['logic', '理性'], ['risk', '风险'], ['loyalty', '忠诚'], ['vengeance', '记仇']] as const).map(([key, label]) => <span key={key}>{label}<b>{selected.personality[key].toFixed(2)}</b></span>)}</div>
      <section className="season-log" aria-label="赛季公开记录"><details><summary className="section-label">EVENT LOG / 精简公开战报 · {season.log.length}条</summary><div role="log" aria-live="polite">{season.log.slice(-8).map((line, index) => <p key={`${season.log.length}-${index}`}>{line}</p>)}</div></details></section>
    </aside>

    <section className="season-workspace" ref={workspaceRef}>
      {season.phase==='PRE_MATCH_SOCIAL'&&<SeasonLocation season={season}/>}
      <div className="season-heading"><div><span className="section-label">SEASON / {finalDay === 5 ? '五日债务生存' : '三日经典赛季'}</span><h1>{season.phase === 'PRE_MATCH_SOCIAL' ? '赛前密谋' : season.phase === 'MAIN_MATCH' ? season.developerSkipMain ? '主赛调试舱' : '正式主赛' : season.phase === 'ELIMINATION_PICK' ? '指定淘汰赛对手' : season.phase === 'DEATH_MATCH_SELECT' ? '钦点淘汰赛项目' : season.phase === 'DEATH_MATCH' ? '淘汰赛' : season.phase === 'NIGHT_SHIFT' ? '夜间战报' : '赛季结束'}</h1></div><span className="ap-counter">AP <b>{season.actionPoints}</b> 可用</span></div>
      <div className="season-phase-steps" aria-label="每日阶段">{(['PRE_MATCH_SOCIAL', 'MAIN_MATCH', 'ELIMINATION_PICK', 'DEATH_MATCH', 'NIGHT_SHIFT'] as const).map((phase, index) => <span key={phase} className={season.phase === phase ? 'current' : ''}>{['密谋', '主赛', '指定', '决斗', '夜间'][index]}</span>)}</div>
      {error && <p className="season-error" role="alert">{error}</p>}
      {season.background?.active&&['PRE_MATCH_SOCIAL','ELIMINATION_PICK','NIGHT_SHIFT'].includes(season.phase)&&<p className="season-copy social-quality-label" aria-label="入库履历"><QualityIdentity value={season.background}/>NO.09 黄皮土豆｜争取免烹金牌，别被送上传送带。</p>}
      {season.phase==='PRE_MATCH_SOCIAL'&&season.background?.clues?.find(clue=>clue.day===season.day)&&<p className="season-copy" aria-label="异常流水线索">{season.background.clues.find(clue=>clue.day===season.day)!.text}</p>}
      {['PRE_MATCH_SOCIAL','MAIN_MATCH','DEATH_MATCH'].includes(season.phase)&&<ModifierBanner modifier={season.activeModifier}/>}
      {season.phase!=='MAIN_MATCH'&&season.phase!=='DEATH_MATCH'&&<BehaviorLedger/>}
      {season.phase==='PRE_MATCH_SOCIAL'&&<IntelInventory season={season} onUse={action=>useSeasonStore.getState().useIntel(action)}/>}
      {season.phase==='PRE_MATCH_SOCIAL'&&<Rulebook gameId={mainId} backgroundId={backgroundId(season.players)} modifier={season.activeModifier} state={season.intrigue?.book} onChange={book=>useSeasonStore.getState().markRulebook(book,loadEpoch)}/>}
      {season.config?.difficulty === 'rookie' && <p className="v2-rookie-hint">菜鸟提示：先看资源与公开信息，再作决定。密谋可以提前结束；购买豁免仍须保留两名淘汰赛候选。</p>}
      {cards.length > 0 && <section className="blackbox-card-panel" aria-label="黑箱底牌栏"><h2>黑箱底牌 <small>{cards.filter((card) => !card.isUsed).length} 张可用</small></h2>{cards.map((card) => <div key={card.id}><span><b>资源补给</b><small>备战时兑换 2 枚匹斯，可带入下一场主赛或淘汰赛。</small></span><span className="game-tooltip-anchor" tabIndex={card.isUsed || !canRedeem?0:undefined} data-game-tooltip="blackbox.resource" data-tooltip-unavailable={card.isUsed || !canRedeem?(card.isUsed?'此张底牌已经兑现':'当前阶段或存活状态不允许兑现'):undefined}><button className="button burn-button" disabled={card.isUsed || !canRedeem} style={card.isUsed || !canRedeem?{pointerEvents:'none'}:undefined} onClick={() => { redeemCard(card.id); playSfx('chip'); }}>{card.isUsed ? '已兑现' : '兑现 · +2 匹斯'}</button></span></div>)}</section>}

      {season.phase === 'PRE_MATCH_SOCIAL' && !season.m2 && <section className="season-section">
        <p className="main-upcoming">今日主赛：<b>{mainTitle}</b> · {alive.length} 人参赛<br />{mainId === 'minorityGame' ? '联合投票契约会预先约定分投 A / B；假情报与打探会影响对公开表态的判断。' : '互不攻击契约会约束对盟友声明争夺轮次的竞价；临时筹码每场独立发放。'}</p>
        <p className="season-copy">每次密谋消耗 1 AP。对方可能拒绝，也可能只答应你想听的话。今日有效契约不会公开给其他参赛者。</p>
        <div className="social-target"><h2>与 {selected.name} 的私下会面</h2><p>{selected.isHuman ? '请选择左侧一名在场对手。' : !selected.isAlive ? '对方已离场，不能继续交涉。' : `对你的信任 ${relation?.trust ?? 0} / 仇恨 ${relation?.grudge ?? 0}`}</p></div>
        <label className="season-field">契约内容<select value={scope} onChange={(event) => setScope(event.target.value as AllianceContract['scope'])}>{Object.entries(scopes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <div className="social-actions">
          <button className="social-action" disabled={!canAct || visibleContracts.some((contract) => contract.dayCreated === season.day && !contract.isBroken && contract.scope === scope && contract.members.includes(selected.id))} onClick={() => act({kind: 'ALLIANCE', targetId: selected.id, scope})}><b>发起结盟 <small>1 AP</small></b><span>提出今日的秘密契约。</span></button>
          <button className="social-action" disabled={!canAct} onClick={() => act({kind: 'PROBE', targetId: selected.id, paid: false})}><b>打探意图 <small>1 AP</small></b><span>获取风格线索，情报可能有误。</span></button>
          <button className="social-action" disabled={!canAct || human.pieces.length < 1} onClick={() => act({kind: 'PROBE', targetId: selected.id, paid: true})}><b>付费打探 <small>1 AP · ◇1</small></b><span>额外花费匹斯，提高情报准确度。</span></button>
          <button className="social-action" disabled={!canAct || human.pieces.length < 1} onClick={() => act({kind: 'TRADE', targetId: selected.id, direction: 'GIVE', scope})}><b>赠送匹斯 <small>1 AP · ◇1</small></b><span>以一枚匹斯交换所选契约承诺。</span></button>
          <button className="social-action" disabled={!canAct || selected.pieces.length < 1} onClick={() => act({kind: 'TRADE', targetId: selected.id, direction: 'REQUEST', scope})}><b>索要匹斯 <small>1 AP</small></b><span>请求对方以一枚匹斯换你的承诺。</span></button>
        </div>
        <div className="rumor-action"><label className="season-field">向 {selected.name} 散播谁准备背刺的流言？<select value={otherNpcs.some((player) => player.id === rumorId) ? rumorId : otherNpcs[0]?.id ?? ''} disabled={!otherNpcs.length} onChange={(event) => setRumorId(event.target.value)}>{otherNpcs.map((player) => <option key={player.id} value={player.id}>{player.name}</option>)}</select></label><button className="button" disabled={!canAct || !otherNpcs.length} onClick={() => act({kind: 'RUMOR', targetId: selected.id, rumorTargetId: otherNpcs.some((player) => player.id === rumorId) ? rumorId : otherNpcs[0].id})}>散播假情报 · 1 AP</button></div>
        <div className="immunity-purchase"><div><b>本轮淘汰赛豁免</b><p>花费 2 枚匹斯，本轮不进入淘汰赛。次日失效。</p></div><span className="game-tooltip-anchor" tabIndex={human.pieces.length < 2 || human.hasImmunity?0:undefined} data-game-tooltip="hud.immunity" data-tooltip-unavailable={human.pieces.length < 2 || human.hasImmunity?(human.hasImmunity?'已获得本轮豁免':'购买需要2枚匹斯'):undefined}><button className="button burn-button" disabled={human.pieces.length < 2 || human.hasImmunity} style={human.pieces.length < 2 || human.hasImmunity?{pointerEvents:'none'}:undefined} onClick={purchaseImmunity}>{human.hasImmunity ? '已获得豁免' : '购买豁免 · ◇2'}</button></span></div>
        {debugUnlocked && <details><summary className="season-note">开发者选项</summary><label className="developer-skip"><input type="checkbox" checked={season.developerSkipMain} onChange={(event) => setDeveloperSkipMain(event.target.checked)} />开发者跳过正式主赛，使用 P1-A 排名调试面板（默认关闭）</label>{season.developerSkipMain && <><div className="p2-preview"><p>暗线验收会切换为独立测试夜，发放 4 枚测试匹斯。仍须手动拼图、解题；成功会写入本机档案。</p><button className="button" onClick={() => startNightPreview(true)}>P2 验收 · 隔离测试夜</button><button className="button" onClick={() => startNightPreview(false)}>P2 验收 · 常规测试夜</button></div><div className="p2-preview"><p>P3 验收会替换当前赛季，模拟第 3 天冠军并发放 24 枚测试匹斯。覆写入口会补齐本机四档案与闭合密钥；仍须实际击败镜像 Boss，所得徽章会保存。</p><button className="button" onClick={() => startEndingPreview('NORMAL')}>P3 验收 · 常规结局</button><button className="button" onClick={() => startEndingPreview('OVERRIDE')}>模拟满足真结局条件 · 直达 Day 4</button></div></>}</details>}
        <button className="button primary stage-button" onClick={enterMain}>{season.developerSkipMain ? '结束密谋，进入主赛调试' : `结束密谋，进入${mainTitle}`}</button>
      </section>}

      {season.phase === 'MAIN_MATCH' && !season.developerSkipMain && <PsychMatchHost key={`${season.mainMatchId}-${loadEpoch}`} gameId={mainId} matchId={season.mainMatchId} scopeId={season.sessionId} players={mountedMain.players} day={season.day} seed={mountedMain.rngSeed??1} difficulty={chefAiDifficulty(season.config)} relationships={season.relationships} modifier={season.activeModifier} book={season.intrigue?.book} onPayLoophole={cost=>useSeasonStore.getState().payLoophole(cost,season.sessionId,season.mainMatchId,loadEpoch)} runtime={runtimeSnapshots[season.mainMatchId]} onCheckpoint={runtime=>checkpointRuntime(runtime,loadEpoch)}>{binding=><MainMatch
        key={binding.mountKey}
        matchId={season.mainMatchId}
        players={binding.players}
        contracts={visibleContracts}
        secretContracts={mountedMain.contracts}
        relationships={season.relationships}
        socialSignals={season.socialSignals}
        day={season.day}
        difficulty={chefAiDifficulty(season.config)} rngSeed={deriveRngSeed(season.rngSeed ?? 1, `main-${season.day}`)}
        profileSnapshot={season.profileSnapshot} runtime={binding.runtime} modifier={mountedMain.modifier}
        m2Enabled={Boolean(season.m2)}
        onTableSignal={(feedback) => {if(currentEpoch()) recordTableSignal(feedback, season.sessionId, season.mainMatchId, loadEpoch);}}
        onRuntimeChange={binding.onRuntimeChange}
        onBurnPiece={(playerId, reason) => currentEpoch() && burnMain(playerId, reason, season.sessionId, season.mainMatchId)}
        onComplete={(result) => {if(currentEpoch()) completeMain(result, season.sessionId, season.mainMatchId);}}
      />}</PsychMatchHost>}

      {season.phase === 'MAIN_MATCH' && season.developerSkipMain && <section className="season-section debug-panel">
        <span className="debug-tag">P1-A 调试入口 · 非正式主赛</span><h2>验证流程，先决定排名。</h2><p className="season-copy">仅生成调试排名和结算，不包含竞拍或投票玩法。第一名获 2 匹斯及本轮豁免，第二名获 1 匹斯；倒数第二名进入隔离候选，垫底者必须进入淘汰赛。</p>
        <label className="season-field">手选本轮垫底者<select aria-label="主赛垫底者" value={alive.some((player) => player.id === manualLoser && !player.hasImmunity) ? manualLoser : ''} onChange={(event) => setManualLoser(event.target.value)}><option value="">快速模拟（随机生成合法排名）</option>{alive.filter((player) => !player.hasImmunity).map((player) => <option key={player.id} value={player.id}>{player.name} #{player.codename}</option>)}</select></label>
        <p className="season-note">已购买豁免的参赛者不会成为垫底或被指定对手。此面板仅用于本阶段流程验收。</p>
        <button className="button primary stage-button" onClick={() => simulateMain(alive.some((player) => player.id === manualLoser && !player.hasImmunity) ? manualLoser : undefined)}>结算调试主赛</button>
      </section>}

      {['ELIMINATION_PICK','DEATH_MATCH_SELECT','NIGHT_SHIFT'].includes(season.phase)&&<SeasonReview season={season} runtimes={runtimeSnapshots}/>}
      <section className="relationship-panel"><button className="relationship-toggle" onClick={() => setShowMatrix(!showMatrix)} aria-expanded={showMatrix}>关系与秘密契约 <span>{showMatrix ? '收起' : '查看'}</span></button>{showMatrix && <div><p className="season-note">以下为对你的定向关系；其他人之间的秘密契约及未执行的背叛计划不公开。</p><table><caption>参赛者对你的关系</caption><thead><tr><th scope="col">参赛者</th><th scope="col">信任</th><th scope="col">仇恨</th><th scope="col">与你的今日契约</th></tr></thead><tbody>{season.players.filter((player) => !player.isHuman).map((player) => { const edge = relationReadout(player.id); return <tr key={player.id}><th scope="row">{player.name}</th><td>{edge.trust}</td><td>{edge.grudge}</td><td>{visibleContracts.filter((contract) => contract.members.includes(player.id) && contract.dayCreated === season.day).map((contract) => `${scopes[contract.scope]}（${publicPactStatus(contract,season.contracts)}）`).join('、') || '无'}</td></tr>;})}</tbody></table></div>}</section>
      {nightTerminal}
    </section>
  </div>;
}
