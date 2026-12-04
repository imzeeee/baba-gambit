import {readFileSync,appendFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {writeIsmctsBenchmarkReport,type BenchmarkReport} from './benchmark';

/** A replaced game is rerun in full, never chosen trial-by-trial. Every reused source must still match. */
export function mergeIsmctsBenchmarks(base:BenchmarkReport,replacement:BenchmarkReport):BenchmarkReport {
 if(!base.ok||!base.frozenSources||!replacement.ok||!replacement.frozenSources)throw Error('Only complete legal source-frozen raw reports may be merged.');
 const changed=new Map<string,(typeof replacement.games)[number]>(replacement.games.map(g=>[g.gameId,g]));if(changed.size!==replacement.games.length||!changed.size)throw Error('Replacement game IDs must be unique.');
 const sourceHashes:Record<string,string>={};for(const[file,previous]of Object.entries(base.sourceHashes)){
  const gameId=file.startsWith('games/')?file.slice(6,-3):null,used=gameId&&changed.has(gameId)?replacement.sourceHashes[file]:previous;
  const current=createHash('sha256').update(readFileSync(new URL(`../../src/ai/ismcts/${file}`,import.meta.url),'utf8')).digest('hex');
  if(used!==current||!gameId&&replacement.sourceHashes[file]!==current)throw Error(`Source mismatch for reused/replacement policy: ${file}`);sourceHashes[file]=current;
 }
 const games=base.games.map(old=>{const fresh=changed.get(old.gameId);if(!fresh)return old;const identity=(g:typeof old)=>JSON.stringify([g.gameId,g.players,g.challenger,g.opponent,g.seedRange,g.trials.map(t=>[t.seed,t.challengerSeat])]);if(identity(old)!==identity(fresh))throw Error(`Replacement changed seed/seat/difficulty schedule: ${old.gameId}`);changed.delete(old.gameId);return fresh;});if(changed.size)throw Error('Replacement contains games absent from base report.');
 const trials=games.flatMap(g=>g.trials),valid=trials.filter(t=>t.terminated&&t.validated&&!t.error),times=trials.flatMap(t=>t.timings),totals={matches:trials.length,valid:valid.length,legallyApplied:trials.reduce((n,t)=>n+t.legallyApplied,0),decisions:trials.reduce((n,t)=>n+t.decisions,0),meanRankScore:valid.reduce((n,t)=>n+t.rankScore,0)/Math.max(1,valid.length),meanNormalizedMargin:valid.reduce((n,t)=>n+t.normalizedMargin,0)/Math.max(1,valid.length),godMeanMs:times.reduce((n,t)=>n+t,0)/Math.max(1,times.length)};
 return {...base,scope:base.scope+` Provenance: unchanged game policies retain their original full source-frozen trial blocks; ${replacement.games.map(g=>g.gameId).join(', ')} is replaced by its entire same-seed/same-seat rerun. No individual trial or negative result was selected or removed. Current SHA-256 hashes are verified for every reused core/game policy.`,sourceHashes,games,totals,frozenSources:true,ok:games.every(g=>g.invalidGames===0&&g.legalRate===1&&g.challengerCoverage===1),overallPositive:totals.meanRankScore>.5&&totals.meanNormalizedMargin>0};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const arg=(name:string,fallback:string)=>{const value=process.argv.find(a=>a.startsWith(`--${name}=`))?.slice(name.length+3)??fallback;if(!/^[a-zA-Z0-9_-]+\.json$/.test(value))throw Error('Raw report names must stay in the QA directory.');return value;},base=arg('base','benchmark-pre-long-history.json'),replacement=arg('replacement','benchmark-point-final.json'),output=arg('output','benchmark.json').slice(0,-5);
 const directory=new URL('../../artifacts/v4.1-qa/',import.meta.url),basePath=new URL(base,directory),replacementPath=new URL(replacement,directory),report=mergeIsmctsBenchmarks(JSON.parse(readFileSync(basePath,'utf8')),JSON.parse(readFileSync(replacementPath,'utf8')));
 const provenance={base,replacement,baseSha256:createHash('sha256').update(readFileSync(basePath)).digest('hex'),replacementSha256:createHash('sha256').update(readFileSync(replacementPath)).digest('hex')};writeIsmctsBenchmarkReport(Object.assign(report,{provenance}),output);appendFileSync(new URL(`${output}.md`,directory),`\n\nRaw source-frozen reports: ${provenance.base} (${provenance.baseSha256}); ${provenance.replacement} (${provenance.replacementSha256}).\n`);console.log(JSON.stringify({totals:report.totals,ok:report.ok,overallPositive:report.overallPositive,provenance}));
}
