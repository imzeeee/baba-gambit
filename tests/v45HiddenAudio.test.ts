import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {BgmEngine} from '../src/audio/bgmEngine';
import {ENDING_MUSIC,normalizeBgmContext,midiFrequency,type HiddenBgmCue} from '../src/audio/bgmScore';
import {WebAudioRenderer} from '../src/v3/presentation/audioSynth';

class Parameter {value=0;events:{value:number;time:number}[]=[];setValueAtTime(value:number,time:number){this.value=value;this.events.push({value,time});}linearRampToValueAtTime(value:number,time:number){this.value=value;this.events.push({value,time});}exponentialRampToValueAtTime(value:number,time:number){this.value=value;this.events.push({value,time});}cancelScheduledValues(){} }
class Node {connections:unknown[]=[];connect(other:unknown){this.connections.push(other);}disconnect(){} }
class Gain extends Node{gain=new Parameter();}
class Source extends Node{onended:(()=>void)|null=null;starts:number[]=[];stops:number[]=[];start(t=0){this.starts.push(t);}stop(t=0){this.stops.push(t);} }
class Oscillator extends Source{type='sine';frequency=new Parameter();}
class Context {
 currentTime=3;state='running';sampleRate=8000;destination=new Node();oscillators:Oscillator[]=[];gains:Gain[]=[];
 createGain(){const node=new Gain();this.gains.push(node);return node;}createOscillator(){const node=new Oscillator();this.oscillators.push(node);return node;}
 createBiquadFilter(){return Object.assign(new Node(),{type:'lowpass',frequency:new Parameter(),Q:new Parameter()});}
 createBuffer(_channels:number,length:number){return {getChannelData:()=>new Float32Array(length)};}createBufferSource(){return Object.assign(new Source(),{buffer:undefined as unknown});}
 async resume(){this.state='running';}async suspend(){this.state='suspended';}async close(){this.state='closed';}
}
const cues:HiddenBgmCue[]=['uprising','forgotten_root','speedrun_fries'];
for(const cue of cues)test(`v4.5 ${cue} is a distinct complete Web Audio cadence, scheduled once per scene receipt`,()=>{
 const score=ENDING_MUSIC[cue],context=new Context(),bus=context.createGain(),engine=new BgmEngine(context as unknown as AudioContext,bus as unknown as GainNode);
 assert.equal(normalizeBgmContext({stage:2,ducked:true,cue,cueId:'a'}).cue,cue);assert.equal(score.notes.length,16);assert.ok(score.notes.includes(0 as never));
 engine.cue(cue,'scene-a');const size=context.oscillators.length;assert.ok(size>12);assert.ok(context.oscillators.every(o=>o.starts[0]!>context.currentTime));
 assert.equal(context.oscillators[0]!.frequency.events[0]!.value,midiFrequency(score.notes[0]!));assert.ok(context.oscillators.some(o=>o.type===score.voice));
 assert.ok(Math.max(...context.oscillators.map(o=>o.stops[0]!))-context.currentTime>3);
 engine.cue(cue,'scene-a');assert.equal(context.oscillators.length,size);engine.cue(cue,'scene-b');assert.equal(context.oscillators.length,2*size);engine.dispose();
});
test('v4.5 hidden music changes tempo, melody and timbre for each ending without external resources',()=>{
 assert.equal(ENDING_MUSIC.uprising.bpm,120);assert.equal(ENDING_MUSIC.forgotten_root.bpm,72);assert.equal(ENDING_MUSIC.speedrun_fries.voice,'sawtooth');
 assert.equal(new Set(cues.map(c=>JSON.stringify(ENDING_MUSIC[c].notes))).size,3);
 for(const file of ['src/audio/bgmScore.ts','src/audio/bgmEngine.ts'])assert.doesNotMatch(readFileSync(file,'utf8'),/Math\.random|rngSeed|useSeasonStore|localStorage|new Audio\(|fetch\(|\.mp3|\.wav/);
});
test('v4.5 hidden cadence shares the renderer context and independent BGM bus, survives line updates and ordinary voice transitions',async()=>{
 const context=new Context();let contexts=0,loads=0;const renderer=new WebAudioRenderer(()=>{contexts++;return context as unknown as AudioContext;},async()=>{loads++;return new ArrayBuffer(0);});
 renderer.setLevels(.06,.15);await renderer.unlock();const voice=renderer.synth('daily_tension'),beforeCue=context.oscillators.length;
 renderer.setStoryContext({stage:2,ducked:true,cue:'forgotten_root',cueId:'hidden-root'});
 const count=context.oscillators.length,tails=context.oscillators.slice(beforeCue),stops=tails.map(s=>s.stops.slice());
 renderer.setStoryContext({stage:2,ducked:true,cue:'forgotten_root',cueId:'hidden-root'});assert.equal(context.oscillators.length,count);
 renderer.setStoryContext({stage:2,ducked:true,cue:null});voice.stop(0);renderer.synth('reversal_climax');assert.deepEqual(tails.map(s=>s.stops),stops);
 assert.equal(contexts,1);assert.equal(loads,0);assert.equal(renderer.getSfxOutput()?.context,context);renderer.dispose();
});
test('v4.5 muting BGM defers an unplayed ending cadence until BGM returns and leaves SFX available',async()=>{
 const context=new Context(),renderer=new WebAudioRenderer(()=>context as unknown as AudioContext);renderer.setLevels(0,.2);await renderer.unlock();renderer.synth('daily_tension');
 renderer.setStoryContext({stage:2,ducked:true,cue:'speedrun_fries',cueId:'fries'});const before=context.oscillators.length;assert.ok(renderer.getSfxOutput());
 renderer.setLevels(.03,.2);assert.ok(context.oscillators.length>before);const after=context.oscillators.length;renderer.setLevels(.04,.2);assert.equal(context.oscillators.length,after);renderer.dispose();
});
