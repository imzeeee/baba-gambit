import type { Player } from '../types/game';
import type { SeasonState } from '../types/season';
import type { M2State, RoomAnomaly, RoomId, TemporarySquad } from './types';

export const ROOMS: readonly {id: RoomId; name: string; description: string}[] = [
  {id: 'hall', name: '规则大厅', description: '规则告示旁，脚步声被监控完整收录。'},
  {id: 'dining', name: '餐厅长桌', description: '冷掉的餐盘之间，欠债的人低声交换条件。'},
  {id: 'smoking', name: '吸烟暗角', description: '通风口的噪声恰好盖过一段密谈。'},
  {id: 'infirmary', name: '医疗室', description: '药柜后的阴影暂时避开了大厅摄像头。'},
  {id: 'data_wall', name: '数据墙', description: '不断刷新的公开账本映出每个人的余额。'},
];
export const ROOM_IDS = ROOMS.map((room) => room.id);
export function isRoomId(value: unknown): value is RoomId { return ROOM_IDS.includes(value as RoomId); }
export function getBaseRoom(playerOrId: Player | string): RoomId {
  const id = typeof playerOrId === 'string' ? playerOrId : playerOrId.id;
  const preferences: Record<string, RoomId> = {human: 'infirmary', 'lin-mo': 'data_wall', 'lu-xiao': 'smoking',
    'su-wan': 'dining', 'chen-yu': 'smoking', 'xia-zhi': 'hall', 'zhou-mingyuan': 'dining', 'gu-an': 'data_wall',
    'frost-saury':'data_wall','red-lobster':'smoking','bitter-melon':'hall','solo-garlic':'infirmary','golden-durian':'dining','soft-tofu':'infirmary','blue-cheese':'smoking','nine-lotus':'data_wall','fresh-lemon':'hall'};
  return preferences[id] ?? 'hall';
}
export function getRoomName(roomId: RoomId): string { return ROOMS.find((room) => room.id === roomId)!.name; }
export function getRoomOccupants(state: SeasonState, roomId: RoomId): Player[] {
  return state.players.filter((player) => player.isAlive && !player.isHuman && state.m2?.locations[player.id] === roomId);
}

/** Prefer one of the two secluded rooms and move at least the initiator from their routine. */
export function secludedRoom(actorId: string): RoomId { return getBaseRoom(actorId) === 'smoking' ? 'infirmary' : 'smoking'; }

export function buildRoomLayout(state: SeasonState, squads: TemporarySquad[], incomeSeenById: M2State['incomeSeenById']): Pick<M2State, 'locations' | 'anomalies'> {
  const npcs = state.players.filter((player) => player.isAlive && !player.isHuman);
  const locations: Record<string, RoomId> = Object.fromEntries(npcs.map((player) => [player.id, getBaseRoom(player)]));
  const anomalies: Record<string, RoomAnomaly> = {};
  for (const actor of npcs) {
    const grudgeTarget = state.players.filter((target) => target.isAlive && target.id !== actor.id)
      .sort((a, b) => (state.relationships[actor.id]?.[b.id]?.grudge ?? 0) - (state.relationships[actor.id]?.[a.id]?.grudge ?? 0))[0];
    if (grudgeTarget && (state.relationships[actor.id]?.[grudgeTarget.id]?.grudge ?? 0) >= 70) {
      const room = secludedRoom(actor.id);
      locations[actor.id] = room;
      if (!grudgeTarget.isHuman) locations[grudgeTarget.id] = room;
      anomalies[actor.id] = {kind: 'GRUDGE', targetId: grudgeTarget.id};
    } else if (actor.pieces.length === 0 && (state.day >= 2 || incomeSeenById[actor.id])) {
      const lender = npcs.filter((target) => target.id !== actor.id).sort((a, b) => b.pieces.length - a.pieces.length
        || (state.relationships[actor.id]?.[b.id]?.trust ?? 0) - (state.relationships[actor.id]?.[a.id]?.trust ?? 0))[0];
      if (lender) {
        const room = secludedRoom(actor.id);
        locations[actor.id] = room; locations[lender.id] = room;
        anomalies[actor.id] = {kind: 'ZERO_PIECES', targetId: lender.id};
      }
    }
  }
  // Squads must remain co-located: one member's later borrowing cannot split a rendezvous.
  for (const squad of squads) for (const id of squad.members) {
    if (!npcs.some((player) => player.id === id)) continue;
    locations[id] = squad.roomId;
    if (!anomalies[id] || anomalies[id]?.kind === 'ALLIANCE') anomalies[id] = {kind: 'ALLIANCE', targetId: squad.members.find((member) => member !== id)};
  }
  // Resolve intersecting meetings as connected groups so a later relocation never splits a contact.
  const parents = Object.fromEntries(npcs.map((player) => [player.id, player.id]));
  const find = (id: string): string => parents[id] === id ? id : find(parents[id]!);
  const join = (a: string, b: string) => {if (parents[a] && parents[b]) parents[find(b)] = find(a);};
  for (const squad of squads) for (const id of squad.members.slice(1)) join(squad.members[0]!, id);
  for (const [id, anomaly] of Object.entries(anomalies)) if (anomaly.targetId) join(id, anomaly.targetId);
  const components = new Map<string, string[]>();
  for (const player of npcs) components.set(find(player.id), [...(components.get(find(player.id)) ?? []), player.id]);
  for (const members of components.values()) {
    const hostile = members.find((id) => anomalies[id]?.kind === 'GRUDGE');
    const meeting = squads.find((squad) => squad.members.some((id) => members.includes(id)));
    const initiator = hostile ?? members.find((id) => anomalies[id]);
    if (!initiator && !meeting) continue;
    const room = hostile ? secludedRoom(hostile) : meeting?.roomId ?? secludedRoom(initiator!);
    for (const id of members) locations[id] = room;
  }
  return {locations, anomalies};
}
