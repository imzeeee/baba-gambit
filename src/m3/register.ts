import {gameRegistry,listMainPlugins,listDeathPlugins} from '../minigames/registry';
import {commonsPlunderPlugin} from '../minigames/commonsPlunder/plugin';
import {goldenMeanPlugin} from '../minigames/goldenMean/plugin';
import {indianPokerPlugin} from '../minigames/indianPoker/plugin';
import {dualCipherPlugin} from '../minigames/dualCipher/plugin';
/** Explicit expansion keeps versioned rule consumers stable; the application activates M3 once. */
export function enableM3Plugins():void {
  if(!listMainPlugins().some(p=>p.id==='commonsPlunder'))gameRegistry.registerMain(commonsPlunderPlugin);
  if(!listMainPlugins().some(p=>p.id==='goldenMean'))gameRegistry.registerMain(goldenMeanPlugin);
  if(!listDeathPlugins().some(p=>p.id==='indianPoker'))gameRegistry.registerDeath(indianPokerPlugin);
  if(!listDeathPlugins().some(p=>p.id==='dualCipher'))gameRegistry.registerDeath(dualCipherPlugin);
}
