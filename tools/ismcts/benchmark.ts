import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {pathToFileURL} from 'node:url';
import '../../src/v40/bootstrap';
import {ensureGameRuntime} from '../../src/v40/registry';
import {createV2SeasonPlayers} from '../../src/data/npcs';
import {createRelationshipMatrix} from '../../src/ai/relationships';
import {createSeededRng} from '../../src/utils/rng';
import {neutralProfiler,clearAiDecisionTraces,getAiDecisionTraces} from '../../src/ai/kernel';
import type {Player} from '../../src/types/game';

export const ISMCTS_BENCHMARK_GAMES=['buckshotRoulette','liarsDeck','hitStay','sniperPoker','choicePoker','airPoker','roulette24','pointRoulette'] as const;
type GameId=typeof ISMCTS_BENCHMARK_GAMES[number];
type Difficulty='rookie'|'pro'|'god';
export interface BenchmarkOptions {games?:readonly GameId[];pairs?:number;firstSeed?:number;maxSteps?:number;challenger?:Difficulty;opponent?:Difficulty;onGame?:(row:BenchmarkGame)=>void}
export interface BenchmarkTrial {seed:number;challengerSeat:0|1;winner:'challenger'|'opponent'|'draw';rank:number;rankScore:number;margin:number;normalizedMargin:number;decisions:number;searches:number;challengerDecisions:number;challengerSearches:number;legallyApplied:number;terminated:boolean;validated:boolean;trajectoryHash:string;timings:number[];stageTimings:{stage:string;ms:number}[];error?:string}
export interface BenchmarkGame {gameId:GameId;players:number;challenger:Difficulty;opponent:Difficulty;seedRange:[number,number];trials:BenchmarkTrial[];wins:number;losses:number;draws:number;winRate:number;randomWinnerBaseline:number;meanRankScore:number;safeRate:number;meanMargin:number;meanNormalizedMargin:number;wilson95:[number,number];searches:number;challengerCoverage:number;legallyApplied:number;decisions:number;legalRate:number;validGames:number;invalidGames:number;timing:{count:number;meanMs:number;p95Ms:number;maxMs:number};unit:string}
export interface BenchmarkReport {version:1;kind:'actual-engine-ismcts-head-to-head';seedPolicy:string;scope:string;sourceHashes:Record<string,string>;frozenSources:boolean;games:BenchmarkGame[];totals:{matches:number;valid:number;legallyApplied:number;decisions:number;meanRankScore:number;meanNormalizedMargin:number;godMeanMs:number};ok:boolean;overallPositive:boolean}
const mainGames=new Set<GameId>(['liarsDeck','hitStay','pointRoulette']);
const int=(v:number,min:number,max:number)=>Number.isInteger(v)&&v>=min&&v<=max;
const hash=(value:string)=>createHash('sha256').update(value).digest('hex');
export function wilsonInterval(wins:number,total:number):[number,number]{if(!total)return[0,1];const z=1.959963984540054,p=wins/total,d=1+z*z/total,m=(p+z*z/(2*total))/d,h=z*Math.sqrt(p*(1-p)/total+z*z/(4*total*total))/d;return[Math.max(0,m-h),Math.min(1,m+h)];}
function roster(count:number):Player[]{return createV2SeasonPlayers(8,createSeededRng(413201)).slice(0,count).map((p,i)=>({...p,id:`benchmark-seat-${i}`,isHuman:false,personality:{logic:.55,risk:.5,loyalty:.5,vengeance:.5},psyche:undefined,aiBrain:{enabled:true,profile:neutralProfiler()},pieces:[]}));}
function timing(values:number[]){const sorted=[...values].sort((a,b)=>a-b);return {count:values.length,meanMs:values.reduce((n,v)=>n+v,0)/Math.max(1,values.length),p95Ms:sorted[Math.min(sorted.length-1,Math.floor(sorted.length*.95))]??0,maxMs:sorted.at(-1)??0};}
function terminalValues(id:GameId,s:any):Record<string,number>{const values=id==='buckshotRoulette'?s.wins:id==='airPoker'?s.bios:id==='pointRoulette'?Object.fromEntries(s.players.map((p:Player)=>[p.id,s.credits[p.id]-Number(!!s.hits[p.id])*16])):id==='liarsDeck'?s.scores:s.chips;return Object.fromEntries(s.players.map((p:Player)=>{const [n,d]=id==='hitStay'?String(values[p.id]).split('/').map(Number):[Number(values[p.id]),1];return[p.id,n!/d!];}));}

/** Only existing lawful seat observations are sent to policies; the referee applies their legal commands. */
async function playTrial(id:GameId,seed:number,challengerSeat:0|1,options:Required<Pick<BenchmarkOptions,'challenger'|'opponent'|'maxSteps'>>):Promise<BenchmarkTrial>{
 const runtime=await ensureGameRuntime(id),engine:any=await import(`../../src/minigames/${id}/engine.ts`),players=roster(mainGames.has(id)?4:2),challenger=players[challengerSeat]!.id;
 const context={players,relationships:createRelationshipMatrix(players),contracts:[],socialSignals:[],day:1,matchId:`ismcts-benchmark:${id}:${seed}:${challengerSeat}`,rngSeed:seed,difficulty:'pro' as const};
 let state:any=runtime.plugin.createInitialState(context as never),decisions=0,searches=0,challengerDecisions=0,challengerSearches=0,legallyApplied=0;const timings:number[]=[],stageTimings:{stage:string;ms:number}[]=[],commands:string[]=[];
 const trial:BenchmarkTrial={seed,challengerSeat,winner:'draw',rank:0,rankScore:0,margin:0,normalizedMargin:0,decisions:0,searches:0,challengerDecisions:0,challengerSearches:0,legallyApplied:0,terminated:false,validated:false,trajectoryHash:'',timings,stageTimings};
 // Each seat's independent stream prevents one bot's draw count from changing any other seat's policy.
 const streams=Object.fromEntries(players.map(p=>[p.id,createSeededRng(`ismcts-benchmark:${id}:${seed}:${p.id}`)]));
 const decide=(acting:string,kind:'normal'|'snipe'='normal')=>{
  const difficulty=acting===challenger?options.challenger:options.opponent,rng=streams[acting]!;clearAiDecisionTraces();let action:any;const start=performance.now();
  switch(id){
   case'buckshotRoulette':action=engine.chooseBuckshotAction({...engine.buildBuckshotObservation(state,acting),difficulty},rng);break;
   case'liarsDeck':action=engine.chooseLiarAction({...engine.buildLiarObservation(state,acting),difficulty},rng);break;
   case'hitStay':action=engine.chooseHitAction({...engine.buildHitObservation(state,acting),difficulty},rng);break;
   case'sniperPoker':action=kind==='snipe'?engine.chooseSniperTarget({...engine.buildSniperObservation(state,acting),difficulty},rng):engine.chooseSniperBet({...engine.buildSniperObservation(state,acting),difficulty},rng);break;
   case'choicePoker':action=engine.chooseChoiceAction({...engine.buildChoiceObservation(state,acting),difficulty},rng);break;
   case'airPoker':action=engine.chooseAirDecision({...engine.buildAirObservation(state,acting),difficulty},rng);break;
   case'roulette24':action=engine.chooseRoulette24Action({...engine.buildRoulette24Observation(state,acting),difficulty},rng);break;
   case'pointRoulette':action=engine.choosePointAction({...engine.buildPointObservation(state,acting),difficulty},rng);break;
  }
  const elapsed=performance.now()-start,traces=getAiDecisionTraces().filter(t=>t.gameId===id),searched=traces.some(t=>!!t.search);decisions++;searches+=Number(searched);if(acting===challenger){challengerDecisions++;challengerSearches+=Number(searched);if(difficulty==='god'){timings.push(elapsed);stageTimings.push({stage:state.status,ms:elapsed});}}
  // Hash only chosen commands for deterministic replay checks; never persist private observations/worlds.
  commands.push(JSON.stringify([state.round,state.status,acting,action]));return action;
 };
 try{
  for(let steps=0;steps<options.maxSteps&&state.status!=='FINISHED';steps++){
   if(id==='buckshotRoulette'&&state.status!=='PLAYING'){state=engine.advanceBuckshot(state);continue;}
   if(state.status==='ROUND_RESULT'){
    const advances:Partial<Record<GameId,string>>={liarsDeck:'advanceLiarRound',hitStay:'advanceHitRound',sniperPoker:'advanceSniperRound',choicePoker:'advanceChoiceRound',airPoker:'advanceAir'};
    state=engine[advances[id]!](state);continue;
   }
   if(id==='sniperPoker'&&state.status==='AWAITING_REVEAL'){state=engine.resolveSniperRound(state);continue;}
   if(id==='sniperPoker'&&state.status==='SNIPE'){for(const p of state.players){state=engine.lockSniperTarget(state,p.id,decide(p.id,'snipe'));legallyApplied++;}continue;}
   if(id==='pointRoulette'&&state.status==='FIRING'){state=engine.firePoint(state);continue;}
   if(id==='roulette24'&&state.status==='PLANTING'){state=engine.plantRoulette24(state,state.turn,engine.seededRoulette24Plants(seed,state.turn));continue;}
   const acting=state.turn,action=decide(acting);
   switch(id){
    case'buckshotRoulette':state=engine.applyBuckshotAction(state,acting,action);break;
    case'liarsDeck':state=engine.applyLiarAction(state,acting,action);break;
    case'hitStay':state=action.kind==='REVEAL'?engine.revealHitCard(state,acting,action.index):action.kind==='HIT'||action.kind==='STAY'?engine.applyHitDraw(state,acting,action.kind):engine.applyHitBet(state,acting,action);break;
    case'sniperPoker':state=engine.applySniperBet(state,acting,action);break;
    case'choicePoker':state=engine.applyChoiceAiAction(state,acting,action);break;
    case'airPoker':state=engine.applyAirDecision(state,acting,action);break;
    case'roulette24':state=engine.actRoulette24(state,acting,action);break;
    case'pointRoulette':state=action.kind==='SWAP'?engine.swapPoint(state,acting,action.pair):engine.actPoint(state,acting,action);break;
   }
   legallyApplied++;
  }
  trial.terminated=state.status==='FINISHED';if(!trial.terminated)throw Error(`Step limit ${options.maxSteps} exceeded at ${state.status}.`);
  trial.validated=runtime.plugin.validateRuntime(state,context as never);if(!trial.validated)throw Error('Official terminal validator rejected complete engine trajectory.');
  const result=runtime.plugin.getResult(state as never) as {winnerIds:string[];rankingIds?:string[]},ranks=result.rankingIds??[...result.winnerIds,...players.map(p=>p.id).filter(id=>!result.winnerIds.includes(id))];trial.rank=ranks.indexOf(challenger)+1;if(trial.rank<1||trial.rank>players.length)throw Error('Official result omitted challenger rank.');trial.rankScore=1-(trial.rank-1)/(players.length-1);
  trial.winner=result.winnerIds.includes(challenger)?'challenger':result.winnerIds.length?'opponent':'draw';
  const values=terminalValues(id,state),other=players.filter(p=>p.id!==challenger).map(p=>values[p.id]!);trial.margin=values[challenger]!-other.reduce((n,v)=>n+v,0)/other.length;
  const scale=id==='buckshotRoulette'?2:id==='airPoker'?40:id==='roulette24'?150:id==='sniperPoker'?20:id==='choicePoker'?50:id==='hitStay'?30:id==='pointRoulette'?16:Math.max(1,state.history.length);trial.normalizedMargin=trial.margin/scale;if(!Number.isFinite(trial.margin)||!Number.isFinite(trial.normalizedMargin))throw Error('Non-finite terminal payoff conversion.');
 }catch(error){trial.error=error instanceof Error?error.message:String(error);}
 return {...trial,decisions,searches,challengerDecisions,challengerSearches,legallyApplied,trajectoryHash:hash(commands.join('\n'))};
}

export async function runIsmctsBenchmark(options:BenchmarkOptions={}):Promise<BenchmarkReport>{
 const {pairs=16,firstSeed=413200,maxSteps=1800,challenger='god',opponent='rookie'}=options,games=options.games??ISMCTS_BENCHMARK_GAMES;
 if(!int(pairs,1,1000)||!int(firstSeed,0,0xffffffff-pairs)||!int(maxSteps,1,100000)||games.some(id=>!ISMCTS_BENCHMARK_GAMES.includes(id)))throw Error('Invalid benchmark options.');
 const files=['search.ts','policy.ts','resolve.ts',...games.map(id=>`games/${id}.ts`)],sourceHash=(file:string)=>hash(readFileSync(new URL(`../../src/ai/ismcts/${file}`,import.meta.url),'utf8')),sourceHashes=Object.fromEntries(files.map(file=>[file,sourceHash(file)])),output:BenchmarkGame[]=[];
 for(const gameId of games){
  const trials:BenchmarkTrial[]=[];for(let i=0;i<pairs;i++)for(const seat of[0,1]as const)trials.push(await playTrial(gameId,firstSeed+i,seat,{challenger,opponent,maxSteps}));
  const valid=trials.filter(t=>t.terminated&&t.validated&&!t.error),wins=valid.filter(t=>t.winner==='challenger').length,losses=valid.filter(t=>t.winner==='opponent').length,draws=valid.length-wins-losses,legallyApplied=trials.reduce((n,t)=>n+t.legallyApplied,0),decisions=trials.reduce((n,t)=>n+t.decisions,0),challengerDecisions=trials.reduce((n,t)=>n+t.challengerDecisions,0),challengerSearches=trials.reduce((n,t)=>n+t.challengerSearches,0),players=mainGames.has(gameId)?4:2;
  const row:BenchmarkGame={gameId,players,challenger,opponent,seedRange:[firstSeed,firstSeed+pairs-1],trials,wins,losses,draws,winRate:wins/Math.max(1,valid.length),randomWinnerBaseline:1/players,meanRankScore:valid.reduce((n,t)=>n+t.rankScore,0)/Math.max(1,valid.length),safeRate:valid.filter(t=>t.rank>0&&t.rank<players).length/Math.max(1,valid.length),meanMargin:valid.reduce((n,t)=>n+t.margin,0)/Math.max(1,valid.length),meanNormalizedMargin:valid.reduce((n,t)=>n+t.normalizedMargin,0)/Math.max(1,valid.length),wilson95:wilsonInterval(wins,valid.length),searches:trials.reduce((n,t)=>n+t.searches,0),challengerCoverage:challengerSearches/Math.max(1,challengerDecisions),legallyApplied,decisions,legalRate:legallyApplied/Math.max(1,decisions),validGames:valid.length,invalidGames:trials.length-valid.length,timing:timing(trials.flatMap(t=>t.timings)),unit:gameId==='pointRoulette'?'remaining AP minus hit penalty16':gameId==='liarsDeck'?'challenge score differential':gameId==='buckshotRoulette'?'round-win differential':gameId==='airPoker'?'BIOS differential':'terminal chip differential'};
  output.push(row);options.onGame?.(row);
 }
 const trials=output.flatMap(g=>g.trials),valid=trials.filter(t=>t.terminated&&t.validated&&!t.error),frozenSources=files.every(f=>sourceHash(f)===sourceHashes[f]),totals={matches:trials.length,valid:valid.length,legallyApplied:trials.reduce((n,t)=>n+t.legallyApplied,0),decisions:trials.reduce((n,t)=>n+t.decisions,0),meanRankScore:valid.reduce((n,t)=>n+t.rankScore,0)/Math.max(1,valid.length),meanNormalizedMargin:valid.reduce((n,t)=>n+t.normalizedMargin,0)/Math.max(1,valid.length),godMeanMs:timing(trials.flatMap(t=>t.timings)).meanMs};
 return {version:1,kind:'actual-engine-ismcts-head-to-head',seedPolicy:'16 consecutive unfiltered seeds by default; every seed run with the challenger in seats0 and1, with independent deterministic per-seat strategy streams; no seed filtering or result-dependent retries.',scope:'Actual complete official engine matches with terminal replay validators. Equal pro initial resources, identical neutral personas/profiles, no psychological collapse overrides, no modifiers or paid peeks. Only the acting policy observation overrides difficulty. Duels are god vs rookie; the three four-seat mains are one god vs three rookies, using normalized rank (random baseline0.5) and safe rank plus raw win rate (baseline0.25), not misreporting every safe finish as a victory. All seats are agent-controlled with no human early-death stop. Finite-sample diagnostics do not prove exploitability or full-game Nash equilibrium. Timings are observational only, never a stopping rule.',sourceHashes,frozenSources,games:output,totals,ok:frozenSources&&output.every(g=>g.invalidGames===0&&g.legalRate===1&&g.challengerCoverage===1),overallPositive:totals.meanRankScore>.5&&totals.meanNormalizedMargin>0};
}

export function writeIsmctsBenchmarkReport(report:BenchmarkReport,file='benchmark'):void {
 if(!/^[a-zA-Z0-9_-]+$/.test(file))throw Error('Invalid report filename.');
 const directory=new URL('../../artifacts/v4.1-qa/',import.meta.url);mkdirSync(directory,{recursive:true});writeFileSync(new URL(`${file}.json`,directory),JSON.stringify(report,null,2));
 const lines=['# ISMCTS actual-engine deterministic benchmark','',report.scope,'',report.seedPolicy,'','| Game | N | W/L/D | Win% (random baseline) | Mean rank score | Safe% | Mean margin | Normalized margin | god mean / p95 ms | Search coverage | Legal |','|---|---:|---|---|---:|---:|---:|---:|---:|---:|---:|',...report.games.map(g=>`| ${g.gameId} | ${g.players} | ${g.wins}/${g.losses}/${g.draws} | ${(100*g.winRate).toFixed(1)}% (${(100*g.randomWinnerBaseline).toFixed(0)}%) | ${g.meanRankScore.toFixed(3)} | ${(100*g.safeRate).toFixed(1)}% | ${g.meanMargin.toFixed(3)} | ${g.meanNormalizedMargin.toFixed(3)} | ${g.timing.meanMs.toFixed(2)} / ${g.timing.p95Ms.toFixed(2)} | ${(100*g.challengerCoverage).toFixed(1)}% | ${(100*g.legalRate).toFixed(1)}% |`),'',`Matches: ${report.totals.valid}/${report.totals.matches}; legal actions: ${report.totals.legallyApplied}/${report.totals.decisions}; overall normalized rank score ${report.totals.meanRankScore.toFixed(3)} (random0.5); normalized net margin ${report.totals.meanNormalizedMargin.toFixed(3)}; god mean ${report.totals.godMeanMs.toFixed(2)}ms.`,`Legal/termination/search-coverage gate: ${report.ok?'PASS':'FAIL'}. Overall positive observed performance: ${report.overallPositive}. Negative per-game results remain visible and are not recategorized as wins.`,`Source hashes unchanged during each source-verified run: ${report.frozenSources}. No wallclock value feeds back into any policy decision.`];writeFileSync(new URL(`${file}.md`,directory),lines.join('\n'));
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const arg=(name:string)=>process.argv.find(s=>s.startsWith(`--${name}=`))?.slice(name.length+3),pairs=Number(arg('pairs')??16),firstSeed=Number(arg('seed')??413200),requested=arg('games'),games=requested?requested.split(',')as GameId[]:undefined;
 const report=await runIsmctsBenchmark({pairs,firstSeed,games,onGame:row=>console.log(JSON.stringify({game:row.gameId,WLD:[row.wins,row.losses,row.draws],rankScore:row.meanRankScore,meanMargin:row.meanMargin,normalizedMargin:row.meanNormalizedMargin,coverage:row.challengerCoverage,legalRate:row.legalRate,meanMs:row.timing.meanMs,invalid:row.invalidGames,...(row.invalidGames?{errors:row.trials.filter(t=>t.error).slice(0,3)}:{})}))});
 const suffix=arg('tag'),file=suffix&&/^[a-zA-Z0-9_-]+$/.test(suffix)?`benchmark-${suffix}`:'benchmark';writeIsmctsBenchmarkReport(report,file);console.log(JSON.stringify({totals:report.totals,ok:report.ok,overallPositive:report.overallPositive}));if(!report.ok)process.exitCode=1;
}
