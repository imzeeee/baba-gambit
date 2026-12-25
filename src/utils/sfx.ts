import {createSeededRng as deterministicFallback} from './rng';
const sfxNoise=deterministicFallback('sfx:noise');
import {audioDirector} from '../v3/presentation/audioDirector';
/** Retro sound effects synthesized locally. Audio is unlocked only by a user gesture. */
export type SfxName = 'pencil' | 'ceramicChip' | 'tableStamp' | 'plasticRustle' | 'fryerBuzz' | 'coldLightHum' | 'cutleryClink' | 'click' | 'chip' | 'card' | 'suspense' | 'reveal' | 'win' | 'lose' | 'error' | 'latch' | 'alarm' | 'override' | 'slap' | 'countdown' | 'collar' | 'impact' | 'breath';

let context: AudioContext | undefined;
let master: GainNode | undefined;
let lastHeartbeatAt = Number.NEGATIVE_INFINITY;
let lastPaperStepAt=Number.NEGATIVE_INFINITY;
/** Sparse, quiet paper steps use the existing SFX bus; no timer or game randomness. */
export function playPaperStep():boolean {
 if(!currentOutput()||!context||audioDirector.getStatus().silenced)return false;
 const now=context.currentTime;if(now-lastPaperStepAt<.18)return false;
 try{tone(185,.065,.016,'triangle',0,95);lastPaperStepAt=now;return true;}catch{return false;}
}
function currentOutput():boolean {const output=audioDirector.getSfxOutput();context=output?.context;master=output?.bus;return Boolean(context&&master&&context.state==='running');}

/** Browsers may block audio until the first click. Unsupported audio is harmless. */
export async function unlockAudio(): Promise<void> {
  if(typeof window==='undefined')return;
  await audioDirector.unlock();currentOutput();
}

export function setSoundEnabled(value: boolean): void {
  audioDirector.setSettings({...audioDirector.getStatus().preferences,soundEnabled:value});currentOutput();
}

/** A quiet two-pulse tell, not a background track. Never unlocks audio and never stacks. */
export function playHeartbeatCue(intensity:'uneasy'|'critical'='critical'):boolean {
  if(!currentOutput()||!context||audioDirector.getStatus().silenced||audioDirector.getStatus().pressure>=.45)return false;
  const now=context.currentTime;
  if(now-lastHeartbeatAt<2.2)return false;
  try {
    const gap=intensity==='critical'?.115:.16;
    tone(63,.105,.055,'sine',0,43);
    tone(57,.09,.038,'sine',gap,39);
    lastHeartbeatAt=now;
    return true;
  } catch {return false;}
}

function tone(
  frequency: number,
  duration: number,
  volume = 0.3,
  type: OscillatorType = 'square',
  offset = 0,
  endFrequency = frequency,
): void {
  if (!context || !master) return;
  const start = context.currentTime + offset;
  const oscillator = context.createOscillator();
  const envelope = context.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, start);
  oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, endFrequency), start + duration);
  envelope.gain.setValueAtTime(0, start);
  envelope.gain.linearRampToValueAtTime(volume, start + Math.min(0.006, duration / 4));
  envelope.gain.exponentialRampToValueAtTime(0.001, start + duration);
  oscillator.connect(envelope);
  envelope.connect(master);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.015);
  oscillator.onended = () => { oscillator.disconnect(); envelope.disconnect(); };
}

function noise(duration: number, offset = 0, volume = .16): void {
  if (!context || !master) return;
  const start = context.currentTime + offset;
  const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * duration), context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let index = 0; index < samples.length; index += 1) {
    samples[index] = (sfxNoise() * 2 - 1) * (1 - index / samples.length);
  }
  const source = context.createBufferSource();
  const filter = context.createBiquadFilter();
  const envelope = context.createGain();
  filter.type = 'highpass';
  filter.frequency.value = 1600;
  envelope.gain.setValueAtTime(volume, start);
  envelope.gain.exponentialRampToValueAtTime(0.001, start + duration);
  source.buffer = buffer;
  source.connect(filter);
  filter.connect(envelope);
  envelope.connect(master);
  source.start(start);
  source.onended = () => { source.disconnect(); filter.disconnect(); envelope.disconnect(); };
}

/** Does not create or resume a context, so effects cannot start without consent/gesture. */
export function playSfx(name: SfxName): void {
  if (audioDirector.getStatus().silenced || !currentOutput()) return;
  try {
    switch (name) {
      case 'pencil':
        // The hooked stroke of a pencilled question mark, followed by the dot.
        noise(.115,0,.055);noise(.065,.047,.038);noise(.033,.17,.049);break;
      case 'plasticRustle':
        noise(.18);noise(.12,.21);tone(42,.5,.045,'sine');break;
      case 'fryerBuzz':
        noise(.4);tone(86,.48,.12,'sawtooth',0,44);break;
      case 'coldLightHum':
        tone(60,.9,.05,'sine');tone(122,.8,.025,'triangle');break;
      case 'cutleryClink':
        tone(2100,.16,.12,'sine');tone(3150,.1,.055,'triangle',.07);tone(48,.35,.08,'sine',.2,35);break;
      case 'breath':
        tone(52,.45,.4,'sine',0,30);
        break;
      case 'impact':
        tone(73,.43,.58,'sine',0,25);noise(.09);tone(184,.09,.23,'triangle',0,80);
        break;
      case 'collar':
        tone(1560,.65,.085,'sine',0,1450);
        break;
      case 'slap':
        noise(.04);tone(120,.065,.4,'square',0,55);tone(340,.025,.12,'triangle');
        break;
      case 'countdown':
        tone(940,.035,.1,'sine');tone(610,.02,.05,'triangle',.045);
        break;
      case 'alarm':
        for (let index = 0; index < 4; index++) {
          tone(480, 0.18, 0.18, 'sawtooth', index * 0.36, 680);
          tone(680, 0.18, 0.15, 'square', index * 0.36 + 0.18, 420);
        }
        noise(0.16, 0.03);
        break;
      case 'override':
        noise(0.12);
        tone(1100, 0.11, 0.2, 'sawtooth', 0, 80);
        tone(260, 0.17, 0.25, 'square', 0.1, 520);
        break;
      case 'latch':
        noise(0.035);
        tone(140, 0.07, 0.3, 'square', 0, 80);
        tone(880, 0.13, 0.18, 'triangle', 0.08, 1100);
        tone(1320, 0.18, 0.12, 'sine', 0.15);
        break;
      case 'click':
        tone(740, 0.045, 0.14, 'square', 0, 520);
        break;
      case 'ceramicChip':
        tone(1780,.075,.095,'triangle',0,1420);tone(2540,.045,.055,'sine',.025,2230);break;
      case 'tableStamp':
        noise(.025);tone(135,.07,.12,'triangle',0,62);tone(280,.025,.045,'sine');break;
      case 'chip':
        tone(1520, 0.08, 0.23, 'triangle');
        tone(2250, 0.06, 0.13, 'sine', 0.04);
        break;
      case 'card':
        noise(0.075);
        tone(280, 0.07, 0.12, 'triangle', 0.015, 180);
        break;
      case 'suspense':
        tone(55, 0.25, 0.32, 'sine', 0, 49);
        break;
      case 'reveal':
        tone(100, 0.36, 0.58, 'sine', 0, 35);
        tone(196, 0.11, 0.2, 'triangle', 0, 82);
        noise(0.07);
        break;
      case 'win':
        [261.63, 329.63, 392, 523.25].forEach((note, index) => {
          tone(note, index === 3 ? 0.38 : 0.16, 0.22, 'triangle', index * 0.105);
        });
        break;
      case 'lose':
        tone(196, 0.18, 0.24, 'triangle');
        tone(146.83, 0.2, 0.24, 'triangle', 0.15);
        tone(98, 0.42, 0.3, 'sine', 0.32, 65.41);
        break;
      case 'error':
        tone(160, 0.1, 0.18, 'square', 0, 130);
        tone(160, 0.1, 0.18, 'square', 0.13, 130);
        break;
    }
  } catch {
    // Game state stays authoritative if the browser rejects an audio operation.
  }
}
