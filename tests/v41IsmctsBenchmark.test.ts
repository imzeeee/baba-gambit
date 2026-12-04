import test from 'node:test';
import assert from 'node:assert/strict';
import {runIsmctsBenchmark,ISMCTS_BENCHMARK_GAMES,wilsonInterval} from '../tools/ismcts/benchmark';
import {mergeIsmctsBenchmarks} from '../tools/ismcts/mergeBenchmark';

test('ISMCTS benchmark uses all eight official games and rejects invalid seed/iteration ranges',async()=>{
 assert.equal(ISMCTS_BENCHMARK_GAMES.length,8);assert.equal(new Set(ISMCTS_BENCHMARK_GAMES).size,8);
 await assert.rejects(runIsmctsBenchmark({pairs:0}),/Invalid benchmark/);await assert.rejects(runIsmctsBenchmark({firstSeed:-1}),/Invalid benchmark/);
 assert.deepEqual(wilsonInterval(0,0),[0,1]);assert.ok(wilsonInterval(16,16)[0]>.5);
});

test('eight-game actual engine benchmark completes every fixed-seed rookie trajectory without illegal actions',async()=>{
 const report=await runIsmctsBenchmark({pairs:1,firstSeed:413200,challenger:'rookie',opponent:'rookie'});
 assert.equal(report.games.length,8);assert.equal(report.totals.matches,16);assert.equal(report.ok,true,JSON.stringify(report.games.filter(g=>g.invalidGames||g.challengerCoverage!==1).map(g=>({id:g.gameId,errors:g.trials.filter(t=>t.error)}))));
 assert.equal(report.totals.valid,16);assert.equal(report.totals.legallyApplied,report.totals.decisions);assert.ok(report.totals.legallyApplied>100);
 assert.ok(report.games.every(g=>g.challengerCoverage===1&&g.trials.every(t=>t.terminated&&t.validated&&Number.isFinite(t.margin)&&/^[a-f0-9]{64}$/.test(t.trajectoryHash))));
});

test('actual engine benchmark repeated fixed seeds preserve chosen commands and terminal outcomes independent of timing',async()=>{
 const opts={pairs:1,firstSeed:413204,games:['buckshotRoulette'] as const},a=await runIsmctsBenchmark(opts),b=await runIsmctsBenchmark(opts),deterministic=(r:typeof a)=>r.games.flatMap(g=>g.trials.map(({timings:_,stageTimings:__,...trial})=>trial));
 assert.equal(a.ok,true);assert.equal(b.ok,true);assert.deepEqual(deterministic(a),deterministic(b));assert.ok(a.games[0]!.timing.count>0);
});

test('benchmark report merge verifies source identity and replaces a whole unchanged trial schedule only',async()=>{
 const report=await runIsmctsBenchmark({pairs:1,firstSeed:413204,games:['buckshotRoulette'],challenger:'rookie',opponent:'rookie'}),merged=mergeIsmctsBenchmarks(report,report);assert.equal(merged.ok,true);assert.deepEqual(merged.games,report.games);assert.deepEqual(merged.totals,report.totals);
 assert.throws(()=>mergeIsmctsBenchmarks({...report,ok:false},report),/source-frozen/);
 assert.throws(()=>mergeIsmctsBenchmarks({...report,sourceHashes:{...report.sourceHashes,'search.ts':'tampered'}},report),/Source mismatch/);
 const changed=structuredClone(report);changed.games[0]!.trials[0]!.seed++;assert.throws(()=>mergeIsmctsBenchmarks(report,changed),/seed\/seat\/difficulty/);
});
