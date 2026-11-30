import test from 'node:test';
import assert from 'node:assert/strict';
import {createV2SeasonPlayers} from '../src/data/npcs';
import {createSeededRng} from '../src/utils/rng';
import {matchAtmosphereFacts,publishMatchAtmosphere,getMatchAtmosphere,subscribeMatchAtmosphere,requestAmbientMoment,getAmbientMoment,clearAmbientMoment} from '../src/v3/presentation/atmosphere';

test('presentation facts read only public timing and own resources, never hidden game maps',()=>{
  const players=createV2SeasonPlayers(8,createSeededRng(41));players[0]!.tempChips=2;
  const state:Record<string,unknown>={round:4,maxRounds:5,players,cash:{human:2},loopholes:{uses:[{benefit:true}]}};
  for(const key of ['hands','cards','dice','events','infected','votes','choices','passwords'])Object.defineProperty(state,key,{get:()=>{throw Error(`Forbidden ${key}`);},enumerable:true});
  const runtime={pluginId:'darkHorseRace',matchId:'fair-atmosphere',state,rngStep:9,profileDelta:{}};
  assert.deepEqual(matchAtmosphereFacts(runtime,players,runtime.matchId,runtime.pluginId),{id:'fair-atmosphere',death:false,critical:true,pressure:.75,shock:true});
  assert.equal(runtime.rngStep,9);
});
test('old missing runtime produces safe timing defaults and leaves player state unchanged',()=>{
  const players=createV2SeasonPlayers(6,createSeededRng(1)),before=JSON.stringify(players);
  const result=matchAtmosphereFacts(undefined,players,'old','blackAndWhite');assert.equal(result.death,true);assert.equal(result.critical,false);assert.equal(JSON.stringify(players),before);
});
test('stale match cleanup cannot remove the new match atmosphere and repeated facts do not notify',()=>{
  publishMatchAtmosphere(null);let calls=0;const unsubscribe=subscribeMatchAtmosphere(()=>calls++),facts={id:'new',death:true,critical:false,pressure:.2,shock:false};
  publishMatchAtmosphere(facts);publishMatchAtmosphere({...facts});publishMatchAtmosphere(null,'old');assert.equal(calls,1);assert.equal(getMatchAtmosphere()?.id,'new');publishMatchAtmosphere(null,'new');assert.equal(calls,2);unsubscribe();
});
test('ambient public reversal and secret negotiation moments expire only under their own key',()=>{
  requestAmbientMoment('a','night_shadow',2000);assert.equal(getAmbientMoment()?.scene,'night_shadow');requestAmbientMoment('b','reversal_climax',9000);clearAmbientMoment('a');assert.equal(getAmbientMoment()?.key,'b');assert.equal(getAmbientMoment()?.duration,5000);clearAmbientMoment('b');assert.equal(getAmbientMoment(),null);
});
test('zero own chips and an observable critical physiology cue both drive maximum pressure',()=>{
  const players=createV2SeasonPlayers(6,createSeededRng(1));players[0]!.tempChips=20;
  const runtime={pluginId:'indianPoker',matchId:'bankrupt',state:{round:1,chips:{human:0},players},rngStep:1,profileDelta:{}};
  assert.equal(matchAtmosphereFacts(runtime,players,'bankrupt','indianPoker').pressure,1);
  assert.equal(matchAtmosphereFacts(undefined,players,'cue','goldenMean',true).pressure,1);
});
