import {placePixelNpcs,readPixelLocation} from './pixelRooms';
import type { RoomId } from '../m2/types';
import type { SeasonState } from '../types/season';
import { COLDROOM_MAP_REVISION, getColdroomRoom, isColdroomWalkable, type ColdroomRoomId } from './coldroomMap';
import { readExploreState } from './exploreState';
import { placeColdroomNpcs, type ColdroomNpcPlacement, type ColdroomPublicNpc } from './roomPlacement';

const FORMAL_ROOM: Readonly<Record<ColdroomRoomId, RoomId>> = {
  central_hall: 'hall', shelf_alcove: 'dining', waiting_room: 'infirmary',
  kitchen_door: 'smoking', potato_box: 'data_wall',
};
export const COLDROOM_FORMAL_DISTANCE = 110;

/** Project visible facts explicitly: no cognition, hidden contracts or tracked RNG enter placement. */
export function seasonColdroomPlacements(season: SeasonState, round = 0): ColdroomNpcPlacement[] {
  const living = season.players.filter(player => player.isAlive);
  // Posting a gift changes today's price immediately, not where the person
  // is standing during the conversation. Use the public opening roster.
  const opening = season.phase === 'PRE_MATCH_SOCIAL'
    ? season.judas?.ledger.find(page => page.day === season.day)?.standings : undefined;
  const knownDeathmatch = new Set([
    ...(season.eliminationPair ?? []), ...(season.lastDuelResult?.winnerIds ?? []),
    ...(season.lastDuelResult?.loserId ? [season.lastDuelResult.loserId] : []),
  ]);
  const players: ColdroomPublicNpc[] = living.filter(player => !player.isHuman).map(player => ({
    id: player.id, isAlive: player.isAlive,
    personality: { logic: player.personality.logic, risk: player.personality.risk,
      loyalty: player.personality.loyalty, vengeance: player.personality.vengeance },
    publicRank: opening?.find(row => row.id === player.id)?.rank
      ?? 1 + living.filter(other => other.pieces.length > player.pieces.length).length,
    pressure: player.emotion === 'tilt' || season.mainResult?.loserId === player.id ? 'high'
      : player.emotion === 'sweat' ? 'medium' : 'low',
    hasEnteredDeathmatch: knownDeathmatch.has(player.id),
  }));
  const exploration = season.exploration;
  const frozenSeen = exploration && (exploration.placementDay === undefined || exploration.placementDay === season.day)
    ? exploration.placementSeenIds : undefined;
  return placeColdroomNpcs({
    rngSeed: season.rngSeed ?? season.config?.rngSeed ?? 0, day: season.day, round,
    players, seenBanterIds: frozenSeen ?? season.ingredientBanter?.seenIds ?? [],
  });
}

export function seasonPixelPlacements(season:SeasonState,round=0){return placePixelNpcs(seasonColdroomPlacements(season,round),`${season.rngSeed??0}:${season.day}`,round);}

/** Free movement supplies room context; the existing action remains authoritative for every cost. */
export function withColdroomFormalContext(
  season: SeasonState, targetId: string, execute: (context: SeasonState) => SeasonState,
  extraTargetIds: readonly string[] = [],
): SeasonState {
  if (season.phase !== 'PRE_MATCH_SOCIAL') throw new Error('正式交涉只在赛前密谋期开放。');
  if (!season.players.some(player => player.isHuman && player.isAlive)) throw new Error('玩家已不在赛场，不能执行密谋行动。');
  if (!season.m2 || season.m2.version !== 1 || season.m2.day !== season.day) throw new Error('今日交涉记录尚未就绪。');
  const saved = season.exploration;
  if (!saved || saved.scope !== (season.runInstanceId ?? season.sessionId)
    || !saved.position || !Number.isFinite(saved.position.x) || !Number.isFinite(saved.position.y)
    || (saved.mapRevision !== undefined && (saved.mapRevision !== COLDROOM_MAP_REVISION || !isColdroomWalkable(saved.position)))) {
    throw new Error('请先回到冷库的可行走区域。');
  }
  // Old saves and the visible explorer must use the same migrated footpoint.
  const exploration = readExploreState(saved, saved.scope);
  const pixel=exploration.pixel?readPixelLocation(exploration):null;
  const room = pixel?{id:pixel.roomId}:getColdroomRoom(exploration.position);
  const location=pixel?.position??exploration.position;
  const placements = pixel?seasonPixelPlacements(season):seasonColdroomPlacements(season);
  for (const id of new Set([targetId, ...extraTargetIds])) {
    const target = season.players.find(player => player.id === id && player.isAlive && !player.isHuman);
    const placement = placements.find(entry => entry.id === id);
    if (!target || !placement || !room || placement.roomId !== room.id
      || Math.hypot(location.x - placement.position.x, location.y - placement.position.y) > COLDROOM_FORMAL_DISTANCE + 1e-7) {
      throw new Error('请靠近同一房间内的存活参赛者，再进行正式交涉。');
    }
  }
  const { currentRoomId, locations } = season.m2;
  const context: SeasonState = { ...season, exploration, m2: { ...season.m2, currentRoomId: FORMAL_ROOM[room!.id],
    locations: Object.fromEntries(placements.map(placement => [placement.id, FORMAL_ROOM[placement.roomId]])) } };
  const next = execute(context);
  // A rejected repeat needs no save or AP charge. Older slots still need
  // the migrated footpoint, even if the first interaction changed nothing.
  if (next === context && saved.mapRevision === COLDROOM_MAP_REVISION) return season;
  return next.m2 ? { ...next, m2: { ...next.m2, currentRoomId, locations } } : next;
}

/** An existing conversation can be answered from its card after walking away. */
export function withColdroomNegotiationResponse(season: SeasonState, execute: (context: SeasonState) => SeasonState): SeasonState {
  const record = season.m2?.negotiations.find(entry => entry.id === season.m2?.pendingNegotiationId && entry.state === 'pending');
  if (!record || !season.exploration || !season.m2) return execute(season);
  const placements = seasonColdroomPlacements(season), target = placements.find(placement => placement.id === record.targetId);
  if (!target) return execute(season);
  const room = FORMAL_ROOM[target.roomId], { currentRoomId, locations } = season.m2;
  const projected: Record<string, RoomId> = Object.fromEntries(placements.map(placement => [placement.id, FORMAL_ROOM[placement.roomId]]));
  // Original invitees stay in the conversation. A newly requested third member still
  // has their real projected location and must pass the existing engine validation.
  for (const id of record.proposal.targetIds) projected[id] = room;
  const next = execute({ ...season, m2: { ...season.m2, currentRoomId: room, locations: projected } });
  return next.m2 ? { ...next, m2: { ...next.m2, currentRoomId, locations } } : next;
}
