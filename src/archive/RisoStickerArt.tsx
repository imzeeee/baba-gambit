import {getSticker,type StickerId} from './stickerBook';
import PixelPortrait from '../coldroom/PixelPortrait';
import {STICKER_PIXEL_FOODS} from './pixelStickers';
if(typeof document!=='undefined')void import('../v48/art.css');

/** The old export remains compatible with toasts and saved achievement IDs. */
export default function RisoStickerArt({id,locked=false,size=108}:{id:StickerId;locked?:boolean;size?:number}) {
 const number=STICKER_PIXEL_FOODS[id],code=String(number).padStart(2,'0');
 return <span className="v48-pixel-sticker" role="img" aria-label={locked?'尚未盖章的食材剪影':`${getSticker(id)?.name} · NO.${code}像素贴纸`} data-sticker-art={id} data-sticker-frame="pixel" data-sticker-pixel-food={code} data-locked={locked} style={{width:size,height:size}}>
   <PixelPortrait foodNumber={number} stage={!locked&&id==='ending_solanine_stamp'?2:!locked&&id==='chef_overexposed'?1:0} mood="idle"/>
   {locked&&<span className="v48-pixel-sticker-question" aria-hidden="true">?</span>}
   <span className="v48-pixel-sticker-number" aria-hidden="true">NO.{code}</span>
 </span>;
}
