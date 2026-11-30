import {audioDirector} from './audioDirector';

/** A brief car-engine rumble through the existing SFX bus, never a new audio context. */
export function playTransferRumble():boolean {
  const status=audioDirector.getStatus();
  if(status.silenced||!status.preferences.soundEnabled||!status.preferences.sfxEnabled)return false;
  const output=audioDirector.getSfxOutput();if(!output||output.context.state!=='running')return false;
  try{
    const {context,bus}=output,now=context.currentTime,oscillator=context.createOscillator(),filter=context.createBiquadFilter(),envelope=context.createGain();
    oscillator.type='triangle';oscillator.frequency.setValueAtTime(42,now);oscillator.frequency.linearRampToValueAtTime(64,now+.24);oscillator.frequency.linearRampToValueAtTime(47,now+1.75);
    filter.type='lowpass';filter.frequency.value=105;filter.Q.value=.45;
    envelope.gain.setValueAtTime(0,now);envelope.gain.linearRampToValueAtTime(.13,now+.09);envelope.gain.linearRampToValueAtTime(.07,now+1.35);envelope.gain.linearRampToValueAtTime(0,now+1.9);
    oscillator.connect(filter);filter.connect(envelope);envelope.connect(bus);
    oscillator.onended=()=>{oscillator.disconnect();filter.disconnect();envelope.disconnect();};oscillator.start(now);oscillator.stop(now+2);return true;
  }catch{return false;}
}
