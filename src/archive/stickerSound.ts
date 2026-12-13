import {audioDirector} from '../v3/presentation/audioDirector';
/** Quiet paper-stamp double tap through the existing SFX bus; never starts audio itself. */
export function playStickerStampSound():boolean {
  if(audioDirector.getStatus().silenced)return false;
  const output=audioDirector.getSfxOutput();if(!output||output.context.state!=='running')return false;
  try{
    const {context,bus}=output,start=context.currentTime;
    for(const [offset,hz,volume] of [[0,145,.12],[.025,880,.035]] as const){
      const oscillator=context.createOscillator(),gain=context.createGain();oscillator.type='triangle';oscillator.frequency.setValueAtTime(hz,start+offset);oscillator.frequency.exponentialRampToValueAtTime(hz*.45,start+offset+.065);
      gain.gain.setValueAtTime(.0001,start+offset);gain.gain.exponentialRampToValueAtTime(volume,start+offset+.004);gain.gain.exponentialRampToValueAtTime(.0001,start+offset+.09);
      oscillator.connect(gain);gain.connect(bus);oscillator.start(start+offset);oscillator.stop(start+offset+.1);oscillator.onended=()=>{oscillator.disconnect();gain.disconnect();};
    }
    return true;
  }catch{return false;}
}
