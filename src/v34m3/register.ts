import {enableV34M2Plugins} from '../v34m2/register';
import {enableV34M3ModifierSupport} from '../m6/modifiers';
import {gameRegistry,listMainPlugins} from '../minigames/registry';
import {auditLedgerPlugin} from '../minigames/auditLedger/plugin';
import {smugglingPlugin} from '../minigames/smuggling/plugin';
/** M3 adds two playable main matches; the three M4 death games remain absent. */
export function enableV34M3Plugins():void {
  enableV34M2Plugins();
  if(!listMainPlugins().some(p=>p.id==='auditLedger'))gameRegistry.registerMain(auditLedgerPlugin);
  if(!listMainPlugins().some(p=>p.id==='smuggling'))gameRegistry.registerMain(smugglingPlugin);
  enableV34M3ModifierSupport();
}
