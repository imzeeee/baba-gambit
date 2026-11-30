import { useContext, useEffect, useRef, useState } from 'react';
import {SkipStoryContext} from '../m6/StoryPlayback';
import type { Player } from '../types/game';
import PixelAvatar from '../components/pixel/PixelAvatar';
import { getContestantPresentation } from '../data/npcs';
import type { TableSignalKind } from './types';
import type { MatchSignalUi } from './matchTactics';
import {DockContext,MatchRegion} from '../v31/BattleDock';

export default function TacticalSignals({allies, players, ui, enabled, onSignal, onDismiss, onDismissAll}: {
  allies: Player[]; players: Player[]; ui: MatchSignalUi; enabled: boolean;
  onSignal: (targetId: string, kind: TableSignalKind) => void; onDismiss: () => void; onDismissAll?: () => void;
}) {
  const [target, setTarget] = useState('');
  const skipStory=useContext(SkipStoryContext);
  const dock=useContext(DockContext);
  const vignette = useRef<HTMLDivElement>(null);
  const highlightId = ui.highlight[0]?.id;
  useEffect(()=>{if(highlightId&&!skipStory)dock?.open('tactics');},[highlightId,skipStory]);
  useEffect(() => {
    if (!highlightId) return;
    if(skipStory){(onDismissAll??onDismiss)();return;}
    vignette.current?.scrollIntoView({block: 'center', behavior: 'smooth'});
    vignette.current?.querySelector<HTMLButtonElement>('button')?.focus({preventScroll: true});
  }, [highlightId,skipStory]);
  const targetId = allies.some((actor) => actor.id === target) ? target : allies[0]?.id ?? '';
  const last = ui.feedback.at(-1);
  return <MatchRegion target="tactics"><section className="main-controls tactical-signals" aria-label="桌面暗语">
    <h3>桌面暗语 · {ui.used}/2</h3>
    <p className="main-help">只向在场盟友发送。表情是有误差的观察；变阵暗语影响倾向，不会撤销原契约。封标后不能改变本轮决策。</p>
    <label className="season-field">暗语对象<select aria-label="暗语对象" value={targetId} disabled={!enabled || !allies.length} onChange={(event) => setTarget(event.target.value)}>
      {!allies.length && <option value="">暂无在场盟友</option>}
      {allies.map((actor) => <option key={actor.id} value={actor.id}>{actor.name}</option>)}
    </select></label>
    <div className="main-actions">{([['hold','维持原计划'],['switch','准备变阵'],['warn','警告施压'],['name','点名既定目标']] as const).map(([kind,label]) =>
      <button className="button" key={kind} disabled={!enabled || !targetId} onClick={() => onSignal(targetId,kind)}>{label}</button>)}</div>
    {!enabled && <small>{ui.used >= 2 ? '本场暗语已用尽。' : allies.length ? '本轮已经封存，等待下一轮。' : '本轮没有有效的在场盟友。'}</small>}
    {last && <p className="main-notice" role="status">{last.dialogueLine} <small>疑心读数 {last.suspicion}/100 · 仅供推断</small></p>}
    {!!ui.highlight.length && !skipStory && <div ref={vignette} className="main-round-result" role="dialog" aria-label="契约破裂短演出">
      <h3>承诺，在这一刻破裂</h3>{ui.highlight.slice(0,3).map((line) => {
        const actor = players.find((p) => p.id === line.speakerId);
        return <div className="main-actions" key={line.id}>{actor && <PixelAvatar seed={actor.avatarSeed} name={actor.name} emotion={line.expression} accent={getContestantPresentation(actor.id).accent} />}<p>{line.line}</p></div>;
      })}<div className="main-actions"><button className="button" onClick={onDismiss}>{ui.highlight.length > 3 ? '还有一笔账' : '记下这笔账'}</button>{onDismissAll && <button className="text-button" onClick={onDismissAll}>跳过本轮短对话</button>}</div>
    </div>}
  </section></MatchRegion>;
}
