import {CHEF_MODIFIERS} from '../season/chefModifiers';
import {registerTooltipDefinitions} from './tooltipExtensions';
registerTooltipDefinitions(Object.fromEntries(CHEF_MODIFIERS.map(item=>[`chef.${item.id}`,{title:item.name,tag:'主厨特调',effect:item.description,tip:'本赛季生效；切换倍速不会改变效果。'}])));
