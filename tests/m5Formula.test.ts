import assert from 'node:assert/strict';
import test from 'node:test';
import {evaluateFormula,previewFormula} from '../src/minigames/formulaRush/parser';
import {createFormulaRush,formulaExpression,formulaGain,searchFormula,formulaHand,availableFormulaPool,formulaCurrentPicker,buildFormulaObservation,buildFormulaPublicState,chooseFormulaBid,chooseFormulaExpression,prepareFormulaDraft,lockFormulaPick,prepareFormulaBids,lockFormulaBid,resolveFormulaAuction,lockFormulaExpression,resolveFormulaRound,advanceFormulaRound,burnFormulaSymbol,canBurnFormula,getFormulaRushResult,upgradeFormulaRuntime,validateFormulaRushRuntime,type FormulaRushState,type FormulaCard} from '../src/minigames/formulaRush/engine';
import {createConfiguredSeason} from '../src/season/engine';
import {createSeasonConfig} from '../src/v2/types';
import {createSeededRng} from '../src/utils/rng';
import {createTrackedRng} from '../src/v2/random';
import type {MainMatchInitContext} from '../src/v2/pluginTypes';
import type {SecretContract} from '../src/types/social';

function ctx(n=3):MainMatchInitContext {const s=createConfiguredSeason('formula-test',createSeasonConfig('grand_5d','pro',9));return {players:s.players.slice(0,n),relationships:s.relationships,contracts:[],socialSignals:[],day:1,matchId:'formula',difficulty:'pro',rngSeed:18,m2Enabled:true};}
function state(n=3){return createFormulaRush(ctx(n),createSeededRng(18));}
function funded(s:FormulaRushState):FormulaRushState{return {...s,players:s.players.map(p=>({...p,pieces:[1,2].map(i=>({id:`${p.id}-${i}`,source:'TRADE',glyphId:'NONE',isFlipped:false,rotation:0}))}))};}
function draftAll(s:FormulaRushState,rng=createSeededRng(4)):FormulaRushState {s=prepareFormulaDraft(s,rng);while(s.status==='CHOOSING')s=lockFormulaPick(s,formulaCurrentPicker(s)!,availableFormulaPool(s)[0]?.id??null,rng);return s;}
function compose(s:FormulaRushState){s=draftAll(s);return lockFormulaExpression(s,'human',[s.hands.human![0]!.id]);}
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
test('default mode deals public face-up holdings and one separate secret ultimate each',()=>{
  const a=state(8);assert.deepEqual(a,state(8));assert.equal(a.mode,'PUBLIC_DRAFT');assert.equal(a.rulesVersion,2);assert.equal(a.pool.length,28);
  assert.ok(Object.values(a.hands).every(hand=>hand.length===3));assert.equal(Object.keys(a.ultimates).length,8);
  const ids=[...a.pool,...Object.values(a.hands).flat(),...Object.values(a.ultimates)].map(c=>c.id);assert.equal(new Set(ids).size,ids.length);
  assert.ok(a.pool.some(c=>c.kind==='NUMBER'));for(const op of ['+','-','×','÷'])assert.ok(a.pool.some(c=>c.value===op));
});

test('rotating three-pass snake draft takes cards exclusively without any currency payment',()=>{
  const start=state(),cash=structuredClone(start.cash),rng=createSeededRng(2);let s=prepareFormulaDraft(start,rng);
  assert.equal(formulaCurrentPicker(s),'human');const card=availableFormulaPool(s)[0]!;
  s=lockFormulaPick(s,'human',card.id,rng);assert.ok(s.hands.human!.some(c=>c.id===card.id));assert.ok(!availableFormulaPool(s).some(c=>c.id===card.id));
  assert.throws(()=>lockFormulaPick(s,'human',card.id,rng));assert.throws(()=>lockFormulaPick(s,'lin-mo',availableFormulaPool(s)[0]!.id,rng));
  while(s.status==='CHOOSING')s=lockFormulaPick(s,'human',availableFormulaPool(s)[0]!.id,rng);
  assert.deepEqual(s.cash,cash);assert.equal(s.status,'COMPOSING');assert.equal(s.pickHistory.length,9);assert.equal(s.hands.human!.length,6);assert.equal(new Set(s.pickHistory.map(p=>p.cardId)).size,9);
  assert.equal(validateFormulaRushRuntime(s),true);
  const done=resolveFormulaRound(lockFormulaExpression(s,'human',[s.hands.human![0]!.id])),next=advanceFormulaRound(done,rng);assert.equal(next.draftOrder[0],'lin-mo');assert.equal(next.hands.human!.length,3);
});

test('invalid picks and sealed decisions do not spend random samples or accept double submissions',()=>{
  const rng=createTrackedRng(9),s=prepareFormulaDraft(state(),rng.next),step=rng.getStep();
  assert.throws(()=>lockFormulaPick(s,'human','foreign',rng.next));assert.equal(rng.getStep(),step);
  const c=compose(state());assert.throws(()=>lockFormulaExpression(c,'human',[c.hands.human![0]!.id]));assert.throws(()=>lockFormulaPick(c,'human',null,rng.next));
});

test('AI reads public opponent needs but is invariant to secret ultimates, sealed expressions and plans',()=>{
  const s=state(6),actor='lin-mo',base=buildFormulaObservation(s,actor),changed=structuredClone(s);
  for(const p of changed.players.filter(p=>p.id!==actor))changed.ultimates[p.id]={id:`hidden-${p.id}`,kind:'NUMBER',value:0};
  changed.bids.human={cardId:s.pool[3]!.id,amount:29};changed.expressions.human=['canary'];
  changed.contracts=[{...pact('formula_share'),members:['human','lu-xiao'],plannedBetrayerIds:['human']}];
  assert.deepEqual(buildFormulaObservation(changed,actor),base);
  for(const difficulty of ['rookie','pro','god'] as const){assert.deepEqual(chooseFormulaBid({...base,difficulty},createSeededRng(7)),chooseFormulaBid({...buildFormulaObservation(changed,actor),difficulty},createSeededRng(7)));assert.deepEqual(chooseFormulaExpression({...base,difficulty}),chooseFormulaExpression({...buildFormulaObservation(changed,actor),difficulty}));}
  const publicChange=structuredClone(s);publicChange.hands.human![0]={id:'public-ten',kind:'NUMBER',value:9};assert.notDeepEqual(buildFormulaObservation(publicChange,actor),base);
  const guard=new Proxy(s.ultimates,{get(target,key:string){if(key!==actor)throw Error('opponent ultimate read');return target[key];}});assert.doesNotThrow(()=>buildFormulaObservation({...s,ultimates:guard},actor));
});

test('public projection conceals all opponent ultimate values until every expression seals and settlement occurs',()=>{
  let s=state();const npc=s.players.find(p=>!p.isHuman)!,before=buildFormulaPublicState(s,'human');assert.equal(before.players.find(p=>p.id===npc.id)!.ultimate,null);assert.deepEqual(before.players.find(p=>p.id==='human')!.ultimate,s.ultimates.human);
  const changed=structuredClone(s);changed.ultimates[npc.id]={id:'canary-secret-ultimate',kind:'NUMBER',value:0};assert.deepEqual(buildFormulaPublicState(s,'human'),buildFormulaPublicState(changed,'human'));
  s=draftAll(s);const sealed=lockFormulaExpression(s,'human',[s.ultimates.human!.kind==='NUMBER'?s.ultimates.human!.id:s.hands.human![0]!.id]);assert.equal(buildFormulaPublicState(sealed,'human').players.find(p=>p.id===npc.id)!.ultimate,null);
  s=resolveFormulaRound(sealed);assert.deepEqual(buildFormulaPublicState(s,'human').players.find(p=>p.id===npc.id)!.ultimate,s.ultimates[npc.id]);assert.deepEqual(s.history[0]!.ultimates,s.ultimates);
});

test('AI honours complementary symbol reservations and deliberate betrayal using its own pact intent',()=>{
  const base={...state(),contracts:[pact('formula_share')]},honest=buildFormulaObservation(base,'lin-mo'),liar=buildFormulaObservation({...base,contracts:[{...base.contracts[0]!,plannedBetrayerIds:['lin-mo']}]},'lin-mo');
  const a=chooseFormulaBid(honest,createSeededRng(10)),b=chooseFormulaBid(liar,createSeededRng(10));assert.notEqual(base.pool.find(c=>c.id===a.cardId)!.value,'×');assert.equal(base.pool.find(c=>c.id===b.cardId)!.value,'×');assert.equal(a.amount,0);
});

test('taking an ally reserved symbol reports the actual picking actor at completed draft',()=>{
  const base={...state(),contracts:[pact('formula_share')]},divide=base.pool.find(c=>c.kind==='OPERATOR'&&c.value==='÷')!,rng=createSeededRng(5);
  let s=lockFormulaPick(prepareFormulaDraft(base,rng),'human',divide.id,rng);while(s.status==='CHOOSING')s=lockFormulaPick(s,'human',null,rng);
  assert.equal(s.breaches[0]!.betrayerId,'human');assert.equal(s.contracts[0]!.isBroken,true);
});

test('joint blockade cannot require a symbol already taken by an earlier player',()=>{
  const base={...state(),contracts:[pact('formula_block')]},rng=createSeededRng(5),times=base.pool.find(c=>c.value==='×')!;
  // Keep just one ×, so the ally has nothing to contest after the human takes it.
  base.pool=base.pool.map(c=>c.kind==='OPERATOR'&&c.value==='×'&&c.id!==times.id?{...c,value:'+'}:c);
  let s=lockFormulaPick(prepareFormulaDraft(base,rng),'human',times.id,rng);while(s.status==='CHOOSING')s=lockFormulaPick(s,'human',null,rng);
  assert.equal(s.breaches.length,0);assert.deepEqual(s.keptPacts,[{contractId:'formula-pact',round:1}]);
  let broken=prepareFormulaDraft({...base,contracts:[pact('formula_block')]},rng);broken=lockFormulaPick(broken,'human',null,rng);while(broken.status==='CHOOSING')broken=lockFormulaPick(broken,'human',null,rng);assert.equal(broken.breaches[0]!.betrayerId,'human');
});

test('symbol privileges flip all four directions, cost exactly one and block repeated or sealed use',()=>{
  for(const [from,to] of [['+','-'],['-','+'],['×','÷'],['÷','×']] as const){let s=draftAll(funded(state()));const card=s.hands.human!.find(c=>c.kind==='OPERATOR')!;if(card.kind==='OPERATOR')card.value=from;s=burnFormulaSymbol(s,'human',card.id,'FLIP',()=>.2);assert.equal(s.hands.human!.find(c=>c.id===card.id)!.value,to);assert.equal(s.players[0]!.pieces.length,1);assert.equal(canBurnFormula(s,'human'),false);assert.throws(()=>burnFormulaSymbol(s,'human',card.id,'FLIP',()=>.2));assert.ok(validateFormulaRushRuntime(s));}
  const sealed=compose(funded(state()));assert.throws(()=>burnFormulaSymbol(sealed,'human',sealed.hands.human![2]!.id,'REROLL',()=>.1));
});

test('reroll is seeded, supports the own secret operator and invalid use consumes no RNG',()=>{
  let s=draftAll(funded(state()));s={...s,ultimates:{...s.ultimates,human:{id:'own-ultimate',kind:'OPERATOR',value:'×'}}};const rng=createTrackedRng(3);assert.throws(()=>burnFormulaSymbol(s,'human','invalid','REROLL',rng.next));assert.equal(rng.getStep(),0);
  assert.deepEqual(burnFormulaSymbol(s,'human','own-ultimate','REROLL',createSeededRng(5)),burnFormulaSymbol(s,'human','own-ultimate','REROLL',createSeededRng(5)));const noMoney={...s,players:s.players.map(p=>({...p,pieces:[]}))};assert.throws(()=>burnFormulaSymbol(noMoney,'human','own-ultimate','REROLL',rng.next));assert.equal(rng.getStep(),0);
});

test('all legal 3–8 player games finish exactly five rounds with stable ranking and immutable input',()=>{
  for(let n=3;n<=8;n++){const input=ctx(n),before=JSON.stringify(input),rng=createSeededRng(n);let s=createFormulaRush(input,rng);while(s.status!=='FINISHED'){s=draftAll(s,rng);s=lockFormulaExpression(s,'human',searchFormula(formulaHand(s,'human'),s.target,'pro'));s=resolveFormulaRound(s);if(s.status==='ROUND_RESULT')s=advanceFormulaRound(s,rng);}
    const result=getFormulaRushResult(s);assert.equal(result.rankingIds.length,n);assert.equal(result.profileDelta!.formulaRounds,5);assert.equal(result.profileDelta!.formulaBidSpent,0);assert.equal(JSON.stringify(input),before);assert.equal(validateFormulaRushRuntime(s),true);assert.throws(()=>resolveFormulaRound(s));assert.throws(()=>advanceFormulaRound(s,rng));}
});

test('serialized mid-draft and composition resume reproduce choices, next-round cards and scores',()=>{
  const rng=createTrackedRng(734);let s=createFormulaRush(ctx(5),rng.next);s=prepareFormulaDraft(s,rng.next);s=lockFormulaPick(s,'human',availableFormulaPool(s)[0]!.id,rng.next);assert.ok(validateFormulaRushRuntime(s));
  const saved=JSON.parse(JSON.stringify({s,step:rng.getStep()})),restored=createTrackedRng(734,saved.step);
  const finishDraft=(current:FormulaRushState,next:()=>number)=>{while(current.status==='CHOOSING')current=lockFormulaPick(current,'human',availableFormulaPool(current)[0]!.id,next);return current;};
  const a=finishDraft(s,rng.next),b=finishDraft(saved.s,restored.next);assert.deepEqual(a,b);const finish=(current:FormulaRushState)=>resolveFormulaRound(lockFormulaExpression(current,'human',searchFormula(formulaHand(current,'human'),current.target)));
  assert.deepEqual(prepareFormulaDraft(advanceFormulaRound(finish(a),rng.next),rng.next),prepareFormulaDraft(advanceFormulaRound(finish(b),restored.next),restored.next));
});

test('runtime validation rejects corrupted cards, foreign expressions, duplicate ownership and invalid phases',()=>{
  const s=state();for(const bad of [{...s,pool:[null,...s.pool.slice(1)]},{...s,expressions:{human:['foreign']}},{...s,breaches:[null]},{...s,keptPacts:[null]},{...s,status:'AWAITING_REVEAL'},{...s,status:'FINISHED'},{...s,draftCursor:1}])assert.equal(validateFormulaRushRuntime(bad),false);
  const next=compose(s);assert.ok(validateFormulaRushRuntime(next));assert.equal(validateFormulaRushRuntime({...next,awards:{human:'nonexistent'}}),false);const hands=structuredClone(next.hands);hands['lin-mo']![0]={...hands.human![0]!};assert.equal(validateFormulaRushRuntime({...next,hands}),false);
  assert.equal(validateFormulaRushRuntime({...next,contracts:[{...pact('formula_share'),tactical:{type:'unknown'}}]}),false);
});

test('historical contracts survive saves without participating in current draft',()=>{
  const old={...pact('formula_share'),dayCreated:1,members:['human','retired-player'] as [string,string]},s=createFormulaRush({...ctx(),day:3,contracts:[old]},createSeededRng(18));
  assert.ok(validateFormulaRushRuntime(JSON.parse(JSON.stringify(s))));assert.deepEqual(s.contracts,[old]);const next=draftAll(s);assert.equal(next.breaches.length,0);assert.equal(next.keptPacts.length,0);
});

function legacyFixture():Record<string,unknown> {
  const current=state(),ids=current.players.map(p=>p.id);
  const hands=Object.fromEntries(ids.map(id=>[id,[...[2,3,4,5].map((value,i)=>({id:`old-${id}-n${i}`,kind:'NUMBER',value})),...(['+','-'] as const).map((value,i)=>({id:`old-${id}-o${i}`,kind:'OPERATOR',value}))]]));
  return {...current,mode:undefined,rulesVersion:undefined,hands,pool:current.pool.slice(0,ids.length+2),ultimates:undefined,draftOrder:undefined,draftCursor:undefined,pickHistory:undefined,status:'COMPOSING',auctionResolved:true,bids:Object.fromEntries(ids.map(id=>[id,{cardId:null,amount:0}])),expressions:Object.fromEntries(ids.filter(id=>id!=='human').map(id=>[id,[`old-${id}-n0`]])),awards:{}};
}

test('legacy auction migration preserves resources, seed and settled history while rebuilding only this round',()=>{
  const original=state(),legacy=legacyFixture();legacy.cash={...original.cash,human:7};legacy.players=funded(original).players;
  const a=upgradeFormulaRuntime(legacy) as FormulaRushState,b=upgradeFormulaRuntime(JSON.parse(JSON.stringify(legacy)));assert.deepEqual(a,b);assert.equal(a.mode,'PUBLIC_DRAFT');assert.equal(a.status,'DECLARE');assert.equal(a.cash.human,7);assert.deepEqual(a.players,legacy.players);assert.equal(a.rngSeed,18);assert.ok(validateFormulaRushRuntime(a));assert.equal(upgradeFormulaRuntime(a),a);
  const finishedRound=resolveFormulaRound(compose(state())),oldSettled={...legacyFixture(),status:'ROUND_RESULT',history:finishedRound.history,scores:finishedRound.scores,expressions:{...legacyFixture().expressions as Record<string,string[]>,human:['old-human-n0']}};
  const settled=upgradeFormulaRuntime(oldSettled) as FormulaRushState;assert.deepEqual(settled.history,finishedRound.history);assert.deepEqual(settled.scores,finishedRound.scores);assert.ok(validateFormulaRushRuntime(settled));
  const corrupt={...legacy,pool:[{id:'bad',kind:'NUMBER',value:99},...(legacy.pool as FormulaCard[]).slice(1)]};assert.equal(upgradeFormulaRuntime(corrupt),corrupt);
});

test('legacy function adapters run the public draft with no all-pay auction',()=>{
  const s=state();let next=prepareFormulaBids(s,createSeededRng(3));next=lockFormulaBid(next,'human',{cardId:next.pool[0]!.id,amount:1});next=resolveFormulaAuction(next);assert.equal(next.mode,'PUBLIC_DRAFT');assert.deepEqual(next.cash,s.cash);assert.equal(next.status,'COMPOSING');assert.equal(next.pickHistory.length,9);
});
