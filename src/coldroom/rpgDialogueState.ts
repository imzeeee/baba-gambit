import type {AiSpeed} from '../tempo/types';

/** Presentation time only: these helpers never read or advance the game RNG. */
export function rpgTypingInterval(speed:AiSpeed='1x',reducedMotion=false):number {
  return reducedMotion?0:speed==='fast'?4:speed==='2x'?16:32;
}
export function rpgRevealCount(length:number,revealed:number,increment=1):number {
  const total=Number.isFinite(length)?Math.max(0,Math.floor(length)):0;
  const current=Number.isFinite(revealed)?Math.max(0,Math.floor(revealed)):0;
  const step=Number.isFinite(increment)?Math.max(0,Math.floor(increment)):0;
  return Math.min(total,current+step);
}
export function rpgAdvanceIntent(length:number,revealed:number):'reveal'|'advance' {
  return rpgRevealCount(length,revealed,0)<Math.max(0,length)?'reveal':'advance';
}
/** Unicode code points keep a single emoji intact during the typewriter reveal. */
export function rpgTextCharacters(text:string):string[] {return Array.from(text);}
