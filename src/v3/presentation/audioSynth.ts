import type {AudioRenderer,AudioSceneId,AudioVoice} from './audioTypes';

interface SceneScore {bpm:number;notes:readonly number[];bass:number;wave:OscillatorType;air:number}
const SCORES:Record<AudioSceneId,SceneScore>={
  daily_tension:{bpm:54,notes:[110,0,82.41,0,110,0,73.42,0],bass:55,wave:'triangle',air:.007},
  main_match_cool:{bpm:86,notes:[130.81,196,164.81,0,130.81,0,146.83,196],bass:65.41,wave:'triangle',air:.004},
  high_stakes_dm:{bpm:128,notes:[146.83,155.56,220,0,146.83,233.08,220,155.56],bass:49,wave:'triangle',air:.014},
  night_shadow:{bpm:42,notes:[55,0,0,58.27,0,0,49,0],bass:36.71,wave:'sine',air:.016},
  reversal_climax:{bpm:114,notes:[196,246.94,293.66,392,329.63,293.66,246.94,392],bass:65.41,wave:'triangle',air:.009},
};
/** Browser primitives are created only after unlock(), never during module evaluation or SSR. */
export class WebAudioRenderer implements AudioRenderer {
  private context?:AudioContext;
  private bgm?:GainNode;
  private sfx?:GainNode;
  private levels={bgm:0,sfx:0};
  private voices=new Set<AudioVoice>();
  private heartTimers=new Set<ReturnType<typeof setTimeout>>();
  constructor(private createContext:()=>AudioContext|undefined=()=>{
    if(typeof window==='undefined')return;
    const Constructor=window.AudioContext??(window as Window&{webkitAudioContext?:typeof AudioContext}).webkitAudioContext;
    return Constructor?new Constructor():undefined;
  },private load:((url:string)=>Promise<ArrayBuffer>)=async url=>{const response=await fetch(url);if(!response.ok)throw new Error('Unavailable audio');return response.arrayBuffer();}){}
  async unlock():Promise<boolean>{
    try{
      if(!this.context){const context=this.createContext();if(!context)return false;this.context=context;this.bgm=context.createGain();this.sfx=context.createGain();this.bgm.gain.value=this.levels.bgm;this.sfx.gain.value=this.levels.sfx;this.bgm.connect(context.destination);this.sfx.connect(context.destination);}
      if(this.context.state==='suspended')await this.context.resume();
      return this.context.state==='running';
    }catch{return false;}
  }
  setLevels(bgm:number,sfx:number,immediate=false){
    this.levels={bgm,sfx};if(sfx===0){for(const timer of this.heartTimers)clearTimeout(timer);this.heartTimers.clear();}if(!this.context)return;
    for(const [node,value]of [[this.bgm,bgm],[this.sfx,sfx]] as const){if(!node)continue;try{const now=this.context.currentTime;node.gain.cancelScheduledValues(now);if(immediate)node.gain.setValueAtTime(value,now);else node.gain.setTargetAtTime(value,now,.08);}catch{/* Suspended or removed audio devices are harmless. */}}
  }
  getSfxOutput(){return this.context&&this.sfx&&this.context.state==='running'?{context:this.context,bus:this.sfx}:undefined;}
  private pulse(destination:AudioNode,hz:number,duration:number,gain:number,type:OscillatorType='sine',endHz=hz){
    const c=this.context;if(!c||c.state!=='running')return;
    try{const osc=c.createOscillator(),envelope=c.createGain(),low=c.createBiquadFilter(),now=c.currentTime;osc.type=type;osc.frequency.setValueAtTime(hz,now);osc.frequency.exponentialRampToValueAtTime(Math.max(1,endHz),now+duration);low.type='lowpass';low.frequency.value=type==='sine'?850:1200;envelope.gain.setValueAtTime(0,now);envelope.gain.linearRampToValueAtTime(gain,now+.012);envelope.gain.exponentialRampToValueAtTime(.0001,now+duration);osc.connect(low);low.connect(envelope);envelope.connect(destination);osc.onended=()=>{osc.disconnect();low.disconnect();envelope.disconnect();};osc.start(now);osc.stop(now+duration+.025);}catch{/* No gameplay state is coupled to sound. */}
  }
  private air(destination:AudioNode,duration:number,volume:number,frequency=480){
    const c=this.context;if(!c||c.state!=='running')return;
    try{const buffer=c.createBuffer(1,Math.ceil(c.sampleRate*duration),c.sampleRate),samples=buffer.getChannelData(0);let random=123456789;for(let i=0;i<samples.length;i++){random=(Math.imul(random,1664525)+1013904223)>>>0;samples[i]=(random/0xffffffff*2-1)*(1-i/samples.length);}
      const source=c.createBufferSource(),filter=c.createBiquadFilter(),envelope=c.createGain();source.buffer=buffer;filter.type='bandpass';filter.frequency.value=frequency;filter.Q.value=.6;envelope.gain.value=volume;source.connect(filter);filter.connect(envelope);envelope.connect(destination);source.onended=()=>{source.disconnect();filter.disconnect();envelope.disconnect();};source.start();
    }catch{/* Silent fallback is sufficient on unsupported outputs. */}
  }
  synth(scene:AudioSceneId):AudioVoice {
    const c=this.context,master=this.bgm;if(!c||!master)return {stop:()=>undefined};
    const bus=c.createGain(),score=SCORES[scene];bus.gain.value=0;bus.connect(master);try{bus.gain.setTargetAtTime(1,c.currentTime,.24);}catch{}
    let index=0,stopped=false;const timers=new Set<ReturnType<typeof setTimeout>>();
    const tick=()=>{if(stopped)return;const note=score.notes[index%score.notes.length]!;if(note)this.pulse(bus,note,.3,scene==='reversal_climax'?.09:.055,score.wave);if(index%4===0)this.pulse(bus,score.bass,Math.min(1.1,120/score.bpm),.1,'sine');if(index%2===0)this.air(bus,.07,score.air,scene==='night_shadow'?120:scene==='high_stakes_dm'?650:380);if(scene==='daily_tension')this.pulse(bus,index%2===0?420:330,.018,.023,'triangle');if(scene==='high_stakes_dm')this.pulse(bus,85,.1,.065,'sine',38);index++;const timer=setTimeout(()=>{timers.delete(timer);tick();},60000/score.bpm/2);timers.add(timer);};tick();
    const voice:AudioVoice={stop:(fade=.38)=>{if(stopped)return;stopped=true;for(const t of timers)clearTimeout(t);timers.clear();try{bus.gain.cancelScheduledValues(c.currentTime);bus.gain.setTargetAtTime(0,c.currentTime,Math.max(.015,fade/4));}catch{}const timer=setTimeout(()=>{try{bus.disconnect();}catch{}this.voices.delete(voice);},Math.max(10,fade*1000));(timer as unknown as {unref?:()=>void}).unref?.();}};
    this.voices.add(voice);return voice;
  }
  async external(path:string):Promise<AudioVoice|null>{
    const c=this.context,master=this.bgm;if(!c||!master||typeof path!=='string'||!path.trim())return null;
    try{const url=typeof document==='undefined'?path:new URL(path.replace(/^\/+/,''),document.baseURI).href,data=await this.load(url),buffer=await c.decodeAudioData(data);const source=c.createBufferSource(),bus=c.createGain();source.buffer=buffer;source.loop=true;bus.gain.value=0;source.connect(bus);bus.connect(master);source.start();bus.gain.setTargetAtTime(.7,c.currentTime,.25);let stopped=false;const voice:AudioVoice={stop:(fade=.35)=>{if(stopped)return;stopped=true;try{bus.gain.setTargetAtTime(0,c.currentTime,Math.max(.01,fade/4));source.stop(c.currentTime+Math.max(.02,fade));}catch{}source.onended=()=>{try{source.disconnect();bus.disconnect();}catch{}this.voices.delete(voice);};}};this.voices.add(voice);return voice;}catch{return null;}
  }
  heartbeat(pressure:number,heavy=false){const output=this.getSfxOutput();if(!output)return;if(heavy){for(const timer of this.heartTimers)clearTimeout(timer);this.heartTimers.clear();}this.pulse(output.bus,heavy?52:63,heavy?.45:.105,heavy?.4:.055,'sine',heavy?30:43);if(!heavy){const timer=setTimeout(()=>{this.heartTimers.delete(timer);if(this.levels.sfx>0)this.pulse(output.bus,57,.09,.038,'sine',39);},Math.round((.18-pressure*.065)*1000));this.heartTimers.add(timer);(timer as unknown as {unref?:()=>void}).unref?.();}}
  dispose(){for(const timer of this.heartTimers)clearTimeout(timer);this.heartTimers.clear();for(const voice of this.voices)voice.stop(0);this.voices.clear();try{void this.context?.close().catch(()=>undefined);}catch{}this.context=undefined;this.bgm=undefined;this.sfx=undefined;}
}
