import assert from 'node:assert/strict';
import test from 'node:test';
import {evaluateFormula,previewFormula} from '../src/minigames/formulaRush/parser';
import {createFormulaRush,formulaExpression,formulaGain,searchFormula,buildFormulaObservation,chooseFormulaBid,prepareFormulaBids,lockFormulaBid,resolveFormulaAuction,lockFormulaExpression,resolveFormulaRound,advanceFormulaRound,burnFormulaSymbol,canBurnFormula,getFormulaRushResult,validateFormulaRushRuntime,type FormulaRushState,type FormulaCard} from '../src/minigames/formulaRush/engine';
import {createConfiguredSeason} from '../src/season/engine';
import {createSeasonConfig} from '../src/v2/types';
import {createSeededRng} from '../src/utils/rng';
import {createTrackedRng} from '../src/v2/random';
import type {MainMatchInitContext} from '../src/v2/pluginTypes';
import type {SecretContract} from '../src/types/social';

function ctx(n=3):MainMatchInitContext {const s=createConfiguredSeason('formula-test',createSeasonConfig('grand_5d','pro',9));return {players:s.players.slice(0,n),relationships:s.relationships,contracts:[],socialSignals:[],day:1,matchId:'formula',difficulty:'pro',rngSeed:18,m2Enabled:true};}
function state(n=3){return createFormulaRush(ctx(n),createSeededRng(18));}
function funded(s:FormulaRushState):FormulaRushState{return {...s,players:s.players.map(p=>({...p,pieces:[1,2].map(i=>({id:`${p.id}-${i}`,source:'TRADE',glyphId:'NONE',isFlipped:false,rotation:0}))}))};}
function auction(s:FormulaRushState,bids:FormulaRushState['bids']){return resolveFormulaAuction({...s,status:'AWAITING_REVEAL',bids});}
function passBids(s:FormulaRushState){return Object.fromEntries(s.players.map(p=>[p.id,{cardId:null,amount:0}]));}
function compose(s:FormulaRushState){s=auction(s,passBids(s));return lockFormulaExpression(s,'human',[s.hands.human![0]!.id]);}
function pact(type:'formula_share'|'formula_block'):SecretContract{return {id:'formula-pact',members:['human','lin-mo'],dayCreated:1,scope:'NO_ATTACK',isBroken:false,plannedBetrayerIds:[],tactical:{proposalId:'formula-offer',type,roundsCovered:2,operator:'×',targetId:'lu-xiao'}};}

test('safe parser follows precedence, left associativity and nested parentheses',()=>{
  assert.equal(evaluateFormula('2 + 3 × 4'),14);assert.equal(evaluateFormula('20 ÷ 2 ÷ 5'),2);assert.equal(evaluateFormula('(2 + 3) * 4 - 6 / 2'),17);assert.equal(evaluateFormula('1 - 2 × 4'),-7);assert.equal(evaluateFormula('1.5 + 2.25'),3.75);
});
test('parser rejects zero denominators including computed zero, illegal syntax and executable strings',()=>{
  for(const bad of ['', '2÷0','2/(3-3)','1++2','-2+3','2 3','2(3+4)','(1+2','1+2)','1e4','Infinity','globalThis.alert(1)','2;3','Math.max(1,2)','2**3'])assert.throws(()=>evaluateFormula(bad),bad);
  assert.equal(previewFormula('1/0').ok,false);assert.equal(previewFormula('1+2').ok,true);
});
test('parser bounds input size, numeric magnitude and recursive depth',()=>{
  assert.throws(()=>evaluateFormula('1+'.repeat(120)+'1'));assert.throws(()=>evaluateFormula('9999999999'));assert.throws(()=>evaluateFormula('('.repeat(17)+'1'+')'.repeat(17)));
});
test('owned-card assembly prohibits duplicates, foreign cards and invalid alternation',()=>{
  const s=state(),hand=s.hands.human!,numbers=hand.filter(c=>c.kind==='NUMBER'),ops=hand.filter(c=>c.kind==='OPERATOR');
  assert.equal(typeof formulaExpression(hand,[numbers[0]!.id,ops[0]!.id,numbers[1]!.id]).value,'number');
  assert.throws(()=>formulaExpression(hand,[numbers[0]!.id,ops[0]!.id,numbers[0]!.id]));assert.throws(()=>formulaExpression(hand,['foreign']));assert.throws(()=>formulaExpression(hand,[ops[0]!.id]));assert.throws(()=>formulaExpression(hand,[numbers[0]!.id,numbers[1]!.id]));
});
test('scoring rewards exact hits and monotonically declines with distance including fractions',()=>{
  assert.equal(formulaGain(20,20),15);assert.equal(formulaGain(19,20),9);assert.equal(formulaGain(18.5,20),8);assert.equal(formulaGain(0,20),0);assert.equal(formulaGain(20+1e-10,20),15);
});
test('pro exhaustive search finds a multi-operation exact solution while rookie search remains legal',()=>{
  const hand:FormulaCard[]=[...([9,4,1,7].map((value,i)=>({id:`n${i}`,kind:'NUMBER' as const,value}))),...(['×','+','-'] as const).map((value,i)=>({id:`o${i}`,kind:'OPERATOR' as const,value}))];
  const pro=searchFormula(hand,37,'pro'),rookie=searchFormula(hand,37,'rookie');assert.equal(formulaExpression(hand,pro).value,37);assert.ok(pro.length<=7);assert.ok(rookie.length<=3);assert.ok(formulaGain(formulaExpression(hand,pro).value,37)>=formulaGain(formulaExpression(hand,rookie).value,37));
});
test('seeded initial deal and all pool card identities are unique and private hands differ',()=>{
  const a=state(8),b=state(8);assert.deepEqual(a,b);assert.equal(a.pool.length,10);const ids=[...a.pool,...Object.values(a.hands).flat()].map(c=>c.id);assert.equal(new Set(ids).size,ids.length);assert.notDeepEqual(a.hands.human,a.hands['lin-mo']);
});
test('all-pay auction charges losers, awards one card and resolves equal bids by rotating order',()=>{
  const s=state(),lot=s.pool[0]!,bids={...passBids(s),human:{cardId:lot.id,amount:5},'lin-mo':{cardId:lot.id,amount:5}};
  const next=auction(s,bids);assert.equal(next.cash.human,25);assert.equal(next.cash['lin-mo'],25);assert.equal(next.awards.human,lot.id);assert.equal(next.hands.human!.length,7);assert.equal(next.hands['lin-mo']!.length,6);
  const second=auction({...s,round:2},bids);assert.equal(second.awards['lin-mo'],lot.id);
});
test('bids reject negative, fractional, over-budget, zero-with-card and duplicate submissions',()=>{
  let s=prepareFormulaBids(state(),createSeededRng(2));for(const amount of [-1,1.5,999])assert.throws(()=>lockFormulaBid(s,'human',{cardId:s.pool[0]!.id,amount}));assert.throws(()=>lockFormulaBid(s,'human',{cardId:s.pool[0]!.id,amount:0}));s=lockFormulaBid(s,'human',{cardId:null,amount:0});assert.throws(()=>lockFormulaBid(s,'human',{cardId:null,amount:0}));
});
test('AI observation and seeded action are invariant to opponents private hands, sealed bids and expressions',()=>{
  const s=state(6),actor='lin-mo',base=buildFormulaObservation(s,actor),changed=structuredClone(s);changed.hands.human![0]={id:'unknown-human',kind:'NUMBER',value:0};changed.bids.human={cardId:s.pool[3]!.id,amount:29};changed.expressions.human=['hidden'];
  assert.deepEqual(buildFormulaObservation(changed,actor),base);for(const difficulty of ['rookie','pro','god'] as const)assert.deepEqual(chooseFormulaBid({...base,difficulty},createSeededRng(7)),chooseFormulaBid({...buildFormulaObservation(changed,actor),difficulty},createSeededRng(7)));
});
test('complementary reserved-symbol promises keep trust or report the actual actor who bids on an ally symbol',()=>{
  const base={...state(),contracts:[pact('formula_share')]},times=base.pool.find(c=>c.kind==='OPERATOR'&&c.value==='×')!,divide=base.pool.find(c=>c.kind==='OPERATOR'&&c.value==='÷')!;
  const kept=auction(base,{...passBids(base),human:{cardId:times.id,amount:1},'lin-mo':{cardId:divide.id,amount:1}});assert.equal(kept.breaches.length,0);assert.deepEqual(kept.keptPacts,[{contractId:'formula-pact',round:1}]);
  const broken=auction(base,{...passBids(base),human:{cardId:divide.id,amount:1}});assert.equal(broken.breaches[0]!.betrayerId,'human');assert.equal(broken.contracts[0]!.isBroken,true);
});
test('joint symbol blockade is based on declared public card and budget rather than hidden target need',()=>{
  const base={...state(),contracts:[pact('formula_block')]},times=base.pool.find(c=>c.kind==='OPERATOR'&&c.value==='×')!;
  const broken=auction(base,passBids(base));assert.equal(broken.breaches[0]!.betrayerId,'human');
  const kept=auction(base,{...passBids(base),human:{cardId:times.id,amount:2},'lin-mo':{cardId:times.id,amount:1}});assert.equal(kept.breaches.length,0);assert.equal(kept.keptPacts.length,1);
});
test('AI honours or intentionally contests complementary reserved symbols using its private pact intent only',()=>{
  const base={...state(),contracts:[pact('formula_share')]},honest=buildFormulaObservation(base,'lin-mo'),liar=buildFormulaObservation({...base,contracts:[{...base.contracts[0]!,plannedBetrayerIds:['lin-mo']}]},'lin-mo');
  const a=chooseFormulaBid(honest,createSeededRng(10)),b=chooseFormulaBid(liar,createSeededRng(10));assert.notEqual(base.pool.find(c=>c.id===a.cardId)!.value,'×');assert.equal(base.pool.find(c=>c.id===b.cardId)!.value,'×');
});
test('symbol privileges flip all four directions, cost exactly one and block repeated or sealed use',()=>{
  let s=auction(funded(state()),passBids(state()));const card=s.hands.human!.find(c=>c.kind==='OPERATOR')!;s=burnFormulaSymbol(s,'human',card.id,'FLIP',()=>.2);assert.equal(s.hands.human!.find(c=>c.id===card.id)!.value,'-');assert.equal(s.players[0]!.pieces.length,1);assert.equal(canBurnFormula(s,'human'),false);assert.throws(()=>burnFormulaSymbol(s,'human',card.id,'FLIP',()=>.2));
  const sealed=lockFormulaExpression(s,'human',[s.hands.human![0]!.id]);assert.throws(()=>burnFormulaSymbol(sealed,'human',card.id,'REROLL',()=>.1));
});
test('reroll is seeded, invalid symbol and absent currency never consume random samples',()=>{
  const s=auction(funded(state()),passBids(state())),card=s.hands.human!.find(c=>c.kind==='OPERATOR')!,rng=createTrackedRng(3);assert.throws(()=>burnFormulaSymbol(s,'human','invalid','REROLL',rng.next));assert.equal(rng.getStep(),0);
  assert.deepEqual(burnFormulaSymbol(s,'human',card.id,'REROLL',createSeededRng(5)),burnFormulaSymbol(s,'human',card.id,'REROLL',createSeededRng(5)));const noMoney={...s,players:s.players.map(p=>({...p,pieces:[]}))};assert.throws(()=>burnFormulaSymbol(noMoney,'human',card.id,'REROLL',rng.next));assert.equal(rng.getStep(),0);
});
test('all legal 3–8 player games finish five real rounds with full ranking and immutable caller input',()=>{
  for(let n=3;n<=8;n++){const input=ctx(n),before=JSON.stringify(input),rng=createSeededRng(n);let s=createFormulaRush(input,rng);while(s.status!=='FINISHED'){s=prepareFormulaBids(s,rng);s=lockFormulaBid(s,'human',{cardId:null,amount:0});s=resolveFormulaAuction(s);s=lockFormulaExpression(s,'human',searchFormula(s.hands.human!,s.target,'pro'));s=resolveFormulaRound(s);if(s.status==='ROUND_RESULT')s=advanceFormulaRound(s,rng);}
    const result=getFormulaRushResult(s);assert.equal(result.rankingIds.length,n);assert.equal(result.profileDelta!.formulaRounds,5);assert.equal(result.profileDelta!.piecesBurned,undefined);assert.equal(JSON.stringify(input),before);assert.equal(validateFormulaRushRuntime(s),true);}
});
test('serialized composition and tracked stream resume with identical next-round cards and AI bids',()=>{
  const rng=createTrackedRng(734);let s=createFormulaRush(ctx(5),rng.next);s=prepareFormulaBids(s,rng.next);s=lockFormulaBid(s,'human',{cardId:null,amount:0});s=resolveFormulaAuction(s);const saved=JSON.parse(JSON.stringify({s,step:rng.getStep()}));assert.equal(validateFormulaRushRuntime(saved.s),true);
  const finish=(current:FormulaRushState)=>resolveFormulaRound(lockFormulaExpression(current,'human',[current.hands.human![0]!.id]));const a=prepareFormulaBids(advanceFormulaRound(finish(s),rng.next),rng.next),restored=createTrackedRng(734,saved.step),b=prepareFormulaBids(advanceFormulaRound(finish(saved.s),restored.next),restored.next);assert.deepEqual(a,b);
});
test('runtime validation rejects corrupted card kinds, foreign expression IDs, and null ledger records',()=>{
  const s=state();assert.equal(validateFormulaRushRuntime({...s,pool:[null,...s.pool.slice(1)]}),false);assert.equal(validateFormulaRushRuntime({...s,expressions:{human:['foreign']}}),false);assert.equal(validateFormulaRushRuntime({...s,breaches:[null]}),false);assert.equal(validateFormulaRushRuntime({...s,keptPacts:[null]}),false);
  assert.equal(validateFormulaRushRuntime(compose(s)),true);
});
test('historical pacts involving eliminated contestants survive saves without participating in current auctions',()=>{
  const old={...pact('formula_share'),dayCreated:1,members:['human','retired-player'] as [string,string]};
  const input={...ctx(),day:3,contracts:[old]},s=createFormulaRush(input,createSeededRng(18));
  assert.equal(validateFormulaRushRuntime(JSON.parse(JSON.stringify(s))),true);assert.deepEqual(s.contracts,[old]);
  const next=auction(s,passBids(s));assert.equal(next.breaches.length,0);assert.equal(next.keptPacts.length,0);
  const stale={...s,contracts:[{...old,dayCreated:3}]};assert.doesNotThrow(()=>auction(stale,passBids(stale)));
});
test('runtime restore refuses missing awarded cards, duplicated ownership and inconsistent phase ledgers',()=>{
  const s=state(),next=auction(s,{...passBids(s),human:{cardId:s.pool[0]!.id,amount:1}});
  assert.equal(validateFormulaRushRuntime(next),true);assert.equal(validateFormulaRushRuntime({...next,awards:{human:'nonexistent'}}),false);
  const hands=structuredClone(next.hands);hands['lin-mo']![0]={...hands.human![0]!};assert.equal(validateFormulaRushRuntime({...next,hands}),false);
  assert.equal(validateFormulaRushRuntime({...s,status:'AWAITING_REVEAL'}),false);assert.equal(validateFormulaRushRuntime({...s,status:'FINISHED'}),false);
  assert.equal(validateFormulaRushRuntime({...next,contracts:[{...pact('formula_share'),tactical:{type:'unknown'}}]}),false);
});
