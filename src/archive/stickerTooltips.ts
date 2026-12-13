import {registerTooltipDefinitions} from '../data/tooltipExtensions';
import {STICKERS,STICKER_CATEGORIES,type StickerUnlock,type StickerId} from './stickerBook';
export const stickerDate=(date:number)=>new Date(date).toLocaleDateString('zh-CN',{year:'numeric',month:'2-digit',day:'2-digit'});
export function stickerTooltipKey(id:StickerId,unlock?:StickerUnlock){return `stickers.${id}.${unlock?`unlocked-${Math.floor(unlock.unlockedAt)}`:'locked'}`;}
export function registerStickerTooltips(unlocked:Partial<Record<StickerId,StickerUnlock>>={}) {
  const definitions=Object.fromEntries(STICKERS.map(sticker=>{const entry=unlocked[sticker.id],category=STICKER_CATEGORIES.find(c=>c.id===sticker.category)!;
    return [stickerTooltipKey(sticker.id,entry),{title:sticker.name,tag:`手账贴纸 / ${category.name}`,effect:sticker.hint,tip:entry?`已盖章 · ${stickerDate(entry.unlockedAt)}`:'尚未盖章 · 完成条件后自动留存。'}];}));
  registerTooltipDefinitions(definitions);
}
registerStickerTooltips();
