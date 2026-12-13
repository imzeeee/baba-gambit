import type {RoundRecap} from '../v341/recapTypes';
/** Only the shared, already public settlement receipt enters this comparison. */
export function publicDeficit(recap:RoundRecap|null|undefined,humanId='human'):boolean {
 const human=recap?.highlights.find(row=>row.actorId===humanId);if(!human)return false;
 const before=human.total-human.delta;
 return Number.isFinite(before)&&recap!.highlights.some(row=>row.actorId!==humanId&&row.unit===human.unit&&Number.isFinite(row.total-row.delta)&&row.total-row.delta>before);
}
export function publicResult(value:unknown,actorIds:readonly string[],humanId='human'):'win'|'loss'|'draw'|null {
 if(!value||typeof value!=='object')return null;const v=value as {winnerIds?:unknown;loserId?:unknown};
 if(!Array.isArray(v.winnerIds)||!v.winnerIds.length||v.winnerIds.some(id=>typeof id!=='string'||!actorIds.includes(id))||typeof v.loserId!=='string'||!actorIds.includes(v.loserId))return null;
 return v.winnerIds.includes(humanId)?'win':v.loserId===humanId?'loss':'draw';
}
