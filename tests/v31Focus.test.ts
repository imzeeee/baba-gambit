import test from 'node:test';
import assert from 'node:assert/strict';
import {createSeasonPlayers} from '../src/data/npcs';
import {publicSeats} from '../src/v31/seats';
import {getActiveBattle,setActiveBattle,subscribeActiveBattle,requestTableNavigation} from '../src/v31/focusState';
import type {PluginRuntimeSnapshot} from '../src/v2/pluginTypes';

const snapshot=(pluginId:string,state:unknown):PluginRuntimeSnapshot=>({pluginId,matchId:'focus',state,rngStep:0,profileDelta:{}});
test('opponent rail accepts public balances only and never reads sealed engine data',()=>{
  const players=createSeasonPlayers().slice(0,3);
  const state:Record<string,unknown>={players,cash:{[players[1]!.id]:17},scores:{[players[1]!.id]:4}};
  for(const key of ['hands','bids','votes','identities','infections','events','dice','codes'])Object.defineProperty(state,key,{get:()=>{throw new Error(`private ${key} read`);}});
  const seats=publicSeats(snapshot('darkHorseRace',state),players);
  assert.equal(seats[1]!.resource,'筹码 17 · ◇0');assert.equal(seats[1]!.score,'4 分');
  for(const seat of seats)assert.deepEqual(Object.keys(seat),['id','name','resource','score']);
});
test('fog rail never reads hidden intermediate score values',()=>{
  const players=createSeasonPlayers().slice(0,3),state={players,modifier:{hideMidStats:true}};
  Object.defineProperty(state,'scores',{get:()=>{throw new Error('masked score read');}});
  assert.ok(publicSeats(snapshot('commonsPlunder',state),players).every(seat=>seat.score===undefined));
});
test('black and white rail maps sides by human identity rather than roster position',()=>{
  const roster=createSeasonPlayers(),human=roster.find(p=>p.isHuman)!,opponent=roster.find(p=>!p.isHuman)!;
  const seats=publicSeats(snapshot('blackAndWhite',{players:[opponent,human],scores:{human:2,ai:5}}),[human,opponent]);
  assert.equal(seats.find(p=>p.id===human.id)!.score,'2 分');assert.equal(seats.find(p=>p.id===opponent.id)!.score,'5 分');
});
test('legacy snapshots safely fall back to public roster and auction resources',()=>{
  const players=createSeasonPlayers().slice(0,2).map(p=>({...p,tempChips:13}));
  assert.ok(publicSeats(undefined,players).every(p=>p.resource==='◇0'&&p.score===undefined));
  assert.equal(publicSeats(snapshot('blindAuction',null),players)[0]!.resource,'筹码 13 · ◇0');
});
test('a stale match unmount cannot clear the newly active fixed-focus frame',()=>{
  let updates=0;const stop=subscribeActiveBattle(()=>updates++);
  setActiveBattle('old');setActiveBattle('new');setActiveBattle(null,'old');
  assert.equal(getActiveBattle(),'new');assert.equal(updates,2);
  setActiveBattle(null,'new');assert.equal(getActiveBattle(),null);stop();setActiveBattle(null);assert.equal(updates,3);
});
test('table navigation is safe during server rendering without a window',()=>{
  for(const kind of ['menu','save','pieces'] as const)assert.doesNotThrow(()=>requestTableNavigation(kind));
});
