import {usePreferencesStore} from '../store/usePreferencesStore';
import {setSoundEnabled,unlockAudio} from '../utils/sfx';
/** One press controls both buses; individual levels remain saved. */
export default function MasterSoundButton(){
 const enabled=usePreferencesStore(s=>s.soundEnabled);
 return <button type="button" className="master-sound-button" data-game-tooltip="settings.master" aria-label={enabled?'关闭全部声音':'开启全部声音'} aria-pressed={!enabled} onClick={()=>{usePreferencesStore.getState().setSoundEnabled(!enabled);setSoundEnabled(!enabled);if(!enabled)void unlockAudio();}}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9H7L12 5V19L7 15H3Z"/>{enabled?<path d="M16 8Q21 12 16 16M18 5Q26 12 18 19"/>:<path d="M16 9L22 15M22 9L16 15"/>}</svg></button>;
}
