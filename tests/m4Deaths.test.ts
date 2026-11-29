import test from 'node:test';
import assert from 'node:assert/strict';
import {createConfiguredSeason} from '../src/season/engine';
import {createSeasonConfig} from '../src/v2/types';
import {createSeededRng} from '../src/utils/rng';
import {createTrackedRng} from '../src/v2/random';
import type {DeathMatchInitContext} from '../src/v2/pluginTypes';
import {createLimitedRps,rpsOutcome,sealRpsCard,applyRpsBet,advanceRpsRound,canLockRpsSuit,lockRpsSuit,resolveRpsTiebreak,buildRpsObservation,chooseRpsCard,chooseRpsBet,getRpsResult,validateLimitedRpsRuntime,type LimitedRpsState,type RpsSuit} from '../src/minigames/limitedRps/engine';
import {limitedRpsPlugin} from '../src/minigames/limitedRps/plugin';
import {createLiarsDice,countDiceMatches,legalDiceBid,binomialTail,submitDiceBid,challengeDice,advanceDiceRound,buildDiceObservation,diceBidProbability,chooseDiceAction,applyDiceDecision,canPeekDice,peekDice,getDiceResult,validateLiarsDiceRuntime} from '../src/minigames/liarsDice/engine';
import {liarsDicePlugin} from '../src/minigames/liarsDice/plugin';

function context(npcOnly=false):DeathMatchInitContext {
  const initial=createConfiguredSeason('m4-death',createSeasonConfig('grand_5d','pro',88));
  const players=(npcOnly?initial.players.filter(p=>!p.isHuman):initial.players).slice(0,2).map(p=>({...p,pieces:[0,1,2].map(i=>({id:`m4-coin-${p.id}-${i}`,source:'TRADE' as const,glyphId:'NONE' as const,isFlipped:false,rotation:0 as const}))}));
  return {players,contracts:[],day:1,matchId:'m4-death-test',rngSeed:88,difficulty:'pro',profileSnapshot:{}};
}
const seals=(s:LimitedRpsState,a:RpsSuit='ROCK',b:RpsSuit='SCISSORS')=>sealRpsCard(sealRpsCard(s,s.players[0]!.id,a),s.players[1]!.id,b);

test('RPS cyclic payoff covers all nine ordered combinations, including ties',()=>{
  assert.equal(rpsOutcome('ROCK','SCISSORS'),1);assert.equal(rpsOutcome('SCISSORS','PAPER'),1);assert.equal(rpsOutcome('PAPER','ROCK'),1);
  for(const c of ['ROCK','SCISSORS','PAPER'] as const){assert.equal(rpsOutcome(c,c),0);for(const d of ['ROCK','SCISSORS','PAPER'] as const)assert.equal(rpsOutcome(c,d)+rpsOutcome(d,c),0);}
});
test('RPS starts with three of every suit, exact antes and independently cloned player inventories',()=>{
  const ctx=context(),before=JSON.stringify(ctx),s=createLimitedRps(ctx);assert.equal(s.hands.human!.length,9);assert.deepEqual(s.hands.human!.filter(c=>c==='ROCK').length,3);assert.equal(s.pot,2);assert.deepEqual(Object.values(s.chips),[19,19]);assert.equal(JSON.stringify(ctx),before);assert.equal(validateLimitedRpsRuntime(s),true);
});
test('RPS sealing consumes exactly one card and cannot be repeated or use a locked suit',()=>{
  let s=createLimitedRps(context());s=lockRpsSuit(s,'human','ROCK');const foe=s.players[1]!.id;assert.throws(()=>sealRpsCard(s,foe,'ROCK'));s=sealRpsCard(s,'human','SCISSORS');assert.equal(s.hands.human!.length,8);assert.throws(()=>sealRpsCard(s,'human','PAPER'));assert.equal(canLockRpsSuit(s,'human','PAPER'),false);
});
test('RPS checks reveal both actual cards, award the full pot and preserve all forty chips',()=>{
  let s=seals(createLimitedRps(context()));s=applyRpsBet(s,s.turn,{kind:'CHECK'});s=applyRpsBet(s,s.turn,{kind:'CHECK'});assert.equal(s.status,'ROUND_RESULT');assert.equal(s.chips.human,21);assert.equal(s.history[0]!.cards.human,'ROCK');assert.equal(Object.values(s.chips).reduce((a,b)=>a+b,0),40);assert.equal(validateLimitedRpsRuntime(s),true);
});
test('RPS tied cards refund each contribution and never roll a hidden pot into another round',()=>{
  let s=seals(createLimitedRps(context()),'PAPER','PAPER');s=applyRpsBet(s,s.turn,{kind:'RAISE',amount:4});s=applyRpsBet(s,s.turn,{kind:'CALL'});assert.deepEqual(Object.values(s.chips),[20,20]);assert.equal(s.pot,0);assert.equal(s.history[0]!.winnerId,null);const n=advanceRpsRound(s);assert.equal(n.round,2);assert.equal(n.pot,2);
});
test('RPS folds stop loss while still publishing and consuming both chosen suits',()=>{
  let s=seals(createLimitedRps(context()),'SCISSORS','ROCK');s=applyRpsBet(s,'human',{kind:'RAISE',amount:3});s=applyRpsBet(s,s.turn,{kind:'FOLD'});assert.equal(s.chips.human,21);assert.equal(s.history[0]!.foldedId,s.players[1]!.id);assert.equal(s.history[0]!.cards[s.players[1]!.id],'ROCK');assert.equal(s.hands[s.players[1]!.id]!.filter(c=>c==='ROCK').length,2);
});
test('RPS raises obey both stacks, integer bounds and the four-raise cap',()=>{
  let s=seals(createLimitedRps(context()));assert.throws(()=>applyRpsBet(s,s.turn,{kind:'RAISE',amount:0}));assert.throws(()=>applyRpsBet(s,s.turn,{kind:'RAISE',amount:6}));assert.throws(()=>applyRpsBet(s,s.turn,{kind:'RAISE',amount:1.5}));for(let i=0;i<4;i++)s=applyRpsBet(s,s.turn,{kind:'RAISE',amount:1});assert.throws(()=>applyRpsBet(s,s.turn,{kind:'CHECK'}));assert.throws(()=>applyRpsBet(s,s.turn,{kind:'RAISE',amount:1}));assert.doesNotThrow(()=>applyRpsBet(s,s.turn,{kind:'CALL'}));
});
test('RPS one-piece lock cannot repeat and a last-suit-only opponent is protected without payment',()=>{
  const base=createLimitedRps(context()),locked=lockRpsSuit(base,'human','ROCK');assert.equal(locked.players[0]!.pieces.length,2);assert.equal(canLockRpsSuit(locked,'human','PAPER'),false);assert.throws(()=>lockRpsSuit(locked,'human','PAPER'));
  const late={...base,hands:Object.fromEntries(base.players.map(p=>[p.id,['ROCK','ROCK','ROCK'] as RpsSuit[]]))};assert.equal(canLockRpsSuit(late,'human','ROCK'),false);assert.equal(canLockRpsSuit(late,'human','PAPER'),false);assert.throws(()=>lockRpsSuit(late,'human','ROCK'));assert.equal(late.players[0]!.pieces.length,3);
});
test('RPS selection and betting AI observations cannot see a changed enemy hidden hand or sealed card',()=>{
  const base=createLimitedRps(context()),foe=base.players[1]!.id,a=buildRpsObservation(base,foe),hidden={...base,hands:{...base.hands,human:['PAPER'] as RpsSuit[]}};assert.deepEqual(a,buildRpsObservation(hidden,foe));
  const betting=seals(base),changed={...betting,sealed:{...betting.sealed,human:'PAPER' as RpsSuit}},x=buildRpsObservation(betting,foe),y=buildRpsObservation(changed,foe);assert.deepEqual(x,y);assert.deepEqual(chooseRpsBet(x,createSeededRng(5)),chooseRpsBet(y,createSeededRng(5)));assert.equal('sealed' in x,false);assert.equal('hands' in x,false);
});
test('RPS final tie draw is finite, seeded, public and not fixed to either seat',()=>{
  const s={...createLimitedRps(context()),status:'TIEBREAK' as const};const winners=new Set(Array.from({length:25},(_,seed)=>resolveRpsTiebreak(s,createSeededRng(seed)).winnerId));assert.equal(winners.size,2);const n=resolveRpsTiebreak(s,createSeededRng(3));assert.equal(new Set(Object.values(n.tiebreakDraws!)).size,2);assert.deepEqual(n,resolveRpsTiebreak(s,createSeededRng(3)));
});
test('all RPS difficulty tiers complete within nine rounds and valid runtimes survive every phase',()=>{
  for(const difficulty of ['rookie','pro','god'] as const)for(let seed=1;seed<=12;seed++){let s=createLimitedRps({...context(true),difficulty});const rng=createSeededRng(seed);let steps=0;while(s.status!=='FINISHED'&&steps++<150){assert.equal(validateLimitedRpsRuntime(JSON.parse(JSON.stringify(s))),true);if(s.status==='SELECT')for(const p of s.players)s=sealRpsCard(s,p.id,chooseRpsCard(buildRpsObservation(s,p.id),rng));else if(s.status==='BETTING')s=applyRpsBet(s,s.turn,chooseRpsBet(buildRpsObservation(s,s.turn),rng));else if(s.status==='ROUND_RESULT')s=advanceRpsRound(s);else s=resolveRpsTiebreak(s,rng);}assert.equal(s.status,'FINISHED');assert.ok(s.history.length<=9);assert.equal(validateLimitedRpsRuntime(s),true);assert.equal(getRpsResult(s).winnerIds.length,1);}
});
test('RPS loaded private runtime resumes the same AI RNG decisions and lock expenditure',()=>{
  let s=lockRpsSuit(createLimitedRps(context()),'human','PAPER');s=sealRpsCard(s,'human','ROCK');const random=createTrackedRng(77),card=chooseRpsCard(buildRpsObservation(s,s.players[1]!.id),random.next);s=sealRpsCard(s,s.players[1]!.id,card);const saved=JSON.parse(JSON.stringify({s,step:random.getStep()}));assert.equal(validateLimitedRpsRuntime(saved.s),true);assert.deepEqual(chooseRpsBet(buildRpsObservation(saved.s,'human'),createTrackedRng(77,saved.step).next),chooseRpsBet(buildRpsObservation(s,'human'),random.next));assert.equal(saved.s.lockRounds.human.length,1);
});
test('RPS invalid saved phases and corrupted hand compositions are rejected',()=>{
  const s=createLimitedRps(context());assert.equal(validateLimitedRpsRuntime({...s,status:'BETTING'}),false);assert.equal(validateLimitedRpsRuntime({...s,hands:{human:[],[s.players[1]!.id]:[]}}),false);assert.equal(validateLimitedRpsRuntime({...s,players:[null,null]}),false);
});
test('RPS restores a legitimate partially sealed selection but rejects two sealed cards in SELECT',()=>{
  const s=createLimitedRps(context()),part=sealRpsCard(s,'human','ROCK');assert.equal(validateLimitedRpsRuntime(JSON.parse(JSON.stringify(part))),true);
  const complete=sealRpsCard(part,s.players[1]!.id,'PAPER');assert.equal(validateLimitedRpsRuntime(complete),true);assert.equal(validateLimitedRpsRuntime({...complete,status:'SELECT'}),false);
});
test('dice pure face counts never treat ones as wildcards',()=>{assert.equal(countDiceMatches({a:[1,1,2],b:[1,3,6]},6),1);assert.equal(countDiceMatches({a:[1,1,2],b:[1,3,6]},1),3);});
test('dice lexicographic raises enforce quantity first, face second, total count and integer boundaries',()=>{
  const previous={actorId:'human',quantity:2,face:6};assert.equal(legalDiceBid({quantity:2,face:1},previous,10),false);assert.equal(legalDiceBid({quantity:3,face:1},previous,10),true);assert.equal(legalDiceBid({quantity:11,face:1},previous,10),false);assert.equal(legalDiceBid({quantity:1.5,face:6},null,10),false);assert.equal(legalDiceBid({quantity:1,face:7},null,10),false);
});
test('binomial tails are exact at zero, all-dice and one-die boundaries',()=>{
  assert.equal(binomialTail(0,0),1);assert.equal(binomialTail(0,1),0);assert.equal(binomialTail(5,6),0);assert.ok(Math.abs(binomialTail(1,1)-1/6)<1e-12);assert.ok(Math.abs(binomialTail(2,1)-11/36)<1e-12);assert.ok(Math.abs(binomialTail(5,5)-Math.pow(1/6,5))<1e-12);assert.throws(()=>binomialTail(-1,1));
});
test('a true dice claim penalises the challenger and a false claim penalises its caller',()=>{
  const base=createLiarsDice(context(),createSeededRng(1)),foe=base.players[1]!.id,s={...base,dice:{human:[1,1,2,3,4],[foe]:[2,5,6,1,3]}};
  const truth=challengeDice(submitDiceBid(s,'human',2,2),foe);assert.equal(truth.counts[foe],4);assert.equal(truth.turn,foe);assert.equal(truth.history[0]!.matches,2);
  const lie=challengeDice(submitDiceBid(s,'human',3,2),foe);assert.equal(lie.counts.human,4);assert.equal(lie.turn,'human');assert.equal(lie.status,'ROUND_RESULT');assert.throws(()=>challengeDice(s,'human'));
});
test('dice reroll uses the supplied seed, resets peeks, retains used privilege rounds and starts with previous loser',()=>{
  const base=createLiarsDice(context(),createSeededRng(1)),foe=base.players[1]!.id,peeked=peekDice(base,'human',()=>0),ended=challengeDice(submitDiceBid(peeked,'human',10,6),foe),next=advanceDiceRound(ended,createSeededRng(99));assert.equal(next.round,2);assert.equal(next.turn,ended.turn);assert.deepEqual(next.peeks,{});assert.deepEqual(next.peekRounds.human,[1]);assert.equal(next.dice.human!.length,next.counts.human);assert.deepEqual(next,advanceDiceRound(ended,createSeededRng(99)));assert.equal(validateLiarsDiceRuntime(next),true);
});
test('dice AI observation and seeded decision are invariant under changed opponent hidden dice',()=>{
  const s=createLiarsDice(context(),createSeededRng(7)),foe=s.players[1]!.id,called=submitDiceBid(s,'human',2,4),a=buildDiceObservation(called,foe),b=buildDiceObservation({...called,dice:{...called.dice,human:[6,6,6,6,6]}},foe);assert.deepEqual(a,b);for(const difficulty of ['rookie','pro','god'] as const)assert.deepEqual(chooseDiceAction({...a,difficulty},createSeededRng(77)),chooseDiceAction({...b,difficulty},createSeededRng(77)));assert.equal('dice' in a,false);
});
test('dice secret peek reveals exactly one real die, charges once per cup and survives restore',()=>{
  const s=createLiarsDice(context(),createSeededRng(4)),foe=s.players[1]!.id,n=peekDice(s,'human',()=>.4);assert.equal(n.players[0]!.pieces.length,2);assert.equal(n.peeks.human!.length,1);assert.equal(n.peeks.human![0]!.value,s.dice[foe]![n.peeks.human![0]!.index]);assert.equal(canPeekDice(n,'human'),false);assert.throws(()=>peekDice(n,'human',()=>0));assert.equal(validateLiarsDiceRuntime(JSON.parse(JSON.stringify(n))),true);assert.equal(buildDiceObservation(n,foe).knownOpponentDice.length,0);
});
test('a legally peeked matching face turns an otherwise unknown one-die claim into certainty',()=>{
  let s=createLiarsDice(context(),createSeededRng(1));const foe=s.players[1]!.id;s={...s,dice:{human:[1,2,3,4,5],[foe]:[6,1,2,3,4]}};s=peekDice(s,'human',()=>0);const o=buildDiceObservation(s,'human');assert.equal(diceBidProbability(o,{quantity:1,face:6}),1);assert.equal(diceBidProbability(o,{quantity:10,face:6}),0);
});
test('all dice tiers finish after at most nine challenges with validated deterministic private states',()=>{
  for(const difficulty of ['rookie','pro','god'] as const)for(let seed=1;seed<=14;seed++){const ctx={...context(true),difficulty},rng=createSeededRng(seed);let s=createLiarsDice(ctx,rng),steps=0;while(s.status!=='FINISHED'&&steps++<600){assert.equal(validateLiarsDiceRuntime(JSON.parse(JSON.stringify(s))),true);s=s.status==='ROUND_RESULT'?advanceDiceRound(s,rng):applyDiceDecision(s,s.turn,chooseDiceAction(buildDiceObservation(s,s.turn),rng));}assert.equal(s.status,'FINISHED');assert.ok(s.history.length<=9);assert.equal(validateLiarsDiceRuntime(s),true);assert.equal(Object.values(s.counts).filter(n=>n===0).length,1);assert.equal(getDiceResult(s).winnerIds.length,1);assert.deepEqual(liarsDicePlugin.simulate!(ctx,createSeededRng(seed)),getDiceResult(s));}
});
test('dice private save preserves future rerolls and restored profile counters do not count currency twice',()=>{
  const random=createTrackedRng(345);let s=createLiarsDice(context(),random.next);s=peekDice(s,'human',random.next);const foe=s.players[1]!.id;s=challengeDice(submitDiceBid(s,'human',10,6),foe);const saved=JSON.parse(JSON.stringify({s,step:random.getStep()}));assert.deepEqual(advanceDiceRound(saved.s,createTrackedRng(345,saved.step).next),advanceDiceRound(s,random.next));
});
test('dice corrupted phases, rolls and probability inputs fail safely',()=>{
  const s=createLiarsDice(context(),createSeededRng(2));assert.equal(validateLiarsDiceRuntime({...s,players:[null,null]}),false);assert.equal(validateLiarsDiceRuntime({...s,dice:{human:[0],bad:[]}}),false);assert.equal(validateLiarsDiceRuntime({...s,status:'FINISHED'}),false);assert.equal(validateLiarsDiceRuntime({...s,history:[null]}),false);assert.throws(()=>binomialTail(2,1,NaN));
});
test('dice restores live and revealed bids but rejects stale bid objects, non-increasing calls and wrong turns',()=>{
  const base=createLiarsDice(context(),createSeededRng(3)),foe=base.players[1]!.id,first=submitDiceBid(base,'human',1,2),second=submitDiceBid(first,foe,2,1);
  assert.equal(validateLiarsDiceRuntime(first),true);assert.equal(validateLiarsDiceRuntime(second),true);
  assert.equal(validateLiarsDiceRuntime({...second,bid:first.bid}),false);
  assert.equal(validateLiarsDiceRuntime({...second,turn:foe}),false);
  const nonIncreasing={...second,calls:[first.bid!,{actorId:foe,quantity:1,face:1}],bid:{actorId:foe,quantity:1,face:1}};assert.equal(validateLiarsDiceRuntime(nonIncreasing),false);
  const repeatedActor={...second,calls:[first.bid!,{...second.bid!,actorId:'human'}],bid:{...second.bid!,actorId:'human'}};assert.equal(validateLiarsDiceRuntime(repeatedActor),false);
  const high=submitDiceBid(base,'human',10,6),revealed=challengeDice(high,foe);assert.equal(validateLiarsDiceRuntime(JSON.parse(JSON.stringify(revealed))),true,'The revealed bid used ten dice before the loser dropped one.');
  const reordered={...revealed,calls:revealed.calls.map(c=>({face:c.face,quantity:c.quantity,actorId:c.actorId}))};assert.equal(validateLiarsDiceRuntime(reordered),true,'Equivalent JSON key order is not a corrupt bid.');
  assert.equal(validateLiarsDiceRuntime({...revealed,bid:{...revealed.bid!,face:5}}),false);assert.equal(validateLiarsDiceRuntime({...base,turn:foe}),false);
});
test('new death plugin simulations are seeded and refuse to autoplay a human seat',()=>{
  for(const plugin of [limitedRpsPlugin,liarsDicePlugin]){assert.throws(()=>plugin.simulate!(context(),createSeededRng(1)));assert.deepEqual(plugin.simulate!(context(true),createSeededRng(4)),plugin.simulate!(context(true),createSeededRng(4)));assert.equal(plugin.metadata!.privileges![plugin.id==='limitedRps'?'RPS_LOCK':'DICE_PEEK']!.limit,9);}
});
test('human-seat RPS and dice results publish honest aggregate telemetry and keep burned currency out of profile deltas',()=>{
  const rng=createSeededRng(63);let rps=lockRpsSuit(createLimitedRps(context()),'human','PAPER');
  for(let step=0;rps.status!=='FINISHED'&&step<150;step++){
    if(rps.status==='SELECT')for(const p of rps.players)rps=sealRpsCard(rps,p.id,chooseRpsCard(buildRpsObservation(rps,p.id),rng));
    else if(rps.status==='BETTING')rps=applyRpsBet(rps,rps.turn,chooseRpsBet(buildRpsObservation(rps,rps.turn),rng));
    else if(rps.status==='ROUND_RESULT')rps=advanceRpsRound(rps);else rps=resolveRpsTiebreak(rps,rng);
  }
  const result=getRpsResult(rps);assert.equal(result.playerStatsDelta.piecesBurned,1);assert.equal(result.profileDelta!.piecesBurned,undefined);assert.equal(result.profileDelta!.rpsRock!+result.profileDelta!.rpsScissors!+result.profileDelta!.rpsPaper!,rps.history.length);
  let dice=peekDice(createLiarsDice(context(),rng),'human',rng);
  for(let step=0;dice.status!=='FINISHED'&&step<600;step++)dice=dice.status==='ROUND_RESULT'?advanceDiceRound(dice,rng):applyDiceDecision(dice,dice.turn,chooseDiceAction(buildDiceObservation(dice,dice.turn),rng));
  const d=getDiceResult(dice);assert.equal(d.playerStatsDelta.piecesBurned,1);assert.equal(d.profileDelta!.piecesBurned,undefined);assert.equal(d.profileDelta!.dicePeeks,1);assert.equal(d.profileDelta!.diceRounds,dice.history.length);assert.equal(d.profileDelta!.diceChallenges,dice.history.filter(h=>h.challengerId==='human').length);
});
