import {useEffect,useSyncExternalStore} from 'react';
import ScreenFilters from './ScreenFilters';
import {audioDirector,setAudioScene,setAudioPressure,updateAudioSettings} from './audioDirector';
import {setAiTimeout,clearAiTimeout} from '../../tempo/timers';
import type {AudioPreferences,AudioSceneId} from './audioTypes';
import {getMatchAtmosphere,subscribeMatchAtmosphere,getAmbientMoment,subscribeAmbientMoment,clearAmbientMoment,requestAmbientMoment} from './atmosphere';
import {configureReveal} from './reveal';
import type {CinematicEvent} from './visualState';

export default function PresentationDirector({screen,phase,event,archive,settings,skipStory,potatoStage=0,storyOpen=false,storySceneId,storyCueId}:{screen:string;phase?:string;event?:CinematicEvent;archive:boolean;settings:AudioPreferences;skipStory:boolean;potatoStage?:0|1|2;storyOpen?:boolean;storySceneId?:string;storyCueId?:string}) {
  const facts=useSyncExternalStore(subscribeMatchAtmosphere,getMatchAtmosphere,()=>null),moment=useSyncExternalStore(subscribeAmbientMoment,getAmbientMoment,()=>null);
  useEffect(()=>{updateAudioSettings(settings);},[settings.soundEnabled,settings.bgmEnabled,settings.sfxEnabled,settings.bgmVolume,settings.sfxVolume,settings.reducedMotion]);
  useEffect(()=>{configureReveal({fast:skipStory||settings.reducedMotion});},[skipStory,settings.reducedMotion]);
  useEffect(()=>{if(!moment)return;const timer=setAiTimeout(()=>clearAmbientMoment(moment.key),moment.duration,'transition');return()=>clearAiTimeout(timer);},[moment]);
  useEffect(()=>{const cue=!storyOpen?null:storySceneId?.startsWith('ending_uprising_')?'uprising':storySceneId?.startsWith('ending_root_')?'forgotten_root':storySceneId==='ending_speedrun_fries'?'speedrun_fries':storySceneId==='ending_solanine'?'reversal':storySceneId==='ending_eliminated'?'eliminated':null;audioDirector.setStoryContext({stage:potatoStage,ducked:storyOpen,cue,cueId:storyCueId});},[potatoStage,storyOpen,storySceneId,storyCueId]);
  useEffect(()=>{const change=()=>audioDirector.setVisibility(document.visibilityState==='hidden');change();document.addEventListener('visibilitychange',change);return()=>{document.removeEventListener('visibilitychange',change);audioDirector.setVisibility(false);};},[]);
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
  return <><span className="presentation-state" aria-hidden="true" data-audio-scene={scene} data-audio-stage={potatoStage} data-audio-ducked={storyOpen} data-audio-pressure={pressure>=.7?'high':'low'}/><ScreenFilters archive={archive} opening={event?.kind==='INTRO'} override={phase==='OVERRIDE'||event?.kind==='BROADCAST'} danger={pressure>=.7} shock={moment?.scene==='reversal_climax'} reducedMotion={settings.reducedMotion}/></>;
}
