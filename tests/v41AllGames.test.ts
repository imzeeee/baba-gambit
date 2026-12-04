import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import '../src/v40/bootstrap';
import {GAME_CATALOGUE} from '../src/v40/catalog';
import {ensureGameRuntime} from '../src/v40/registry';
import {createV2SeasonPlayers} from '../src/data/npcs';
import {createRelationshipMatrix} from '../src/ai/relationships';
import {createSeededRng} from '../src/utils/rng';
import {neutralProfiler,observeAction,clearAiDecisionTraces,getAiDecisionTraces,normalizeDifficulty,type KernelBrain,type AiDecisionTrace} from '../src/ai/kernel';
import type {MainMatchInitContext} from '../src/v2/pluginTypes';
import {ISMCTS_GAME_IDS} from '../src/ai/ismcts/catalog';

const deepIds=['minorityGame','smuggling','indianPoker','liarsDice','blindAuction','lifetimeAuction','uniqueMinimum','auditLedger','sniperPoker','buckshotRoulette','liarsDeck','choiceHoldem','farmBattle','ambidex','eden','fruitStand'];
const modules=new Map(await Promise.all(GAME_CATALOGUE.map(async game=>[game.id,await ensureGameRuntime(game.id)]as const)));
const mainEngine=await import('../src/m3/mainEngine');
function assertTraceDifficulty(traces:readonly AiDecisionTrace[],gameId:string,actorId:string,difficulty:'rookie'|'pro'|'god'):void {
 const acting=traces.filter(t=>t.gameId===gameId&&t.actorId===actorId);
 assert.ok(acting.length,`${gameId} did not enter shared kernel for acting seat`);
 if((ISMCTS_GAME_IDS as readonly string[]).includes(gameId))assert.ok(acting.some(t=>t.search),`${gameId} must enter real ISMCTS on the active brain path`);
 for(const trace of acting)assert.equal(trace.difficulty,normalizeDifficulty(difficulty),`${gameId}/${actorId} kernel difficulty must match requested tier`);
}
function context(id:string,difficulty:'rookie'|'pro'|'god'):MainMatchInitContext {
 const game=GAME_CATALOGUE.find(g=>g.id===id)!,count=game.kind==='main'?Math.min(6,game.maxPlayers):2;
 let profile=neutralProfiler();for(let i=0;i<6;i++)profile=observeAction(profile,{id:`public:${i}`,gameId:'indianPoker',round:i+1,visibility:'revealed',values:{bluffRate:1,aggressionRate:1}});
 const players=createV2SeasonPlayers(8,createSeededRng(4101)).slice(0,count).map(p=>({...p,aiBrain:{enabled:true,profile} as KernelBrain,pieces:[{id:`ai:${p.id}`,source:'TRADE'as const,glyphId:'NONE'as const,isFlipped:false,rotation:0 as const}]}));
 return {players,relationships:createRelationshipMatrix(players),contracts:[],socialSignals:[],day:1,matchId:`v41-smoke:${id}:${difficulty}`,rngSeed:4101,difficulty,m2Enabled:true};
}
async function engine(id:string):Promise<any>{return id==='commonsPlunder'||id==='goldenMean'?mainEngine:import(`../src/minigames/${id}/engine.ts`);}
/** Preparations use the same legal public stage switches as the table. No secret is replaced. */
function prepare(id:string,e:any,initial:any):any {
 const rng=createSeededRng('v41-public-preparation');
 const human=initial.players.find((p:any)=>p.isHuman)?.id;
 if(id==='blackAndWhite'&&initial.match.turn==='human')return {...initial,match:e.lockCard(initial.match,'human',0)};
 if(id==='indianPoker'&&initial.turn===human)return e.applyPokerAction(initial,human,{kind:'CHECK'});
 if(id==='sniperPoker'&&initial.status==='BETTING'&&initial.turn===human)return e.applySniperBet(initial,human,{kind:'CHECK'});
 if(id==='buckshotRoulette'&&initial.turn===human)return e.advanceBuckshot(e.fireBuckshot(initial,human,'OPPONENT'));
 if(id==='doubleSidedPoker'&&initial.firstId===human){const face=e.selectDoubleFace(initial,human,'FRONT');return face.turn===human?e.applyDoubleBet(face,human,{kind:'CHECK'}):face;}
 if(id==='negativeAuction'&&initial.turn===human)return e.applyNegativeAction(initial,human,{kind:'PASS'});
 if(id==='smuggling'&&initial.status==='LOAD'&&e.currentSmugglingPlan(initial).smugglerId===human)return e.lockSmugglingLoad(initial,human,50);
 if(id==='blindAuction')return initial;
 if(id==='minorityGame')return initial;
 if(id==='commonsPlunder'||id==='goldenMean')return e.prepareNewMain(initial,rng);
 if(id==='darkHorseRace')return e.prepareHorseOrders(initial,rng);
 if(id==='formulaRush')return e.prepareFormulaBids(initial,rng);
 if(id==='auditLedger')return e.openAuditBetting(initial,rng);
 if(id==='eden')return e.openEdenVoting(initial);
 if(id==='fruitStand')return e.openFruitPricing(initial);
 if(id==='silentContact')return e.prepareContactRound(initial,rng);
 if(id==='uniqueMinimum')return initial;
 if(id==='dualCipher'&&initial.status==='SETUP')return e.setCipherSecret(initial,initial.players.find((p:any)=>p.isHuman).id,[0,1,2,3]);
 if(id==='dotty'&&initial.status==='SETUP'){const sealed=e.sealDottyBeads(initial,initial.turn,5);return sealed.turn===human?e.guessDotty(sealed,human,e.legalDottyGuesses(sealed,human)[0],'ROOM'):sealed;}
 if(id==='roulette24'&&initial.status==='PLANTING')return e.plantRoulette24(initial,initial.turn,[0,8,16]);
 if(id==='gradation'&&initial.status==='FILLING')return e.fillGradation(initial,initial.turn,[1,2,3,4,5,6,9]);
 if(id==='horrorRace'&&initial.status==='SUPPORT')return e.chooseHorrorSupport(initial,initial.turn,[0,1]);
 if(id==='zombieHunt'&&initial.status==='PREPARE')return e.openZombieLock(initial);
 return initial;
}
function toMove(id:string,e:any,s:any,players:MainMatchInitContext['players']):string|undefined {if(id==='blackAndWhite')return players[s.match.turn==='human'?0:1]?.id;if(id==='smuggling'){const plan=e.currentSmugglingPlan(s);return s.status==='LOAD'?plan.smugglerId:plan.inspectorId;}return typeof s.turn==='number'?players[s.turn]?.id:s.turn;}
/** Apply adapters prove a returned action is accepted by the actual rules, not merely JSON-shaped. */
function apply(id:string,e:any,s:any,actor:string,a:any):any {
 switch(id){
 case'blindAuction':return s.status==='DECLARE'?e.declareAuctionInterest(s,actor,a):e.lockAuctionBid(s,actor,a.bid);
 case'blackAndWhite':return {...s,match:e.lockCard(s.match,actor===s.players[0].id?'human':'ai',a.card)};
 case'minorityGame':assert.equal(actor,s.players.find((p:any)=>p.isHuman).id);return e.declareMinorityRound(s,a,createSeededRng(4));
 case'commonsPlunder':case'goldenMean':return e.lockNewMain(s,actor,a);
 case'darkHorseRace':return e.lockHorseOrder(s,actor,a);
 case'silentContact':return e.lockContactChoice(s,actor,a,createSeededRng(4));
 case'formulaRush':return s.auctionResolved?e.lockFormulaExpression(s,actor,a):e.lockFormulaBid(s,actor,a);
 case'lifetimeAuction':return e.lockLifetimeBid(s,actor,a);
 case'uniqueMinimum':return s.status==='OFFER'?e.lockUniqueOffer(s,actor,a,createSeededRng(4)):e.lockUniqueChoice(s,actor,a);
 case'auditLedger':return e.lockAuditBet(s,actor,a);
 case'smuggling':return s.status==='LOAD'?e.lockSmugglingLoad(s,actor,a):e.resolveSmugglingInspection(s,actor,a.decision,a.suspicion);
 case'heavyThirteen':return s.status==='SUBMIT'?e.lockHeavyChoice(s,actor,a):e.lockHeavyPass(s,actor,a);
 case'indianPoker':return e.applyPokerAction(s,actor,a);
 case'dualCipher':return e.submitCipherGuess(s,actor,a);
 case'limitedRps':return s.status==='SELECT'?e.sealRpsCard(s,actor,a):e.applyRpsBet(s,actor,a);
 case'liarsDice':return e.applyDiceDecision(s,actor,a,createSeededRng(4));
 case'twelveShogi':return e.applyShogiAction(s,actor,a);
 case'nineGridFlip':return e.placeFlipCard(s,actor,a.cardId,a.cell);
 case'sniperPoker':return e.applySniperBet(s,actor,a);
 case'siegeBlockade':return s.status==='SETUP'?e.putSiegePiece(s,actor,a):e.applySiegeAction(s,actor,a);
 case'unknownLaw':return e.applyUnknownMove(s,actor,a.direction,a.distance);
 case'buckshotRoulette':return e.applyBuckshotAction(s,actor,a);
 case'choiceHoldem':return e.applyChoiceBet(s,actor,a);
 case'liarsDeck':return e.applyLiarAction(s,actor,a);
 case'doubleSidedPoker':return a.kind==='FACE'?e.selectDoubleFace(s,actor,a.face):e.applyDoubleBet(s,actor,a);
 case'onePoker':return a.kind==='SELECT'?e.selectOneCard(s,actor,a.index):e.applyOneBet(s,actor,a);
 case'eCard':return a.kind==='STAKE'?e.setECardStake(s,actor,a.amount):e.selectECard(s,actor,a.index);
 case'mysteryStock':return a.reduce((next:any,quantity:number,index:number)=>e.planStockTrade(next,actor,index,quantity),s);
 case'zoo':return e.lockZooBid(s,actor,a);
 case'negativeAuction':return e.applyNegativeAction(s,actor,a);
 case'zeroNim':return s.status==='BETTING'?e.applyZeroBet(s,actor,a):e.playZeroCard(s,actor,a.value??a);
 case'farmBattle':assert.equal(actor,s.players.find((p:any)=>p.isHuman).id);return e.resolveFarmRound(s,a);
 case'ambidex':return e.lockAmbidexChoice(s,actor,a);
 case'eden':return e.lockEdenVote(s,actor,a);
 case'gradation':return e.selectGradation(s,actor,a);
 case'pointRoulette':return a.kind==='SWAP'?e.swapPoint(s,actor,a.pair):e.actPoint(s,actor,a);
 case'roulette24':return e.actRoulette24(s,actor,a);
 case'hitStay':return a.kind==='REVEAL'?e.revealHitCard(s,actor,a.index):a.kind==='HIT'||a.kind==='STAY'?e.applyHitDraw(s,actor,a.kind):e.applyHitBet(s,actor,a);
 case'choicePoker':return e.applyChoiceAiAction(s,actor,a);
 case'balanceMancala':return a.kind==='PLACE'?e.placeMancala(s,actor,a.slot):e.sowMancala(s,actor,a.slot);
 case'pointOmok':return e.sealOmokBid(s,actor,a);
 case'monorail':return e.applyRailAction(s,actor,a);
 case'wallGo2':return e.applyWallGoAi(s,actor,a);
 case'grassLaying':return e.applyGrassAction(s,actor,a);
 case'threeStoryOmok':return e.applyThreeAction(s,actor,a);
 case'cardChess':return e.playChessAction(s,actor,a);
 case'cardJanggi':return e.applyJanggiAi(s,actor,a);
 case'predictionRace':return e.applyRaceAction(s,actor,a);
 case'horrorRace':return e.sealHorrorVotes(s,actor,a);
 case'fruitStand':return e.applyFruitAiTurn(s,actor,a);
 case'auctionBingo':return e.sealBingoBid(s,actor,a);
 case'runningMate':return e.applyMateAction(s,actor,a);
 case'secretNumber':return e.pairSecretNumbers(s,actor,a.targetId,a.op);
 case'zombieHunt':return e.sealZombieAction(s,actor,a);
 case'rpsChess':return e.playRpsMove(s,actor,a);
 case'airPoker':return e.applyAirDecision(s,actor,a);
 case'handkerchief':return e.submitHandTime(s,actor,a==='END'?60:a);
 case'dotty':return e.guessDotty(s,actor,a.sum,a.source);
 case'blackWhite2':return e.sealBw2Bid(s,actor,a);
 default:throw Error(`No actual rule-application adapter for ${id}`);
 }
}

for(const game of GAME_CATALOGUE)for(const difficulty of ['rookie','pro','god']as const)test(`v41 ${game.id}/${difficulty} actual enabled decision is deterministic, traced and legal`,async t=>{
 clearAiDecisionTraces();
 const plugin=modules.get(game.id)!.plugin,ctx=context(game.id,difficulty),e=await engine(game.id),initial=plugin.createInitialState(ctx as never),s=prepare(game.id,e,initial),players=(s.players??ctx.players)as typeof ctx.players,turn=toMove(game.id,e,s,players),npcIds=players.filter(p=>!p.isHuman).map(p=>p.id),stagedTrace=getAiDecisionTraces(),ordered=[...new Set([...(turn&&npcIds.includes(turn)?[turn]:[]),...npcIds,...players.map(p=>p.id)].filter((v):v is string=>typeof v==='string'))];
 const failures:string[]=[];let success=false;
 for(const id of ordered){try{clearAiDecisionTraces();const decision=plugin.getAiDecision(s,id,difficulty,createSeededRng(4110)),trace=getAiDecisionTraces();assert.deepEqual(decision,plugin.getAiDecision(s,id,difficulty,createSeededRng(4110)));assertTraceDifficulty(trace,game.id,id,difficulty);assert.notEqual(decision,undefined);const next=apply(game.id,e,s,id,decision);assert.ok(next&&typeof next==='object');
  if(!npcIds.includes(id)){const nextTurn=toMove(game.id,e,next,players);if(nextTurn&&npcIds.includes(nextTurn)){clearAiDecisionTraces();const npcDecision=plugin.getAiDecision(next,nextTurn,difficulty,createSeededRng(4111));assert.deepEqual(npcDecision,plugin.getAiDecision(next,nextTurn,difficulty,createSeededRng(4111)));assertTraceDifficulty(getAiDecisionTraces(),game.id,nextTurn,difficulty);assert.ok(apply(game.id,e,next,nextTurn,npcDecision));t.diagnostic('Human opening legally advanced to a direct NPC decision.');}else{const automatic=[...stagedTrace,...getAiDecisionTraces()].filter(t=>t.gameId===game.id&&npcIds.includes(t.actorId));assert.ok(automatic.length,`${game.id} human-only submission did not run its automatic NPC batch`);for(const automaticTrace of automatic)assert.equal(automaticTrace.difficulty,normalizeDifficulty(difficulty),`${game.id} automatic NPC kernel difficulty must match requested tier`);t.diagnostic('Engine exposes one human submit window; its legal preparation/settlement automatically ran enabled NPC decisions.');}}
  success=true;break;}catch(error){failures.push(`${id}: ${error instanceof Error?error.message:String(error)}`);}}
 assert.ok(success,`${game.id}/${difficulty}: ${failures.join(' | ')}`);
});
test('v41 catalog remains60 games30/30 and deep16 are actual registered games',()=>{assert.equal(GAME_CATALOGUE.length,60);assert.equal(GAME_CATALOGUE.filter(g=>g.kind==='main').length,30);assert.equal(GAME_CATALOGUE.filter(g=>g.kind==='knockout').length,30);for(const id of deepIds)assert.ok(modules.has(id));});
test('v41 AI source tree contains no nondeterministic Math.random call or default',()=>{const roots=['../src/ai/','../src/minigames/','../src/m3/'],files:URL[]=[];function walk(url:URL){for(const entry of readdirSync(url,{withFileTypes:true})){const child=new URL(entry.name+(entry.isDirectory()?'/':''),url);if(entry.isDirectory())walk(child);else if(/\.tsx?$/.test(entry.name))files.push(child);}}for(const path of roots)walk(new URL(path,import.meta.url));for(const file of files){const source=readFileSync(file,'utf8');assert.doesNotMatch(source,/Math\s*\.\s*random\b/,file.pathname);}});
