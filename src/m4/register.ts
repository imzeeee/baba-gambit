import {gameRegistry,listMainPlugins,listDeathPlugins} from '../minigames/registry';
import {enableM3Plugins} from '../m3/register';
import {darkHorseRacePlugin} from '../minigames/darkHorseRace/plugin';
import {silentContactPlugin} from '../minigames/silentContact/plugin';
import {limitedRpsPlugin} from '../minigames/limitedRps/plugin';
import {liarsDicePlugin} from '../minigames/liarsDice/plugin';

/** Versioned activation preserves saved schedules and the original standalone engine contracts. */
export function enableM4Plugins():void {
  enableM3Plugins();
  if(!listMainPlugins().some(p=>p.id==='darkHorseRace'))gameRegistry.registerMain(darkHorseRacePlugin);
  if(!listMainPlugins().some(p=>p.id==='silentContact'))gameRegistry.registerMain(silentContactPlugin);
  if(!listDeathPlugins().some(p=>p.id==='limitedRps'))gameRegistry.registerDeath(limitedRpsPlugin);
  if(!listDeathPlugins().some(p=>p.id==='liarsDice'))gameRegistry.registerDeath(liarsDicePlugin);
}
