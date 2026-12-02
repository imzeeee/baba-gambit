import {enableV34M3Plugins} from '../v34m3/register';
import {enableV34M4ModifierSupport} from '../m6/modifiers';
import {gameRegistry,listDeathPlugins} from '../minigames/registry';
import {sniperPokerPlugin} from '../minigames/sniperPoker/plugin';
import {siegeBlockadePlugin} from '../minigames/siegeBlockade/plugin';
import {unknownLawPlugin} from '../minigames/unknownLaw/plugin';
export function enableV34M4Plugins():void {
 enableV34M3Plugins();
 if(!listDeathPlugins().some(p=>p.id===sniperPokerPlugin.id))gameRegistry.registerDeath(sniperPokerPlugin);
 if(!listDeathPlugins().some(p=>p.id===siegeBlockadePlugin.id))gameRegistry.registerDeath(siegeBlockadePlugin);
 if(!listDeathPlugins().some(p=>p.id===unknownLawPlugin.id))gameRegistry.registerDeath(unknownLawPlugin);
 enableV34M4ModifierSupport();
}
