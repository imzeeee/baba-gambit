import {useEffect,useRef,useState} from 'react';
import CaseArchive,{ArchiveTabs,type ArchiveSection,type CaseArchiveProps} from '../v33/CaseArchive';
import ColdroomArchive,{EndingCollection,MysteryCollection} from '../story/ColdroomArchive';
import {useColdroomLibrary} from '../story/library';
import {coldroomSecretContext} from '../coldroom/coldroomSecrets';
import {getSeasonBackgroundPresentation} from '../v33/menuData';
import PixelPortrait from '../coldroom/PixelPortrait';
import {ColdStorageMap} from './ColdStorageMap';
import {archiveProgress,INGREDIENTS,selectZone,type ArchiveProgress} from './archiveData';
import {ZONE_IDS,ZONE_NAMES,zoneCode,type ZoneId,type FloorPlan} from './mapData';
import './archive.css';

const TABS=[['map','总平面蓝图'],['stickers','食材贴纸簿'],['receipts','筛选回执'],['stories','剧情分镜']] as const;
type Page=typeof TABS[number][0]|'legacy';
type Props=CaseArchiveProps & Omit<ArchiveProgress,'library'> & {
  onSeason:()=>void;onChallenge:()=>void;onModes:()=>void;
};

export default function ArchiveDesk(props:Props){
  const [page,setPage]=useState<Page>('map');
  const [section,setSection]=useState<ArchiveSection>('coldroom');
  const [zone,setZone]=useState<ZoneId>('Z02_screening');
  const [hint,setHint]=useState(false);
  const [plan,setPlan]=useState<FloorPlan>();
  const desk=useRef<HTMLDivElement>(null);
  const library=useColdroomLibrary(s=>s.data);
  const {cards,cleared,dockNode,foods,results,wins,losses,rate,eliminated}=archiveProgress({...props,library});
  const card=cards[zone];
  const choose=(id:ZoneId)=>{
    setHint(false);setZone(id);
    desk.current?.querySelector<HTMLButtonElement>('.b1-map [data-zone="'+id+'"]')?.focus({preventScroll:true});
  };
  const legacy=(id:ArchiveSection)=>{setSection(id);setPage('legacy');};
  const open=()=>{
    switch(card.action){
      case 'start': case 'resume': return props.onSeason();
      case 'challenge':return props.onChallenge();
      case 'modes':return props.onModes();
      case 'sealed':return setHint(true);
      case 'finale':return props.onPotatoReplay?.(dockNode);
      default: setPage(card.action);
    }
  };
  useEffect(()=>{
    const el=desk.current!;
    el.parentElement?.scrollTo(0,0);
    const target=page==='map'?el:el.querySelector<HTMLElement>('[data-b1-back]');
    target?.focus({preventScroll:true});
  },[page]);
  useEffect(()=>{
    if(page!=='map')return;
    const dialog=desk.current!.closest<HTMLElement>('[role=dialog]')!;
    const handle=(e:KeyboardEvent)=>{
      if(e.altKey||e.ctrlKey||e.metaKey||e.defaultPrevented||!(e.target instanceof Element))return;
      const next=selectZone(zone,e.key);
      if(next){
        e.preventDefault();
        choose(next);
      }else if((e.key==='Enter'||e.key===' ')&&(!e.target.closest('button')||e.target.closest('.b1-map button[data-zone]'))){
        e.preventDefault();
        if(!e.repeat)open();
      }
    };
    dialog.addEventListener('keydown',handle);
    return ()=>dialog.removeEventListener('keydown',handle);
  });
  return <div ref={desk} tabIndex={-1} className="b1-desk" data-page={page}>
    <nav aria-label="冷库档案快捷页" className="b1-tabs">
      {TABS.map(([id,name])=><button key={id} data-archive-tab={id} aria-pressed={page===id}
        data-b1-back={id==='map'&&page!=='map'?true:undefined} onClick={()=>setPage(id)}>{name}</button>)}
    </nav>
    {page==='map'&&<>
      <header className="b1-mast"><h2><span>B1</span> 冷库总平面</h2><span>地下设施 / 07 区</span></header>
      <section className="b1-spread">
        <ColdStorageMap mode="interactive" selected={zone} onSelect={choose} sealed={!cleared} onLoad={setPlan}/>
        <nav className="b1-index" aria-label="按区号选择">
          {ZONE_IDS.map(id=><button key={id} data-zone={id} aria-pressed={zone===id} aria-label={zoneCode(id)+' '+ZONE_NAMES[id]} onClick={()=>choose(id)}>{id.slice(1,3)}</button>)}
        </nav>
        <article className="b1-card" data-zone={zone} aria-live="polite">
          <header><b>{zoneCode(zone)}</b><span>{card.status}</span></header>
          <h3>{ZONE_NAMES[zone]}</h3>
          <div className="b1-stat">{card.stat}</div>
          <p>{hint?'出库核验未通过。向冷风口打听退仓条款，留意终局前夜的湿泥，夺冠后核验真结局。':card.info}</p>
          <nav className="b1-passages" aria-label="相邻通道">
            <span>相邻通道</span>
            {plan?.rooms.find(r=>r.id===zone)?.neighbors.map(id=>
              <button key={id} data-zone={id} aria-label={'查看'+ZONE_NAMES[id]} onClick={()=>choose(id)}>{zoneCode(id)}</button>)}
          </nav>
          <button className="b1-action" onClick={open}>{card.button}<span aria-hidden="true">→</span></button>
        </article>
      </section>
      <div className="b1-guide"><span>方向键 / 1–7　选区</span><span>Enter / 空格　进入</span><span>Esc　返回</span></div>
      <ArchiveTabs onSelect={legacy}/>
    </>}
    {page==='stories'&&<ColdroomArchive season={props.season} secretContext={coldroomSecretContext(props.season)}
      qualityValue={getSeasonBackgroundPresentation(props.season)?.id} onReplay={node=>props.onPotatoReplay?.(node)}/>}
    {page==='stickers'&&<section className="b1-sheet">
      <h3>食材贴纸簿　{foods} / 17</h3>
      <p>每位同桌食材首次入场时留印。{cleared?'真结局印记 · 已盖印':'真结局印记 · 待核准'}</p>
      <div className="b1-seals">{INGREDIENTS.map(food=>{
        const record=library.roster[food.id],seen=!!record?.appearances;
        return <article key={food.id} data-ingredient={food.id} data-collected={seen}>
          <small>NO.{food.number}</small><PixelPortrait actorId={food.id}/>
          <b>{seen?food.name:'待收集'}</b><small>{seen?'出场 '+record.appearances+' · 淘汰 '+record.eliminations:'尚未同桌'}</small>
        </article>;
      })}</div>
      <button className="button" onClick={()=>legacy('stickers')}>手账贴纸簿</button>
    </section>}
    {page==='receipts'&&<section className="b1-sheet" data-b1-receipts>
      <h3>NO.09　筛选回执</h3>
      <p>历次淘汰 {eliminated} 次　·　{cleared?'真结局已盖印':'真结局待核准'}</p>
      <div className="b1-totals"><b>夺冠 {wins}</b><b>败局 {losses}</b><b>胜率 {rate}</b></div>
      <p>仅统计已归档的完整主线赛季。早期档案的入场记录不计入胜率。</p>
      {!!results.length&&<ol>{results.slice(-12).reverse().map((r,i)=><li key={r.run}>回执 {results.length-i}　·　第 {r.day} 天　·　{r.won?'夺冠':'淘汰'}</li>)}</ol>}
      <MysteryCollection nodes={library.nodes} onReplay={node=>props.onPotatoReplay?.(node)}/>
      <EndingCollection unlockedIds={library.unlockedEndingIds} onReplay={node=>props.onPotatoReplay?.(node)}/>
      <button className="button" onClick={()=>legacy('honors')}>荣誉徽章与纯玩战绩</button>
    </section>}
    {page==='legacy'&&<CaseArchive {...props} initialTab={section}/>}
  </div>;
}
