/** Retro sound effects synthesized locally. Audio is unlocked only by a user gesture. */
export type SfxName = 'click' | 'chip' | 'card' | 'suspense' | 'reveal' | 'win' | 'lose' | 'error' | 'latch' | 'alarm' | 'override';

let context: AudioContext | undefined;
let master: GainNode | undefined;
let enabled = true;

/** Browsers may block audio until the first click. Unsupported audio is harmless. */
export async function unlockAudio(): Promise<void> {
  if (!enabled || typeof window === 'undefined') return;
  try {
    if (!context) {
      const AudioContextConstructor = window.AudioContext
        ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioContextConstructor) return;
      context = new AudioContextConstructor();
      master = context.createGain();
      master.gain.value = enabled ? 0.19 : 0;
      master.connect(context.destination);
    }
    if (context.state === 'suspended') await context.resume();
  } catch {
    // Device policy or an unavailable output must never interrupt a match.
  }
}

export function setSoundEnabled(value: boolean): void {
  enabled = value;
  if (!context || !master) return;
  try {
    master.gain.cancelScheduledValues(context.currentTime);
    master.gain.setTargetAtTime(value ? 0.19 : 0, context.currentTime, 0.008);
  } catch {
    // Audio can disappear when a device is unplugged or a tab is suspended.
  }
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

function noise(duration: number, offset = 0): void {
  if (!context || !master) return;
  const start = context.currentTime + offset;
  const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * duration), context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let index = 0; index < samples.length; index += 1) {
    samples[index] = (Math.random() * 2 - 1) * (1 - index / samples.length);
  }
  const source = context.createBufferSource();
  const filter = context.createBiquadFilter();
  const envelope = context.createGain();
  filter.type = 'highpass';
  filter.frequency.value = 1600;
  envelope.gain.setValueAtTime(0.16, start);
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
  if (!enabled || !context || !master || context.state !== 'running') return;
  try {
    switch (name) {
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
