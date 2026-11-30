import {useMemo,type ReactNode} from 'react';
import type {Player} from '../../types/game';
import type {DifficultyLevel} from '../../v2/types';
import type {PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import {readPsyche} from './engine';
import {readInsightRuntime,type MindActor,type MindClue} from './mindReading';
import {MindReadingProvider} from './context';

const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
/** Only the UI receipts and explicit psychology metadata are read. The engine state is opaque. */
export function projectMindReadback(runtimes:readonly PluginRuntimeSnapshot[],players:readonly Player[],difficulty:DifficultyLevel='pro'):{actors:MindActor[];clues:MindClue[]}{
  const actors=players.filter(p=>!p.isHuman).map((p):MindActor=>{
    const {logic,risk,loyalty,vengeance}=p.personality;
    const actor={id:p.id,name:p.name,avatarSeed:p.avatarSeed,personality:{logic,risk,loyalty,vengeance}};
    return {...actor,psyche:readPsyche(p.psyche,actor)};
  });
  const clues=new Map<string,MindClue>();
  for(const runtime of runtimes){
    if(!runtime||typeof runtime.matchId!=='string')continue;
    const ui=object(runtime.ui)?runtime.ui:{};
    for(const clue of readInsightRuntime(ui.mindReading,runtime.matchId,difficulty).clues){
      const actor=actors.find(a=>a.id===clue.actorId);if(actor)clues.set(clue.id,{...clue,actorName:actor.name});
    }
    for(const saved of Array.isArray(ui.psycheActors)?ui.psycheActors:[]){
      if(!object(saved)||typeof saved.id!=='string')continue;
      const actor=actors.find(a=>a.id===saved.id);if(actor&&object(saved.psyche))actor.psyche=readPsyche(saved.psyche,actor);
    }
  }
  return {actors,clues:[...clues.values()]};
}
export interface ReadbackProviderProps {runtimes:readonly PluginRuntimeSnapshot[];players:readonly Player[];scopeId:string;difficulty?:DifficultyLevel;children:ReactNode}
/** Historical playback has no heartbeat, spending callback, engine transition or RNG replay. */
export default function ReadbackProvider({runtimes,players,scopeId,difficulty='pro',children}:ReadbackProviderProps){
  const data=useMemo(()=>projectMindReadback(runtimes,players,difficulty),[runtimes,players,difficulty]);
  return <MindReadingProvider actors={data.actors} clues={data.clues} difficulty={difficulty} scopeId={scopeId} active={false}>{children}</MindReadingProvider>;
}
