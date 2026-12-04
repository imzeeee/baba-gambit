import test from 'node:test';
import assert from 'node:assert/strict';
import {runCfrBenchmark,CFR_BENCHMARK_GAMES,wilsonInterval} from '../tools/cfr/benchmark';

test('CFR actual-engine paired self-play across all10 games is deterministic, legal and hits the god policy',async()=>{
 // The two seed prefix is a fast CI smoke. Strength and confidence intervals are
 // assessed separately over the fixed1280-game benchmark, never inferred here.
 const options={pairs:2,firstSeed:411200,maxSteps:2400} as const;
 const first=await runCfrBenchmark(options),again=await runCfrBenchmark(options);
 assert.equal(JSON.stringify(first),JSON.stringify(again));
 assert.equal(first.games.length,10);assert.equal(first.ok,true);assert.equal(first.frozenTables,true);
 assert.deepEqual(first.games.map(g=>g.gameId),[...CFR_BENCHMARK_GAMES]);
 for(const game of first.games){
  assert.equal(game.validGames,4,game.gameId);assert.equal(game.invalidGames,0,game.gameId);
  assert.equal(game.legalRate,1,game.gameId);assert.equal(game.legallyApplied,game.decisions,game.gameId);
  assert.ok(game.cfrHits>0,`${game.gameId} never used a trained policy`);
  assert.ok(game.trials.every(t=>t.terminated&&t.validated&&!t.error),game.gameId);
  assert.equal(new Set(game.trials.map(t=>`${t.seed}:${t.challengerSeat}`)).size,4);
  assert.equal(game.wins+game.losses+game.draws,4);assert.match(first.tableHashes[game.gameId]!,/^[a-f0-9]{64}$/);
 }
});

test('CFR benchmark Wilson intervals remain conservative for empty and extreme finite samples',()=>{
 assert.deepEqual(wilsonInterval(0,0),[0,1]);
 const all=wilsonInterval(10,10),none=wilsonInterval(0,10),half=wilsonInterval(50,100);
 assert.ok(all[0]>.7&&all[1]<=1);assert.ok(none[0]>=0&&none[1]<.3);
 assert.ok(half[0]<.5&&half[1]>.5);assert.ok(Math.abs((half[0]+half[1])-1)<1e-12);
});
