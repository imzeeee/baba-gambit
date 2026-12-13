import type { AllianceContract, Player } from '../types/game';
import type { RelationshipMatrix, SecretContract, SocialContext } from '../types/social';
import { clamp } from './utilityCore';
import {isSealedLifetimePact} from '../v34m2/publicPacts';
import {hasChefModifier} from '../season/chefModifiers';

export function createRelationshipMatrix(players: readonly Player[]): RelationshipMatrix {
  if (new Set(players.map((player) => player.id)).size !== players.length) throw new Error('参赛者代号不可重复。');
  return Object.fromEntries(players.map((from) => [from.id, Object.fromEntries(
    players.filter((to) => to.id !== from.id).map((to) => [to.id, { trust: 0, grudge: 0, contractIds: [],...(!from.isHuman&&from.chefModifiers?.length?{chefModifiers:[...from.chefModifiers]}:{}) }]),
  )]));
}

export function adjustRelationship(
  matrix: RelationshipMatrix,
  fromId: string,
  toId: string,
  delta: { trust?: number; grudge?: number },
): RelationshipMatrix {
  const edge = matrix[fromId]?.[toId];
  if (!edge || fromId === toId) throw new Error('关系对象无效。');
  if (![delta.trust ?? 0, delta.grudge ?? 0].every(Number.isFinite)) throw new Error('关系变化必须为有限数字。');
  return {
    ...matrix,
    [fromId]: {
      ...matrix[fromId],
      [toId]: {
        ...edge,
        trust: clamp(edge.trust + (delta.trust ?? 0)*(hasChefModifier(edge.chefModifiers,'double_grudge')&&(delta.trust??0)>0?.5:1), -100, 100),
        grudge: clamp(edge.grudge + (delta.grudge ?? 0)*(hasChefModifier(edge.chefModifiers,'double_grudge')&&(delta.grudge??0)>0?2:1), 0, 100),
        contractIds: [...edge.contractIds],
      },
    },
  };
}

/** Keep the P0 memory contract aligned with the authoritative directional matrix. */
export function syncPlayerMemories(players: readonly Player[], matrix: RelationshipMatrix): Player[] {
  const human = players.find((player) => player.isHuman);
  return players.map((player) => ({
    ...player,
    memory: {
      ...player.memory,
      trustTowardPlayer: human && human.id !== player.id ? matrix[player.id]?.[human.id]?.trust ?? 0 : 0,
      grudgeByTarget: Object.fromEntries(Object.entries(matrix[player.id] ?? {}).map(([targetId, edge]) => [targetId, edge.grudge])),
    },
  }));
}

/** A participant can read their own promises, never the other party's hidden intention. */
export function getVisibleContracts(contracts: readonly SecretContract[], viewerId = 'human'): AllianceContract[] {
  return contracts.filter((contract) => contract.members.includes(viewerId)).map<AllianceContract>((contract) => ({
    id: contract.id,
    members: [...contract.members],
    dayCreated: contract.dayCreated,
    scope: contract.scope,
    isBroken: isSealedLifetimePact(contract) ? false : contract.isBroken,
  }));
}

export function attachContract(matrix: RelationshipMatrix, contract: SecretContract): RelationshipMatrix {
  let next = matrix;
  for (const [fromId, toId] of [contract.members, [contract.members[1], contract.members[0]]]) {
    const edge = next[fromId!]?.[toId!];
    if (!edge) throw new Error('契约双方必须是已登记的参赛者。');
    next = {
      ...next,
      [fromId!]: {
        ...next[fromId!],
        [toId!]: { ...edge, contractIds: [...new Set([...edge.contractIds, contract.id])] },
      },
    };
  }
  return next;
}

/** A realized betrayal changes the victim's trust, grudge, memory and temporary emotion once. */
export function breakContract<T extends SocialContext>(context: T, contractId: string, betrayerId: string): T {
  const contract = context.contracts.find((entry) => entry.id === contractId);
  if (!contract || !contract.members.includes(betrayerId)) throw new Error('背叛者不属于该契约。');
  if (contract.isBroken) return context;
  if (contract.dayCreated !== context.day) throw new Error('过期契约不可记为当日违约。');
  const victimId = contract.members.find((id) => id !== betrayerId)!;
  const victim = context.players.find((player) => player.id === victimId);
  const betrayer = context.players.find((player) => player.id === betrayerId);
  if (!victim || !betrayer) throw new Error('契约参与者不存在。');
  const grudgeDelta = 20 + Math.round(victim.personality.vengeance * 25);
  const relationships = adjustRelationship(context.relationships, victimId, betrayerId, { trust: -45, grudge: grudgeDelta });
  const players = syncPlayerMemories(context.players, relationships).map((player) => player.id !== victimId ? player : ({
    ...player,
    emotion: 'tilt' as const,
    isTilted: true,
    memory: {
      ...player.memory,
      observedPlayerBetrayals: player.memory.observedPlayerBetrayals + Number(betrayer.isHuman),
    },
  }));
  return {
    ...context,
    players,
    relationships,
    contracts: context.contracts.map((entry) => entry.id === contractId ? { ...entry, isBroken: true, plannedBetrayerIds: [] } : entry),
  };
}
