/** A small, world-coordinate map shared by drawing, collision and pathfinding. */
export interface Point { x: number; y: number }
export interface ColdroomBounds extends Point { width: number; height: number }
export type ColdroomRoomId = 'central_hall' | 'shelf_alcove' | 'waiting_room' | 'kitchen_door' | 'potato_box';
export interface ColdroomRoom { readonly id: ColdroomRoomId; readonly name: string; readonly bounds: ColdroomBounds; readonly center: Point }
export interface ColdroomObstacle { readonly id: string; readonly kind: 'wall' | 'furniture'; readonly roomId?: ColdroomRoomId; readonly bounds: ColdroomBounds }
export interface ColdroomDoorway { readonly id: string; readonly rooms: readonly [ColdroomRoomId, ColdroomRoomId]; readonly bounds: ColdroomBounds; readonly center: Point }
export interface ColdroomCamera extends ColdroomBounds {}

export const COLDROOM_MAP_REVISION = 2;
export const COLDROOM_WIDTH = 1680;
export const COLDROOM_HEIGHT = 1120;
export const COLDROOM_PLAYER_RADIUS = 18;
/** Art tiles are 48 units; the finer navigation lattice keeps door approaches comfortable. */
export const COLDROOM_GRID_SIZE = 48;
export const COLDROOM_NAV_GRID_SIZE = 24;
export const COLDROOM_FLOOR: Readonly<ColdroomBounds> = { x: 48, y: 48, width: 1584, height: 1024 };
export const COLDROOM_SPAWN: Readonly<Point> = { x: 288, y: 864 };

export const COLDROOM_ROOMS: readonly ColdroomRoom[] = [
  { id: 'central_hall', name: '中央筛选大厅', bounds: { x: 528, y: 48, width: 624, height: 1024 }, center: { x: 840, y: 560 } },
  { id: 'shelf_alcove', name: '货架暗角 / 茶水间', bounds: { x: 48, y: 48, width: 480, height: 480 }, center: { x: 288, y: 288 } },
  { id: 'waiting_room', name: '死斗候场小黑屋', bounds: { x: 1152, y: 48, width: 480, height: 480 }, center: { x: 1392, y: 288 } },
  { id: 'kitchen_door', name: '后厨磨砂玻璃门', bounds: { x: 1152, y: 528, width: 480, height: 544 }, center: { x: 1392, y: 800 } },
  { id: 'potato_box', name: 'NO.09 的储物纸箱', bounds: { x: 48, y: 528, width: 480, height: 544 }, center: { x: 288, y: 800 } },
];

/** Door rectangles cover the deliberately omitted sections of the partition walls. */
export const COLDROOM_DOORWAYS: readonly ColdroomDoorway[] = [
  { id: 'hall_shelf', rooms: ['central_hall', 'shelf_alcove'], bounds: { x: 456, y: 336, width: 144, height: 144 }, center: { x: 528, y: 408 } },
  { id: 'hall_waiting', rooms: ['central_hall', 'waiting_room'], bounds: { x: 1080, y: 336, width: 144, height: 144 }, center: { x: 1152, y: 408 } },
  { id: 'hall_kitchen', rooms: ['central_hall', 'kitchen_door'], bounds: { x: 1080, y: 768, width: 144, height: 144 }, center: { x: 1152, y: 840 } },
  { id: 'hall_box', rooms: ['central_hall', 'potato_box'], bounds: { x: 456, y: 768, width: 144, height: 144 }, center: { x: 528, y: 840 } },
];

/** SVG furniture must use these same footprints; decorative shadows are non-solid. */
export const COLDROOM_OBSTACLES: readonly ColdroomObstacle[] = [
  { id: 'west_upper', kind: 'wall', bounds: { x: 520, y: 48, width: 16, height: 288 } },
  { id: 'west_middle', kind: 'wall', bounds: { x: 520, y: 480, width: 16, height: 288 } },
  { id: 'west_lower', kind: 'wall', bounds: { x: 520, y: 912, width: 16, height: 160 } },
  { id: 'east_upper', kind: 'wall', bounds: { x: 1144, y: 48, width: 16, height: 288 } },
  { id: 'east_middle', kind: 'wall', bounds: { x: 1144, y: 480, width: 16, height: 288 } },
  { id: 'east_lower', kind: 'wall', bounds: { x: 1144, y: 912, width: 16, height: 160 } },
  { id: 'west_divider', kind: 'wall', bounds: { x: 48, y: 520, width: 472, height: 16 } },
  { id: 'east_divider', kind: 'wall', bounds: { x: 1160, y: 520, width: 472, height: 16 } },
  { id: 'main_table', kind: 'furniture', roomId: 'central_hall', bounds: { x: 744, y: 624, width: 240, height: 112 } },
  { id: 'photo_wall', kind: 'furniture', roomId: 'central_hall', bounds: { x: 720, y: 96, width: 240, height: 48 } },
  { id: 'shelf_north', kind: 'furniture', roomId: 'shelf_alcove', bounds: { x: 96, y: 96, width: 384, height: 48 } },
  { id: 'shelf_west', kind: 'furniture', roomId: 'shelf_alcove', bounds: { x: 96, y: 192, width: 48, height: 240 } },
  { id: 'tea_bench', kind: 'furniture', roomId: 'shelf_alcove', bounds: { x: 192, y: 432, width: 144, height: 48 } },
  { id: 'waiting_bench', kind: 'furniture', roomId: 'waiting_room', bounds: { x: 1248, y: 432, width: 192, height: 48 } },
  { id: 'draw_board', kind: 'furniture', roomId: 'waiting_room', bounds: { x: 1296, y: 96, width: 240, height: 48 } },
  { id: 'glass_door', kind: 'furniture', roomId: 'kitchen_door', bounds: { x: 1560, y: 624, width: 48, height: 288 } },
  { id: 'kitchen_crate', kind: 'furniture', roomId: 'kitchen_door', bounds: { x: 1248, y: 960, width: 144, height: 48 } },
  { id: 'potato_storage', kind: 'furniture', roomId: 'potato_box', bounds: { x: 96, y: 960, width: 144, height: 48 } },
  { id: 'box_mirror', kind: 'furniture', roomId: 'potato_box', bounds: { x: 96, y: 624, width: 48, height: 144 } },
];

const finitePoint = (p: Point): boolean => !!p && Number.isFinite(p.x) && Number.isFinite(p.y);
const clamp = (n: number, min: number, max: number): number => Math.max(min, Math.min(max, n));
const distanceSquared = (a: Point, b: Point): number => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
const radiusValue = (radius: number): number => Number.isFinite(radius) ? Math.max(0, radius) : COLDROOM_PLAYER_RADIUS;
function pointRectDistanceSquared(p: Point, rect: ColdroomBounds): number {
  return (p.x - clamp(p.x, rect.x, rect.x + rect.width)) ** 2 + (p.y - clamp(p.y, rect.y, rect.y + rect.height)) ** 2;
}

export function getColdroomRoom(point: Point): ColdroomRoom | undefined {
  if (!finitePoint(point)) return undefined;
  return COLDROOM_ROOMS.find(({ bounds: r }) => point.x >= r.x && point.x <= r.x + r.width && point.y >= r.y && point.y <= r.y + r.height);
}

export function isColdroomWalkable(point: Point, radius = COLDROOM_PLAYER_RADIUS): boolean {
  if (!finitePoint(point)) return false;
  const r = radiusValue(radius), floor = COLDROOM_FLOOR;
  if (point.x < floor.x + r || point.x > floor.x + floor.width - r || point.y < floor.y + r || point.y > floor.y + floor.height - r) return false;
  return COLDROOM_OBSTACLES.every(({ bounds }) => {
    if (r === 0) return point.x < bounds.x || point.x > bounds.x + bounds.width || point.y < bounds.y || point.y > bounds.y + bounds.height;
    return pointRectDistanceSquared(point, bounds) >= r * r - 1e-7;
  });
}

function pointSegmentDistanceSquared(p: Point, a: Point, b: Point): number {
  const length = distanceSquared(a, b);
  const t = length ? clamp(((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / length, 0, 1) : 0;
  return distanceSquared(p, { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
}
function segmentsIntersect(a: Point, b: Point, c: Point, d: Point): boolean {
  const cross = (p: Point, q: Point, r: Point) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const abC = cross(a, b, c), abD = cross(a, b, d), cdA = cross(c, d, a), cdB = cross(c, d, b);
  if (((abC > 0 && abD < 0) || (abC < 0 && abD > 0)) && ((cdA > 0 && cdB < 0) || (cdA < 0 && cdB > 0))) return true;
  const on = (p: Point, q: Point, r: Point) => p.x >= Math.min(q.x, r.x) && p.x <= Math.max(q.x, r.x) && p.y >= Math.min(q.y, r.y) && p.y <= Math.max(q.y, r.y);
  return (abC === 0 && on(c, a, b)) || (abD === 0 && on(d, a, b)) || (cdA === 0 && on(a, c, d)) || (cdB === 0 && on(b, c, d));
}
function segmentDistanceSquared(a: Point, b: Point, c: Point, d: Point): number {
  if (segmentsIntersect(a, b, c, d)) return 0;
  return Math.min(pointSegmentDistanceSquared(a, c, d), pointSegmentDistanceSquared(b, c, d), pointSegmentDistanceSquared(c, a, b), pointSegmentDistanceSquared(d, a, b));
}

/** Continuous swept-disc clearance, also useful to validate SVG click paths. */
export function isColdroomSegmentWalkable(start: Point, end: Point, radius = COLDROOM_PLAYER_RADIUS): boolean {
  const r = radiusValue(radius);
  if (!isColdroomWalkable(start, r) || !isColdroomWalkable(end, r)) return false;
  return COLDROOM_OBSTACLES.every(({ bounds: rect }) => {
    const a = { x: rect.x, y: rect.y }, b = { x: rect.x + rect.width, y: rect.y }, c = { x: rect.x + rect.width, y: rect.y + rect.height }, d = { x: rect.x, y: rect.y + rect.height };
    const distance = Math.min(pointRectDistanceSquared(start, rect), pointRectDistanceSquared(end, rect), segmentDistanceSquared(start, end, a, b), segmentDistanceSquared(start, end, b, c), segmentDistanceSquared(start, end, c, d), segmentDistanceSquared(start, end, d, a));
    return r === 0 ? distance > 0 : distance >= r * r - 1e-7;
  });
}

interface GridNode { point: Point; neighbors: number[] }
let grid: GridNode[] | undefined;
function getGrid(): GridNode[] {
  if (grid) return grid;
  const nodes: GridNode[] = [], cells = new Map<string, number>();
  const floor = COLDROOM_FLOOR, step = COLDROOM_NAV_GRID_SIZE;
  for (let y = floor.y + step; y <= floor.y + floor.height - COLDROOM_PLAYER_RADIUS; y += step) for (let x = floor.x + step; x <= floor.x + floor.width - COLDROOM_PLAYER_RADIUS; x += step) {
    const point = { x, y };
    if (isColdroomWalkable(point)) { cells.set(`${x},${y}`, nodes.length); nodes.push({ point, neighbors: [] }); }
  }
  for (let index = 0; index < nodes.length; index++) {
    const node = nodes[index];
    for (const offset of [{ x: step, y: 0 }, { x: 0, y: step }]) {
      const neighbor = cells.get(`${node.point.x + offset.x},${node.point.y + offset.y}`);
      if (neighbor !== undefined && isColdroomSegmentWalkable(node.point, nodes[neighbor].point)) { node.neighbors.push(neighbor); nodes[neighbor].neighbors.push(index); }
    }
  }
  grid = nodes;
  return nodes;
}

/** Invalid saved positions and solid click targets safely resolve to the nearest floor node. */
export function nearestColdroomWalkable(point: Point): Point {
  if (!finitePoint(point)) return { ...COLDROOM_SPAWN };
  if (isColdroomWalkable(point)) return { x:point.x,y:point.y };
  let best = COLDROOM_SPAWN as Point, minimum = Infinity;
  for (const node of getGrid()) {
    const distance = distanceSquared(point, node.point);
    if (distance < minimum) { minimum = distance; best = node.point; }
  }
  return { ...best };
}

/** The original v4.7 map had five rooms in a 1200×760 world. Keep a saved
 * footpoint in its room while resizing, then resolve any moved furniture. */
export function migrateLegacyColdroomPoint(point: Point): Point {
  if (!finitePoint(point)) return { ...COLDROOM_SPAWN };
  const legacyRooms: Readonly<Record<ColdroomRoomId, ColdroomBounds>> = {
    central_hall: { x: 360, y: 40, width: 480, height: 680 },
    shelf_alcove: { x: 40, y: 40, width: 320, height: 360 },
    waiting_room: { x: 840, y: 40, width: 320, height: 360 },
    kitchen_door: { x: 840, y: 400, width: 320, height: 320 },
    potato_box: { x: 40, y: 400, width: 320, height: 320 },
  };
  const room = COLDROOM_ROOMS.find(entry => {
    const bounds = legacyRooms[entry.id];
    return point.x >= bounds.x && point.x <= bounds.x + bounds.width
      && point.y >= bounds.y && point.y <= bounds.y + bounds.height;
  });
  if (!room) return nearestColdroomWalkable({ x: point.x * COLDROOM_WIDTH / 1200, y: point.y * COLDROOM_HEIGHT / 760 });
  const previous = legacyRooms[room.id];
  const migrated = {
    x: room.bounds.x + (point.x - previous.x) * room.bounds.width / previous.width,
    y: room.bounds.y + (point.y - previous.y) * room.bounds.height / previous.height,
  };
  if (isColdroomWalkable(migrated)) return migrated;
  // A cabinet or a wider partition must not relocate an old save into another room.
  let best = room.center, minimum = Infinity;
  for (const node of getGrid()) if (getColdroomRoom(node.point)?.id === room.id) {
    const distance = distanceSquared(migrated, node.point);
    if (distance < minimum) { minimum = distance; best = node.point; }
  }
  return { ...best };
}
function closestVisibleNode(point: Point, nodes: GridNode[]): number {
  const candidates = nodes.map((node, index) => ({ index, distance: distanceSquared(point, node.point) })).sort((a, b) => a.distance - b.distance);
  return candidates.find(candidate => isColdroomSegmentWalkable(point, nodes[candidate.index].point))?.index ?? -1;
}

/** Deterministic 4-neighbor BFS followed by continuous-clearance line-of-sight smoothing. */
export function findColdroomPath(start: Point, target: Point): Point[] {
  if (!finitePoint(start) || !finitePoint(target)) return [];
  const from = nearestColdroomWalkable(start), to = nearestColdroomWalkable(target);
  if (distanceSquared(from, to) < 1e-8) return [from];
  if (isColdroomSegmentWalkable(from, to)) return [from, to];
  const nodes = getGrid(), source = closestVisibleNode(from, nodes), destination = closestVisibleNode(to, nodes);
  if (source < 0 || destination < 0) return [];
  const previous = new Int32Array(nodes.length).fill(-1), queue: number[] = [source];
  previous[source] = source;
  for (let cursor = 0; cursor < queue.length && previous[destination] === -1; cursor++) {
    for (const neighbor of nodes[queue[cursor]].neighbors) if (previous[neighbor] === -1) { previous[neighbor] = queue[cursor]; queue.push(neighbor); }
  }
  if (previous[destination] === -1) return [];
  const reversed: Point[] = [];
  for (let current = destination; ; current = previous[current]) { reversed.push(nodes[current].point); if (current === source) break; }
  const raw = [from, ...reversed.reverse(), to], result: Point[] = [from];
  for (let current = 0; current < raw.length - 1;) {
    let next = raw.length - 1;
    while (next > current + 1 && !isColdroomSegmentWalkable(raw[current], raw[next])) next--;
    if (distanceSquared(result[result.length - 1], raw[next]) > 1e-8) result.push({ ...raw[next] });
    current = next;
  }
  return result;
}

/** Bounded substeps prevent tunneling; independent axes allow comfortable wall sliding. */
export function moveColdroomWithCollision(point: Point, dx: number, dy: number): Point {
  let current = nearestColdroomWalkable(point);
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return current;
  // No single frame can move farther than the complete map; this also bounds malformed saves/input.
  dx = clamp(dx, -COLDROOM_WIDTH, COLDROOM_WIDTH); dy = clamp(dy, -COLDROOM_HEIGHT, COLDROOM_HEIGHT);
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 4));
  for (let index = 0; index < steps; index++) {
    const direct = { x: current.x + dx / steps, y: current.y + dy / steps };
    if (isColdroomSegmentWalkable(current, direct)) { current = direct; continue; }
    const horizontal = { x: current.x + dx / steps, y: current.y };
    if (isColdroomSegmentWalkable(current, horizontal)) current = horizontal;
    const vertical = { x: current.x, y: current.y + dy / steps };
    if (isColdroomSegmentWalkable(current, vertical)) current = vertical;
  }
  return current;
}

/** Returns a world-coordinate viewBox/top-left; viewport arguments are CSS pixels. */
export function clampColdroomCamera(focus: Point, viewportWidth: number, viewportHeight: number, zoom = 1): ColdroomCamera {
  const scale = Number.isFinite(zoom) && zoom > 0 ? zoom : 1;
  const width = Math.min(COLDROOM_WIDTH, Math.max(1, Number.isFinite(viewportWidth) ? viewportWidth / scale : COLDROOM_WIDTH));
  const height = Math.min(COLDROOM_HEIGHT, Math.max(1, Number.isFinite(viewportHeight) ? viewportHeight / scale : COLDROOM_HEIGHT));
  const center = finitePoint(focus) ? focus : COLDROOM_SPAWN;
  return { x: clamp(center.x - width / 2, 0, COLDROOM_WIDTH - width), y: clamp(center.y - height / 2, 0, COLDROOM_HEIGHT - height), width, height };
}
