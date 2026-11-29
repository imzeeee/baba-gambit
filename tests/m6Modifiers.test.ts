import assert from 'node:assert/strict';
import test from 'node:test';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {enableM5Plugins} from '../src/m5/register';
import {enableModifierHooks} from '../src/m6/registerModifiers';
import {RuleModifierRegistry,listModifiers,listCompatibleModifiers,getModifier,drawModifier,isCompatibleModifier,applyModifierRewards,modifierInitialResource} from '../src/m6/modifiers';
import {getMainPlugin,getDeathPlugin,listMainPlugins,listDeathPlugins} from '../src/minigames/registry';
import {createConfiguredSeason,enterMainMatch,burnMainPiece,burnSeasonPiece} from '../src/season/engine';
import {createSeasonConfig} from '../src/v2/types';
import {createSeededRng} from '../src/utils/rng';
import {createAuction,canBurnAuctionPiece} from '../src/minigames/blindAuction/engine';
import {createNewMain,prepareNewMain,lockNewMain,resolveNewMain,advanceNewMain,buildNewMainObservation,validateNewMainRuntime,type NewMainState,type MainChoice} from '../src/m3/mainEngine';
import {createFormulaRush} from '../src/minigames/formulaRush/engine';
import {createDarkHorse} from '../src/minigames/darkHorseRace/engine';
import {createIndianPoker,applyPokerAction,validateIndianPokerRuntime} from '../src/minigames/indianPoker/engine';
import {createLimitedRps,sealRpsCard,applyRpsBet,validateLimitedRpsRuntime} from '../src/minigames/limitedRps/engine';
import type {MainMatchInitContext,MatchModifier} from '../src/v2/pluginTypes';
import type {SeasonState} from '../src/types/season';

enableM5Plugins();enableModifierHooks();
const host=()=>createConfiguredSeason('m6-rule-test',createSeasonConfig('grand_5d','pro',31));
function context(modifier?:MatchModifier):MainMatchInitContext{const s=host();return {players:s.players,relationships:s.relationships,contracts:[],socialSignals:[],day:1,matchId:'m6-rule-match',rngSeed:31,difficulty:'pro',...(modifier?{modifier}:{})};}
const pair=(modifier?:MatchModifier)=>({...context(modifier),players:context().players.slice(0,2),contracts:[]});
function funded(s:SeasonState):SeasonState{return {...s,players:s.players.map(p=>({...p,pieces:Array.from({length:3},(_,i)=>({id:`rule-${p.id}-${i}`,source:'TRADE' as const,glyphId:'NONE' as const,isFlipped:false,rotation:0 as const}))}))};}
function controlledRound(s:NewMainState):NewMainState{
  let next=prepareNewMain(s,createSeededRng(1));next=lockNewMain(next,'human',s.gameId==='commonsPlunder'?'FARM':20);
  const choices:Record<string,MainChoice>=Object.fromEntries(next.players.map((p,i)=>[p.id,s.gameId==='commonsPlunder'?'FARM':20+i]));return resolveNewMain({...next,choices});
}
test('registry has eight unique explicit type/game allowlists and preserves all fourteen game registrations',()=>{
  const rules=listModifiers();assert.equal(rules.length,8);assert.equal(new Set(rules.map(r=>r.id)).size,8);assert.equal(listMainPlugins().length,7);assert.equal(listDeathPlugins().length,7);
  for(const rule of rules){assert.ok(rule.compatibleGameIds.length);for(const id of rule.compatibleGameIds){assert.ok([...listMainPlugins(),...listDeathPlugins()].some(p=>p.id===id));assert.ok(isCompatibleModifier(id,listMainPlugins().some(p=>p.id===id)?'main':'death',rule));}}
});
test('resource and scoring compatibility never leaks into pure board or cipher games',()=>{
  for(const id of ['twelveShogi','nineGridFlip','dualCipher'])assert.deepEqual(listCompatibleModifiers(id,'death').map(r=>r.id).sort(),['bounty','no-burn']);
  for(const id of ['tight-resources','generous-resources','lightning','last-double','fog','high-stakes'])assert.equal(isCompatibleModifier('twelveShogi','death',getModifier(id)),false);
  assert.equal(listCompatibleModifiers('unknown','main').length,0);assert.equal(getModifier('unknown'),undefined);
});
test('new registry rejects duplicate IDs, empty sets, bad type and unsafe resource/round mounting',()=>{
  const r=new RuleModifierRegistry();r.register(getModifier('no-burn')!);assert.throws(()=>r.register(getModifier('no-burn')!));
  assert.throws(()=>r.register({...getModifier('bounty')!,id:'empty',compatibleGameIds:[]}));
  assert.throws(()=>r.register({...getModifier('tight-resources')!,id:'bad-resource',compatibleGameIds:['dualCipher']}));
  assert.throws(()=>r.register({...getModifier('lightning')!,id:'bad-rounds',compatibleGameIds:['nineGridFlip']}));
});
test('seeded draws produce zero or one compatible rule, never mutate the game RNG, and reach every rule',()=>{
  const seen=new Set<string>();let none=0;
  for(let seed=0;seed<160;seed++)for(const game of [...listMainPlugins(),...listDeathPlugins()]){
    const kind=game.kind==='MAIN_MATCH'?'main':'death',rule=drawModifier(game.id,kind,'pro',seed,'day-1');
    assert.deepEqual(rule,drawModifier(game.id,kind,'pro',seed,'day-1'));assert.ok(isCompatibleModifier(game.id,kind,rule));if(rule)seen.add(rule.id);else none++;
  }assert.equal(seen.size,8);assert.ok(none>0);
});
test('rookie defaults off, explicit opt-in draws only mild rules, and disabled rules stay off at god difficulty',()=>{
  for(let seed=0;seed<90;seed++){assert.equal(drawModifier('blindAuction','main','rookie',seed,'round'),undefined);assert.equal(drawModifier('blindAuction','main','god',seed,'round',false),undefined);const opt=drawModifier('blindAuction','main','rookie',seed,'round',true);assert.ok(!opt||['bounty','generous-resources'].includes(opt.id));}
});
test('M1 modifier hooks mount canonical allowed data and reject incompatible custom selection',()=>{
  const plugin=getMainPlugin('formulaRush'),tight=getModifier('tight-resources')!,mounted=plugin.onModifierMount!(context(),tight);assert.equal(mounted.modifier!.resourceMultiplier,.5);
  assert.equal(getDeathPlugin('nineGridFlip').onModifierMount!(pair(),getModifier('bounty')!).modifier!.winnerBonus,1);
  assert.throws(()=>getDeathPlugin('nineGridFlip').onModifierMount!(pair(),tight));
});
test('tight resources truly halves initial cash in all five chip engines including bottom antes',()=>{
  const m=getModifier('tight-resources')!,ctx=context(m),rng=createSeededRng(1);
  const auction=createAuction({...ctx,allowExpandedPlayers:true});assert.ok(auction.players.every(p=>p.tempChips===15));assert.equal(auction.initialChips,15);
  assert.ok(Object.values(createFormulaRush(ctx,rng).cash).every(n=>n===15));assert.ok(Object.values(createDarkHorse(ctx,rng).cash).every(n=>n===15));
  const poker=createIndianPoker(pair(m),rng),rps=createLimitedRps(pair(m));assert.deepEqual(Object.values(poker.chips),[9,9]);assert.equal(poker.pot,2);assert.deepEqual(Object.values(rps.chips),[9,9]);assert.equal(rps.pot,2);
});
test('generous resources scales existing difficulty budget once and keeps valid serialized chip conservation',()=>{
  const m=getModifier('generous-resources')!,rng=createSeededRng(3);assert.equal(modifierInitialResource(27,m),40);
  const f=createFormulaRush({...context(m),difficulty:'god'},rng);assert.ok(Object.values(f.cash).every(n=>n===40));
  let p=createIndianPoker(pair(m),rng);p=applyPokerAction(p,p.turn,{kind:'CHECK'});p=applyPokerAction(p,p.turn,{kind:'CHECK'});assert.equal(validateIndianPokerRuntime(JSON.parse(JSON.stringify(p))),true);assert.equal(Object.values(p.chips).reduce((a,b)=>a+b,0)+p.pot,60);
  let r=createLimitedRps(pair(m));for(const player of r.players)r=sealRpsCard(r,player.id,'ROCK');r=applyRpsBet(r,r.turn,{kind:'CHECK'});r=applyRpsBet(r,r.turn,{kind:'CHECK'});assert.equal(validateLimitedRpsRuntime(JSON.parse(JSON.stringify(r))),true);assert.equal(Object.values(r.chips).reduce((a,b)=>a+b,0)+r.pot,60);
});
test('lightning really ends each scoring game after three rounds and restores the shortened runtime',()=>{
  for(const id of ['commonsPlunder','goldenMean'] as const){let s=createNewMain(id,context(getModifier('lightning')));assert.equal(s.maxRounds,3);for(let round=1;round<=3;round++){s=controlledRound(s);assert.equal(validateNewMainRuntime(JSON.parse(JSON.stringify(s))),true);if(round<3){assert.equal(s.status,'ROUND_RESULT');s=advanceNewMain(s);}}assert.equal(s.status,'FINISHED');assert.equal(s.history.length,3);assert.throws(()=>advanceNewMain(s));}
});
test('last-double modifies actual final-round gains without changing earlier rounds or old default length',()=>{
  let s=createNewMain('commonsPlunder',context(getModifier('last-double')));for(let r=1;r<=6;r++){s=controlledRound(s);assert.ok(Object.values(s.history.at(-1)!.gains).every(n=>n===(r===6?4:2)));if(r<6)s=advanceNewMain(s);}assert.ok(Object.values(s.scores).every(n=>n===14));assert.equal(createNewMain('commonsPlunder',context()).maxRounds,6);
});
test('fog removes score telemetry from AI observations while preserving only published choices',()=>{
  const s=controlledRound(createNewMain('commonsPlunder',context(getModifier('fog')))),o=buildNewMainObservation(s,'lin-mo');assert.deepEqual(o.scores,{});assert.deepEqual(o.history[0]!.gains,{});assert.deepEqual(o.history[0]!.choices,s.history[0]!.choices);assert.ok(!o.history[0]!.summary.includes('2分'));assert.ok(Object.values(s.scores).every(n=>n===2));
});
test('high-pressure and bounty settlement adapters affect real amounts without mutating inputs or duplicating winner IDs',()=>{
  const base={human:2,'lin-mo':1};assert.deepEqual(applyModifierRewards(base,['human'],getModifier('high-stakes')),{human:4,'lin-mo':2});assert.deepEqual(applyModifierRewards(base,['human'],getModifier('bounty')),{human:3,'lin-mo':1});assert.deepEqual(applyModifierRewards({},['human'],getModifier('bounty')),{human:1});assert.deepEqual(base,{human:2,'lin-mo':1});
});
test('no-burn blocks host charging in every main and death plugin without losing any pieces',()=>{
  const noBurn=getModifier('no-burn')!;
  for(const game of listMainPlugins()){let s=funded(host());s={...s,mainSchedule:[game.id,...s.mainSchedule!.slice(1)]};s=enterMainMatch(s,createSeededRng(1));s={...s,activeModifier:noBurn};assert.throws(()=>burnMainPiece(s,'human','ANY:1',s.mainMatchId));assert.equal(s.players.find(p=>p.isHuman)!.pieces.length,3);}
  for(const game of listDeathPlugins()){const s:SeasonState={...funded(host()),phase:'DEATH_MATCH',deathGameId:game.id,eliminationPair:['human','lin-mo'],duelId:1,activeModifier:noBurn};assert.throws(()=>burnSeasonPiece(s,'human','ANY:1'));assert.equal(s.players.find(p=>p.isHuman)!.pieces.length,3);}
  const a=createAuction({...context(noBurn),players:funded(host()).players,allowExpandedPlayers:true});assert.equal(canBurnAuctionPiece(a,'human','CHIPS'),false);
});
test('all visible burn controls in standalone plugin views are disabled by no-burn',()=>{
  for(const game of [...listMainPlugins(),...listDeathPlugins()]){
    const ctx=context(getModifier('no-burn')),players=game.kind==='DEATH_MATCH'?funded(host()).players.slice(0,2):funded(host()).players;
    const props={...ctx,players,contracts:[],secretContracts:[],onBurnPiece:()=>true,onComplete:()=>{}};
    const html=renderToStaticMarkup(createElement(game.View as never,props));const controls=html.match(/<button[^>]*class="[^"]*burn-button[^"]*"[^>]*>/g)??[];for(const control of controls)assert.ok(control.includes('disabled'),game.id);
  }
});
