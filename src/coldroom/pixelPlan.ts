import type {ColdroomRoomId, Point} from './coldroomMap';
import {getPixelRoom, PIXEL_CUTOUTS, PIXEL_ROOM_WIDTH, type PixelDoor, type PixelLocation} from './pixelRooms';
import type {Facing} from './pixelMotion';

// Crop unused wall space, never stretch the floor. The SVG uses the same
// top-left world origin and distance units as the room simulation.
// 80 units on either side of x=100..870 keep the arrow and stroke visible
// even when the player is pressed against a wall and facing outwards.
export const FLOOR_VIEW = '20 198 930 306';

export function floorContour(room: ColdroomRoomId): Point[] {
  const {x, y, width, height} = getPixelRoom(room).walkbounds;
  const cuts = PIXEL_CUTOUTS[room];
  // All solid notches open onto either the upper or lower edge. Follow
  // both edges at the exact X coordinates at which their heights change.
  const breaks = new Set([x, x + width]);
  for (const [left, , right] of cuts) {
    if (left > x) breaks.add(left);
    if (right < PIXEL_ROOM_WIDTH) breaks.add(right);
  }
  const xs = [...breaks].sort((a,b) => a-b);
  const upper:Point[] = [], lower:Point[] = [];
  for (let i=1; i<xs.length; i++) {
    const a=xs[i-1], b=xs[i];
    let top=y, bottom=y+height;
    for (const [left, t, right, base] of cuts) {
      if (b<=left || a>=right) continue;
      if (t<=y) top=Math.max(top,base);
      else bottom=Math.min(bottom,t);
    }
    upper.push({x:a,y:top},{x:b,y:top});
    lower.push({x:a,y:bottom},{x:b,y:bottom});
  }
  return upper.concat(lower.reverse());
}

export function doorTransform({point,approach}:PixelDoor):string {
  const angle = Math.atan2(point.y-approach.y,point.x-approach.x)*180/Math.PI;
  return `translate(${approach.x} ${approach.y}) rotate(${angle})`;
}

// Called by the movement frame. The previous SVG can still be mounted in
// the brief interval between a door arrival and the new room's layout effect.
export function placeFootPin(pin: SVGGElement | null, player: PixelLocation & {facing:Facing}) {
  if (!pin || pin.dataset.room !== player.roomId) return;
  const {x,y}=player.position;
  pin.setAttribute('transform', `translate(${x} ${y})`);
  if (pin.dataset.facing !== player.facing) {
    pin.dataset.facing = player.facing;
    pin.querySelector('path')?.setAttribute('transform', player.facing==='left'?'scale(-1 1)':'scale(1 1)');
  }
}
