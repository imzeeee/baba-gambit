import test from 'node:test';
import assert from 'node:assert/strict';
import {seasonLocation} from '../src/v50/location';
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
  const location=seasonLocation({...initial,storyState});
  assert.equal(location.zone,locations[sceneId]);
  assert.equal(location.route.at(-1),location.zone);
  if(location.zone!=='Z07_dock')assert.ok(!location.route.includes('Z07_dock'));
  assert.equal(JSON.stringify(storyState),before);
});
test('B1 normal and short seasons use public checkpoints only',()=>{
  assert.deepEqual(seasonLocation(initial).route,['Z01_alley','Z02_screening']);
  assert.deepEqual(seasonLocation({...initial,day:2}).route,['Z01_alley','Z02_screening','Z03_prep','Z02_screening']);
  assert.equal(seasonLocation({...initial,finalStage:'FINAL'}).zone,'Z04_duel');
  assert.equal(seasonLocation({...initial,phase:'SEASON_END',endReason:'HUMAN_ELIMINATED'}).zone,'Z05_fryer');
  assert.equal(seasonLocation({...initial,phase:'SEASON_END',endReason:'CHAMPION'}).zone,'Z06_tasting');
  assert.deepEqual(seasonLocation({...initial,phase:'SEASON_END',ending:'TRUE'}).route,['Z01_alley','Z02_screening','Z06_tasting','Z07_dock']);
});
