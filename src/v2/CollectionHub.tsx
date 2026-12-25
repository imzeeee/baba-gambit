import { useState } from 'react';
import PixelAvatar from '../components/pixel/PixelAvatar';
import { useMetaStore } from '../store/useMetaStore';
import { useDossierStore } from '../store/useDossierStore';
import '../m2/dossiers.css';
import {getCollectionRoster,getCollectionDossierStages} from './collectionDossiers';
import {useSeasonStore} from '../store/useSeasonStore';
import {useSaveStore} from '../store/useSaveStore';
import {getSeasonBackgroundPresentation} from '../v33/menuData';
import HonorShowcase from '../m6/HonorShowcase';
import {useObservationStore,visibleHabitNotebook} from '../v3/psychology/mindNotes';
import LoopholeCollection from '../v3/intrigue/LoopholeCollection';
import {TraceFile} from '../narrative/TraceFile';
import type {SeasonState} from '../types/season';

export default function CollectionHub({onBack, onArchives, onPieces, onErase,embedded=false,season}: {onBack: () => void; onArchives: () => void; onPieces: () => void; onErase: () => void;embedded?:boolean;season?:SeasonState}) {
  const meta = useMetaStore(), dossiers = useDossierStore();
  const currentSeason=useSeasonStore(state=>state.hasRun?state.season:undefined);
  const savedSeason=useSaveStore(state=>state.slots.autosave?.snapshot.season);
  const background=getSeasonBackgroundPresentation(currentSeason??savedSeason);
  const displayRoster=getCollectionRoster(background?.id);
  const observations=useObservationStore();
  const [tab, setTab] = useState<'blackbox' | 'contestants' | 'ingredients'>(embedded?'ingredients':'blackbox');
  const [selectedId, setSelectedId] = useState(displayRoster[0]!.id);
  const selected = displayRoster.find((player) => player.id === selectedId)!;
  const displayName = selected.isHuman ? `你 · ${selected.name}` : selected.name;
  const stages = getCollectionDossierStages(selectedId,dossiers,background?.id);
  const habitNotes=visibleHabitNotebook(selectedId,observations.entries,dossiers.entries[selectedId]?.relic?3:dossiers.entries[selectedId]?.weakness?2:1);
  return <section className="v2-collection">{!embedded&&<><button className="text-button" onClick={onBack}>← 返回主菜单</button><span className="section-label">ARCHIVE / 档案与参赛者图鉴</span><h1>被留下的记录。</h1></>}
    <div className="m2-collection-tabs" role="tablist" aria-label="永久收集分类">
      {!embedded&&<button role="tab" id="collection-tab-blackbox" aria-controls="collection-blackbox" aria-selected={tab === 'blackbox'} onClick={() => setTab('blackbox')}>黑箱收集</button>}
      <button role="tab" id="collection-tab-ingredients" aria-controls="collection-ingredients" aria-selected={tab === 'ingredients'} onClick={() => setTab('ingredients')}>参赛者档案 · 16 席</button>
      <button role="tab" id="collection-tab-contestants" aria-controls="collection-contestants" aria-selected={tab === 'contestants'} onClick={() => setTab('contestants')}>往届旧档 · 8 人</button>
    </div>
    {tab === 'ingredients' ? <div role="tabpanel" id="collection-ingredients" aria-labelledby="collection-tab-ingredients">
      <TraceFile allFoods season={season??currentSeason??savedSeason}/>
    </div> : tab === 'blackbox' ? <div role="tabpanel" id="collection-blackbox" aria-labelledby="collection-tab-blackbox"><div className="v2-collection-actions">
      <button className="v2-menu-button" onClick={onArchives}><b>黑箱档案库</b><small>已恢复 {meta.unlockedArchives.length} / 4 份记录</small></button>
      <button className="v2-menu-button" onClick={onPieces}><b>匹斯鉴赏盘</b><small>已保留 {meta.imprints.length} / 4 种拓印</small></button>
      <div className="v2-collection-badge"><span>永久徽章</span><b>{meta.trueEndingUnlocked ? '◇ 打破黑箱 · 已获得' : '尚未获得'}</b></div>
    </div><HonorShowcase/><LoopholeCollection/><p className="v2-help">已经封存的记录不会因重开而抹去。读懂过的人，仍会留在档案里。</p></div>
      : <div role="tabpanel" id="collection-contestants" aria-labelledby="collection-tab-contestants">
        {dossiers.notice && <p className="v2-help" role="status">{dossiers.notice}</p>}
        <div className="m2-dossier-browser"><nav className="m2-dossier-roster" aria-label="选择参赛者档案">{displayRoster.map((player) => {
          const entry = dossiers.entries[player.id];
          return <button key={player.id} aria-pressed={selectedId === player.id} onClick={() => setSelectedId(player.id)}><PixelAvatar seed={player.avatarSeed} emotion="calm" name={player.name} accent={player.accent} /><span><b>{player.isHuman ? `${player.name} · 你` : player.name}</b><small>#{player.isHuman?'09':player.codename} · {1 + Number(entry?.weakness === true) + Number(entry?.relic === true)} / 3 层记录</small></span></button>;
        })}</nav><article className="m2-dossier-file" aria-label={`${displayName}的三阶段档案`}><span className="section-label">SUBJECT #{selected.isHuman?'09':selected.codename} / 永久记录</span><h2>{displayName}</h2><p>{selected.roleTitle} · {selected.debtLabel}</p>
          <div className="v2-vector">理性 {selected.personality.logic.toFixed(2)} · 风险 {selected.personality.risk.toFixed(2)}<br />忠诚 {selected.personality.loyalty.toFixed(2)} · 记仇 {selected.personality.vengeance.toFixed(2)}</div>
          {stages.map((stage, index) => <section key={stage.stage} className="m2-dossier-stage" data-locked={!stage.unlocked}><h3>0{index + 1} / {stage.title} · {stage.unlocked ? '已解锁' : '未解锁'}</h3>{stage.unlocked ? <p>{stage.text}</p> : <p>此页尚未留下可核实的记录。</p>}<small>{stage.condition}</small></section>)}
          <section className="mind-dossier-notes" aria-label={`${displayName}的行为习惯笔记`}><h3>交锋观察 / 行为习惯笔记</h3>{habitNotes.map(note=><p key={note.id} data-known={note.known}><b>{note.title}</b><br/>{note.text}{note.samples>0&&<small> · {note.samples} 次观察</small>}</p>)}{observations.notice&&<p role="status">{observations.notice}</p>}</section>
        </article></div>
      </div>}
    {!embedded&&<footer className="archive-storage-settings"><span>清算记录管理</span><button className="text-button danger-text" onClick={onErase}>彻底重置全部存档</button></footer>}
  </section>;
}
