import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import '../../src/v40/bootstrap';
import {ensureGameRuntime} from '../../src/v40/registry';
import {createV2SeasonPlayers} from '../../src/data/npcs';
import {createSeededRng} from '../../src/utils/rng';
import {neutralProfiler,clearAiDecisionTraces,getAiDecisionTraces} from '../../src/ai/kernel';
import type {Player} from '../../src/types/game';
import type {DeathMatchInitContext} from '../../src/v2/pluginTypes';

export const CFR_BENCHMARK_GAMES=['eCard','onePoker','indianPoker','doubleSidedPoker','blackAndWhite','blackWhite2','choiceHoldem','zeroNim','gradation','dotty'] as const;
type GameId=typeof CFR_BENCHMARK_GAMES[number];
type Difficulty='rookie'|'pro'|'god';
export interface BenchmarkOptions {games?:readonly GameId[];pairs?:number;firstSeed?:number;maxSteps?:number;challenger?:Difficulty;opponent?:Difficulty;onGame?:(row:BenchmarkGame)=>void}
export interface BenchmarkTrial {seed:number;challengerSeat:0|1;winner:'challenger'|'opponent'|'draw';margin:number;decisions:number;cfrHits:number;fallbacks:number;rookieDecisions:number;traceDecisions:number;legallyApplied:number;terminated:boolean;validated:boolean;error?:string}
export interface BenchmarkGame {gameId:GameId;challenger:Difficulty;opponent:Difficulty;seedRange:[number,number];trials:BenchmarkTrial[];wins:number;losses:number;draws:number;winRate:number;scoreRate:number;meanMargin:number;wilson95:[number,number];cfrHits:number;fallbacks:number;challengerCoverage:number;legallyApplied:number;decisions:number;legalRate:number;validGames:number;invalidGames:number;clearPositive:boolean;unit:string}
export interface BenchmarkReport {version:1;kind:'actual-engine-head-to-head';seedPolicy:string;scope:string;tableHashes:Record<string,string>;frozenTables:boolean;games:BenchmarkGame[];ok:boolean;allPositive:boolean}
const integer=(v:number,min:number,max:number)=>Number.isInteger(v)&&v>=min&&v<=max;
export function wilsonInterval(wins:number,total:number):[number,number]{if(!total)return[0,1];const z=1.959963984540054,p=wins/total,d=1+z*z/total,m=(p+z*z/(2*total))/d,h=z*Math.sqrt(p*(1-p)/total+z*z/(4*total*total))/d;return[Math.max(0,m-h),Math.min(1,m+h)];}

function roster():Player[]{return createV2SeasonPlayers(8,createSeededRng(411201)).slice(0,2).map((p,i)=>({...p,id:i===0?'human':'benchmark-opponent',isHuman:i===0,personality:{logic:.55,risk:.5,loyalty:.5,vengeance:.5},aiBrain:{enabled:true,profile:neutralProfiler()},pieces:[]}));}
const status=(id:GameId,state:any):string=>id==='blackAndWhite'?state.match.status:state.status;
const actor=(id:GameId,state:any):string=>id==='blackAndWhite'?state.players[state.match.turn==='human'?0:1]!.id:state.turn;
function margin(id:GameId,state:any,challenger:string):number {
 const enemy=state.players.find((p:Player)=>p.id!==challenger)!.id;
 if(id==='blackAndWhite'){const seat=state.players[0].id===challenger?'human':'ai',other=seat==='human'?'ai':'human';return state.match.scores[seat]-state.match.scores[other];}
 const values=state.chips??state.wins??state.scores;return values&&typeof values[challenger]==='number'?values[challenger]-values[enemy]:0;
}

/** Every strategy call receives only its seat's existing lawful observation, never the referee state. */
async function playTrial(id:GameId,seed:number,challengerSeat:0|1,options:Required<Pick<BenchmarkOptions,'challenger'|'opponent'|'maxSteps'>>):Promise<BenchmarkTrial>{
 const module=await ensureGameRuntime(id),engine:any=await import(`../../src/minigames/${id}/engine.ts`),players=roster(),challenger=players[challengerSeat]!.id;
 const context:DeathMatchInitContext={players,contracts:[],day:1,matchId:`cfr-benchmark:${id}:${seed}:${challengerSeat}`,rngSeed:seed,difficulty:'pro'};
 let state:any=module.plugin.createInitialState(context as never),decisions=0,cfrHits=0,fallbacks=0,rookieDecisions=0,traceDecisions=0,legallyApplied=0;
 const trial:BenchmarkTrial={seed,challengerSeat,winner:'draw',margin:0,decisions:0,cfrHits:0,fallbacks:0,rookieDecisions:0,traceDecisions:0,legallyApplied:0,terminated:false,validated:false};
 // Rule chance and each seat's strategy have separate streams. One policy's
 // number of Softmax draws cannot perturb the next hand's chance event.
 const chanceRng=createSeededRng(`cfr-benchmark:${id}:${seed}:chance`),seatStreams=Object.fromEntries(players.map(p=>[p.id,createSeededRng(`cfr-benchmark:${id}:${seed}:${p.id}`)]));
 const tier=(seat:string)=>seat===challenger?options.challenger:options.opponent;
 try{
  for(let steps=0;steps<options.maxSteps&&status(id,state)!=='FINISHED';steps++){
   const stage=status(id,state);
   if(id==='blackAndWhite'&&stage==='AWAITING_REVEAL'){state={...state,match:engine.resolveRound(state.match)};continue;}
   if(id==='blackAndWhite'&&stage==='TIEBREAK'){state={...state,match:engine.resolveTiebreak(state.match,chanceRng)};continue;}
   if(id==='indianPoker'&&stage==='TIEBREAK'){state=engine.resolvePokerTiebreak(state,chanceRng);continue;}
   if(id==='eCard'&&stage==='REVEAL'){state=engine.revealECard(state);continue;}
   if(id==='blackWhite2'&&stage==='REVEAL'){state=engine.revealBw2(state);continue;}
   if(stage==='ROUND_RESULT'||id==='eCard'&&stage==='DUEL_RESULT'){
    const next:Record<GameId,()=>any>={eCard:()=>engine.advanceECard(state),onePoker:()=>engine.advanceOneRound(state),indianPoker:()=>engine.advancePokerRound(state),doubleSidedPoker:()=>engine.advanceDoubleRound(state),blackAndWhite:()=>({...state,match:engine.advanceRound(state.match)}),blackWhite2:()=>engine.advanceBw2(state),choiceHoldem:()=>engine.advanceChoiceRound(state),zeroNim:()=>engine.advanceZeroRound(state),gradation:()=>engine.advanceGradation(state),dotty:()=>engine.advanceDotty(state)};state=next[id]();continue;
   }
   const acting=actor(id,state),difficulty=tier(acting),own=state.players.find((p:Player)=>p.id===acting)!,rng=seatStreams[acting]!;
   if(id==='dotty'&&stage==='SETUP'){state=engine.sealDottyBeads(state,acting,1+Math.floor(rng()*10));continue;}
   if(id==='gradation'&&stage==='FILLING'){
    const {chooseGradationConstruction}=await import('../../src/ai/cfr/games/gradation');
    // The human seat is driven by an agent; choosing its legal initial loadout is explicit.
    state=engine.fillGradation(state,acting,chooseGradationConstruction(own,difficulty,rng));continue;
   }
   clearAiDecisionTraces();let action:any;
   switch(id){
    case'eCard':action=engine.chooseECardAction({...engine.buildECardObservation(state,acting),difficulty},rng);break;
    case'onePoker':action=engine.chooseOneAction({...engine.buildOneObservation(state,acting),difficulty},rng);break;
    case'indianPoker':action=engine.choosePokerAction({...engine.getIndianPokerObservation(state,acting),difficulty},own,rng);break;
    case'doubleSidedPoker':action=engine.chooseDoubleAction({...engine.buildDoubleObservation(state,acting),difficulty},rng);break;
    case'blackAndWhite':{const ai=await import('../../src/minigames/blackAndWhite/ai');action=ai.chooseCard(engine.buildAiObservation(state.match,state.players[0].id===acting?'human':'ai'),own,1,rng,difficulty);break;}
    case'blackWhite2':action=engine.chooseBw2Bid({...engine.buildBw2Observation(state,acting),difficulty},rng);break;
    case'choiceHoldem':action=engine.chooseChoiceAction({...engine.buildChoiceObservation(state,acting),difficulty},rng);break;
    case'zeroNim':action=engine.chooseZeroAction({...engine.buildZeroObservation(state,acting),difficulty},rng);break;
    case'gradation':action=engine.chooseGradationJar({...engine.buildGradationObservation(state,acting),difficulty},rng);break;
    case'dotty':action=engine.chooseDottyGuess({...engine.buildDottyObservation(state,acting),difficulty},rng);break;
   }
   decisions++;const traces=getAiDecisionTraces().filter(t=>t.gameId===id);traceDecisions+=Number(traces.length>0);
   if(acting===challenger&&difficulty!=='rookie'){if(traces.some(t=>t.policy?.source==='cfr'))cfrHits++;else fallbacks++;}else if(difficulty==='rookie')rookieDecisions++;
   switch(id){
    case'eCard':state=action.kind==='STAKE'?engine.setECardStake(state,acting,action.amount):engine.selectECard(state,acting,action.index);break;
    case'onePoker':state=action.kind==='SELECT'?engine.selectOneCard(state,acting,action.index):engine.applyOneBet(state,acting,action);break;
    case'indianPoker':state=engine.applyPokerAction(state,acting,action);break;
    case'doubleSidedPoker':state=action.kind==='FACE'?engine.selectDoubleFace(state,acting,action.face):engine.applyDoubleBet(state,acting,action);break;
    case'blackAndWhite':state={...state,match:engine.lockCard(state.match,state.players[0].id===acting?'human':'ai',action.card)};break;
    case'blackWhite2':state=engine.sealBw2Bid(state,acting,action);break;
    case'choiceHoldem':state=action.kind==='ARRANGE'?engine.arrangeChoiceCards(state,acting,action.openIndex):action.kind==='PICK'?engine.chooseChoiceCard(state,acting,action.selection):engine.applyChoiceBet(state,acting,action);break;
    case'zeroNim':state=action.kind==='PLAY'?engine.playZeroCard(state,acting,action.index):engine.applyZeroBet(state,acting,action);break;
    case'gradation':state=engine.selectGradation(state,acting,action);break;
    case'dotty':state=engine.guessDotty(state,acting,action.sum,action.source);break;
   }
   legallyApplied++;
  }
  trial.terminated=status(id,state)==='FINISHED';if(!trial.terminated)throw Error(`Step limit ${options.maxSteps} exceeded at ${status(id,state)}.`);
  trial.validated=module.plugin.validateRuntime(state,context as never);if(!trial.validated)throw Error('Official terminal validator rejected engine trajectory.');
  const result=module.plugin.getResult(state as never),winners=result.winnerIds;trial.winner=winners.includes(challenger)?'challenger':winners.length?'opponent':'draw';trial.margin=margin(id,state,challenger);
 }catch(error){trial.error=error instanceof Error?error.message:String(error);}
 return {...trial,decisions,cfrHits,fallbacks,rookieDecisions,traceDecisions,legallyApplied};
}

export async function runCfrBenchmark(options:BenchmarkOptions={}):Promise<BenchmarkReport>{
 const {pairs=16,firstSeed=411200,maxSteps=2400,challenger='god',opponent='rookie'}=options,games=options.games??CFR_BENCHMARK_GAMES;
 if(!integer(pairs,1,1000)||!integer(firstSeed,0,0xffffffff-pairs)||!integer(maxSteps,1,100000)||games.some(id=>!CFR_BENCHMARK_GAMES.includes(id)))throw Error('Invalid benchmark options.');
 const tableHash=(id:GameId)=>createHash('sha256').update(readFileSync(new URL(`../../src/ai/cfr/tables/${id}.cfr.json`,import.meta.url))).digest('hex'),tableHashes=Object.fromEntries(games.map(id=>[id,tableHash(id)]));
 const output:BenchmarkGame[]=[];
 for(const gameId of games){
  const trials:BenchmarkTrial[]=[];for(let i=0;i<pairs;i++)for(const seat of [0,1] as const)trials.push(await playTrial(gameId,firstSeed+i,seat,{challenger,opponent,maxSteps}));
  const valid=trials.filter(t=>t.terminated&&t.validated&&!t.error),wins=valid.filter(t=>t.winner==='challenger').length,losses=valid.filter(t=>t.winner==='opponent').length,draws=valid.length-wins-losses,cfrHits=trials.reduce((n,t)=>n+t.cfrHits,0),fallbacks=trials.reduce((n,t)=>n+t.fallbacks,0),legallyApplied=trials.reduce((n,t)=>n+t.legallyApplied,0),decisions=trials.reduce((n,t)=>n+t.decisions,0),interval=wilsonInterval(wins,valid.length);
  const row:BenchmarkGame={gameId,challenger,opponent,seedRange:[firstSeed,firstSeed+pairs-1],trials,wins,losses,draws,winRate:valid.length?wins/valid.length:0,scoreRate:valid.length?(wins+.5*draws)/valid.length:0,meanMargin:valid.length?valid.reduce((n,t)=>n+t.margin,0)/valid.length:0,wilson95:interval,cfrHits,fallbacks,challengerCoverage:cfrHits/Math.max(1,cfrHits+fallbacks),legallyApplied,decisions,legalRate:legallyApplied/Math.max(1,decisions),validGames:valid.length,invalidGames:trials.length-valid.length,clearPositive:interval[0]>.5,unit:['gradation','dotty','blackAndWhite','blackWhite2'].includes(gameId)?'round-win differential':'terminal chip differential'};
  output.push(row);options.onGame?.(row);
 }
 const frozenTables=games.every(id=>tableHash(id)===tableHashes[id]);
 return {version:1,kind:'actual-engine-head-to-head',seedPolicy:'Consecutive unfiltered uint32 seeds; each seed run in both seat assignments; independent fixed streams for each seat and rule chance; no result-dependent seed selection.',scope:'Actual complete rules engine matches, not training matrices. Identical neutral personas and profiles, no paid peeks/modifiers. Initial rule/deal difficulty is pro for both seats; legal per-action observations use the configured seat difficulty. Gradation NPC construction retains common pro generation; only the bot-driven human construction is selected explicitly. Finite samples are diagnostic, not a full-game Nash or statistical-strength proof.',tableHashes,frozenTables,games:output,ok:frozenTables&&output.every(g=>g.invalidGames===0&&g.legalRate===1),allPositive:output.every(g=>g.scoreRate>.5)};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const arg=(name:string)=>process.argv.find(s=>s.startsWith(`--${name}=`))?.slice(name.length+3),pairs=Number(arg('pairs')??16),firstSeed=Number(arg('seed')??411200),requested=arg('games'),games=requested?requested.split(',')as GameId[]:undefined;
 const report=await runCfrBenchmark({pairs,firstSeed,games,onGame:row=>console.log(JSON.stringify({game:row.gameId,wins:row.wins,losses:row.losses,draws:row.draws,scoreRate:row.scoreRate,meanMargin:row.meanMargin,coverage:row.challengerCoverage,legalRate:row.legalRate,invalid:row.invalidGames,...(row.invalidGames?{errors:row.trials.filter(t=>t.error).slice(0,3)}:{})}))});
 const directory=new URL('../../artifacts/v4.1-m2-qa/',import.meta.url),suffix=arg('tag'),file=suffix&&/^[a-zA-Z0-9_-]+$/.test(suffix)?`benchmark-${suffix}`:'benchmark';mkdirSync(directory,{recursive:true});writeFileSync(new URL(`${file}.json`,directory),JSON.stringify(report,null,2));
 const lines=['# CFR+ actual-engine head-to-head','',report.scope,'',report.seedPolicy,'','| Game | W/L/D | Score | 95% win CI | Mean margin | CFR hit | Legal |','|---|---|---:|---|---:|---:|---:|',...report.games.map(g=>`| ${g.gameId} | ${g.wins}/${g.losses}/${g.draws} | ${(g.scoreRate*100).toFixed(1)}% | ${g.wilson95.map(n=>(n*100).toFixed(1)).join('–')}% | ${g.meanMargin.toFixed(3)} | ${(g.challengerCoverage*100).toFixed(1)}% | ${(g.legalRate*100).toFixed(1)}% |`),'',`Legal/termination gate: ${report.ok?'PASS':'FAIL'}. All games observed positive score rate: ${report.allPositive}. A negative result remains in this report; it is not removed or relabelled a victory.`];writeFileSync(new URL(`${file}.md`,directory),lines.join('\n'));if(!report.ok)process.exitCode=1;
}
