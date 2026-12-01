import type {ComicStoryState} from './comicState';
import type {EndingKind} from './visualData';
import LegacyEndingEpilogue from './LegacyEndingEpilogue';
import EndingBook from '../../v32/EndingBook';
export interface EndingFacts {pieces:number;survivors:number;alive?:boolean}
export interface EndingEpilogueProps {kind:EndingKind;story?:ComicStoryState;onStoryChange?:(story:ComicStoryState)=>void;facts?:EndingFacts;skipStory?:boolean;modern?:boolean}
export default function EndingEpilogue(props:EndingEpilogueProps){return props.modern?<EndingBook {...props}/>:<LegacyEndingEpilogue {...props}/>;}
