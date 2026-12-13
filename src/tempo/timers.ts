import {getAiSpeed,subscribeAiSpeed} from './runtime';
import {scaleAiDelay,type AiDelayKind,type AiSpeed} from './types';
export interface AiTimerClock{now:()=>number;set:(callback:()=>void,ms:number)=>unknown;clear:(id:unknown)=>void}
export interface AiDelayHandle{cancel:()=>void;remaining:()=>number}
export interface AiTimerDependencies{clock?:AiTimerClock;speed?:()=>AiSpeed;subscribe?:(callback:()=>void)=>(()=>void)}
const realClock:AiTimerClock={now:()=>typeof performance==='undefined'?Date.now():performance.now(),set:(callback,ms)=>{const timer=setTimeout(callback,ms);(timer as unknown as {unref?:()=>void}).unref?.();return timer;},clear:id=>clearTimeout(id as ReturnType<typeof setTimeout>)};
/** A speed change preserves progress and reschedules once; it cannot replay a callback or a PRNG call. */
export function createAiTimeout(callback:()=>void,baseMs:number,kind:AiDelayKind='thinking',deps:AiTimerDependencies={}):AiDelayHandle{
 const clock=deps.clock??realClock,speed=deps.speed??getAiSpeed,subscribe=deps.subscribe??subscribeAiSpeed;
 const base=scaleAiDelay(baseMs,'1x',kind);let remainingBase=base,start=clock.now(),period=scaleAiDelay(base,speed(),kind),generation=0,active=true,timer:unknown,off=()=>{};
 const consume=()=>{const elapsed=Math.max(0,clock.now()-start);remainingBase=Math.max(0,remainingBase-(period>0?elapsed*base/period:base));start=clock.now();};
 const schedule=()=>{const token=++generation,delay=base>0?period*remainingBase/base:0;timer=clock.set(()=>{if(!active||token!==generation)return;active=false;off();callback();},Math.max(0,delay));};
 const onSpeed=()=>{if(!active)return;consume();clock.clear(timer);period=scaleAiDelay(base,speed(),kind);schedule();};
 off=subscribe(onSpeed);schedule();
 return{cancel:()=>{if(!active)return;active=false;generation++;clock.clear(timer);off();},remaining:()=>{if(!active)return 0;return Math.max(0,(base>0?period*remainingBase/base:0)-(clock.now()-start));}};
}
export const setAiTimeout=createAiTimeout;
export function clearAiTimeout(timer:AiDelayHandle|undefined|null){timer?.cancel();}
