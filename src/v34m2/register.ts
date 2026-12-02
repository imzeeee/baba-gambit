import {enableV34M2ModifierSupport} from '../m6/modifiers';
import {enableM5Plugins} from '../m5/register';
import {gameRegistry,listMainPlugins} from '../minigames/registry';
import {uniqueMinimumPlugin} from '../minigames/uniqueMinimum/plugin';
import {lifetimeAuctionPlugin} from '../minigames/lifetimeAuction/plugin';
/** Only M2 is enabled: nine main matches, seven death matches. */
export function enableV34M2Plugins():void {
  enableM5Plugins();
  if(!listMainPlugins().some(p=>p.id==='uniqueMinimum'))gameRegistry.registerMain(uniqueMinimumPlugin);
  if(!listMainPlugins().some(p=>p.id==='lifetimeAuction'))gameRegistry.registerMain(lifetimeAuctionPlugin);
  enableV34M2ModifierSupport();
}
