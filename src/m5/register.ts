import {gameRegistry,listMainPlugins,listDeathPlugins} from '../minigames/registry';
import {enableM4Plugins} from '../m4/register';
import {formulaRushPlugin} from '../minigames/formulaRush/plugin';
import {twelveShogiPlugin} from '../minigames/twelveShogi/plugin';
import {nineGridFlipPlugin} from '../minigames/nineGridFlip/plugin';

export function enableM5Plugins():void {
  enableM4Plugins();
  if(!listMainPlugins().some(p=>p.id==='formulaRush'))gameRegistry.registerMain(formulaRushPlugin);
  if(!listDeathPlugins().some(p=>p.id==='twelveShogi'))gameRegistry.registerDeath(twelveShogiPlugin);
  if(!listDeathPlugins().some(p=>p.id==='nineGridFlip'))gameRegistry.registerDeath(nineGridFlipPlugin);
}
