import type {SeasonState} from '../types/season';

/** Stable across refresh and slot replay; a module-local sequence would reuse old event IDs. */
export function profileLedgerEventId(season:SeasonState):string {
  const totals=Object.entries(season.runProfile??{}).filter(([,value])=>typeof value==='number'&&value>0).sort(([a],[b])=>a.localeCompare(b));
  const canonical=JSON.stringify([season.day,season.phase,season.duelId,season.mainMatchId,season.finalStage,totals]);
  let hash=0xcbf29ce484222325n;
  for(const character of canonical)hash=BigInt.asUintN(64,(hash^BigInt(character.codePointAt(0)!))*0x100000001b3n);
  // Fits the existing permanent event-ID limit and never replaces old profile records.
  return `${season.runInstanceId??season.sessionId}-ledger-v2-${hash.toString(16)}`;
}
