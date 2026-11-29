import ArenaView from './ArenaView';
import EndlessView from './EndlessView';

export default function ModesHub({mode,onBack}:{mode:'endless'|'custom';onBack:()=>void}){return mode==='endless'?<EndlessView onBack={onBack}/>:<ArenaView onBack={onBack}/>;}
