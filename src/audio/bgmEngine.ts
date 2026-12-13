import type {AudioSceneId} from '../v3/presentation/audioTypes';
import {BGM_LOOKAHEAD_SECONDS,BGM_SCHEDULER_MS,WARM_BPM,ENDING_MUSIC,isHiddenBgmCue,bassNote,melodyNote,midiFrequency,swingStepSeconds,type BgmStage,type BgmCue} from './bgmScore';
export interface BgmClock {set:(callback:()=>void,delayMs:number)=>unknown;clear:(timer:unknown)=>void}
const clock:BgmClock={set:(callback,delay)=>{const timer=setTimeout(callback,delay);(timer as unknown as {unref?:()=>void}).unref?.();return timer;},clear:timer=>clearTimeout(timer as ReturnType<typeof setTimeout>)};
export interface BgmScheduleReceipt {step:number;time:number;stage:BgmStage;melody:number}
/** Audio time owns the score. The JS timer only fills a short scheduling horizon. */
export class BgmEngine {
 private stages:GainNode[]=[];private active=new Map<BgmStage,number>();private stage:BgmStage=0;
 private timer:unknown;private cleanupTimer:unknown;private playing=false;private suspended=false;private stopped=false;
 private nextTime=0;private step=0;private scheduled=0;private voices=new Set<AudioScheduledSourceNode>();private noise?:AudioBuffer;private cueIds=new Set<string>();
 constructor(private context:AudioContext,private output:AudioNode,private options:{clock?:BgmClock;scene?:AudioSceneId;stage?:BgmStage;onSchedule?:(receipt:BgmScheduleReceipt)=>void}={}){
  this.stage=options.stage??0;for(let i=0;i<3;i++){const gain=context.createGain();gain.gain.value=i===this.stage?1:0;gain.connect(output);this.stages.push(gain);}this.active.set(this.stage,Infinity);
 }
 private get clock(){return this.options.clock??clock;}
 getStatus(){return {stage:this.stage,bpm:WARM_BPM,step:this.step,scheduledSteps:this.scheduled,running:this.playing&&!this.suspended&&!this.stopped,lookaheadSeconds:BGM_LOOKAHEAD_SECONDS};}
 start(){if(this.stopped||this.playing)return;this.playing=true;this.nextTime=this.context.currentTime+.035;this.pump();}
 setStage(stage:BgmStage){if(this.stopped||stage===this.stage)return;const now=this.context.currentTime;this.active.set(this.stage,now+.9);this.stage=stage;this.active.set(stage,Infinity);
  this.stages.forEach((bus,index)=>{try{bus.gain.cancelScheduledValues(now);bus.gain.setValueAtTime(bus.gain.value,now);bus.gain.linearRampToValueAtTime(index===stage?1:0,now+.8);}catch{/* Disconnected devices remain silent. */}});
 }
 setSuspended(value:boolean){if(this.stopped||this.suspended===value)return;this.suspended=value;if(this.timer!==undefined)this.clock.clear(this.timer);this.timer=undefined;if(!value&&this.playing){this.nextTime=this.context.currentTime+.035;this.pump();}}
 private pump=()=>{
  this.timer=undefined;if(!this.playing||this.stopped||this.suspended)return;
  const now=this.context.currentTime;if(this.nextTime<now-.2)this.nextTime=now+.035;
  let budget=0;while(this.nextTime<now+BGM_LOOKAHEAD_SECONDS&&budget++<32){
   for(const [stage,until]of this.active){if(until<this.nextTime){this.active.delete(stage);continue;}this.schedule(stage,this.step,this.nextTime);}
   this.nextTime+=swingStepSeconds(this.step);this.step=(this.step+1)%64;this.scheduled++;
  }
  this.timer=this.clock.set(this.pump,BGM_SCHEDULER_MS);
 };
 private track<T extends AudioScheduledSourceNode>(node:T,nodes:AudioNode[]){this.voices.add(node);node.onended=()=>{this.voices.delete(node);for(const n of [node,...nodes])try{n.disconnect();}catch{}};}
 private tone(bus:AudioNode,hz:number,time:number,duration:number,volume:number,type:OscillatorType='sine',endHz=hz){
  try{const c=this.context,source=c.createOscillator(),gain=c.createGain(),filter=c.createBiquadFilter();source.type=type;source.frequency.setValueAtTime(hz,time);if(endHz!==hz)source.frequency.exponentialRampToValueAtTime(endHz,time+duration);filter.type='lowpass';filter.frequency.value=type==='triangle'?1100:2200;
   gain.gain.setValueAtTime(0,time);gain.gain.linearRampToValueAtTime(volume,time+.012);gain.gain.exponentialRampToValueAtTime(.0001,time+duration);source.connect(filter);filter.connect(gain);gain.connect(bus);this.track(source,[gain,filter]);source.start(time);source.stop(time+duration+.025);
  }catch{/* Unsupported Web Audio implementations degrade without touching gameplay. */}
 }
 private brush(bus:AudioNode,time:number,volume:number){
  try{const c=this.context;if(!this.noise){this.noise=c.createBuffer(1,Math.ceil(c.sampleRate*.06),c.sampleRate);const data=this.noise.getChannelData(0);let state=4409;for(let i=0;i<data.length;i++){state=(Math.imul(state,1664525)+1013904223)>>>0;data[i]=(state/0xffffffff*2-1)*(1-i/data.length);}}
   const source=c.createBufferSource(),filter=c.createBiquadFilter(),gain=c.createGain();source.buffer=this.noise;filter.type='bandpass';filter.frequency.value=650;filter.Q.value=.45;gain.gain.setValueAtTime(0,time);gain.gain.linearRampToValueAtTime(volume,time+.006);gain.gain.exponentialRampToValueAtTime(.0001,time+.06);source.connect(filter);filter.connect(gain);gain.connect(bus);this.track(source,[filter,gain]);source.start(time);source.stop(time+.065);
  }catch{/* No noisy fallback on unsupported devices. */}
 }
 private schedule(stage:BgmStage,step:number,time:number){
  const bus=this.stages[stage]!;const melody=melodyNote(stage,step);this.options.onSchedule?.({stage,step,time,melody});
  if(stage===2){
   if(step%4===0){this.tone(bus,52,time,.22,.18,'sine',38);this.tone(bus,47,time+.15,.17,.10,'sine',35);}
   if(step%16===0){this.tone(bus,73.42,time,4.3,.055);this.tone(bus,110,time,4.0,.024);this.tone(bus,146.83,time,3.8,.010);}return;
  }
  if(melody){const hz=midiFrequency(melody);this.tone(bus,hz,time,.33,.105);this.tone(bus,hz*3.98,time,.12,.018);}
  if(step%4===0)this.tone(bus,midiFrequency(bassNote(stage,step)),time,.47,.14,'triangle');
  if(step%4===2)this.brush(bus,time,this.options.scene==='night_shadow'?.007:.014);
  if(stage===1){if(step%16===0){this.tone(bus,43.65,time,4.4,.045);this.tone(bus,65.41,time,4.2,.015);}if(step%8===7)this.tone(bus,98,time,.16,.04,'triangle');}
 }
 cue(cue:BgmCue,id?:string){if(this.stopped||!cue)return;const key=id??cue;if(this.cueIds.has(key))return;this.cueIds.add(key);if(this.cueIds.size>64)this.cueIds.delete(this.cueIds.values().next().value!);
  const now=this.context.currentTime+.025;
  if(cue==='reversal'){this.tone(this.output,49,now,.48,.22,'triangle',32);[60,63,67,66,72].forEach((note,index)=>this.tone(this.output,midiFrequency(note),now+.28+index*.18,.26,.085));}
  else if(isHiddenBgmCue(cue)){
   const score=ENDING_MUSIC[cue],eighth=60/score.bpm/2;
   score.notes.forEach((note,index)=>{
    const time=now+index*eighth;
    if(note){this.tone(this.output,midiFrequency(note),time,score.duration,score.volume,score.voice);
     if(cue==='uprising')this.tone(this.output,midiFrequency(note-12),time,.22,.035,'triangle');
     if(cue==='speedrun_fries')this.tone(this.output,midiFrequency(note)*2,time,.15,.012,'triangle');
    }
    if(index%4===0)this.tone(this.output,midiFrequency(score.bass[index/4]!),time,cue==='forgotten_root'?1.6:.36,.065,'triangle');
    if(cue==='uprising'&&index%2===1)this.brush(this.output,time,.017);
   });
  }
  else [67,64,60,55,48].forEach((note,index)=>this.tone(this.output,midiFrequency(note),now+index*.17,.25,.075,'triangle'));
 }
 stop(fade=.38){if(this.stopped)return;this.stopped=true;this.playing=false;if(this.timer!==undefined)this.clock.clear(this.timer);this.timer=undefined;const now=this.context.currentTime,seconds=Math.max(.015,fade);
  for(const bus of this.stages)try{bus.gain.cancelScheduledValues(now);bus.gain.setValueAtTime(bus.gain.value,now);bus.gain.linearRampToValueAtTime(0,now+seconds);}catch{}
  for(const source of this.voices)try{source.stop(now+seconds+.03);}catch{}
  const cleanup=()=>{for(const bus of this.stages)try{bus.disconnect();}catch{}this.voices.clear();};
  if(fade===0)cleanup();else this.cleanupTimer=this.clock.set(cleanup,seconds*1000+100);
 }
 dispose(){this.stop(0);if(this.cleanupTimer!==undefined)this.clock.clear(this.cleanupTimer);for(const bus of this.stages)try{bus.disconnect();}catch{}for(const source of this.voices)try{source.stop();source.disconnect();}catch{}this.voices.clear();}
}
