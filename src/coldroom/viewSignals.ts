import type {Point} from './coldroomMap';
/** Spatial paper-puppet cue: public positions only, never cognition or game state. */
export function coldroomFacing(actor:Point,observer:Point):'left'|'right'|'front'{
 if(![actor.x,actor.y,observer.x,observer.y].every(Number.isFinite)||Math.hypot(actor.x-observer.x,actor.y-observer.y)>100)return 'front';
 return observer.x<actor.x?'left':'right';
}
