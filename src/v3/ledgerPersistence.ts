import {listMainMetadata,listDeathMetadata} from '../minigames/catalog';
import type {Player} from '../types/game';
import type {PluginRuntimeSnapshot} from '../v2/pluginTypes';
import {buildRuntimeLedgerFrame} from './adapters';
import type {LedgerActor,LedgerEvent,LedgerFrame,LedgerKind} from './ledger';

const games=new Set(['blindAuction','minorityGame','commonsRaid','commonsPlunder','goldenMean','darkHorseRace','silentContact','formulaRush','blackAndWhite','indianPoker','dualCipher','limitedRps','liarsDice','twelveShogi','nineGridFlip']);
const kinds=new Set<LedgerKind>(['bid','bet','raise','fold','alone','plunder','cooperate','vote','pact_kept','pact_broken','chips','pieces','play','contact','capture','guess']);
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const text=(v:unknown,max=250):v is string=>typeof v==='string'&&v.length>0&&v.length<=max;
const round=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const number=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v);

/** Optional public telemetry is recovered independently of the authoritative mode save.
 * Rebuild every object field-by-field; never spread saved engine data into the ledger. */
export function restoreLedgerHistory(value:unknown,allowedMatchIds?:ReadonlySet<string>):LedgerFrame[]{
  if(!Array.isArray(value))return [];
  const frames=new Map<string,LedgerFrame>();
  for(const candidate of value){
    if(!object(candidate)||!text(candidate.gameId)||!(games.has(candidate.gameId)||[...listMainMetadata(),...listDeathMetadata()].some(g=>g.id===candidate.gameId))||!text(candidate.matchId)||allowedMatchIds&&!allowedMatchIds.has(candidate.matchId)||!round(candidate.round)||!Array.isArray(candidate.actors)||candidate.actors.length>8||!Array.isArray(candidate.events))continue;
    const actors:LedgerActor[]=candidate.actors.filter((a):a is Record<string,unknown>=>object(a)&&text(a.id)&&text(a.name)).map(a=>({id:a.id as string,name:a.name as string,...(text(a.codename)?{codename:a.codename}:{})}));
    if(!actors.length||new Set(actors.map(a=>a.id)).size!==actors.length)continue;
    const events:LedgerEvent[]=[],seen=new Set<string>();
    for(const e of candidate.events){
      if(!object(e)||!text(e.id,500)||seen.has(e.id)||!text(e.actorId)||!actors.some(a=>a.id===e.actorId)||!round(e.round)||e.round>candidate.round||!kinds.has(e.kind as LedgerKind)||e.value!==undefined&&!number(e.value)||e.max!==undefined&&!number(e.max)||e.label!==undefined&&!text(e.label,1000))continue;
      seen.add(e.id);events.push({id:e.id,actorId:e.actorId,round:e.round,kind:e.kind as LedgerKind,...(number(e.value)?{value:e.value}:{}),...(number(e.max)?{max:e.max}:{}),...(text(e.label,1000)?{label:e.label}:{})});
    }
    frames.set(candidate.matchId,{gameId:candidate.gameId,matchId:candidate.matchId,round:candidate.round,actors,events});
  }
  return [...frames.values()];
}

/** The only source for a newly archived round is the same fair-view projection used live. */
export function archiveRuntimeLedger(history:unknown,runtime:PluginRuntimeSnapshot|null,players:readonly Player[],humanId='human'):LedgerFrame[]{
  const previous=restoreLedgerHistory(history);
  if(!runtime)return previous;
  const [frame]=restoreLedgerHistory([buildRuntimeLedgerFrame(runtime,players,humanId)]);
  return frame?[...previous.filter(f=>f.matchId!==frame.matchId),frame]:previous;
}
