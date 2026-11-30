import assert from 'node:assert/strict';
import test from 'node:test';
import {V2_CONTESTANT_PRESETS} from '../src/data/npcs';
import {addMemoryTag,collapseThreshold,createPsyche,emotionBand,evolvePsyche,getBehaviorPolicy,getVisibleHabitNotes,memoryUtility,psycheRelationship,readPsyche,recordTellObservation,syncPsycheFromRelationship} from '../src/v3/psychology/engine';
import {getSignatureHabits,SIGNATURE_HABITS} from '../src/v3/psychology/habits';
import {generateModularDialogue} from '../src/v3/psychology/dialogue';
import {CHARACTER_VOICES,EMOTION_FRAGMENTS,SITUATION_FRAGMENTS} from '../src/v3/psychology/dialogueData';
import type {DialogueSituation,EmotionBand,MemoryTag,NpcPsyche,PsycheActor,PsycheEventKind} from '../src/v3/psychology/types';

const actor=(id='lin-mo'):PsycheActor=>{const p=V2_CONTESTANT_PRESETS.find(p=>p.id===id)!;return {id:p.id,personality:{...p.personality}};};
const mental=(id:string,patch:Partial<NpcPsyche>={}):PsycheActor=>{const a=actor(id);return {...a,psyche:{...createPsyche(a),...patch}};};
const memory=(kind:MemoryTag['kind']='betrayed_by_player',patch:Partial<MemoryTag>={}):MemoryTag=>({id:'memory-1',kind,day:2,round:3,gameId:'commonsPlunder',gameName:'公地掠夺',severity:80,targetId:'human',...patch});
const context={seed:778,day:3,round:2,gameId:'indianPoker'};

test('v3 psyche initializes all eight identities without changing roster or relationship neutrality',()=>{
  const before=JSON.stringify(V2_CONTESTANT_PRESETS);
  for(const preset of V2_CONTESTANT_PRESETS){const p=createPsyche(preset,{trust:0,grudge:0});assert.equal(p.version,1);assert.equal(p.trust,50);assert.equal(p.grudge,0);assert.equal(p.lossStreak,0);assert.deepEqual(p.memoryTags,[]);assert.equal(readPsyche(undefined,preset).panic,p.panic);}
  assert.equal(JSON.stringify(V2_CONTESTANT_PRESETS),before);
});
test('v3 psychological trust maps the full signed relationship scale reversibly',()=>{
  for(const trust of [-100,-50,0,25,100]){const p=createPsyche(actor(),{trust,grudge:37});assert.equal(p.trust,(trust+100)/2);assert.deepEqual(psycheRelationship(p),{trust,grudge:37});}
});
test('v3 old and malformed psyche fields recover defaults independently',()=>{
  const a=actor(),base=createPsyche(a),restored=readPsyche({panic:NaN,greed:Infinity,trust:'leak',grudge:-4,lossStreak:-12,memoryTags:null,dialogue:{cursor:-2,recent:'bad'}},a);
  assert.equal(restored.panic,base.panic);assert.equal(restored.greed,base.greed);assert.equal(restored.trust,50);assert.equal(restored.grudge,0);assert.equal(restored.lossStreak,0);assert.deepEqual(restored.memoryTags,[]);assert.deepEqual(restored.dialogue,{cursor:0,recent:[]});
});
test('v3 normalization rebuilds allowlisted cognition and removes unknown hidden game fields',()=>{
  const a=actor(),p=readPsyche({...createPsyche(a),secretCards:[8],hiddenDice:[6],memoryTags:[{...memory(),hiddenInfected:true}],pressureBy:{human:2,bad:Infinity},dialogue:{cursor:2,recent:['one'],secret:'not-stored'}},a);
  assert.ok(!JSON.stringify(p).includes('hidden'));assert.ok(!JSON.stringify(p).includes('secret'));assert.deepEqual(p.pressureBy,{human:2});assert.equal(p.memoryTags[0]!.day,2);
});
test('v3 loss streak raises pressure sharply and a win resets it while growing greed',()=>{
  const a=actor();let p=createPsyche(a);const start=p.panic;
  p=evolvePsyche(p,a,{id:'loss1',kind:'LOSS',day:1});const first=p.panic-start;
  p=evolvePsyche(p,a,{id:'loss2',kind:'LOSS',day:1});assert.equal(p.lossStreak,2);assert.ok(p.panic-start-first>first);
  const greed=p.greed,panic=p.panic;p=evolvePsyche(p,a,{id:'win',kind:'WIN',day:1});assert.equal(p.lossStreak,0);assert.equal(p.winStreak,1);assert.ok(p.panic<panic);assert.ok(p.greed>greed);
});
test('v3 low resources, nomination and verbal pressure can drive a previously rational NPC to collapse',()=>{
  const a=actor();let p=createPsyche(a);
  for(const [i,kind] of (['LOW_RESOURCE','NOMINATED','LOSS','PROBE','LOSS'] as PsycheEventKind[]).entries())p=evolvePsyche(p,a,{id:`pressure-${i}`,kind,day:1,round:i,amount:0});
  assert.ok(p.panic>80);assert.equal(getBehaviorPolicy({...a,psyche:p}).collapse,'ALL_IN');
});
test('v3 event application is immutable and duplicate checkpoint ids never add panic or memories twice',()=>{
  const a=actor(),p=createPsyche(a),before=JSON.stringify(p),event={id:'betrayal',kind:'BETRAYED' as const,day:2,gameId:'commonsPlunder'};
  const next=evolvePsyche(p,a,event);assert.equal(JSON.stringify(p),before);assert.equal(evolvePsyche(next,a,event),next);assert.equal(next.memoryTags.length,2);assert.ok(next.grudge>p.grudge);
});
test('v3 all four psychological values stay within bounds through extreme repeated events',()=>{
  const a=actor();let p=createPsyche(a);
  for(let i=0;i<30;i++)p=evolvePsyche(p,a,{id:`betrayed-${i}`,kind:'BETRAYED',day:1,severity:999});
  assert.equal(p.panic,100);assert.equal(p.trust,0);assert.equal(p.grudge,100);
  for(let i=0;i<30;i++)p=evolvePsyche(p,a,{id:`saved-${i}`,kind:'SAVED',day:1,severity:999});
  assert.equal(p.panic,0);assert.equal(p.trust,100);assert.equal(p.grudge,0);
});
test('v3 immunity cools panic and large profits increase greed without fabricating currency',()=>{
  const a=actor(),p={...createPsyche(a),panic:65,greed:55};
  const protectedP=evolvePsyche(p,a,{id:'safe',kind:'IMMUNITY',day:1});assert.ok(protectedP.panic<65);
  const profit=evolvePsyche(p,a,{id:'profit',kind:'PROFIT',day:1,amount:30});assert.ok(profit.greed>55);assert.ok(!('pieces' in profit));
});
test('v3 collapse respects personality-adjusted strict thresholds',()=>{
  for(const id of ['lin-mo','lu-xiao','chen-yu','gu-an']){const a=actor(id),threshold=collapseThreshold(a);assert.ok(threshold>=75&&threshold<=85);assert.equal(getBehaviorPolicy({...a,psyche:{...createPsyche(a),panic:threshold}}).collapse,'NONE');assert.notEqual(getBehaviorPolicy({...a,psyche:{...createPsyche(a),panic:threshold+1}}).collapse,'NONE');}
});
test('v3 panic overrides cold calculation into differentiated all-in and follower policies',()=>{
  const aggressive=getBehaviorPolicy(mental('lu-xiao',{panic:100})),cautious=getBehaviorPolicy(mental('chen-yu',{panic:100}));
  assert.equal(aggressive.collapse,'ALL_IN');assert.equal(aggressive.aggression,3);assert.equal(aggressive.reasoningLevel,1);
  assert.equal(cautious.collapse,'FOLLOW');assert.equal(cautious.followBias,1);assert.ok(cautious.aggression<1);
});
test('v3 absent psyche is a neutral policy so legacy engines keep their exact decisions',()=>{
  const p=getBehaviorPolicy(actor('lu-xiao'),{leading:true,gameId:'dualCipher',round:4});assert.equal(p.aggression,1);assert.equal(p.bluffBias,0);assert.equal(p.collapse,'NONE');assert.deepEqual(p.signatureIds,[]);
});
test('v3 relationship synchronization updates just trust and grudge and leaves memory intact',()=>{
  const a=actor(),p={...createPsyche(a),memoryTags:[memory()]},synced=syncPsycheFromRelationship(p,{trust:-60,grudge:91});
  assert.equal(synced.trust,20);assert.equal(synced.grudge,91);assert.deepEqual(synced.memoryTags,p.memoryTags);assert.equal(p.trust,50);
  assert.equal(readPsyche({...p,trust:95},a,{trust:0,grudge:3}).trust,50);
});
test('v3 required memory tags record day, game, severity and source actor exactly once',()=>{
  const a=actor();let p=createPsyche(a);
  for(const [i,kind] of (['BETRAYED','SAVED','DM_PRESSURE','BROKEN_ALLIANCE','PROBE'] as PsycheEventKind[]).entries())p=evolvePsyche(p,a,{id:`event-${i}`,kind,day:2,round:3,gameId:'commonsPlunder',severity:73});
  for(const kind of ['betrayed_by_player','saved_by_player','humiliated_in_dm','broken_alliance','pushed_under_pressure'])assert.ok(p.memoryTags.some(m=>m.kind===kind));
  for(const m of p.memoryTags){assert.equal(m.day,2);assert.equal(m.gameName,'公地掠夺');assert.equal(m.severity,73);assert.equal(m.targetId,'human');}
});
test('v3 positive and negative memories directly change negotiation, vote and contact utility',()=>{
  const a=actor(),base=createPsyche(a),betrayed=memoryUtility({...base,memoryTags:[memory()]}),saved=memoryUtility({...base,memoryTags:[memory('saved_by_player')]});
  assert.ok(betrayed.alliance<0);assert.ok(betrayed.betrayal>0);assert.ok(betrayed.voteAgainstPlayer>0);assert.ok(betrayed.contactWithPlayer<0);
  assert.ok(saved.alliance>0);assert.ok(saved.betrayal<0);assert.ok(saved.voteAgainstPlayer<0);assert.ok(saved.contactWithPlayer>0);
});
test('v3 memories remain directional and do not blame the protagonist for a different betrayer',()=>{
  const p={...createPsyche(actor()),memoryTags:[memory('broken_alliance',{targetId:'lu-xiao'})]};
  assert.equal(memoryUtility(p).targetBias,0);assert.ok(memoryUtility(p,'lu-xiao').targetBias>0);
});
test('v3 addMemoryTag is idempotent and does not mutate prior event queues',()=>{
  const p=createPsyche(actor()),next=addMemoryTag(p,memory());assert.equal(p.memoryTags.length,0);assert.equal(next.memoryTags.length,1);assert.equal(addMemoryTag(next,memory()),next);
});
test('v3 pressure writes a lasting memory and taunts are scoped to the current round',()=>{
  const a=actor('zhou-mingyuan'),p=evolvePsyche(createPsyche(a),a,{id:'taunt',kind:'PROBE',day:1,round:4,amount:1});
  assert.equal(p.lastProvokedRound,4);assert.equal(p.pressureBy.human,1);assert.ok(p.memoryTags.some(m=>m.kind==='pushed_under_pressure'));assert.ok(getBehaviorPolicy({...a,psyche:p},{round:4}).aggression>2);assert.ok(getBehaviorPolicy({...a,psyche:p},{round:5}).aggression<2);
});
test('v3 Gu An double-pressure panic grows at exactly 1.5 times comparable single pressure',()=>{
  const a=actor('gu-an'),base=createPsyche(a),one=evolvePsyche(base,a,{id:'one',kind:'PRESSURE',day:1,pressureActorIds:['human']}),two=evolvePsyche(base,a,{id:'two',kind:'PRESSURE',day:1,pressureActorIds:['human','lin-mo','human']});
  assert.ok(Math.abs((two.panic-base.panic)/(one.panic-base.panic)-1.5)<1e-8);assert.deepEqual(Object.keys(two.pressureBy).sort(),['human','lin-mo']);
});
test('v3 every roster identity has one or two dedicated habit configurations',()=>{
  assert.equal(new Set(SIGNATURE_HABITS.map(h=>h.id)).size,SIGNATURE_HABITS.length);assert.equal(SIGNATURE_HABITS.length,14);
  for(const a of V2_CONTESTANT_PRESETS){const h=getSignatureHabits(a.id);assert.ok(h.length>=1&&h.length<=2,a.id);assert.ok(h.every(n=>n.hint.length>10));}
});
test('v3 Chen Mo never first betrays and switches to the actual betrayer as revenge target',()=>{
  const a=mental('human'),first=getBehaviorPolicy(a);assert.equal(first.noFirstBetrayal,true);assert.equal(first.loyaltyBias,1);
  const p=evolvePsyche(a.psyche!,a,{id:'stab',kind:'BETRAYED',targetId:'su-wan',day:2});const revenge=getBehaviorPolicy({...a,psyche:p});assert.equal(revenge.noFirstBetrayal,false);assert.equal(revenge.revengeTargetId,'su-wan');assert.ok(revenge.aggression>2);
});
test('v3 Lin Wan controls risk when leading but chases two losses above panic seventy',()=>{
  const calm=getBehaviorPolicy(mental('lin-mo'),{leading:true});assert.ok(calm.aggression<.5);assert.equal(calm.bluffBias,-1);
  const chase=getBehaviorPolicy(mental('lin-mo',{lossStreak:2,panic:71}));assert.ok(chase.aggression>2);assert.ok(chase.bluffBias>0);assert.ok(chase.signatureIds.includes('lin-double'));
  assert.ok(!getBehaviorPolicy(mental('lin-mo',{lossStreak:2,panic:70})).signatureIds.includes('lin-double'));
});
test('v3 Old K loss chase is a real high-stakes bluff bias and pure logic exposes impatience',()=>{
  const p=getBehaviorPolicy(mental('lu-xiao',{lossStreak:2}));assert.ok(p.aggression>2);assert.ok(p.bluffBias>.9);
  for(const gameId of ['formulaRush','dualCipher'])assert.equal(getBehaviorPolicy(mental('lu-xiao'),{gameId}).reasoningLevel,1);
});
test('v3 Su Qing refuses later proposals after personally catching a lie',()=>{
  const a=actor('xia-zhi'),p=evolvePsyche(createPsyche(a),a,{id:'lie-found',kind:'CAUGHT_LIE',day:2,gameId:'darkHorseRace'}),policy=getBehaviorPolicy({...a,psyche:p});
  assert.equal(policy.rejectPlayerOffers,true);assert.equal(policy.loyaltyBias,-1);assert.ok(p.memoryTags.some(m=>m.kind==='caught_player_lying'));
});
test('v3 Bai Lu favors the largest group and is first to abandon a losing team',()=>{
  const a=mental('su-wan');assert.equal(getBehaviorPolicy(a).preferLargestGroup,true);assert.ok(getBehaviorPolicy(a).followBias>.5);
  const p=getBehaviorPolicy(a,{teamLosing:true});assert.equal(p.abandonLosingGroup,true);assert.ok(p.loyaltyBias<0);assert.ok(p.signatureIds.includes('bai-turncoat'));
});
test('v3 Lu Chen rejects bluffing and remembers the source of an existing threat tag',()=>{
  const a=mental('chen-yu');assert.equal(getBehaviorPolicy(a).bluffBias,-1);
  const p={...a.psyche!,memoryTags:[memory('blackmailed_by_player',{targetId:'lu-xiao'})]},policy=getBehaviorPolicy({...a,psyche:p});assert.equal(policy.rejectPlayerOffers,true);assert.equal(policy.revengeTargetId,'lu-xiao');
});
test('v3 Gu An keeps a reproducible early shallow and late deep reasoning rhythm',()=>{
  const a=mental('gu-an');assert.equal(getBehaviorPolicy(a,{round:1}).reasoningLevel,1);assert.equal(getBehaviorPolicy(a,{round:4}).reasoningLevel,3);assert.ok(getBehaviorPolicy(a,{round:1}).aggression<getBehaviorPolicy(a,{round:4}).aggression);
});
test('v3 habit clues stay unknown before two separate public observations',()=>{
  const a=actor('lin-mo'),base=createPsyche(a),once=recordTellObservation(base,a,{id:'lin-double',day:1,gameId:'blindAuction',eventId:'public-1'});
  assert.deepEqual(getVisibleHabitNotes(base,a),[]);assert.deepEqual(getVisibleHabitNotes(once,a),[]);
  const twice=recordTellObservation(once,a,{id:'lin-double',day:2,gameId:'indianPoker',eventId:'public-2'});assert.equal(getVisibleHabitNotes(twice,a)[0]!.samples,2);assert.match(getVisibleHabitNotes(twice,a)[0]!.text,/连续两轮/);
});
test('v3 duplicate public observations and another character habit never unlock extra notes',()=>{
  const a=actor('lin-mo'),p=createPsyche(a),event={id:'lin-control',day:1,gameId:'blindAuction',eventId:'same-public-action'},next=recordTellObservation(p,a,event);
  assert.equal(recordTellObservation(next,a,event),next);assert.equal(recordTellObservation(p,a,{...event,id:'k-loss-bluff'}),p);
});
test('v3 legitimately unlocked character archives can reveal notes without a fabricated observation count',()=>{
  const a=actor('lin-mo'),p=createPsyche(a);assert.equal(getVisibleHabitNotes(p,a,1).length,0);const notes=getVisibleHabitNotes(p,a,2);assert.equal(notes.length,2);assert.ok(notes.every(n=>n.samples===0));assert.equal(p.observedTellNotes.length,0);
});
test('v3 stored habit notes are reconstructed from known configuration instead of trusting injected text',()=>{
  const a=actor('lin-mo'),p=readPsyche({...createPsyche(a),observedTellNotes:[{id:'lin-control',samples:2,text:'SECRET_CARD_8',firstDay:1,lastDay:1,gameId:'blindAuction'},{id:'made-up',samples:99,text:'secret'}]},a);
  assert.equal(p.observedTellNotes.length,1);assert.ok(!JSON.stringify(getVisibleHabitNotes(p,a)).includes('SECRET'));
});
test('v3 all emotion bands and table situations have deterministic modular voices for all eight people',()=>{
  for(const preset of V2_CONTESTANT_PRESETS)for(const band of Object.keys(EMOTION_FRAGMENTS) as EmotionBand[])for(const situation of Object.keys(SITUATION_FRAGMENTS) as DialogueSituation[]){const a=mental(preset.id),line=generateModularDialogue(a,band,situation,[],context);assert.ok(line.line.includes('印第安扑克'));assert.ok(CHARACTER_VOICES[preset.id]!.prefix.some(prefix=>line.line.startsWith(prefix)));assert.equal(line.emotion,band);assert.equal(line.psyche.dialogue.cursor,1);}
});
test('v3 modular dialogue inserts the strongest relevant historic memory with exact day and game',()=>{
  const a=mental('xia-zhi',{memoryTags:[memory('saved_by_player',{id:'soft',severity:20}),memory('betrayed_by_player',{id:'hard',severity:90})]});
  const line=generateModularDialogue(a,'TENSE','NEGOTIATION',a.psyche!.memoryTags,context);assert.match(line.line,/第2天《公地掠夺》你先撕了约/);
});
test('v3 dialogue excludes future and unrelated-target memories',()=>{
  const a=mental('xia-zhi'),future=memory('betrayed_by_player',{id:'future',day:9,gameName:'FUTURE_SECRET'}),other=memory('broken_alliance',{id:'other',targetId:'lu-xiao',gameName:'OTHER_SECRET'});
  const line=generateModularDialogue(a,'CALM','NEGOTIATION',[future,other],context).line;assert.ok(!line.includes('FUTURE_SECRET'));assert.ok(!line.includes('OTHER_SECRET'));
});
test('v3 seeded dialogue does not repeat within its recent window or advance engine randomness',()=>{
  let a=mental('lu-xiao'),lines:string[]=[];const original=Math.random;Math.random=()=>{throw new Error('language must not use global RNG');};
  try{for(let i=0;i<18;i++){const d=generateModularDialogue(a,'PANIC','PROBE',[],context);assert.ok(!lines.slice(-12).includes(d.line));lines.push(d.line);a={...a,psyche:d.psyche};}}finally{Math.random=original;}
  assert.equal(a.psyche!.dialogue.cursor,18);
});
test('v3 dialogue cursor and recent selections round-trip through old-compatible JSON serialization',()=>{
  const a=mental('lin-mo'),first=generateModularDialogue(a,'TENSE','PROBE',[],context),nextActor={...a,psyche:first.psyche},restored={...a,psyche:readPsyche(JSON.parse(JSON.stringify(first.psyche)),a)};
  assert.deepEqual(generateModularDialogue(nextActor,'TENSE','PROBE',[],context),generateModularDialogue(restored,'TENSE','PROBE',[],context));assert.deepEqual(a.psyche!.dialogue,{cursor:0,recent:[]});
});
test('v3 cognition and language never inspect attached hidden cards, dice, passwords or infection data',()=>{
  const a=mental('lin-mo') as PsycheActor&Record<string,unknown>;for(const key of ['cards','dice','secrets','infected','sealed'])Object.defineProperty(a,key,{get(){throw new Error(`read forbidden ${key}`);}});
  assert.doesNotThrow(()=>getBehaviorPolicy(a,{round:2,leading:true}));const d=generateModularDialogue(a,'CALM','PROBE',[],context);assert.ok(!/cards|dice|infected|sealed|底牌为/.test(d.line));
});
test('v3 observable emotion labels do not contain exact hidden psychological values',()=>{
  const p=createPsyche(actor());assert.equal(emotionBand({...p,panic:81}),'PANIC');assert.equal(emotionBand({...p,panic:50}),'TENSE');assert.equal(emotionBand({...p,panic:20,greed:80}),'EUPHORIC');assert.equal(emotionBand({...p,panic:20,greed:20}),'CALM');
});
