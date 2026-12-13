import type {TooltipDefinition} from './tooltipTypes';
import {TOOLTIP_GAMES_A,TOOLTIP_COVERAGE_A} from './tooltips/gamesA';
import {TOOLTIP_GAMES_B,TOOLTIP_COVERAGE_B} from './tooltips/gamesB';
import {TOOLTIP_GLOBAL,TOOLTIP_GLOBAL_COVERAGE as HUD_COVERAGE} from './tooltips/global';
import {TOOLTIP_SHARED,TOOLTIP_SHARED_COVERAGE} from './tooltips/shared';
import {getExtendedTooltip} from './tooltipExtensions';
import './featureTooltips';
export type {TooltipDefinition} from './tooltipTypes';
export function createTooltipCatalog(groups:ReadonlyArray<Record<string,TooltipDefinition>>):Readonly<Record<string,TooltipDefinition>>{
  const result:Record<string,TooltipDefinition>={};
  for(const group of groups)for(const[key,value]of Object.entries(group)){
    if(result[key])throw Error(`重复的悬浮说明编号：${key}`);
    if(!key||!value.title.trim()||!value.tag.trim()||!value.effect.trim())throw Error(`悬浮说明缺少必要文案：${key}`);
    result[key]=Object.freeze({...value});
  }
  return Object.freeze(result);
}
export const TOOLTIP_CATALOG=createTooltipCatalog([TOOLTIP_GAMES_A,TOOLTIP_GAMES_B,TOOLTIP_GLOBAL,TOOLTIP_SHARED]);
export const GAME_TOOLTIP_COVERAGE=[...TOOLTIP_COVERAGE_A,...TOOLTIP_COVERAGE_B];
export const TOOLTIP_GLOBAL_COVERAGE=[...HUD_COVERAGE,...TOOLTIP_SHARED_COVERAGE];
export const getGameTooltip=(key:string)=>Object.hasOwn(TOOLTIP_CATALOG,key)?TOOLTIP_CATALOG[key]:getExtendedTooltip(key);
