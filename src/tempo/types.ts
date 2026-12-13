export const AI_SPEEDS=['1x','2x','fast'] as const;
export type AiSpeed=typeof AI_SPEEDS[number];
export type AiDelayKind='thinking'|'transition'|'reveal'|'elimination'|'feedback';
export const AI_SPEED_LABELS:Record<AiSpeed,string>={'1x':'1×','2x':'2×',fast:'极速'};
export function readAiSpeed(value:unknown):AiSpeed{return AI_SPEEDS.includes(value as AiSpeed)?value as AiSpeed:'1x';}
/** These are presentation milliseconds only, never game time, search budgets or RNG steps. */
export function scaleAiDelay(baseMs:number,speed:AiSpeed='1x',kind:AiDelayKind='thinking'):number{
 const base=Number.isFinite(baseMs)?Math.min(60_000,Math.max(0,baseMs)):0;
 if(base===0||readAiSpeed(speed)==='1x')return base;
 const minimum=kind==='elimination'?400:kind==='reveal'?300:kind==='feedback'?800:0;
 if(speed==='2x')return Math.max(minimum,Math.round(base*.45));
 return Math.max(minimum,Math.min(base,Math.max(40,Math.min(80,Math.round(base*.08)))));
}
