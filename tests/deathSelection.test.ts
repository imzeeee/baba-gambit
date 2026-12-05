import test,{beforeEach,afterEach} from 'node:test';
import assert from 'node:assert/strict';
import '../src/v40/bootstrap';
import {createConfiguredSeason,enterMainMatch,completeMainMatch,pickEliminationOpponent,prepareDeathChoice,chooseDeathGame} from '../src/season/engine';
import {humanCanChooseDeathGame,recommendDeathGame} from '../src/season/deathSelection';
import {createSeasonConfig} from '../src/v2/types';
import {createTrackedRng} from '../src/v2/random';
import {getDeathPlugin} from '../src/v40/registry';
import {listDeathMetadata} from '../src/minigames/catalog';
import {startColdroom} from '../src/story/campaign';
import {useSeasonStore} from '../src/store/useSeasonStore';
import {useSaveStore} from '../src/store/useSaveStore';
import type {SeasonState} from '../src/types/season';
import type {RunSnapshot} from '../src/v2/saves';

let savedSeason=useSeasonStore.getState(),savedSlots=useSaveStore.getState();
beforeEach(()=>{savedSeason=useSeasonStore.getState();savedSlots=useSaveStore.getState();});
afterEach(()=>{useSeasonStore.getState().exitGlobalDebug();useSeasonStore.setState(savedSeason);useSaveStore.getState().clearAll();useSaveStore.setState(savedSlots);});

function selected(type:'human-bottom'|'human-nominated'|'npc-only',seed=423):SeasonState {
  let state=enterMainMatch(startColdroom(createConfiguredSeason(`death-choice-${type}-${seed}`,createSeasonConfig({mode:'grand_5d',difficulty:'pro',rngSeed:seed,modifierMode:'off',skipStory:true,playMode:'pure'}))));
  const ids=state.players.map(player=>player.id),npcIds=ids.filter(id=>id!=='human');
  const loserId=type==='human-bottom'?'human':npcIds[0]!;
  const rankingIds=[...ids.filter(id=>id!==loserId),loserId];
  state=completeMainMatch(state,{gameId:state.mainSchedule![0]!,matchId:state.mainMatchId,rankingIds,winnerIds:[rankingIds[0]!],loserId,detainedPlayerId:rankingIds.at(-2),breaches:[],pieceRewards:{},summaryLog:[],playerStatsDelta:{bluffsAttempted:0,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:0}},state.mainMatchId);
  // Existing immunity rules make these valid nomination windows with exactly one eligible target.
  const targetId=type==='human-bottom'?npcIds[0]!:type==='human-nominated'?'human':npcIds[1]!;
  state={...state,players:state.players.map(player=>({...player,hasImmunity:player.id!==loserId&&player.id!==targetId}))};
  const rng=createTrackedRng(state.rngSeed!,state.rngStep??0);
  const next=pickEliminationOpponent(state,type==='human-bottom'?targetId:undefined,rng.next);
  return {...next,rngStep:rng.getStep()};
}

function install(state:SeasonState){
  useSeasonStore.setState({season:structuredClone(state),error:null,hasRun:true,runtimeSnapshots:{},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],debugSession:false});
}

for(const type of ['human-bottom','human-nominated'] as const)for(let index=0;index<3;index++)test(`${type}: the player can manually choose candidate ${index+1} and enter its registered duel`,()=>{
  const before=selected(type);assert.equal(listDeathMetadata().length,30);assert.equal(before.phase,'DEATH_MATCH_SELECT');assert.equal(before.deathCandidates!.length,3);assert.equal(new Set(before.deathCandidates).size,3);
  assert.equal(humanCanChooseDeathGame(before),true);
  assert.equal(before.deathChooserId==='human',type==='human-nominated');
  const id=before.deathCandidates![index]!;install(before);useSeasonStore.getState().chooseDeath(id);
  const after=useSeasonStore.getState();assert.equal(after.error,null);assert.equal(after.season.phase,'DEATH_MATCH');assert.equal(after.season.deathGameId,id);assert.equal(getDeathPlugin(id).kind,'DEATH_MATCH');
  assert.deepEqual(after.season.deathCandidates,before.deathCandidates);assert.deepEqual(after.season.eliminationPair,before.eliminationPair);assert.equal(after.season.deathChooserId,before.deathChooserId);
  assert.equal(after.season.rngStep,before.rngStep);assert.ok(after.season.log.some(line=>line===`${before.players.find(player=>player.isHuman)!.name}钦点《${getDeathPlugin(id).name}》作为本轮淘汰赛。`));
});

test('manual choice rejects an outside candidate without consuming the campaign stream or replacing the current phase',()=>{
  const before=selected('human-bottom');install(before);const id=listDeathMetadata().find(game=>!before.deathCandidates!.includes(game.id))!.id;
  useSeasonStore.getState().chooseDeath(id);assert.match(useSeasonStore.getState().error!,/候选/);assert.deepEqual(useSeasonStore.getState().season,before);
  useSeasonStore.getState().chooseDeath();assert.match(useSeasonStore.getState().error!,/请选择/);assert.deepEqual(useSeasonStore.getState().season,before);
});

test('public-personality recommendation is legal, repeatable and read-only across both participating seats and repeated clicks',()=>{
  for(const type of ['human-bottom','human-nominated'] as const)for(let seed=1;seed<=20;seed++){
    const state=selected(type,seed),before=JSON.stringify(state),advice=recommendDeathGame(state);
    assert.ok(advice&&state.deathCandidates!.includes(advice));for(let n=0;n<5;n++)assert.equal(recommendDeathGame(state),advice);assert.equal(JSON.stringify(state),before);
    assert.equal(recommendDeathGame(JSON.parse(before)),advice);
  }
});

test('recommendation targets the public opponent weakness instead of handing over its strongest category',()=>{
  const state=selected('human-bottom'),opponent=state.eliminationPair!.find(id=>id!=='human')!;
  const fixed={...state,deathCandidates:['blackAndWhite','dualCipher','twelveShogi'],players:state.players.map(player=>player.id===opponent?{...player,personality:{logic:.99,risk:.01,loyalty:.5,vengeance:.5}}:player)};
  assert.equal(recommendDeathGame(fixed),'blackAndWhite');
  const reverse={...fixed,players:fixed.players.map(player=>player.id===opponent?{...player,personality:{logic:.01,risk:.99,loyalty:.5,vengeance:.5}}:player)};
  assert.ok(['dualCipher','twelveShogi'].includes(recommendDeathGame(reverse)!));
});

test('recommendation reads no hidden runtime, relationships, secrets or future cards',()=>{
  const state=selected('human-bottom');const id=recommendDeathGame(state);
  const guarded={...state,players:state.players.map(player=>new Proxy(player,{get(target,key,receiver){if(['psyche','memory','aiBrain','secretIntent','hand','cards'].includes(String(key)))throw Error('Private field read');return Reflect.get(target,key,receiver);}}))};
  for(const key of ['relationships','contracts','profileSnapshot','socialSignals'])Object.defineProperty(guarded,key,{get(){throw Error('Non-public recommendation source');}});
  assert.equal(recommendDeathGame(guarded),id);
});

test('NPC-only choice keeps the original personality utility and tracked random stream, and never offers player advice',()=>{
  const before=selected('npc-only');assert.equal(humanCanChooseDeathGame(before),false);assert.equal(recommendDeathGame(before),undefined);
  const chooser=before.players.find(player=>player.id===before.deathChooserId)!,rng=createTrackedRng(before.rngSeed!,before.rngStep??0);
  const expected=before.deathCandidates!.map(id=>{const plugin=getDeathPlugin(id),affinity=plugin.archetype==='math'?chooser.personality.logic:plugin.archetype==='bluff'?chooser.personality.risk:(chooser.personality.logic+chooser.personality.loyalty)/2;return {id,utility:affinity+rng.next()*.2};}).sort((a,b)=>b.utility-a.utility)[0]!.id;
  install(before);useSeasonStore.getState().chooseDeath();const after=useSeasonStore.getState();assert.equal(after.error,null);assert.equal(after.season.phase,'DEATH_MATCH');assert.equal(after.season.deathGameId,expected);assert.equal(after.season.rngStep,rng.getStep());assert.equal(after.season.deathChooserId,before.deathChooserId);
  assert.throws(()=>chooseDeathGame(before,expected,'human'),/参战/);
});

test('a v4.2.1 save with an NPC nominee retains its original pair, candidates and manual player choice after loading',()=>{
  const season=selected('human-bottom');const snapshot:RunSnapshot={season,runtimeSnapshots:{},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:1};
  useSaveStore.getState().clearAll();for(const slot of ['slot_1','slot_2','slot_3'] as const)assert.equal(useSaveStore.getState().save(slot,snapshot),true);
  const fingerprint=JSON.stringify(useSaveStore.getState().slots);assert.equal(useSeasonStore.getState().loadRun('slot_1',true),true);
  const loaded=useSeasonStore.getState().season;assert.equal(loaded.deathChooserId,season.deathChooserId);assert.deepEqual(loaded.deathCandidates,season.deathCandidates);assert.deepEqual(loaded.eliminationPair,season.eliminationPair);assert.equal(humanCanChooseDeathGame(loaded),true);
  const advice=recommendDeathGame(loaded)!;useSeasonStore.getState().chooseDeath(advice);assert.equal(useSeasonStore.getState().error,null);assert.equal(useSeasonStore.getState().season.deathGameId,advice);assert.equal(JSON.stringify(useSaveStore.getState().slots),fingerprint);
});

test('selection permission is phase-bound, rejects safe or eliminated humans and tolerates absent legacy candidates',()=>{
  const state=selected('human-bottom');assert.equal(humanCanChooseDeathGame({...state,phase:'DEATH_MATCH'}),false);assert.equal(recommendDeathGame({...state,phase:'DEATH_MATCH'}),undefined);
  assert.equal(humanCanChooseDeathGame({...state,eliminationPair:null}),false);assert.equal(humanCanChooseDeathGame({...state,players:state.players.map(player=>player.isHuman?{...player,isAlive:false}:player)}),false);
  assert.equal(recommendDeathGame({...state,deathCandidates:undefined}),undefined);assert.equal(recommendDeathGame({...state,deathCandidates:['unregistered']}),undefined);
  const one=state.deathCandidates![0]!;assert.equal(recommendDeathGame({...state,deathCandidates:[one,one]}),one);
});

test('historic one-game pools still enter the duel directly without a redundant selection step',()=>{
  for(const type of ['human-bottom','human-nominated','npc-only'] as const){
    const before=selected(type),after=prepareDeathChoice({...before,phase:'DEATH_MATCH'},before.deathChooserId!,['blackAndWhite'],createTrackedRng(1).next);
    assert.equal(after.phase,'DEATH_MATCH');assert.equal(after.deathGameId,'blackAndWhite');assert.deepEqual(after.deathCandidates,['blackAndWhite']);assert.equal(after.deathChooserId,before.deathChooserId);assert.deepEqual(after.eliminationPair,before.eliminationPair);assert.equal(humanCanChooseDeathGame(after),false);
  }
});
