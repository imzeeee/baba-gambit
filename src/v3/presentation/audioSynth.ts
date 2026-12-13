import type {AudioRenderer,AudioSceneId,AudioVoice} from './audioTypes';
import {BgmEngine} from '../../audio/bgmEngine';
import {DEFAULT_BGM_CONTEXT,normalizeBgmContext,type BgmStoryContext,type BgmCue} from '../../audio/bgmScore';
/** Browser primitives are created only after unlock(), never during module evaluation or SSR. */
export class WebAudioRenderer implements AudioRenderer {
  private context?:AudioContext;
  private bgm?:GainNode;
  private sfx?:GainNode;
  private levels={bgm:0,sfx:0};
  private voices=new Set<AudioVoice>();
  private heartTimers=new Set<ReturnType<typeof setTimeout>>();
  private music?:BgmEngine;private cueVoice?:BgmEngine;private story:BgmStoryContext={...DEFAULT_BGM_CONTEXT};private hidden=false;
  private visibilityTimer?:ReturnType<typeof setTimeout>;private cueIds=new Set<string>();
  private playedCueCount=0;private lastCue:BgmCue=null;private lastCueId?:string;
  constructor(private createContext:()=>AudioContext|undefined=()=>{
    if(typeof window==='undefined')return;
    const Constructor=window.AudioContext??(window as Window&{webkitAudioContext?:typeof AudioContext}).webkitAudioContext;
    return Constructor?new Constructor():undefined;
  },private load:((url:string)=>Promise<ArrayBuffer>)=async url=>{const response=await fetch(url);if(!response.ok)throw new Error('Unavailable audio');return response.arrayBuffer();}){}
  async unlock():Promise<boolean>{
    try{
      if(!this.context){const context=this.createContext();if(!context)return false;this.context=context;this.bgm=context.createGain();this.sfx=context.createGain();this.bgm.gain.value=this.levels.bgm;this.sfx.gain.value=this.levels.sfx;this.bgm.connect(context.destination);this.sfx.connect(context.destination);}
      if(this.hidden)return false;if(this.context.state==='suspended')await this.context.resume();
      return this.context.state==='running';
    }catch{return false;}
  }
  setLevels(bgm:number,sfx:number,immediate=false){
    this.levels={bgm,sfx};if(sfx===0){for(const timer of this.heartTimers)clearTimeout(timer);this.heartTimers.clear();}if(!this.context)return;
    for(const [node,value]of [[this.bgm,bgm],[this.sfx,sfx]] as const){if(!node)continue;try{const now=this.context.currentTime;node.gain.cancelScheduledValues(now);node.gain.setValueAtTime(node.gain.value,now);node.gain.linearRampToValueAtTime(value,now+(immediate?.006:.16));}catch{/* Suspended or removed audio devices are harmless. */}}
    this.applyStoryCue();
  }
  setStoryContext(value:BgmStoryContext){this.story=normalizeBgmContext(value);this.music?.setStage(this.story.stage);this.applyStoryCue();}
  getMusicStatus(){return {...(this.music?.getStatus()??{stage:this.story.stage,running:false,bpm:106}),playedCueCount:this.playedCueCount,lastCue:this.lastCue,lastCueId:this.lastCueId};}
  private applyStoryCue(){const {cue,cueId}=this.story,key=cueId??cue;if(!cue||!key||this.hidden||this.levels.bgm<=0||!this.music||!this.context||!this.bgm||this.cueIds.has(key))return;this.cueIds.add(key);if(this.cueIds.size>64)this.cueIds.delete(this.cueIds.values().next().value!);this.cueVoice??=new BgmEngine(this.context,this.bgm);this.cueVoice.cue(cue,key);this.playedCueCount++;this.lastCue=cue;this.lastCueId=key;}
  setVisibility(hidden:boolean){this.hidden=hidden;if(this.visibilityTimer!==undefined)clearTimeout(this.visibilityTimer);this.visibilityTimer=undefined;this.music?.setSuspended(hidden);const context=this.context;if(!context)return;
    if(hidden){this.visibilityTimer=setTimeout(()=>{this.visibilityTimer=undefined;if(this.hidden)try{void context.suspend().catch(()=>undefined);}catch{}},190);(this.visibilityTimer as unknown as {unref?:()=>void}).unref?.();}
    else try{void context.resume().then(()=>{if(!this.hidden)this.music?.setSuspended(false);}).catch(()=>undefined);}catch{}
  }
  getSfxOutput(){return this.context&&this.sfx&&this.context.state==='running'?{context:this.context,bus:this.sfx}:undefined;}
  private pulse(destination:AudioNode,hz:number,duration:number,gain:number,type:OscillatorType='sine',endHz=hz){
    const c=this.context;if(!c||c.state!=='running')return;
    try{const osc=c.createOscillator(),envelope=c.createGain(),low=c.createBiquadFilter(),now=c.currentTime;osc.type=type;osc.frequency.setValueAtTime(hz,now);osc.frequency.exponentialRampToValueAtTime(Math.max(1,endHz),now+duration);low.type='lowpass';low.frequency.value=type==='sine'?850:1200;envelope.gain.setValueAtTime(0,now);envelope.gain.linearRampToValueAtTime(gain,now+.012);envelope.gain.exponentialRampToValueAtTime(.0001,now+duration);osc.connect(low);low.connect(envelope);envelope.connect(destination);osc.onended=()=>{osc.disconnect();low.disconnect();envelope.disconnect();};osc.start(now);osc.stop(now+duration+.025);}catch{/* No gameplay state is coupled to sound. */}
  }
  synth(scene:AudioSceneId):AudioVoice {
    const c=this.context,master=this.bgm;if(!c||!master)return {stop:()=>undefined};
    const bus=c.createGain();bus.gain.value=0;bus.connect(master);try{bus.gain.setValueAtTime(0,c.currentTime);bus.gain.linearRampToValueAtTime(1,c.currentTime+.4);}catch{}
    const engine=new BgmEngine(c,bus,{scene,stage:this.story.stage});this.music=engine;engine.start();engine.setSuspended(this.hidden);this.applyStoryCue();
    let stopped=false;const voice:AudioVoice={stop:(fade=.38)=>{if(stopped)return;stopped=true;engine.stop(fade);if(this.music===engine)this.music=undefined;try{bus.gain.cancelScheduledValues(c.currentTime);bus.gain.setValueAtTime(bus.gain.value,c.currentTime);bus.gain.linearRampToValueAtTime(0,c.currentTime+Math.max(.015,fade));}catch{}const timer=setTimeout(()=>{try{engine.dispose();bus.disconnect();}catch{}this.voices.delete(voice);},Math.max(10,fade*1000+120));(timer as unknown as {unref?:()=>void}).unref?.();}};
    this.voices.add(voice);return voice;
  }
  async external(path:string):Promise<AudioVoice|null>{
    const c=this.context,master=this.bgm;if(!c||!master||typeof path!=='string'||!path.trim())return null;
    try{const url=typeof document==='undefined'?path:new URL(path.replace(/^\/+/,''),document.baseURI).href,data=await this.load(url),buffer=await c.decodeAudioData(data);const source=c.createBufferSource(),bus=c.createGain();source.buffer=buffer;source.loop=true;bus.gain.value=0;source.connect(bus);bus.connect(master);source.start();bus.gain.setTargetAtTime(.7,c.currentTime,.25);let stopped=false;const voice:AudioVoice={stop:(fade=.35)=>{if(stopped)return;stopped=true;try{bus.gain.setTargetAtTime(0,c.currentTime,Math.max(.01,fade/4));source.stop(c.currentTime+Math.max(.02,fade));}catch{}source.onended=()=>{try{source.disconnect();bus.disconnect();}catch{}this.voices.delete(voice);};}};this.voices.add(voice);return voice;}catch{return null;}
  }
  heartbeat(pressure:number,heavy=false){const output=this.getSfxOutput();if(!output)return;if(heavy){for(const timer of this.heartTimers)clearTimeout(timer);this.heartTimers.clear();}this.pulse(output.bus,heavy?52:63,heavy?.45:.105,heavy?.4:.055,'sine',heavy?30:43);if(!heavy){const timer=setTimeout(()=>{this.heartTimers.delete(timer);if(this.levels.sfx>0)this.pulse(output.bus,57,.09,.038,'sine',39);},Math.round((.18-pressure*.065)*1000));this.heartTimers.add(timer);(timer as unknown as {unref?:()=>void}).unref?.();}}
  dispose(){if(this.visibilityTimer!==undefined)clearTimeout(this.visibilityTimer);this.visibilityTimer=undefined;for(const timer of this.heartTimers)clearTimeout(timer);this.heartTimers.clear();this.music?.dispose();this.music=undefined;this.cueVoice?.dispose();this.cueVoice=undefined;for(const voice of this.voices)voice.stop(0);this.voices.clear();try{void this.context?.close().catch(()=>undefined);}catch{}this.context=undefined;this.bgm=undefined;this.sfx=undefined;}
}
