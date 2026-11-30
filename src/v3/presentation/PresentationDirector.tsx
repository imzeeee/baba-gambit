import {useEffect,useSyncExternalStore} from 'react';
import ScreenFilters from './ScreenFilters';
import {setAudioScene,setAudioPressure,updateAudioSettings} from './audioDirector';
import type {AudioPreferences,AudioSceneId} from './audioTypes';
import {getMatchAtmosphere,subscribeMatchAtmosphere,getAmbientMoment,subscribeAmbientMoment,clearAmbientMoment,requestAmbientMoment} from './atmosphere';
import {configureReveal} from './reveal';
import type {CinematicEvent} from './visualState';

export default function PresentationDirector({screen,phase,event,archive,settings,skipStory}:{screen:string;phase?:string;event?:CinematicEvent;archive:boolean;settings:AudioPreferences;skipStory:boolean}) {
  const facts=useSyncExternalStore(subscribeMatchAtmosphere,getMatchAtmosphere,()=>null),moment=useSyncExternalStore(subscribeAmbientMoment,getAmbientMoment,()=>null);
  useEffect(()=>{updateAudioSettings(settings);},[settings.soundEnabled,settings.bgmEnabled,settings.sfxEnabled,settings.bgmVolume,settings.sfxVolume,settings.reducedMotion]);
  useEffect(()=>{configureReveal({fast:skipStory||settings.reducedMotion});},[skipStory,settings.reducedMotion]);
  useEffect(()=>{if(!moment)return;const timer=window.setTimeout(()=>clearAmbientMoment(moment.key),moment.duration);return()=>window.clearTimeout(timer);},[moment]);
  useEffect(()=>{if(facts?.shock)requestAmbientMoment(`${facts.id}:public-reversal`,'reversal_climax');},[facts?.id,facts?.shock]);
  let scene:AudioSceneId='daily_tension';
  if(archive||phase==='NIGHT_SHIFT')scene='night_shadow';
  else if(phase==='OVERRIDE'||phase==='SEASON_END')scene='reversal_climax';
  else if(phase==='DEATH_MATCH'||facts?.death||facts?.critical)scene='high_stakes_dm';
  else if(phase==='MAIN_MATCH'||facts||screen==='practice'||screen==='custom'||screen==='endless')scene='main_match_cool';
  if(event?.kind==='ELIMINATION')scene='high_stakes_dm';
  if(moment)scene=moment.scene;
  const pressure=facts?.pressure??0;
  useEffect(()=>{setAudioScene(scene);},[scene]);
  useEffect(()=>{setAudioPressure(pressure);return()=>setAudioPressure(0);},[pressure]);
  return <><span className="presentation-state" aria-hidden="true" data-audio-scene={scene} data-audio-pressure={pressure>=.7?'high':'low'}/><ScreenFilters archive={archive} opening={event?.kind==='INTRO'} override={phase==='OVERRIDE'||event?.kind==='BROADCAST'} danger={pressure>=.7} shock={moment?.scene==='reversal_climax'} reducedMotion={settings.reducedMotion}/></>;
}
