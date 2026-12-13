import {readAiSpeed,type AiSpeed} from '../tempo/types';

/** Keep a readable pause even in fast mode; these are presentation times only. */
export function ingredientBanterDuration(speed:AiSpeed='1x'):number {
 return readAiSpeed(speed)==='fast'?1800:speed==='2x'?5400:12000;
}
export interface BanterTimerClock {now:()=>number;set:(callback:()=>void,ms:number)=>unknown;clear:(id:unknown)=>void}
const realClock:BanterTimerClock={
 now:()=>typeof performance==='undefined'?Date.now():performance.now(),
 set:(callback,ms)=>setTimeout(callback,ms),
 clear:id=>clearTimeout(id as ReturnType<typeof setTimeout>),
};
/** Switching speed preserves the portion already read. Cancelling also invalidates queued callbacks. */
export function createBanterDismissTimer(callback:()=>void,speed:AiSpeed='1x',clock:BanterTimerClock=realClock) {
 let current=readAiSpeed(speed),remaining=1,started=clock.now(),active=true,generation=0,timer:unknown;
 const schedule=()=>{
  const token=++generation;
  timer=clock.set(()=>{if(!active||token!==generation)return;active=false;callback();},remaining*ingredientBanterDuration(current));
 };
 schedule();
 return {
  setSpeed:(next:AiSpeed)=>{
   if(!active||readAiSpeed(next)===current)return;
   remaining=Math.max(0,remaining-Math.max(0,clock.now()-started)/ingredientBanterDuration(current));
   clock.clear(timer);current=readAiSpeed(next);started=clock.now();schedule();
  },
  cancel:()=>{if(!active)return;active=false;generation++;clock.clear(timer);},
 };
}
