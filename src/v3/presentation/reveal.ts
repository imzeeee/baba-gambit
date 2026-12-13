import {beginRevealSilence,endRevealSilence} from './audioDirector';
import {playSfx} from '../../utils/sfx';
import {scaleAiDelay,type AiSpeed} from '../../tempo/types';
import {getAiSpeed,subscribeAiSpeed} from '../../tempo/runtime';

export const REVEAL_SILENCE_MS=1450;
export const FAST_REVEAL_MS=300;
export interface RevealSnapshot {key:string;owner:string;label:string;startedAt:number;deadlineAt:number;durationMs:number}
export interface RevealRequest {key:string;owner?:string;label?:string;fast?:boolean;durationMs?:number;onReveal:()=>void;onCancel?:()=>void}
export interface RevealDependencies {
  now?:()=>number;setTimer?:(fn:()=>void,ms:number)=>unknown;clearTimer?:(handle:unknown)=>void;
  beginSilence?:(token:string,durationMs:number)=>void;endSilence?:(token:string)=>void;impact?:()=>void;
  speed?:()=>AiSpeed;subscribeSpeed?:(listener:()=>void)=>(()=>void);
}
export interface RevealScheduler {
  start:(request:RevealRequest)=>boolean;skip:()=>boolean;cancel:(owner?:string)=>boolean;
  getSnapshot:()=>RevealSnapshot|null;subscribe:(listener:()=>void)=>(()=>void);
}
/** Presentation only: the result stays in a private callback until the public reveal boundary. */
export function createRevealScheduler(dependencies:RevealDependencies={}):RevealScheduler {
  const now=dependencies.now??Date.now,setTimer=dependencies.setTimer??((fn,ms)=>setTimeout(fn,ms)),clearTimer=dependencies.clearTimer??(handle=>clearTimeout(handle as ReturnType<typeof setTimeout>));
  const listeners=new Set<()=>void>();let active:{request:RevealRequest;snapshot:RevealSnapshot;timer:unknown;token:string;base:number;remainingBase:number;period:number;lastAt:number;timerVersion:number;unsubscribe:()=>void}|null=null,sequence=0;
  const emit=()=>{for(const listener of listeners)listener();};
  const release=(entry:NonNullable<typeof active>)=>{clearTimer(entry.timer);entry.unsubscribe();dependencies.endSilence?.(entry.token);};
  const finish=():boolean=>{
    const entry=active;if(!entry)return false;active=null;
    // Restore sound before running host code, including callbacks which unmount the game or throw.
    release(entry);emit();dependencies.impact?.();entry.request.onReveal();return true;
  };
  const cancel=(owner?:string):boolean=>{
    const entry=active;if(!entry||owner!==undefined&&entry.snapshot.owner!==owner)return false;
    active=null;release(entry);emit();entry.request.onCancel?.();return true;
  };
  return {
    start:request=>{
      if(!request.key||typeof request.onReveal!=='function')return false;
      if(active?.snapshot.key===request.key)return false;
      // A route or a superseding result cancels stale work, rather than applying it to another match.
      cancel();const requested=Number.isFinite(request.durationMs)?request.durationMs!:REVEAL_SILENCE_MS;
      const startedAt=now(),base=request.fast?FAST_REVEAL_MS:Math.max(1200,Math.min(1500,requested)),durationMs=scaleAiDelay(base,dependencies.speed?.()??'1x','reveal');
      const snapshot:RevealSnapshot={key:request.key,owner:request.owner??request.key,label:request.label??'封存信息即将揭晓',startedAt,deadlineAt:startedAt+durationMs,durationMs};
      const entry={request,snapshot,timer:undefined as unknown,token:`reveal:${++sequence}:${request.key}`,base,remainingBase:base,period:durationMs,lastAt:startedAt,timerVersion:0,unsubscribe:()=>{}};
      active=entry;
      const arm=(delay:number)=>{const version=++entry.timerVersion;entry.timer=setTimer(()=>{if(active===entry&&version===entry.timerVersion)finish();},delay);};
      const replan=()=>{if(active!==entry)return;const time=now();entry.remainingBase=Math.max(0,entry.remainingBase-Math.max(0,time-entry.lastAt)*entry.base/entry.period);entry.lastAt=time;clearTimer(entry.timer);entry.period=scaleAiDelay(entry.base,dependencies.speed?.()??'1x','reveal');const remaining=entry.period*entry.remainingBase/entry.base;entry.snapshot={...entry.snapshot,startedAt:time-(entry.period-remaining),deadlineAt:time+remaining,durationMs:entry.period};dependencies.endSilence?.(entry.token);dependencies.beginSilence?.(entry.token,remaining);arm(remaining);emit();};
      try{dependencies.beginSilence?.(entry.token,durationMs);entry.unsubscribe=dependencies.subscribeSpeed?.(replan)??(()=>{});arm(durationMs);emit();return true;}
      catch(error){active=null;release(entry);emit();throw error;}
    },skip:finish,cancel,getSnapshot:()=>active?.snapshot??null,
    subscribe:listener=>{listeners.add(listener);return()=>listeners.delete(listener);},
  };
}

const scheduler=createRevealScheduler({beginSilence:(token,ms)=>{beginRevealSilence(token,ms);},endSilence:endRevealSilence,impact:()=>playSfx('impact'),speed:getAiSpeed,subscribeSpeed:subscribeAiSpeed});
let fastPresentation=false;
/** App-level accessibility/skip-story preference. It never changes the rules or RNG. */
export function configureReveal(options:{fast:boolean}):void {fastPresentation=options.fast;}
export function scheduleReveal(key:string,callback:()=>void,options:{fast?:boolean;owner?:string;label?:string;onCancel?:()=>void}={}):()=>void {
  const owner=options.owner??key;
  scheduler.start({key,owner,label:options.label,fast:options.fast??fastPresentation,onReveal:callback,onCancel:options.onCancel});
  return()=>{const pending=scheduler.getSnapshot();if(pending?.key===key&&pending.owner===owner)scheduler.cancel(owner);};
}
export const skipReveal=()=>scheduler.skip();
export const cancelAllReveals=():void=>{scheduler.cancel();};
export const cancelRevealOwner=(owner:string)=>scheduler.cancel(owner);
export const getRevealSnapshot=scheduler.getSnapshot;
export const subscribeReveal=scheduler.subscribe;
