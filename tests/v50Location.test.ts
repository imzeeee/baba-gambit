import test from 'node:test';
import assert from 'node:assert/strict';
import {storyZone} from '../src/v50/location';
import {createPotatoStory,type PotatoSceneId} from '../src/story/potatoStory';
import type {ZoneId} from '../src/v50/mapData';

const initial={day:1,phase:'PRE_MATCH_SOCIAL',finalStage:'NONE',endReason:null,ending:undefined} as const;
const locations:Record<PotatoSceneId,ZoneId>={
  prologue_fall:'Z01_alley', prologue_coldroom:'Z02_screening',
  intermission_first_blood:'Z03_prep',intermission_mid_pressure:'Z04_duel',intermission_final_eve:'Z04_duel',
  ending_false_victory:'Z06_tasting',ending_michelin:'Z06_tasting',ending_solanine:'Z06_tasting',ending_dealer:'Z07_dock',
  ending_eliminated:'Z05_fryer',ending_uprising_riot:'Z06_tasting',ending_uprising_escape:'Z07_dock',
  ending_root_rejected:'Z06_tasting',ending_root_sprout:'Z06_tasting',ending_speedrun_fries:'Z05_fryer',
};
for(const sceneId of Object.keys(locations) as PotatoSceneId[])test('B1 only the visible frame determines position · '+sceneId,()=>{
  const storyState=createPotatoStory('test');
  storyState.queue=[{sceneId,line:0},{sceneId:'ending_dealer',line:0}];
  const before=JSON.stringify(storyState);
  assert.equal(storyZone({...initial,storyState}),locations[sceneId]);
  assert.equal(JSON.stringify(storyState),before);
});
test('B1 classic lobby and endings identify only the current story zone',()=>{
  assert.equal(storyZone(initial),'Z02_screening');
  assert.equal(storyZone({...initial,finalStage:'FINAL'}),'Z04_duel');
  assert.equal(storyZone({...initial,phase:'SEASON_END',endReason:'HUMAN_ELIMINATED'}),'Z05_fryer');
  assert.equal(storyZone({...initial,phase:'SEASON_END',endReason:'CHAMPION'}),'Z06_tasting');
  assert.equal(storyZone({...initial,phase:'SEASON_END',ending:'TRUE'}),'Z07_dock');
});
test('B1 days, prior events and pixel room coordinates never reconstruct a story route',()=>{
  const storyState={...createPotatoStory('seen'),seenFirstBlood:true,seenMidPressure:true,seenFinalEve:true};
  const later={...initial,day:5,storyState,exploration:{pixel:{roomId:'waiting_room',position:{x:480,y:340}}}};
  assert.equal(storyZone(later),'Z02_screening');
});
