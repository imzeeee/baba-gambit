import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {INGREDIENT_BANTER,getIngredientBanter,normalizeBanterIds,collectBanterIds,readIngredientBanterProgress,selectIngredientBanter,triggerIngredientBanter,type IngredientBanterProgress} from '../src/story/ingredientBanter';
import {FOOD_NPC_PRESETS,getFoodPreset} from '../src/story/foodRoster';
import IngredientBanter from '../src/story/IngredientBanterStrip';
import {createBanterDismissTimer,ingredientBanterDuration,type BanterTimerClock} from '../src/story/banterTiming';
import {createTrackedRng} from '../src/v2/random';

const allAlive=FOOD_NPC_PRESETS.map(p=>p.id);
const context={rngSeed:450,round:1,aliveIds:allAlive};
const render=(props:Parameters<typeof IngredientBanter>[0])=>renderToStaticMarkup(createElement(IngredientBanter,props));

test('18 complete banter groups preserve the supplied 36 original lines, pair order and speaker identities',()=>{
 assert.equal(INGREDIENT_BANTER.length,18);
 assert.equal(new Set(INGREDIENT_BANTER.map(entry=>entry.id)).size,18);
 // Independently parsed from the original request, including spaces and punctuation.
 assert.equal(createHash('sha256').update(JSON.stringify(INGREDIENT_BANTER)).digest('hex'),'cad724569547e1a2ba998024972ccbfe3c63bfd2ac1b3d086e21ec3baf63a9f0');
});
for(const food of FOOD_NPC_PRESETS)test(`NO.${food.number} ${food.name} participates in at least two complete banter groups`,()=>{
 assert.ok(INGREDIENT_BANTER.filter(entry=>(entry.participants as readonly string[]).includes(food.id)).length>=2);
});
for(const entry of INGREDIENT_BANTER)test(`${entry.id} uses two distinct legal NPCs and one complete line per speaker`,()=>{
 assert.equal(entry.participants.length,2);assert.equal(new Set(entry.participants).size,2);
 assert.ok(entry.participants.every(id=>getFoodPreset(id)&&String(id)!=='human'));
 assert.equal(entry.lines.length,2);assert.deepEqual(new Set(entry.lines.map(line=>line.speakerId)),new Set(entry.participants));
 for(const line of entry.lines){assert.ok(line.text.trim().length>10);assert.doesNotMatch(line.text,/\$\{|<script|opponent\.hand|privateCards/);}
 assert.equal(getIngredientBanter(entry.id),entry);
});

test('old, absent or malformed progress migrates to safe empty receipts',()=>{
 for(const value of [undefined,null,false,4,'bad',{},[],{seenIds:'wagyu_radish',lastTriggeredRound:-1},{seenIds:[],lastTriggeredRound:Infinity}]){
  assert.deepEqual(readIngredientBanterProgress(value),{seenIds:[],lastTriggeredRound:null});
 }
 const original={seenIds:['wagyu_radish','not-a-real-id','wagyu_radish',3,'tofu_onion'],lastTriggeredRound:2};
 const migrated=readIngredientBanterProgress(original);
 assert.deepEqual(migrated,{seenIds:['wagyu_radish','tofu_onion'],lastTriggeredRound:2});
 migrated.seenIds.push('wagyu_lobster');assert.equal(original.seenIds.length,5);
});
test('archive normalization preserves only known unique groups and protects preview isolation',()=>{
 assert.deepEqual(normalizeBanterIds(null),[]);
 assert.deepEqual(normalizeBanterIds(['wagyu_radish',{},'wagyu_radish','missing','garlic_durian']),['wagyu_radish','garlic_durian']);
 assert.deepEqual(collectBanterIds(undefined,'wagyu_radish'),['wagyu_radish']);
 assert.deepEqual(collectBanterIds(['wagyu_radish'],['tofu_onion','wagyu_radish']),['wagyu_radish','tofu_onion']);
 assert.deepEqual(collectBanterIds(['wagyu_radish'],'tofu_onion',true),['wagyu_radish']);
 assert.equal(getIngredientBanter('missing'),undefined);assert.equal(getIngredientBanter(null),undefined);
});
test('selection is deterministic, stable under seat reordering and independent of the tracked game stream',()=>{
 const rng=createTrackedRng(345,17),before=rng.getStep();
 const expected=selectIngredientBanter(context,undefined);
 assert.ok(expected);
 for(let i=0;i<20;i++){
  assert.deepEqual(selectIngredientBanter({...context,aliveIds:[...allAlive].reverse()},undefined),expected);
  assert.equal(rng.getStep(),before);
 }
 assert.ok(new Set(Array.from({length:64},(_,rngSeed)=>selectIngredientBanter({...context,rngSeed},undefined)?.id)).size>8);
});
for(const entry of INGREDIENT_BANTER)test(`${entry.id} is eligible only while both members are alive`,()=>{
 const pair=[...entry.participants],eligible=selectIngredientBanter({...context,aliveIds:pair},undefined);
 assert.equal(eligible?.id,entry.id);
 for(const removed of pair)assert.equal(selectIngredientBanter({...context,aliveIds:pair.filter(id=>id!==removed)},undefined),undefined);
 assert.equal(selectIngredientBanter({...context,aliveIds:[pair[0],'human','not-an-npc']},undefined),undefined);
});
test('same-round reentry and duel changes cannot trigger a second group',()=>{
 const first=triggerIngredientBanter(context,undefined);assert.ok(first.banter);
 assert.deepEqual(first.progress.seenIds,[first.banter.id]);assert.equal(first.progress.lastTriggeredRound,1);
 const again=triggerIngredientBanter({...context,nominatedIds:INGREDIENT_BANTER[0].participants},first.progress);
 assert.equal(again.banter,undefined);assert.deepEqual(again.progress,first.progress);
 assert.equal(selectIngredientBanter({...context,round:1},{...first.progress,lastTriggeredRound:2}),undefined);
});
test('a whole season consumes each pair at most once and exhaustion remains silent',()=>{
 let progress:IngredientBanterProgress=readIngredientBanterProgress(undefined);const played=new Set();
 for(let round=1;round<=18;round++){
  const next=triggerIngredientBanter({...context,round},progress);assert.ok(next.banter);
  assert.ok(!played.has(next.banter.id));played.add(next.banter.id);progress=next.progress;
 }
 assert.equal(played.size,18);assert.equal(selectIngredientBanter({...context,round:19},progress),undefined);
 assert.equal(progress.seenIds.length,18);
});
test('a round without a valid pair does not consume its opportunity',()=>{
 const empty=triggerIngredientBanter({...context,aliveIds:['human','gu-an']},undefined);
 assert.equal(empty.banter,undefined);assert.equal(empty.progress.lastTriggeredRound,null);
 assert.ok(selectIngredientBanter({...context,aliveIds:['gu-an','soft-tofu']},empty.progress));
 for(const round of [0,-1,1.1,NaN,Infinity])assert.equal(selectIngredientBanter({...context,round},undefined),undefined);
});
test('an available nominated rivalry has priority but never bypasses life status or season receipts',()=>{
 const entry=INGREDIENT_BANTER[4];
 assert.equal(selectIngredientBanter({...context,nominatedIds:entry.participants},undefined)?.id,entry.id);
 assert.notEqual(selectIngredientBanter({...context,nominatedIds:entry.participants},{seenIds:[entry.id]})?.id,entry.id);
 assert.notEqual(selectIngredientBanter({...context,aliveIds:allAlive.filter(id=>id!==entry.participants[0]),nominatedIds:entry.participants},undefined)?.id,entry.id);
});
test('cross-season archive collection survives a fresh empty season without suppressing new performances',()=>{
 const first=triggerIngredientBanter(context,undefined),second=triggerIngredientBanter(context,undefined);
 assert.ok(first.banter&&second.banter);assert.equal(first.banter.id,second.banter.id);
 const unlocked=collectBanterIds(undefined,first.progress.seenIds);
 assert.deepEqual(collectBanterIds(unlocked,second.progress.seenIds),unlocked);
 assert.equal(selectIngredientBanter({...context,round:2},first.progress)?.id===first.banter.id,false);
 assert.deepEqual(readIngredientBanterProgress(undefined).seenIds,[]);
});
test('selection and triggering leave every supplied object and unrelated random cursor unchanged',()=>{
 const raw=Object.freeze({seenIds:Object.freeze(['tofu_onion']),lastTriggeredRound:null});
 const safe=Object.freeze({...context,aliveIds:Object.freeze([...allAlive]),nominatedIds:Object.freeze(['lin-mo','xia-zhi']),rngStep:73,hand:'DO NOT READ'});
 const next=triggerIngredientBanter(safe,raw);assert.equal(next.banter?.id,'wagyu_radish');
 assert.deepEqual(raw.seenIds,['tofu_onion']);assert.equal(safe.rngStep,73);
 const code=readFileSync('src/story/ingredientBanter.ts','utf8');
 assert.doesNotMatch(code,/Math\.random|localStorage|\.hand\b|\.cards\b|\.memory\b|rngStep|createTrackedRng/);
 assert.match(code,/ingredient-banter:v1:round:/);
});

for(const entry of INGREDIENT_BANTER)test(`${entry.id} renders both full lines, numbered portraits and a keyboard-accessible close button`,()=>{
 const html=render({banter:entry,onDismiss:()=>{}});
 assert.match(html,new RegExp(`data-ingredient-banter="${entry.id}"`));
 for(const line of entry.lines){assert.ok(html.includes(line.text));assert.ok(html.includes(`NO.${getFoodPreset(line.speakerId)!.number}`));}
 assert.equal([...html.matchAll(/data-riso-art="portrait"/g)].length,2);
 assert.match(html,/role="status"/);assert.match(html,/aria-live="polite"/);assert.match(html,/type="button"[^>]*aria-label="收起冤家闲话"/);
 assert.doesNotMatch(html,/role="dialog"|aria-modal|autofocus|disabled/);
});
test('banter portraits react to current public fear, nominations, wins and elimination without private psychology',()=>{
 const banter=INGREDIENT_BANTER[0];
 const renderPublic=(props:Partial<Parameters<typeof IngredientBanter>[0]>)=>render({banter,onDismiss:()=>{},...props});
 assert.match(renderPublic({players:[{id:'lin-mo',emotion:'sweat'}]}),/data-food-mood="panic"/);
 assert.match(renderPublic({nominatedIds:['lin-mo','xia-zhi']}),/data-food-mood="panic"/);
 assert.match(renderPublic({winnerIds:['lin-mo']}),/data-food-mood="smug"/);
 assert.match(renderPublic({players:[{id:'lin-mo',isAlive:false}]}),/data-food-mood="eliminated"/);
 assert.match(renderPublic({players:[{id:'lin-mo',pieces:[]}]}),/data-food-mood="panic"/);
 assert.match(renderPublic({preview:true,reducedMotion:true}),/data-banter-preview="true"/);
 const code=readFileSync('src/story/IngredientBanterStrip.tsx','utf8');
 assert.doesNotMatch(code,/localStorage|\.memory|\.psyche|\.hand\b|useColdroomLibrary|useSeasonStore|\.focus\(/);
});
test('the paper strip bounds its own height, wraps at 320px and respects both reduced-motion switches',()=>{
 const css=readFileSync('src/story/ingredientBanter.css','utf8');
 assert.match(css,/max-width:100%/);assert.match(css,/minmax\(0,1fr\)/);assert.match(css,/overflow-wrap:anywhere/);
 assert.match(css,/max-height:min\(172px,24dvh\)/);assert.match(css,/overflow:auto/);assert.match(css,/@media\(max-width:600px\)/);
 assert.match(css,/prefers-reduced-motion:reduce/);assert.match(css,/data-reduced-motion=true/);
 assert.doesNotMatch(css,/position:fixed|position:absolute|backdrop-filter/);
});

function fakeClock(){
 let now=0,id=0;const pending=new Map<number,{at:number;callback:()=>void}>();
 const clock:BanterTimerClock={now:()=>now,set:(callback,ms)=>{const key=++id;pending.set(key,{at:now+ms,callback});return key;},clear:key=>{pending.delete(key as number);}};
 const advance=(ms:number)=>{const end=now+ms;while(true){const entry=[...pending].sort((a,b)=>a[1].at-b[1].at).find(([,task])=>task.at<=end);if(!entry)break;now=entry[1].at;pending.delete(entry[0]);entry[1].callback();}now=end;};
 return {clock,advance,pending};
}
for(const speed of ['1x','2x','fast'] as const)test(`banter auto-dismisss exactly once at ${speed}`,()=>{
 const fake=fakeClock();let calls=0;createBanterDismissTimer(()=>calls++,speed,fake.clock);
 fake.advance(ingredientBanterDuration(speed)-1);assert.equal(calls,0);
 fake.advance(1);assert.equal(calls,1);fake.advance(100000);assert.equal(calls,1);
});
test('live AI speed changes preserve elapsed reading progress',()=>{
 const fake=fakeClock();let calls=0;const timer=createBanterDismissTimer(()=>calls++,'1x',fake.clock);
 fake.advance(6000);timer.setSpeed('2x');assert.equal(fake.pending.size,1);
 fake.advance(1350);timer.setSpeed('fast');assert.equal(fake.pending.size,1);
 fake.advance(449);assert.equal(calls,0);fake.advance(1);assert.equal(calls,1);
 timer.setSpeed('1x');fake.advance(100000);assert.equal(calls,1);
});
test('manual dismissal or component cleanup cancels the timer and guards an already queued callback',()=>{
 const fake=fakeClock();let calls=0;const timer=createBanterDismissTimer(()=>calls++,'1x',fake.clock);
 const stale=[...fake.pending.values()][0]!.callback;fake.advance(1000);timer.cancel();timer.cancel();
 assert.equal(fake.pending.size,0);stale();fake.advance(100000);assert.equal(calls,0);
});
test('retiming invalidates a stale queued timer callback',()=>{
 const fake=fakeClock();let calls=0;const timer=createBanterDismissTimer(()=>calls++,'1x',fake.clock);
 const stale=[...fake.pending.values()][0]!.callback;fake.advance(2000);timer.setSpeed('fast');stale();
 assert.equal(calls,0);fake.advance(1500);assert.equal(calls,1);
});
