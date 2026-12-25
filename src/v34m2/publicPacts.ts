import type {AllianceContract} from '../types/game';
import type {RelationshipMatrix,SecretContract} from '../types/social';

/** Whether a private all-pay receipt would reveal a sealed zero/positive bid. */
export function isSealedLifetimePact(contract: Pick<SecretContract,'tactical'>): boolean {
  return contract.tactical?.type==='time_yield'||contract.tactical?.type==='time_pressure';
}

export function publicPactStatus(contract:AllianceContract,source:readonly SecretContract[]):string {
  const original=source.find(pact=>pact.id===contract.id);
  return original&&isSealedLifetimePact(original)?'履约未核实':contract.isBroken?'已违约':'生效中';
}

/** Keep exact private relation deltas sealed even after this match/day ends. */
export function publicRelationshipReadout(relationships:RelationshipMatrix,contracts:readonly SecretContract[],actorId:string,viewerId='human'):{trust:number|string;grudge:number|string} {
  if(contracts.some(pact=>isSealedLifetimePact(pact)&&pact.members.includes(actorId)&&pact.members.includes(viewerId)))return {trust:'未核实',grudge:'未核实'};
  const edge=relationships[actorId]?.[viewerId];
  // Keep fractional trust on the ledger without displaying floating-point residue.
  return {trust:Math.round((edge?.trust??0)*10)/10,grudge:Math.round((edge?.grudge??0)*10)/10};
}

/** Private contract accounting must not make a known ally vanish from the public signal list. */
export function publiclyAvailablePact(contract:SecretContract):boolean {
  return isSealedLifetimePact(contract)||!contract.isBroken;
}
