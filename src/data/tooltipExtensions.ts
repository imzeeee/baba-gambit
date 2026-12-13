import type {TooltipDefinition} from './tooltipTypes';
const definitions=new Map<string,Readonly<TooltipDefinition>>();
const allowed=/^(?:stickers|chef|seed)\.[a-z0-9_.-]{1,180}$/;
/** Lazy feature metadata stays separate from the frozen 471-entry historical catalog. */
export function registerTooltipDefinitions(group:Readonly<Record<string,TooltipDefinition>>):number {
  let added=0;
  for(const [key,value] of Object.entries(group)){
    if(!allowed.test(key)||!value||typeof value.title!=='string'||typeof value.tag!=='string'||typeof value.effect!=='string'||!value.title.trim()||!value.tag.trim()||!value.effect.trim()||[value.title,value.tag,value.effect,value.tip??''].some(text=>typeof text!=='string'||text.length>1600))continue;
    if(!definitions.has(key)&&definitions.size>=512)definitions.delete(definitions.keys().next().value!);
    definitions.set(key,Object.freeze({title:value.title,tag:value.tag,effect:value.effect,...(value.tip?{tip:value.tip}:{})}));added++;
  }
  return added;
}
export const getExtendedTooltip=(key:string):Readonly<TooltipDefinition>|undefined=>definitions.get(key);
