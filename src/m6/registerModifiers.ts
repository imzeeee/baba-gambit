import {listMainPlugins,listDeathPlugins} from '../minigames/registry';
import {mountMainModifier,mountDeathModifier} from './modifiers';
/** Mount after the production plugin catalogue, before any host creates a game. */
export function enableModifierHooks():void{
  for(const plugin of listMainPlugins())plugin.onModifierMount=(ctx,modifier)=>mountMainModifier(plugin.id,ctx,modifier);
  for(const plugin of listDeathPlugins())plugin.onModifierMount=(ctx,modifier)=>mountDeathModifier(plugin.id,ctx,modifier);
}
