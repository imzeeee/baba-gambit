import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {scaleAiDelay,readAiSpeed,AI_SPEEDS,type AiSpeed} from '../src/tempo/types';
import {createAiTimeout,type AiTimerClock} from '../src/tempo/timers';
import {getAiSpeed,setRuntimeAiSpeed,subscribeAiSpeed} from '../src/tempo/runtime';
import {createPreferencesStore,PREFERENCES_STORAGE_KEY,PRESENTATION_SETTINGS_KEY} from '../src/store/usePreferencesStore';
import AiSpeedControl from '../src/tempo/AiSpeedControl';
import {createRevealScheduler} from '../src/v3/presentation/reveal';

class Clock implements AiTimerClock{time=0;serial=0;jobs=new Map<number,{at:number;fn:()=>void}>();now=()=>this.time;set=(fn:()=>void,ms:number)=>{const id=++this.serial;this.jobs.set(id,{at:this.time+ms,fn});return id;};clear=(id:unknown)=>{this.jobs.delete(id as number);};advance(ms:number){const end=this.time+ms;for(;;){const next=[...this.jobs].filter(([,job])=>job.at<=end).sort((a,b)=>a[1].at-b[1].at)[0];if(!next)break;this.jobs.delete(next[0]);this.time=next[1].at;next[1].fn();}this.time=end;}}
function fixture(){const clock=new Clock();let speed:AiSpeed='1x';const listeners=new Set<()=>void>();return{clock,deps:{clock,speed:()=>speed,subscribe:(fn:()=>void)=>{listeners.add(fn);return()=>{listeners.delete(fn);};}},change:(next:AiSpeed)=>{speed=next;for(const fn of listeners)fn();},listeners};}

test('tempo scales only valid visual milliseconds and retains readable verdict/stamp minima',()=>{
 assert.equal(scaleAiDelay(1000,'1x'),1000);assert.equal(scaleAiDelay(1000,'2x'),450);assert.equal(scaleAiDelay(1000,'fast'),80);
 for(const base of [80,110,180,350,650,2400])assert.ok(scaleAiDelay(base,'fast')>=40&&scaleAiDelay(base,'fast')<=80);
 assert.equal(scaleAiDelay(1450,'fast','reveal'),300);assert.equal(scaleAiDelay(1700,'fast','elimination'),400);assert.equal(scaleAiDelay(3600,'fast','feedback'),800);
 assert.equal(scaleAiDelay(1450,'2x','reveal'),653);assert.equal(scaleAiDelay(-3,'fast'),0);assert.equal(scaleAiDelay(NaN,'2x'),0);assert.equal(scaleAiDelay(Infinity,'1x'),0);assert.equal(scaleAiDelay(900000,'1x'),60000);assert.equal(scaleAiDelay(0,'fast'),0);
 for(const v of [undefined,null,'turbo',2,{}])assert.equal(readAiSpeed(v),'1x');
});
test('live acceleration preserves completed progress and executes exactly once',()=>{
 const f=fixture();let count=0;const timer=createAiTimeout(()=>count++,1000,'thinking',f.deps),stale=[...f.clock.jobs.values()][0]!.fn;
 f.clock.advance(400);f.change('2x');assert.equal(timer.remaining(),270);stale();assert.equal(count,0);f.clock.advance(269);assert.equal(count,0);f.clock.advance(1);assert.equal(count,1);assert.equal(f.listeners.size,0);f.change('fast');f.clock.advance(9999);assert.equal(count,1);
});
test('live slowing preserves progress rather than replaying work or expiring early',()=>{
 const f=fixture();f.change('fast');let count=0;const t=createAiTimeout(()=>count++,1000,'thinking',f.deps);f.clock.advance(40);f.change('1x');assert.equal(t.remaining(),500);f.clock.advance(499);assert.equal(count,0);f.clock.advance(1);assert.equal(count,1);
});
test('canceled and superseded timer callbacks cannot invoke stale game actions',()=>{
 const f=fixture();let count=0;const timer=createAiTimeout(()=>count++,650,'thinking',f.deps),old=[...f.clock.jobs.values()][0]!.fn;timer.cancel();timer.cancel();old();f.change('fast');f.clock.advance(9999);assert.equal(count,0);assert.equal(f.clock.jobs.size,0);assert.equal(f.listeners.size,0);assert.equal(timer.remaining(),0);
});
test('rapid switches across all three speeds do not duplicate or lose a pending action',()=>{
 const f=fixture();let count=0;createAiTimeout(()=>count++,650,'thinking',f.deps);for(let i=0;i<15;i++){f.clock.advance(1);f.change(AI_SPEEDS[i%3]!);}f.clock.advance(1000);assert.equal(count,1);assert.equal(f.listeners.size,0);
});
test('zero-time callbacks stay asynchronous and can be canceled before execution',()=>{const f=fixture();let calls=0;const t=createAiTimeout(()=>calls++,0,'thinking',f.deps);assert.equal(calls,0);t.cancel();f.clock.advance(1);assert.equal(calls,0);});
test('tempo runtime publishes actual changes only and never exposes a game RNG',()=>{const before=getAiSpeed();try{let notices=0;const off=subscribeAiSpeed(()=>notices++);setRuntimeAiSpeed('fast');setRuntimeAiSpeed('fast');assert.equal(getAiSpeed(),'fast');setRuntimeAiSpeed('2x');assert.equal(notices,2);off();setRuntimeAiSpeed('1x');assert.equal(notices,2);}finally{setRuntimeAiSpeed(before);}});
test('legacy mute/channel payload hydrates neutral speed and speed persists without touching game saves',()=>{
 const data=new Map<string,string>([[PREFERENCES_STORAGE_KEY,JSON.stringify({version:1,state:{soundEnabled:false}})],['black-box-protocol-saves-v2','keep-all-slots']]);const storage={getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>{data.set(k,v);},removeItem:(k:string)=>{data.delete(k);}};
 const a=createPreferencesStore({storage});assert.equal(a.getState().aiSpeed,'1x');a.getState().setAiSpeed('fast');a.getState().setBgmVolume(.21);a.getState().setSfxEnabled(false);
 const b=createPreferencesStore({storage}).getState();assert.equal(b.aiSpeed,'fast');assert.equal(b.soundEnabled,false);assert.equal(b.bgmVolume,.21);assert.equal(b.sfxEnabled,false);assert.equal(data.get('black-box-protocol-saves-v2'),'keep-all-slots');assert.deepEqual(JSON.parse(data.get(PREFERENCES_STORAGE_KEY)!).state,{soundEnabled:false});
 a.getState().resetPreferences();assert.equal(createPreferencesStore({storage}).getState().aiSpeed,'1x');assert.equal(data.get('black-box-protocol-saves-v2'),'keep-all-slots');
 data.set(PRESENTATION_SETTINGS_KEY,JSON.stringify({version:1,state:{aiSpeed:'invalid'}}));assert.equal(createPreferencesStore({storage}).getState().aiSpeed,'1x');
});
test('unavailable storage never prevents changing or resetting visual speed',()=>{const p=createPreferencesStore({storage:{getItem(){throw Error();},setItem(){throw Error();},removeItem(){throw Error();}}});assert.doesNotThrow(()=>{p.getState().setAiSpeed('2x');p.getState().resetPreferences();});assert.equal(p.getState().aiSpeed,'1x');});
test('speed capsule exposes three accessible controls and does not dispatch while rendering',()=>{const html=renderToStaticMarkup(createElement(AiSpeedControl,{compact:true}));assert.match(html,/aria-label="牌局节奏"/);for(const value of AI_SPEEDS)assert.match(html,new RegExp(`data-ai-speed="${value}"`));assert.match(html,/data-game-tooltip="settings.speed"/);assert.equal((html.match(/aria-pressed="true"/g)??[]).length,1);});
test('dramatic reveal reflows its remaining visual time and releases its audio token exactly once at completion',()=>{
 const f=fixture();let revealed=0,restores=0;const scheduler=createRevealScheduler({now:f.clock.now,setTimer:f.clock.set,clearTimer:f.clock.clear,speed:f.deps.speed,subscribeSpeed:f.deps.subscribe,beginSilence:()=>{},endSilence:()=>restores++});scheduler.start({key:'round',onReveal:()=>revealed++});const stale=[...f.clock.jobs.values()][0]!.fn;f.clock.advance(725);f.change('fast');assert.equal(scheduler.getSnapshot()?.durationMs,300);assert.equal(scheduler.getSnapshot()?.deadlineAt,875);stale();assert.equal(revealed,0);f.clock.advance(150);assert.equal(revealed,1);assert.equal(restores,2);assert.equal(f.listeners.size,0);assert.equal(scheduler.skip(),false);
});
test('human clocks, touch gestures and audio scheduling remain independent of tempo',()=>{
 for(const path of ['src/minigames/lifetimeAuction/engine.ts','src/minigames/handkerchief/engine.ts','src/meta/NightTerminal.tsx','src/components/GameTooltip.tsx']){const source=readFileSync(path,'utf8');assert.doesNotMatch(source,/scaleAiDelay|setAiTimeout|tempo\/runtime/,path);}
 for(const dir of ['src/ai','src/minigames'])for(const name of readdirSync(dir,{recursive:true})){if(typeof name!=='string'||!name.endsWith('.ts')||name.endsWith('.test.ts'))continue;assert.doesNotMatch(readFileSync(`${dir}/${name}`,'utf8'),/from ['"][^'"]*tempo\//,name);}
});
