import {setAiTimeout,clearAiTimeout} from '../tempo/timers';
import { useEffect } from 'react';
import { useSeasonStore } from '../store/useSeasonStore';
import { playSfx } from '../utils/sfx';
import OverrideBattleView from './OverrideBattleView';
import {useRevealGate} from '../v3/presentation/revealGate';
import './override.css';
import './ending.css';

export default function OverrideFlow() {
  const gate=useRevealGate();
  const { season, overrideBattle, mirrorModel, mirrorLog, beginOverride, dispatchOverride, restart, error, loadEpoch } = useSeasonStore();
  useEffect(() => {
    if (season.overrideStage !== 'HIJACK') return;
    playSfx('alarm');
    const timer = setAiTimeout(() => {if (useSeasonStore.getState().loadEpoch === loadEpoch) beginOverride(season.sessionId);}, 2400, 'transition');
    return () => clearAiTimeout(timer);
  }, [season.sessionId, season.overrideStage, beginOverride, loadEpoch]);
  if (season.overrideStage === 'HIJACK') return <section className="override-hijack" role="status" aria-live="assertive">
    <span className="section-label">CHAMPION PROTOCOL / INTERRUPTED</span>
    <h1 data-text="冠军不是出口。">冠军不是出口。</h1>
    <div className="hijack-static" aria-hidden="true" />
    <p>四份黑箱档案已验证。四段电路已闭合。</p><p>未经授权的密钥正在接管主持协议……</p>
    <strong>DAY {String(season.day).padStart(2, '0')} // SYSTEM OVERRIDE</strong>
    <span className="hijack-progress" />
    <button className="text-button" onClick={() => beginOverride(season.sessionId)}>跳过演出，接入覆写战</button>
  </section>;
  if (!overrideBattle || !mirrorModel) return <p className="season-error" role="alert">覆写连接异常。<button className="text-button" onClick={restart}>开启新周目</button></p>;
  const dispatch = (action: Parameters<typeof dispatchOverride>[0]) => {
    const apply=()=>{if (useSeasonStore.getState().loadEpoch === loadEpoch) dispatchOverride(action, season.sessionId, overrideBattle.revision);};
    if(action.kind==='REVEAL'||action.kind==='TIEBREAK')gate.defer(`${overrideBattle.id}:${overrideBattle.revision}:${action.kind}`,'系统覆写终裁即将揭晓',apply);else if(!gate.pending())apply();
  };
  return <><OverrideBattleView battle={overrideBattle} model={mirrorModel} decisionLog={mirrorLog} day={season.day}
    developerMode={Boolean(season.developerOverridePreview)} onPurchase={(rule) => dispatch({kind: 'PURCHASE', rule})}
    onPlay={(card) => dispatch({kind: 'PLAY', card})} onBossPlay={() => dispatch({kind: 'BOSS'})}
    onReveal={() => dispatch({kind: 'REVEAL'})} onAdvance={() => dispatch({kind: 'ADVANCE'})}
    onTiebreak={() => dispatch({kind: 'TIEBREAK'})} onRestart={restart} />{error && <p className="season-error" role="alert">{error}</p>}</>;
}
