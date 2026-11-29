import assert from 'node:assert/strict';
import test from 'node:test';
import {aggregateCrossGameProfile,validateCrossGameCounter} from '../src/m6/crossGameProfile';
import {buildMirrorModel,chooseMirrorCard} from '../src/override/mirror';
import {buildAiObservation,createMatch,lockCard} from '../src/minigames/blackAndWhite/engine';
import {createSeededRng} from '../src/utils/rng';
import type {PlayerProfile} from '../src/types/meta';

const all:Partial<PlayerProfile>={cardsPlayed:40,highCardsPlayed:20,blackCardsPlayed:20,colorCardsObserved:40,bidsPlaced:10,bidAggressionTotal:7,votesCast:12,declarationsMade:12,bluffOpportunities:20,bluffsAttempted:8,agreementsMade:8,betrayalsCommitted:2,
  commonsRounds:12,commonsRaids:7,commonsPacts:3,commonsBetrayals:2,meanGuesses:10,meanExactHits:5,horseTrades:10,horseDumps:3,horseIntelPeeks:2,horsePacts:2,horseBetrayals:1,contactRounds:10,contactAccepted:8,contactTests:3,contactPacts:2,contactInfectedBetrayals:1,
  formulaRounds:10,formulaExactHits:6,formulaBids:8,formulaBidSpent:100,formulaPacts:2,formulaBetrayals:1,pokerHands:16,pokerRaises:10,pokerFolds:3,pokerBluffs:4,cipherGuesses:18,cipherSolved:3,rpsRounds:18,rpsRaises:8,rpsFolds:3,rpsRock:9,rpsScissors:5,rpsPaper:4,
  diceCalls:12,diceBluffs:7,diceChallenges:8,diceChallengeWins:5,shogiMoves:30,shogiCaptures:10,shogiDrops:5,shogiUndos:2,shogiTryWins:1,flipMoves:10,flipCaptured:8,flipCornerMoves:4,flipPeeks:2};
test('M6 aggregates fourteen unique named games from real telemetry and never mutates input',()=>{
  const copy=structuredClone(all),model=aggregateCrossGameProfile(all);assert.equal(model.games.length,14);assert.equal(new Set(model.games.map(g=>g.id)).size,14);assert.equal(model.coveredGames,14);assert.ok(model.expandedSamples>100);assert.deepEqual(all,copy);assert.equal(validateCrossGameCounter(model),true);
});
test('full cross-game readings quote actual counts for math, bluff, betrayal, and board styles',()=>{
  const lines=buildMirrorModel(all).logs.join('\n');
  for(const title of ['盲注竞拍','少数决','公地掠夺','黄金均数','暗股赛马','潜伏接触','公式竞逐','黑与白','印第安扑克','双向密码战','限定卡片猜拳','吹牛骰盅','十二将棋','九宫翻色棋'])assert.ok(lines.includes(`《${title}》`),title);
  assert.match(lines,/公式竞逐.*10轮／6次精确命中/);assert.match(lines,/吹牛骰盅.*12次叫价中虚报7次/);assert.match(lines,/十二将棋.*30步／吃子10／打入5/);assert.match(lines,/九宫翻色棋.*角落4/);
});
test('M3–M5 samples alone can build a personal model without inventing old card colors',()=>{
  const model=buildMirrorModel({formulaRounds:10,formulaExactHits:7,shogiMoves:20,shogiCaptures:12,flipMoves:5,flipCornerMoves:1});assert.equal(model.fallback,false);assert.equal(model.sampleCount,35);assert.equal(model.evidence.cards,0);assert.equal(model.blackCardRate,buildMirrorModel({}).blackCardRate);assert.equal(model.crossGame!.coveredGames,3);
});
test('sparse game branches explicitly fall back rather than claiming patterns from unobserved games',()=>{
  const model=buildMirrorModel({formulaRounds:2,formulaExactHits:2});assert.equal(model.fallback,true);assert.equal(model.sampleCount,2);assert.match(model.logs.join('\n'),/公式竞逐.*仅2次有效决策/);assert.equal(model.crossGame!.coveredGames,0);
  assert.deepEqual(model.personality,buildMirrorModel({}).personality);
});
test('developer shortcut remains a high pressure baseline even with rich fourteen-game telemetry',()=>{
  const dev=buildMirrorModel(all,true),empty=buildMirrorModel({});assert.equal(dev.fallback,true);assert.deepEqual(dev.personality,empty.personality);assert.equal(dev.crossGame!.coveredGames,0);assert.doesNotMatch(dev.logs.join('\n'),/样本显示你/);assert.match(dev.logs.join('\n'),/公式竞逐.*开发者基准/);
});
test('every aggregate counter weight remains finite and bounded with broken or impossible counts',()=>{
  const model=aggregateCrossGameProfile({...all,formulaExactHits:Infinity,shogiCaptures:999999,flipMoves:-3,diceCalls:NaN});for(const field of ['calculation','aggression','deception','betrayal','boardPressure','informationSeeking'] as const){assert.ok(Number.isFinite(model[field]));assert.ok(model[field]>=0&&model[field]<=1);}assert.equal(validateCrossGameCounter(model),true);
});
test('real cross-game behavior changes the live mirror distribution without adding hidden knowledge',()=>{
  const view=buildAiObservation(lockCard(createMatch(),'human',3));
  const passive=buildMirrorModel({...all,commonsRaids:0,pokerRaises:0,pokerBluffs:0,diceCalls:3,diceBluffs:0,shogiCaptures:0,shogiDrops:0,flipCornerMoves:9,flipCaptured:0});
  const active=buildMirrorModel({...all,commonsRaids:12,pokerRaises:16,pokerBluffs:14,diceCalls:15,diceBluffs:14,shogiCaptures:25,shogiDrops:5,flipCornerMoves:0,flipCaptured:15});
  const a=chooseMirrorCard(view,passive,[],createSeededRng(5)),b=chooseMirrorCard(view,active,[],createSeededRng(5));assert.notDeepEqual(a.probabilities,b.probabilities);assert.notEqual(a.expectedOpponent,b.expectedOpponent);assert.match(b.log,/融合14款/);
});
test('all fourteen sources respect public-color indistinguishability and seeded replay',()=>{
  const model=buildMirrorModel(all),a=buildAiObservation(lockCard(createMatch(),'human',1)),b=buildAiObservation(lockCard(createMatch(),'human',7));assert.deepEqual(a,b);assert.deepEqual(chooseMirrorCard(a,model,[],createSeededRng(14)),chooseMirrorCard(b,model,[],createSeededRng(14)));
});
test('interference also erases new math, board and cross-game deception weights',()=>{
  const view=buildAiObservation(createMatch('ai')),rich=chooseMirrorCard(view,buildMirrorModel(all),['INTERFERENCE'],createSeededRng(8)),baseline=chooseMirrorCard(view,buildMirrorModel({}),['INTERFERENCE'],createSeededRng(8));assert.deepEqual(rich,baseline);assert.ok(rich.probabilities.every(p=>p.probability===1/9));
});
test('M5 mirror checkpoints missing the optional cross-game field remain usable',()=>{
  const model=buildMirrorModel({cardsPlayed:30,highCardsPlayed:10});delete model.crossGame;assert.doesNotThrow(()=>chooseMirrorCard(buildAiObservation(createMatch('ai')),model,[],createSeededRng(1)));
});
test('new mirror snapshot validator rejects corrupt weight, missing game and duplicate source IDs',()=>{
  const value=aggregateCrossGameProfile(all);assert.equal(validateCrossGameCounter({...value,calculation:NaN}),false);assert.equal(validateCrossGameCounter({...value,games:value.games.slice(1)}),false);assert.equal(validateCrossGameCounter({...value,games:value.games.map((g,i)=>i===1?value.games[0]:g)}),false);assert.equal(validateCrossGameCounter({...value,expandedSamples:-1}),false);
});
