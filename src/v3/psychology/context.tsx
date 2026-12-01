import {createContext,useContext,useEffect,useMemo,type ReactNode} from 'react';
import type {DifficultyLevel} from '../../v2/types';
import {playHeartbeatCue} from '../../utils/sfx';
import {physicalCue,type MindActor,type MindClue,type PhysicalCue} from './mindReading';
import {useObservationStore,visibleHabitNotebook,type VisibleHabitNote} from './mindNotes';
import {useDossierStore} from '../../store/useDossierStore';
import {DebugPreviewContext} from '../../release/DebugPreviewContext';

interface MindContextValue {actors:readonly MindActor[];clues:readonly MindClue[];difficulty:DifficultyLevel;notes:readonly (VisibleHabitNote&{actorId:string;actorName:string})[]}
const MindContext=createContext<MindContextValue>({actors:[],clues:[],difficulty:'pro',notes:[]});
export function MindReadingProvider({actors,clues=[],difficulty='pro',scopeId='current',active=true,children}:{actors:readonly MindActor[];clues?:readonly MindClue[];difficulty?:DifficultyLevel;scopeId?:string;active?:boolean;children:ReactNode}){
  const debugPreview=useContext(DebugPreviewContext);
  const inherited=useContext(MindContext);
  const combinedActors=useMemo(()=>[...new Map([...inherited.actors,...actors].map(a=>[a.id,a])).values()],[inherited.actors,actors]);
  const combinedClues=useMemo(()=>[...new Map([...inherited.clues,...clues].map(c=>[c.id,c])).values()],[inherited.clues,clues]);
  const entries=useObservationStore(s=>s.entries);
  const dossiers=useDossierStore(s=>s.entries);
  useEffect(()=>{if(active&&!debugPreview)useObservationStore.getState().observe(actors,scopeId);},[actors,scopeId,active,debugPreview]);
  const value=useMemo(()=>({actors:combinedActors,clues:combinedClues,difficulty,notes:combinedActors.flatMap(a=>{
    const combined=[...entries];
    for(const n of a.psyche?.observedTellNotes??[]){const prior=combined.find(e=>e.actorId===a.id&&e.habitId===n.id);if(prior){if(n.samples>prior.samples)combined[combined.indexOf(prior)]={...prior,samples:n.samples};}else combined.push({actorId:a.id,habitId:n.id,samples:n.samples,firstDay:n.firstDay,lastDay:n.lastDay,gameId:n.gameId});}
    return visibleHabitNotebook(a.id,combined,dossiers[a.id]?.relic?3:dossiers[a.id]?.weakness?2:0).filter(n=>n.known).map(n=>({...n,actorId:a.id,actorName:a.name}));
  })}),[combinedActors,combinedClues,difficulty,entries,dossiers]);
  const pressure=actors.some(a=>physicalCue(a).intensity==='critical');
  useEffect(()=>{if(!active||!pressure)return;playHeartbeatCue('critical');const timer=window.setInterval(()=>playHeartbeatCue('critical'),5600);return()=>window.clearInterval(timer);},[pressure,active]);
  return <MindContext.Provider value={value}>{children}</MindContext.Provider>;
}
export const useMindReading=()=>useContext(MindContext);
export function usePortraitCue(seed:string,name:string):{cue:PhysicalCue;rookie:boolean}|null {
  const mind=useMindReading(),actor=mind.actors.find(a=>a.avatarSeed===seed||a.name===name);
  return actor?{cue:physicalCue(actor),rookie:mind.difficulty==='rookie'}:null;
}
