import {coldroomSecretContext} from '../coldroom/coldroomSecrets';
import {useContext} from 'react';
import {DebugPreviewContext} from '../release/DebugPreviewContext';
import {getSeasonBackgroundPresentation} from './menuData';
import ColdroomArchive from '../story/ColdroomArchive';
import {lazy,Suspense} from 'react';
const StickerBook=lazy(()=>import('../archive/StickerBookPanel'));
import type {PotatoNodeId} from '../story/potatoStory';
import {useState} from 'react';
import {useMetaStore} from '../store/useMetaStore';
import {useCaseLibrary} from './library';
import {readMainline,type MainlineRecord} from './mainline';
import {BLACK_BOX_ARCHIVES} from '../data/archives';
import type {SeasonState} from '../types/season';
import type {ArchiveId} from '../types/meta';
import CollectionHub from '../v2/CollectionHub';
import HonorShowcase from '../m6/HonorShowcase';
import RulesLibrary from '../v40/RulesLibrary';

const SECTIONS=[['coldroom','冷库留存'],['case','加密底账'],['people','参赛者档案'],['loopholes','盲区破局记录'],['honors','荣誉徽章'],['stickers','手账贴纸簿']] as const;
export type ArchiveSection=typeof SECTIONS[number][0];
export function ArchiveTabs({tab,onSelect}:{tab?:ArchiveSection;onSelect:(value:ArchiveSection)=>void}){
  return <nav className="v33-archive-tabs" role="tablist" aria-label="黑箱档案分类">{SECTIONS.map(([id,text])=><button className="button" key={id} role="tab" aria-selected={tab===id} onClick={()=>onSelect(id)}>{text}</button>)}</nav>;
}
export interface CaseArchiveProps {season:SeasonState;onReplay:(record:MainlineRecord)=>void;onPieces:()=>void;onPotatoReplay?:(node:PotatoNodeId)=>void;initialTab?:ArchiveSection}
export default function CaseArchive({season,onReplay,onPieces,onPotatoReplay,initialTab='coldroom'}:CaseArchiveProps){
  const debugPreview=useContext(DebugPreviewContext);
  const [tab,setTab]=useState<ArchiveSection>(initialTab),[active,setActive]=useState<ArchiveId|null>(null),meta=useMetaStore(),library=useCaseLibrary(s=>s.records);
  const records=[...new Map([...library,...readMainline(season.mainline).records].map(r=>[r.nodeId,r])).values()].sort((a,b)=>a.day-b.day||a.nodeId.localeCompare(b.nodeId));
  const selected=meta.unlockedArchives.includes(active!)?BLACK_BOX_ARCHIVES.find(a=>a.id===active):undefined;
  return <div className="v33-case-archive"><ArchiveTabs tab={tab} onSelect={setTab}/>
    {tab==='coldroom'&&<ColdroomArchive season={season} secretContext={coldroomSecretContext(season)} preview={debugPreview} qualityValue={getSeasonBackgroundPresentation(season)?.id} onReplay={node=>onPotatoReplay?.(node)}/>}
    {tab==='stickers'&&<Suspense fallback={<p role="status">正在摊开手账…</p>}><StickerBook/></Suspense>}
    {tab==='case'&&<section role="tabpanel" aria-label="老周查案实录"><h3>按日留存</h3>{records.length?<div className="v33-case-records">{records.map(r=><button className="v2-menu-button" key={r.nodeId} data-case-record={r.nodeId} onClick={()=>onReplay(r)}><small>第 {r.day} 天 · {r.location}</small><b>{r.title}</b><span>回看 →</span></button>)}</div>:<p className="v33-empty-record">尚未找到新的查案记录。已核实的线索会按日留存在这里。</p>}
      <h3>老周加密底账 · {meta.unlockedArchives.length} / 4</h3><nav className="archive-list" aria-label="老周底账目录">{BLACK_BOX_ARCHIVES.map(a=><button className="archive-entry" key={a.id} data-crt-archive={a.id} disabled={!meta.unlockedArchives.includes(a.id)} onClick={()=>setActive(a.id)}><span>#{a.id}</span><b>{meta.unlockedArchives.includes(a.id)?a.displayTitle??a.title:'加密底账'}</b><small>{meta.unlockedArchives.includes(a.id)?'可阅读':'未恢复'}</small></button>)}</nav>
      {selected&&<article className="archive-document" data-crt-document={selected.id}><span>前 NO.07 / 审计备忘录 {selected.id}</span><h3>{selected.displayTitle??selected.title}</h3><p>{selected.content}</p></article>}
      <button className="text-button" onClick={onPieces}>打开匹斯鉴赏盘 · 拓印 {meta.imprints.length}/4</button>
    </section>}
    {tab==='people'&&<CollectionHub embedded season={season} onBack={()=>setTab('case')} onArchives={()=>setTab('case')} onPieces={onPieces} onErase={()=>{}}/>}
    {tab==='loopholes'&&<RulesLibrary/>}{tab==='honors'&&<HonorShowcase/>}
  </div>;
}
