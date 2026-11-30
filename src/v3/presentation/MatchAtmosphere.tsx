import {useEffect} from 'react';
import type {PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import type {Player} from '../../types/game';
import {matchAtmosphereFacts,publishMatchAtmosphere} from './atmosphere';
export default function MatchAtmosphere({runtime,players,id,gameId,highPressureCue=false}:{runtime?:PluginRuntimeSnapshot;players:readonly Player[];id:string;gameId:string;highPressureCue?:boolean}) {
  const facts=matchAtmosphereFacts(runtime,players,id,gameId,highPressureCue),key=JSON.stringify(facts);
  useEffect(()=>{publishMatchAtmosphere(facts);},[key]);
  useEffect(()=>()=>publishMatchAtmosphere(null,id),[id]);
  return null;
}
