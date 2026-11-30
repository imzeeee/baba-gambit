import assert from 'node:assert/strict';
import test from 'node:test';
import {createRevealScheduler,REVEAL_SILENCE_MS,FAST_REVEAL_MS,scheduleReveal,cancelAllReveals,skipReveal,getRevealSnapshot,configureReveal} from '../src/v3/presentation/reveal';

function fixture(){
  let now=0,serial=0;const timers=new Map<number,{at:number;fn:()=>void}>(),events:string[]=[];
  const scheduler=createRevealScheduler({now:()=>now,setTimer:(fn,ms)=>{const id=++serial;timers.set(id,{at:now+ms,fn});return id;},clearTimer:id=>{timers.delete(id as number);},beginSilence:token=>events.push(`mute:${token}`),endSilence:token=>events.push(`restore:${token}`),impact:()=>events.push('impact')});
  const advance=(ms:number)=>{const end=now+ms;while(true){const next=[...timers].filter(([,timer])=>timer.at<=end).sort((a,b)=>a[1].at-b[1].at)[0];if(!next)break;now=next[1].at;timers.delete(next[0]);next[1].fn();}now=end;};
  return {scheduler,events,timers,advance};
}

test('dramatic reveal holds private result for1450ms then restores audio before public callback',()=>{
  const {scheduler,events,advance}=fixture();let reveals=0;
  assert.equal(scheduler.start({key:'poker-round1',owner:'view',onReveal:()=>{assert(events.at(-2)?.startsWith('restore:'));assert.equal(events.at(-1),'impact');reveals++;}}),true);
  assert.equal(scheduler.getSnapshot()!.durationMs,REVEAL_SILENCE_MS);assert.equal(events.length,1);
  advance(1449);assert.equal(reveals,0);assert.ok(scheduler.getSnapshot());advance(1);assert.equal(reveals,1);assert.equal(scheduler.getSnapshot(),null);assert.equal(events.filter(e=>e.startsWith('restore')).length,1);
});
test('skip immediately reveals once and never leaves the BGM bus muted',()=>{
  const {scheduler,events,advance,timers}=fixture();let count=0;
  scheduler.start({key:'dice-challenge',onReveal:()=>count++});advance(100);
  assert.equal(scheduler.skip(),true);assert.equal(count,1);assert.equal(timers.size,0);assert.equal(scheduler.skip(),false);advance(5000);assert.equal(count,1);assert.equal(events.filter(e=>e.startsWith('restore:')).length,1);
});
test('unmount or route cancellation releases audio without applying a stale game result',()=>{
  const {scheduler,events,advance}=fixture();let count=0,canceled=0;
  scheduler.start({key:'old-match',owner:'old-view',onReveal:()=>count++,onCancel:()=>canceled++});
  assert.equal(scheduler.cancel('new-view'),false);assert.equal(scheduler.cancel('old-view'),true);advance(2000);assert.equal(count,0);assert.equal(canceled,1);assert.equal(events.filter(e=>e.startsWith('restore')).length,1);assert.ok(!events.includes('impact'));
});
test('duplicate requests do not double-schedule, double-charge sound or replace the committed callback',()=>{
  const {scheduler,events,advance}=fixture();let first=0,duplicate=0;
  scheduler.start({key:'same',onReveal:()=>first++});assert.equal(scheduler.start({key:'same',onReveal:()=>duplicate++}),false);advance(1500);assert.equal(first,1);assert.equal(duplicate,0);assert.equal(events.filter(e=>e.startsWith('mute:')).length,1);
});
test('a superseding reveal cancels old work and restores its audio token before muting the new one',()=>{
  const {scheduler,events,advance}=fixture();let first=0,last=0;
  scheduler.start({key:'before',onReveal:()=>first++});advance(300);scheduler.start({key:'after',onReveal:()=>last++});
  assert.ok(events[1]!.startsWith('restore:'));assert.ok(events[2]!.startsWith('mute:'));advance(1450);assert.equal(first,0);assert.equal(last,1);assert.equal(scheduler.getSnapshot(),null);
});
test('even throwing host callbacks restore sound and clear the curtain before propagating error',()=>{
  const {scheduler,events}=fixture();scheduler.start({key:'throw',onReveal:()=>{throw new Error('host failed');}});
  assert.throws(()=>scheduler.skip(),/host failed/);assert.equal(scheduler.getSnapshot(),null);assert.ok(events.some(e=>e.startsWith('restore:')));assert.equal(scheduler.skip(),false);
});
test('normal silence clamps to the1200–1500ms range, explicit fast presentation uses300ms',()=>{
  const {scheduler,advance}=fixture();
  scheduler.start({key:'short',durationMs:1,onReveal:()=>undefined});assert.equal(scheduler.getSnapshot()!.durationMs,1200);scheduler.cancel();
  scheduler.start({key:'long',durationMs:100000,onReveal:()=>undefined});assert.equal(scheduler.getSnapshot()!.durationMs,1500);scheduler.cancel();
  for(const durationMs of [Number.NaN,Number.POSITIVE_INFINITY]){scheduler.start({key:'invalid-duration',durationMs,onReveal:()=>undefined});assert.equal(scheduler.getSnapshot()!.durationMs,REVEAL_SILENCE_MS);scheduler.cancel();}
  let count=0;scheduler.start({key:'fast',fast:true,onReveal:()=>count++});assert.equal(scheduler.getSnapshot()!.durationMs,FAST_REVEAL_MS);advance(299);assert.equal(count,0);advance(1);assert.equal(count,1);
});
test('listeners observe pending then cleared state and unsubscribe safely',()=>{
  const {scheduler}=fixture(),states:(string|null)[]=[];const off=scheduler.subscribe(()=>states.push(scheduler.getSnapshot()?.key??null));
  scheduler.start({key:'listen',onReveal:()=>undefined});scheduler.skip();off();scheduler.start({key:'ignored',onReveal:()=>undefined});scheduler.cancel();assert.deepEqual(states,['listen',null]);
});
test('a captured obsolete timer cannot resolve the newly pending reveal',()=>{
  let tick:(()=>void)|undefined;const scheduler=createRevealScheduler({setTimer:fn=>{tick=fn;return 1;},clearTimer:()=>undefined});let count=0;
  scheduler.start({key:'old',onReveal:()=>count++});const old=tick!;scheduler.start({key:'new',onReveal:()=>count+=10});old();assert.equal(count,0);assert.equal(scheduler.getSnapshot()!.key,'new');scheduler.skip();assert.equal(count,10);
});
test('public curtain snapshots contain timing and public labels only, never the hidden pending result',()=>{
  const {scheduler}=fixture(),secret={cards:[10,3],infection:'secret'};
  scheduler.start({key:'private',label:'等待裁决',onReveal:()=>void secret});const view=scheduler.getSnapshot()!;
  assert.deepEqual(Object.keys(view).sort(),['deadlineAt','durationMs','key','label','owner','startedAt']);assert.ok(!JSON.stringify(view).includes('infection'));scheduler.cancel();
});
test('singleton is safe without a browser or unlocked AudioContext and cleanup cancels stale work',()=>{
  cancelAllReveals();configureReveal({fast:true});let count=0;const cleanup=scheduleReveal('node-safe',()=>count++);assert.equal(getRevealSnapshot()!.durationMs,300);cleanup();assert.equal(getRevealSnapshot(),null);assert.equal(count,0);
  scheduleReveal('node-skip',()=>count++);assert.equal(skipReveal(),true);assert.equal(count,1);assert.equal(skipReveal(),false);configureReveal({fast:false});cancelAllReveals();
});
test('cleanup returned for an old reveal cannot cancel a newer owner',()=>{
  cancelAllReveals();const cancelOld=scheduleReveal('old-owner',()=>undefined,{owner:'old'});scheduleReveal('new-owner',()=>undefined,{owner:'new'});cancelOld();assert.equal(getRevealSnapshot()?.owner,'new');cancelAllReveals();
});
