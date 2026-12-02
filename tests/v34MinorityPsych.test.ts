import test from 'node:test';
import assert from 'node:assert/strict';
import {createV2SeasonPlayers} from '../src/data/npcs';
import {createRelationshipMatrix} from '../src/ai/relationships';
import {createSeededRng} from '../src/utils/rng';
import {createMinorityGame,declareMinorityRound,lockMinorityVote,resolveMinorityRound,getMinorityPublicView,validateV34MinorityRuntime,type MinorityState} from '../src/minigames/minorityGame/engine';
import {publicPsychFacts,evolveMatchRuntime,runtimePsychPlayers} from '../src/v3/psychology/runtime';
import type {PluginRuntimeSnapshot} from '../src/v2/pluginTypes';

function settled(){
  const players=createV2SeasonPlayers(8,createSeededRng(34)).slice(0,3),relationships=createRelationshipMatrix(players);
  let s=declareMinorityRound(createMinorityGame({players,relationships,contracts:[],socialSignals:[],day:2,matchId:'v34-psych',rngSeed:5,allowExpandedPlayers:true}),'A',createSeededRng(5));
  const winner=players[1]!.id;for(const id of s.activeIds)s=lockMinorityVote(s,id,id===winner?'B':'A',id===winner?2:1);
  return {s:resolveMinorityRound(s),winner,loser:players[2]!.id};
}
function snapshot(s:MinorityState):PluginRuntimeSnapshot{return {pluginId:'minorityGame',matchId:s.matchId,state:s,rngStep:9,profileDelta:{}};}

test('minority settlement records the public scoreboard delta without exposing ballots or confidence',()=>{
  const {s,winner}=settled(),h=s.history[0]!;assert.deepEqual(h.scoreChanges,s.scores);assert.equal(h.scoreChanges![winner],s.odds.B*2);
  const view=getMinorityPublicView(s);assert.deepEqual(view.history[0]!.scoreChanges,h.scoreChanges);assert.equal('votes'in view.history[0]!,false);assert.equal('confidence'in view.history[0]!,false);
  view.history[0]!.scoreChanges![winner]=999;assert.equal(h.scoreChanges![winner],s.odds.B*2);assert.equal(validateV34MinorityRuntime(s),true);
});

test('minority public mental events use published score differences without reading sealed votes',()=>{
  const {s,winner,loser}=settled();for(const key of ['sealedRounds','votes','confidence','ghosts'])Object.defineProperty(s,key,{get(){throw Error(`private ${key} read`);}});
  const [fact]=publicPsychFacts(snapshot(s),s.players);assert.deepEqual(fact!.wins,[winner]);assert.ok(fact!.losses.includes(loser));assert.equal(fact!.profit[winner],s.odds.B*2);assert.equal(fact!.profit[loser],-1);
});

test('minority wins and losses still change actual psychology once after the five-round upgrade',()=>{
  const {s,winner,loser}=settled(),raw=snapshot(s),ctx={players:s.players,matchId:s.matchId,gameId:'minorityGame',day:2,seed:34,relationships:s.relationships},first=evolveMatchRuntime(raw,ctx),actors=runtimePsychPlayers(first,ctx);
  assert.equal(actors.find(p=>p.id===winner)!.psyche!.winStreak,1);assert.equal(actors.find(p=>p.id===loser)!.psyche!.lossStreak,1);
  const second=evolveMatchRuntime(first,ctx,first);assert.deepEqual(runtimePsychPlayers(second,ctx).map(p=>p.psyche),actors.map(p=>p.psyche));
});

test('minority runtime validator verifies published deltas while legacy missing receipts stay unknown',()=>{
  const {s}=settled(),old=structuredClone(s);delete old.history[0]!.scoreChanges;assert.equal(validateV34MinorityRuntime(old),true);
  assert.deepEqual(publicPsychFacts(snapshot(old),old.players)[0]!.wins,[]);assert.deepEqual(publicPsychFacts(snapshot(old),old.players)[0]!.losses,[]);
  for(const changes of [{human:1},Object.fromEntries(s.players.map(p=>[p.id,8]))]){const bad=structuredClone(s);bad.history[0]!.scoreChanges=changes;assert.equal(validateV34MinorityRuntime(bad),false);}
});
