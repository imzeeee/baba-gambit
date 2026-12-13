import {AUDIO_SCENES,AUDIO_TRACK_URLS,DEFAULT_AUDIO_PREFERENCES,readAudioPreferences,type AudioPreferences,type AudioRenderer,type AudioSceneId,type AudioVoice} from './audioTypes';
import {WebAudioRenderer} from './audioSynth';
import {DEFAULT_BGM_CONTEXT,normalizeBgmContext,type BgmStoryContext} from '../../audio/bgmScore';
export {AUDIO_TRACK_URLS} from './audioTypes';
export type {AudioSceneId,AudioPreferences} from './audioTypes';
export interface AudioClock {set:(callback:()=>void,delay:number)=>unknown;clear:(id:unknown)=>void}
const clock:AudioClock={set:(callback,delay)=>{const id=setTimeout(callback,delay);(id as unknown as {unref?:()=>void}).unref?.();return id;},clear:id=>clearTimeout(id as ReturnType<typeof setTimeout>)};
export interface AudioDirectorOptions {renderer?:AudioRenderer;clock?:AudioClock;tracks?:Partial<Record<AudioSceneId,string>>}
export class AudioDirector {
  private renderer:AudioRenderer;private clock:AudioClock;private tracks:Partial<Record<AudioSceneId,string>>;
  private preferences={...DEFAULT_AUDIO_PREFERENCES};private scene:AudioSceneId|null=null;private unlocked=false;private unlocking:Promise<boolean>|null=null;private active:AudioVoice|null=null;private generation=0;
  private tokens=new Map<string,unknown>();private serial=0;private pressure=0;private heartbeatTimer:unknown;private externalState:'none'|'loading'|'ready'|'fallback'='none';
  private story:BgmStoryContext={...DEFAULT_BGM_CONTEXT};private hidden=false;
  constructor(options:AudioDirectorOptions={}){this.renderer=options.renderer??new WebAudioRenderer();this.clock=options.clock??clock;this.tracks=options.tracks??AUDIO_TRACK_URLS;this.applyLevels();}
  private applyLevels(immediate=false){const p=this.preferences;this.renderer.setLevels(!this.hidden&&p.soundEnabled&&p.bgmEnabled&&this.tokens.size===0 ? .15*p.bgmVolume*(this.story.ducked?.3:1) : 0,!this.hidden&&p.soundEnabled&&p.sfxEnabled ? .19*p.sfxVolume : 0,immediate);}
  getStatus(){return {scene:this.scene,unlocked:this.unlocked,silenced:this.tokens.size>0,silenceCount:this.tokens.size,externalState:this.externalState,pressure:this.pressure,bpm:Math.round(65+75*this.pressure),preferences:{...this.preferences},stage:this.story.stage,ducked:this.story.ducked,hidden:this.hidden,music:this.renderer.getMusicStatus?.()};}
  getSfxOutput(){return !this.hidden&&this.preferences.soundEnabled&&this.preferences.sfxEnabled&&this.preferences.sfxVolume>0?this.renderer.getSfxOutput?.():undefined;}
  setStoryContext(value:Partial<BgmStoryContext>){const next=normalizeBgmContext(value);this.story=next;this.renderer.setStoryContext?.(next);this.applyLevels();}
  setVisibility(hidden:boolean){if(typeof hidden!=='boolean'||hidden===this.hidden)return;this.hidden=hidden;this.renderer.setVisibility?.(hidden);this.applyLevels();if(!hidden&&this.unlocked&&!this.active)this.restartScene();this.scheduleHeartbeat();}
  setSettings(value:unknown){const before=this.preferences;this.preferences=readAudioPreferences(value);this.applyLevels(!this.preferences.soundEnabled);if(this.unlocked&&(!this.preferences.soundEnabled||!this.preferences.bgmEnabled||!this.preferences.bgmVolume)){this.generation++;this.active?.stop();this.active=null;}else if(this.unlocked&&(before.soundEnabled!==this.preferences.soundEnabled||before.bgmEnabled!==this.preferences.bgmEnabled||!before.bgmVolume&&this.preferences.bgmVolume>0))this.restartScene();this.scheduleHeartbeat();}
  async unlock(){if(this.unlocking)return this.unlocking;if(!this.preferences.soundEnabled||this.hidden)return false;const first=!this.unlocked;
    this.unlocking=this.renderer.unlock().then(ok=>{this.unlocked=ok;this.unlocking=null;if(ok){this.applyLevels();if(first||!this.active)this.restartScene();this.scheduleHeartbeat();}return ok;}).catch(()=>{this.unlocking=null;return false;});return this.unlocking;
  }
  setScene(scene:AudioSceneId|null){if(scene!==null&&!AUDIO_SCENES.includes(scene))return;if(this.scene===scene)return;this.scene=scene;this.restartScene();}
  private restartScene(){this.generation++;const generation=this.generation;this.active?.stop();this.active=null;this.externalState='none';if(!this.unlocked||this.hidden||!this.scene||!this.preferences.soundEnabled||!this.preferences.bgmEnabled||this.preferences.bgmVolume===0)return;
    try{this.active=this.renderer.synth(this.scene);}catch{this.externalState='fallback';return;}const url=this.tracks[this.scene];if(!url)return;this.externalState='loading';
    void this.renderer.external(url).then(voice=>{if(generation!==this.generation){voice?.stop(0);return;}if(!voice){this.externalState='fallback';return;}this.active?.stop();this.active=voice;this.externalState='ready';}).catch(()=>{if(generation===this.generation)this.externalState='fallback';});
  }
  beginSilence(token=`reveal-${++this.serial}`,durationMs=1500){if(this.tokens.has(token))return token;const timer=this.clock.set(()=>this.endSilence(token),Math.max(300,Math.min(3000,durationMs))+250);this.tokens.set(token,timer);this.applyLevels(true);if(!this.hidden&&this.preferences.soundEnabled&&this.preferences.sfxEnabled&&this.preferences.sfxVolume>0&&this.unlocked&&this.tokens.size===1)this.renderer.heartbeat(1,true);this.scheduleHeartbeat();return token;}
  endSilence(token:string){const timer=this.tokens.get(token);if(timer===undefined)return;this.clock.clear(timer);this.tokens.delete(token);this.applyLevels();this.scheduleHeartbeat();}
  clearSilences(){for(const timer of this.tokens.values())this.clock.clear(timer);this.tokens.clear();this.applyLevels();this.scheduleHeartbeat();}
  setPressure(value:number){this.pressure=typeof value==='number'&&Number.isFinite(value)?Math.max(0,Math.min(1,value)):0;this.scheduleHeartbeat();}
  private scheduleHeartbeat(){if(this.heartbeatTimer!==undefined){this.clock.clear(this.heartbeatTimer);this.heartbeatTimer=undefined;}if(this.hidden||!this.unlocked||this.tokens.size||this.pressure<.45||!this.preferences.soundEnabled||!this.preferences.sfxEnabled||this.preferences.sfxVolume===0)return;const tick=()=>{this.renderer.heartbeat(this.pressure);this.heartbeatTimer=this.clock.set(tick,60000/(65+this.pressure*75));};this.heartbeatTimer=this.clock.set(tick,60000/(65+this.pressure*75));}
  dispose(){this.generation++;this.active?.stop(0);this.active=null;this.clearSilences();if(this.heartbeatTimer!==undefined)this.clock.clear(this.heartbeatTimer);this.heartbeatTimer=undefined;this.unlocked=false;this.renderer.dispose();}
}
export const audioDirector=new AudioDirector();
export const setAudioScene=(scene:AudioSceneId|null)=>audioDirector.setScene(scene);
export const updateAudioSettings=(settings:AudioPreferences)=>audioDirector.setSettings(settings);
export const beginRevealSilence=(token?:string,durationMs=1500)=>audioDirector.beginSilence(token,durationMs);
export const endRevealSilence=(token:string)=>audioDirector.endSilence(token);
export const setAudioPressure=(pressure:number)=>audioDirector.setPressure(pressure);
export const getAudioStatus=()=>audioDirector.getStatus();
