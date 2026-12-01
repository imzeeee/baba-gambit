import type {CinematicEvent} from './visualState';
import type {CinematicCue} from './CinematicOverlay';
import type {ComicStoryState} from './comicState';
import type {PrologueProgress} from '../../v32/storyState';
import PrologueBook from '../../v32/PrologueBook';
import LegacyManualIntro from './LegacyManualIntro';
export interface ManualIntroProps {event:CinematicEvent;story?:ComicStoryState;onStoryChange?:(story:ComicStoryState)=>void;progress?:PrologueProgress;onProgressChange?:(progress:PrologueProgress)=>void;onComplete:(id:string)=>void;reducedMotion?:boolean;onCue?:(cue:CinematicCue)=>void}
/** Legacy callers retain their public snapshot contract. Campaigns always supply progress. */
export default function ManualIntro(props:ManualIntroProps){return props.progress?<PrologueBook eventId={props.event.id} progress={props.progress} onProgressChange={props.onProgressChange} onComplete={props.onComplete} reducedMotion={props.reducedMotion}/>:<LegacyManualIntro {...props}/>;}
