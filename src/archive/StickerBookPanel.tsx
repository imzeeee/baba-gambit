import {useEffect,useState} from 'react';
import GameTooltip from '../components/GameTooltip';
import {STICKERS,STICKER_CATEGORIES,emptyStickerBook,type StickerCategory,type StickerBookState,type StickerId} from './stickerBook';
import {useStickerStore} from './useStickerStore';
import {registerStickerTooltips,stickerTooltipKey,stickerDate} from './stickerTooltips';
import RisoStickerArt from './RisoStickerArt';
if(typeof document!=='undefined')void import('./stickers.css');

/** A supplied preview is a local value; this component never grants achievements. */
export default function StickerBook({preview=false,data:provided}:{preview?:boolean;data?:StickerBookState}) {
  return provided||preview?<StickerBookView data={provided??emptyStickerBook()} preview={preview}/>:<LiveStickerBook/>;
}
function LiveStickerBook(){const data=useStickerStore(s=>s.data);return <StickerBookView data={data}/>;}
function StickerBookView({preview=false,data}:{preview?:boolean;data:StickerBookState}) {
  const [category,setCategory]=useState<StickerCategory|'all'>('all'),[selected,setSelected]=useState<StickerId|null>(null);
  const total=STICKERS.filter(s=>data.unlocked[s.id]).length,detail=STICKERS.find(s=>s.id===selected),entry=selected?data.unlocked[selected]:undefined;
  useEffect(()=>registerStickerTooltips(data.unlocked),[data.unlocked]);
  return <section className="sticker-book" data-sticker-book data-sticker-preview={preview||undefined} aria-label="冷库手账贴纸簿">
    <header className="sticker-book-heading"><div><span className="section-label">NO.09 / FIELD NOTES</span><h2>手账贴纸簿</h2><p>走过的牌桌，留一点纸上的证据。</p></div><div className="sticker-book-progress"><b>已收集 {total} / 24</b><progress value={total} max={24} aria-label="手账贴纸收集进度"/></div></header>
    <nav className="sticker-filters" aria-label="贴纸分类"><button type="button" className={category==='all'?'is-selected':''} aria-pressed={category==='all'} onClick={()=>setCategory('all')}>全部 <small>24</small></button>{STICKER_CATEGORIES.map(c=><button type="button" key={c.id} className={category===c.id?'is-selected':''} aria-pressed={category===c.id} onClick={()=>setCategory(c.id)}>{c.name}<small>{STICKERS.filter(s=>s.category===c.id&&data.unlocked[s.id]).length} / 6</small></button>)}</nav>
    <div className="sticker-book-scroll"><div className="sticker-grid">{STICKERS.filter(s=>category==='all'||s.category===category).map(sticker=>{const unlock=data.unlocked[sticker.id],index=STICKERS.indexOf(sticker);return <GameTooltip key={sticker.id} tooltip={stickerTooltipKey(sticker.id,unlock)}><button type="button" className={`sticker-card${unlock?' is-unlocked':''}`} data-sticker-id={sticker.id} data-unlocked={Boolean(unlock)} style={{'--sticker-tilt':`${(index%5)-2}deg`} as React.CSSProperties} aria-pressed={selected===sticker.id} onClick={()=>setSelected(sticker.id)}><RisoStickerArt id={sticker.id} locked={!unlock}/><b>{sticker.name}</b><small>{unlock?`盖章于 ${stickerDate(unlock.unlockedAt)}`:sticker.hint}</small></button></GameTooltip>;})}</div>
    {detail&&<div className="sticker-detail" data-sticker-detail={detail.id} role="status" aria-live="polite"><RisoStickerArt id={detail.id} locked={!entry} size={78}/><div><span className="section-label">{entry?'已盖章':'尚未盖章'}</span><h3>{detail.name}</h3><p>{detail.hint}</p><small>{entry?`解锁日期：${stickerDate(entry.unlockedAt)}`:'完成这项记录后，贴纸会自动留在手账中。'}</small></div></div>}
    </div>
  </section>;
}
