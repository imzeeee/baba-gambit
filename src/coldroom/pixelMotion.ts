import type {PixelLocation} from './pixelRooms';

export type Facing = 'left' | 'right';

// Both the source art and the cropped NO.09 sprite look slightly to the left.
export const POTATO_NATIVE_FACING: Facing = 'left';

export function keyboardDirection(keys: ReadonlySet<string>) {
  const dx = Number(keys.has('d') || keys.has('arrowright')) - Number(keys.has('a') || keys.has('arrowleft'));
  const dy = Number(keys.has('s') || keys.has('arrowdown')) - Number(keys.has('w') || keys.has('arrowup'));
  const length = Math.hypot(dx, dy) || 1;
  return {x: dx / length, y: dy / length};
}

/** Use actual post-collision movement for both key input and click/touch paths. */
export function facingAfterStep(previous: Facing, deltaX: number): Facing {
  if (deltaX < -0.1) return 'left';
  if (deltaX > 0.1) return 'right';
  return previous;
}

export function potatoScaleX(facing: Facing): 1 | -1 {
  return facing === POTATO_NATIVE_FACING ? 1 : -1;
}

export interface PixelMotion extends PixelLocation {
  facing: Facing;
  moving: boolean;
}

// Only actual interaction panels and door transitions pause the room.
// The corner plan has no modal state in the movement loop.
export function motionBlocked(state: {
  target:string|null; secret:string|null; journal:boolean; stickers:boolean;
  settings:boolean; banter:unknown; transitioning:boolean;
}):boolean {
  return Boolean(state.target || state.secret || state.journal || state.stickers ||
    state.settings || state.banter || state.transitioning);
}
