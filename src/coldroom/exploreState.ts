import { COLDROOM_MAP_REVISION, COLDROOM_ROOMS, COLDROOM_SPAWN, getColdroomRoom, isColdroomSegmentWalkable, isColdroomWalkable, migrateLegacyColdroomPoint, moveColdroomWithCollision, type ColdroomRoomId, type Point } from './coldroomMap';

/** Presentation-only state. No action points, AI state or tracked RNG can enter this shape. */
export interface ColdroomExploreState {
  version: 1;
  pixel?: {roomId:ColdroomRoomId;position:Point};
  /** Missing only in saves from the original 1200×760 map. Normalization writes 2. */
  mapRevision?: typeof COLDROOM_MAP_REVISION;
  scope: string;
  position: Point;
  revealedRooms: ColdroomRoomId[];
  /** Freeze the eligible banter pool while the player explores a day's layout. */
  placementSeenIds?: string[];
  placementDay?: number;
}
export interface ExploreScopeContext { rngSeed: number | string; day: number; round?: number; matchId?: number | string }
const DEFAULT_SCOPE = 'coldroom:legacy';
const roomIds = new Set<string>(COLDROOM_ROOMS.map(room => room.id));
export function createExploreScope(context: ExploreScopeContext): string {
  return JSON.stringify(['coldroom:v1', context.rngSeed, context.day, context.round ?? context.day, context.matchId ?? '']);
}
function initial(scope: string): ColdroomExploreState {
  return { version: 1, mapRevision: COLDROOM_MAP_REVISION, scope, position: { ...COLDROOM_SPAWN }, revealedRooms: ['potato_box'] };
}
function validScope(value: unknown): value is string { return typeof value === 'string' && value.length > 0 && value.length < 1024; }

/** Old, malformed and out-of-scope saves always have a safe, independently allocated default. */
export function readExploreState(value: unknown, scope?: string): ColdroomExploreState {
  const raw = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const expectedScope = validScope(scope) ? scope : validScope(raw.scope) ? raw.scope : DEFAULT_SCOPE;
  if (validScope(scope) && raw.scope !== scope) return initial(expectedScope);
  const candidate = raw.position && typeof raw.position === 'object' ? raw.position as Point : undefined;
  const position = raw.mapRevision === undefined && candidate
    ? migrateLegacyColdroomPoint(candidate)
    : raw.mapRevision === COLDROOM_MAP_REVISION && candidate && isColdroomWalkable(candidate)
      ? { x: candidate.x, y: candidate.y } : { ...COLDROOM_SPAWN };
  const revealed = new Set<ColdroomRoomId>(['potato_box']);
  if (Array.isArray(raw.revealedRooms)) for (const id of raw.revealedRooms) if (typeof id === 'string' && roomIds.has(id)) revealed.add(id as ColdroomRoomId);
  const room = getColdroomRoom(position);
  if (room) revealed.add(room.id);
  const px=raw.pixel&&typeof raw.pixel==='object'?raw.pixel as {roomId?:unknown;position?:Point}:undefined;
  const pixel=px&&typeof px.roomId==='string'&&roomIds.has(px.roomId)&&px.position&&Number.isFinite(px.position.x)&&Number.isFinite(px.position.y)&&px.position.x>=0&&px.position.x<=960&&px.position.y>=0&&px.position.y<=540?{roomId:px.roomId as ColdroomRoomId,position:{x:px.position.x,y:px.position.y}}:undefined;
  const placementSeenIds = Array.isArray(raw.placementSeenIds)
    ? [...new Set(raw.placementSeenIds.filter((id): id is string => typeof id === 'string' && id.length > 0 && id.length <= 120))].slice(0, 256) : undefined;
  const placementDay = typeof raw.placementDay === 'number' && Number.isSafeInteger(raw.placementDay) && raw.placementDay >= 1 ? raw.placementDay : undefined;
  return { version: 1, mapRevision: COLDROOM_MAP_REVISION, scope: expectedScope, position, revealedRooms: COLDROOM_ROOMS.filter(entry => revealed.has(entry.id)).map(entry => entry.id),
    ...(pixel?{pixel}:{}), ...(placementSeenIds ? { placementSeenIds } : {}), ...(placementDay !== undefined ? { placementDay } : {}) };
}

export function revealExploreRoom(value: unknown, roomId: ColdroomRoomId): ColdroomExploreState {
  const state = readExploreState(value);
  if (roomIds.has(roomId) && !state.revealedRooms.includes(roomId)) state.revealedRooms = COLDROOM_ROOMS.filter(room => room.id === roomId || state.revealedRooms.includes(room.id)).map(room => room.id);
  return state;
}

/** A checkpoint may advance along a clear path, but may never teleport through a partition. */
export function updateExplorePosition(value: unknown, position: Point): ColdroomExploreState {
  const state = readExploreState(value);
  if (!isColdroomSegmentWalkable(state.position, position)) return state;
  state.position = { x: position.x, y: position.y };
  const room = getColdroomRoom(position);
  return room ? revealExploreRoom(state, room.id) : state;
}

export function moveExploreState(value: unknown, dx: number, dy: number): ColdroomExploreState {
  const state = readExploreState(value), position = moveColdroomWithCollision(state.position, dx, dy);
  // A long collision move can legitimately slide around a corner; validate each step in the engine.
  state.position = position;
  const room = getColdroomRoom(position);
  return room ? revealExploreRoom(state, room.id) : state;
}
