import type { PersonalityVector } from '../types/game';
import { INGREDIENT_BANTER, type IngredientBanterId } from '../story/ingredientBanter';
import { createSeededRng, shuffle } from '../utils/rng';
import { COLDROOM_ROOMS, COLDROOM_SPAWN, getColdroomRoom, isColdroomWalkable, type ColdroomRoomId, type Point } from './coldroomMap';

/** Deliberately excludes cognition, panic numbers, hands, plans and game state. */
export interface ColdroomPublicNpc {
  id: string;
  personality: Readonly<PersonalityVector>;
  isAlive: boolean;
  publicRank?: number;
  pressure?: 'low' | 'medium' | 'high';
  hasEnteredDeathmatch?: boolean;
}
export interface ColdroomPlacementContext {
  rngSeed: number | string;
  day?: number;
  round: number;
  matchId?: number | string;
  players: readonly ColdroomPublicNpc[];
  seenBanterIds?: readonly string[];
}
export interface ColdroomNpcPlacement { id: string; roomId: ColdroomRoomId; position: Point; banterId?: IngredientBanterId }
export const COLDROOM_NPC_SPACING = 58;
const ROOM_LIMITS: Readonly<Partial<Record<ColdroomRoomId, number>>> = {
  central_hall: 6, shelf_alcove: 5, kitchen_door: 5,
};

function squared(a: Point, b: Point): number { return (a.x - b.x) ** 2 + (a.y - b.y) ** 2; }
function safeNumber(value: number | undefined, fallback = 0): number { return typeof value === 'number' && Number.isFinite(value) ? value : fallback; }
function salt(context: ColdroomPlacementContext, suffix: string): string {
  return JSON.stringify(['coldroom-placement:v1', context.rngSeed, context.day ?? context.round, context.round, context.matchId ?? '', suffix]);
}
function availableSlots(roomId: ColdroomRoomId): Point[] {
  const room = COLDROOM_ROOMS.find(entry => entry.id === roomId)!;
  const slots: Point[] = [];
  // 72-unit footpoint rows share the 24-unit navigation lattice and leave room
  // for the larger paper sprites without turning their bodies into obstacles.
  for (let y = room.bounds.y + 72; y < room.bounds.y + room.bounds.height - 36; y += 72) for (let x = room.bounds.x + 72; x < room.bounds.x + room.bounds.width - 36; x += 72) {
    const position = { x, y };
    if (isColdroomWalkable(position) && squared(position, COLDROOM_SPAWN) >= COLDROOM_NPC_SPACING ** 2) slots.push(position);
  }
  return slots;
}
const slotCache = new Map<ColdroomRoomId, Point[]>();
function slotsFor(room: ColdroomRoomId): Point[] {
  if (!slotCache.has(room)) slotCache.set(room, availableSlots(room));
  return slotCache.get(room)!;
}

/** Each call owns its derived RNG. Neither order of input nor unrelated private fields affect it. */
export function placeColdroomNpcs(context: ColdroomPlacementContext): ColdroomNpcPlacement[] {
  const seen = new Set(context.seenBanterIds ?? []), unique = new Map<string, ColdroomPublicNpc>();
  for (const player of context.players) if (player.id && player.id !== 'human' && player.isAlive && !unique.has(player.id)) unique.set(player.id, player);
  const players = [...unique.values()].sort((a, b) => a.id.localeCompare(b.id)), alive = new Set(players.map(player => player.id));
  const eligible = INGREDIENT_BANTER.filter(entry => !seen.has(entry.id) && entry.participants.every(id => alive.has(id)));
  const pair = eligible.length ? eligible[Math.floor(createSeededRng(salt(context, 'banter'))() * eligible.length)] : undefined;
  const placements: ColdroomNpcPlacement[] = [];
  let waitingLimit = 2;
  const clear = (point: Point) => placements.every(other => squared(point, other.position) >= COLDROOM_NPC_SPACING ** 2);
  const assign = (id: string, preferences: readonly ColdroomRoomId[], banterId?: IngredientBanterId) => {
    for (const roomId of preferences) {
      const limit = roomId === 'waiting_room' ? waitingLimit : ROOM_LIMITS[roomId] ?? Infinity;
      if (placements.filter(other => other.roomId === roomId).length >= limit) continue;
      const position = shuffle(slotsFor(roomId), createSeededRng(salt(context, `slot:${id}:${roomId}`))).find(clear);
      if (position) { placements.push({ id, roomId, position: { ...position }, ...(banterId ? { banterId } : {}) }); return; }
    }
  };
  if (pair) {
    // Reserve a genuinely adjacent pair before allocating any other seats.
    const candidates = shuffle(slotsFor('shelf_alcove'), createSeededRng(salt(context, 'pair-position')));
    let pairSlots: [Point, Point] | undefined;
    for (const first of candidates) {
      const second = candidates.find(point => squared(first, point) >= COLDROOM_NPC_SPACING ** 2 && squared(first, point) <= 82 ** 2);
      if (second) { pairSlots = [first, second]; break; }
    }
    if (pairSlots) pair.participants.forEach((id, index) => placements.push({ id, roomId: 'shelf_alcove', position: { ...pairSlots![index] }, banterId: pair.id }));
  }
  const publicRanks = players.map(player => safeNumber(player.publicRank)).filter(rank => rank > 0);
  // A tied opening leaderboard has no last place. Unknown ranks are not evidence
  // that the one known rank is losing, either.
  const lastRank = publicRanks.length && Math.max(...publicRanks) > Math.min(...publicRanks) ? Math.max(...publicRanks) : undefined;
  const publicPressure = (player: ColdroomPublicNpc): number => Number(player.pressure === 'high')
    + Number(player.hasEnteredDeathmatch === true) + Number(lastRank !== undefined && player.publicRank === lastRank);
  const unpaired = players.filter(player => !placements.some(other => other.id === player.id));
  const pressured = unpaired.filter(player => publicPressure(player) > 0).length;
  // Keep the main table inhabited even when public danger sends others to the
  // waiting room. A sparse final roster uses whatever non-banter NPCs remain.
  const hallCount = Math.min(unpaired.length, players.length >= 7 && pressured < 3 ? 3 : 2);
  waitingLimit = Math.min(Math.max(0, unpaired.length - hallCount), 2 + Math.min(2, Math.floor(pressured / 3)));
  const hall = shuffle(unpaired, createSeededRng(salt(context, 'hall-reservation')))
    .sort((a, b) => publicPressure(a) - publicPressure(b) || Number(a.pressure === 'medium') - Number(b.pressure === 'medium'))
    .slice(0, hallCount);
  for (const player of hall) assign(player.id, ['central_hall']);
  const remaining = unpaired.filter(player => !hall.some(other => other.id === player.id))
    .sort((a, b) => publicPressure(b) - publicPressure(a));
  if (players.length >= 7 && waitingLimit > 0 && remaining.length) {
    // A full roster keeps one visible waiting-room presence. Public danger has
    // priority; otherwise a separate seeded draw chooses the ordinary visitor.
    const waiting = shuffle(remaining, createSeededRng(salt(context, 'waiting-reservation')))
      .sort((a, b) => publicPressure(b) - publicPressure(a) || Number(b.pressure === 'medium') - Number(a.pressure === 'medium'))[0];
    assign(waiting.id, ['waiting_room']);
  }
  for (const player of remaining) {
    if (placements.some(other => other.id === player.id)) continue;
    const rng = createSeededRng(salt(context, `room:${player.id}`));
    const pressure = publicPressure(player) > 0;
    const personality = player.personality;
    const weighted: ColdroomRoomId[] = ['central_hall', 'central_hall', 'shelf_alcove', 'kitchen_door'];
    if (safeNumber(personality?.loyalty, .5) >= .6) weighted.push('shelf_alcove', 'shelf_alcove');
    if (safeNumber(personality?.risk, .5) >= .7) weighted.push('central_hall');
    if (safeNumber(personality?.logic, .5) >= .85) weighted.push('kitchen_door');
    if (player.pressure === 'medium') weighted.push('waiting_room', 'waiting_room');
    const preferred = pressure ? 'waiting_room' : weighted[Math.floor(rng() * weighted.length)];
    const fallback = shuffle<ColdroomRoomId>(['central_hall', 'shelf_alcove', 'waiting_room', 'kitchen_door'], rng);
    assign(player.id, [preferred, ...fallback]);
  }
  return placements.sort((a, b) => a.id.localeCompare(b.id));
}

/** Read-only public convenience; useful for proximity labels without exposing player objects. */
export function coldroomPlacementRoom(placement: ColdroomNpcPlacement): ColdroomRoomId | undefined {
  return getColdroomRoom(placement.position)?.id;
}
