import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {FOOD_NPC_PRESETS,FOOD_PROTAGONIST,createFoodSeasonPlayers,getFoodPreset,isFoodNpcId,selectFoodOpponentIds} from '../src/story/foodRoster';
import {createV2SeasonPlayers,V2_CONTESTANT_PRESETS} from '../src/data/npcs';
import {createSeededRng} from '../src/utils/rng';
import {personaWeights,personaProfile,personaSamplingOptions,counterWeights} from '../src/ai/kernel/persona';
import {neutralProfiler,observeAction,readProfileMetrics} from '../src/ai/kernel/profiler';
import {chooseUtilityAction,type AiCandidate,PERSONA_AXES} from '../src/ai/kernel';
import {createArena,createEndlessRun} from '../src/m6/modes';
import {emptyModeSaves,serializeModeSaves,parseModeSaves} from '../src/m6/modeSaves';
import {applyDossierUnlocks,emptyDossierProgress,getVisibleDossierStages,sanitizeDossierProgress} from '../src/m2/dossiers';
import {getBaseRoom,ROOM_IDS} from '../src/m2/rooms';
import {debtPersonality} from '../src/m2/debtPolicy';
import {createPsyche} from '../src/v3/psychology/engine';

test('v42 sixteen unique NPC ingredients surround a single NO09 human',()=>{
 assert.equal(FOOD_NPC_PRESETS.length,16);assert.equal(new Set(FOOD_NPC_PRESETS.map(p=>p.id)).size,16);
 assert.deepEqual(FOOD_NPC_PRESETS.map(p=>p.number),['01','02','03','04','05','06','07','08','10','11','12','13','14','15','16','17']);
 assert.equal(FOOD_PROTAGONIST.id,'human');assert.equal(FOOD_PROTAGONIST.number,'09');assert.equal(FOOD_PROTAGONIST.name,'黄皮土豆');
 assert.ok(!FOOD_NPC_PRESETS.some(p=>p.id==='human'));
});
test('v42 preserve all seven actual historic NPC identities; NO08 never hijacks human identity',()=>{
 const legacy=V2_CONTESTANT_PRESETS.filter(p=>!p.isHuman);assert.equal(legacy.length,7);
 assert.ok(legacy.every(p=>isFoodNpcId(p.id)));assert.equal(getFoodPreset('08')!.id,'frost-saury');
 assert.equal(FOOD_NPC_PRESETS.filter(p=>Number(p.number)>=10).length,8);
});
test('v42 exact sixty-four locked taunts and last words remain complete',()=>{
 const lines=FOOD_NPC_PRESETS.flatMap(p=>[...p.taunts,...p.lastWords]);assert.equal(lines.length,64);assert.equal(new Set(lines).size,64);
 assert.equal(createHash('sha256').update(JSON.stringify(lines)).digest('hex'),'90f781a60ff704593f80f41322dafc9004a9ac52ce2efd002924dd8914b2ba65');
});
for(const preset of FOOD_NPC_PRESETS)test(`v42 NO${preset.number} ${preset.name} complete persona dossier and fresh runtime`,()=>{
 assert.equal(preset.taunts.length,2);assert.equal(preset.lastWords.length,2);assert.ok(preset.description.length>10);
 for(const axis of PERSONA_AXES)assert.ok(Number.isFinite(preset.persona[axis])&&preset.persona[axis]>0);
 assert.ok(preset.persona.profileSensitivity>0&&preset.persona.panicSensitivity>0&&preset.persona.temperatureScale>0);
 const a=createFoodSeasonPlayers(2,createSeededRng(4),[preset.id]),b=createFoodSeasonPlayers(2,createSeededRng(4),[preset.id]);
 assert.deepEqual(a,b);assert.equal(a[1]!.foodNumber,preset.number);assert.equal(a[1]!.name,preset.name);assert.equal(a[1]!.pieces.length,0);assert.equal(a[1]!.tempChips,0);assert.equal(a[1]!.isAlive,true);
 a[1]!.memory.grudgeByTarget.human=44;a[1]!.personality.risk=0;assert.equal(b[1]!.personality.risk,preset.personality.risk);assert.deepEqual(b[1]!.memory.grudgeByTarget,{});
 assert.ok(ROOM_IDS.includes(getBaseRoom(a[1]!)));
 const dossier=applyDossierUnlocks(emptyDossierProgress(),[{characterId:preset.id,stage:'weakness',eventId:`food:${preset.id}`,reason:'TRUST'}]);
 assert.equal(getVisibleDossierStages(preset.id,dossier).find(s=>s.stage==='weakness')!.unlocked,true);
 assert.equal(sanitizeDossierProgress(JSON.parse(JSON.stringify(dossier))).entries[preset.id]!.weakness,true);
});
for(const count of [2,3,4,5,6,7,8])test(`v42 ${count} seats seeded roster is deterministic unique and valid`,()=>{
 for(let seed=0;seed<24;seed++){const a=createFoodSeasonPlayers(count,createSeededRng(seed)),b=createFoodSeasonPlayers(count,createSeededRng(seed));assert.deepEqual(a,b);assert.equal(a.length,count);assert.equal(new Set(a.map(p=>p.id)).size,count);assert.equal(a.filter(p=>p.isHuman).length,1);assert.ok(a.slice(1).every(p=>isFoodNpcId(p.id)));}
});
test('v42 seeded random rosters draw the entire16-seat pool across seasons',()=>{const seen=new Set<string>();for(let seed=0;seed<50;seed++)selectFoodOpponentIds(7,createSeededRng(seed)).forEach(id=>seen.add(id));assert.equal(seen.size,16);});
test('v42 manual opponent selection has priority, fills vacant seats and rejects invalid duplicates',()=>{
 const selected=['fresh-lemon','frost-saury'];assert.deepEqual(selectFoodOpponentIds(4,createSeededRng(7),selected).slice(0,2),selected);
 assert.throws(()=>selectFoodOpponentIds(2,createSeededRng(1),['human']));assert.throws(()=>selectFoodOpponentIds(2,createSeededRng(1),['gu-an','gu-an']));assert.throws(()=>selectFoodOpponentIds(1,createSeededRng(1),selected));
 for(const count of [-1,0,8,1.5])assert.throws(()=>selectFoodOpponentIds(count,createSeededRng(1)));
});
test('v42 old factory numerical values stay intact without explicit food activation',()=>{
 const old=createV2SeasonPlayers(8,createSeededRng(7));assert.equal(old[1]!.name,'林晚');assert.equal(old[1]!.personality.logic,.97);assert.ok(old.every(p=>p.foodPersona===undefined));
 const input=neutralProfiler();for(const actor of old){assert.strictEqual(personaProfile(actor,input),input);assert.deepEqual(personaSamplingOptions(actor,'god'),{});assert.deepEqual(personaWeights(actor),personaWeights({...actor,foodPersona:undefined}));}
});
test('v42 six persona multipliers change actual scores beyond four base vectors',()=>{
 const base=createV2SeasonPlayers(8,createSeededRng(3))[1]!;
 for(const axis of PERSONA_AXES){const multipliers={offense:1,bluff:1,defense:1,callBluff:1,cooperate:1,retaliate:1,profileSensitivity:1,panicSensitivity:1,temperatureScale:1};assert.ok(personaWeights({...base,foodPersona:{...multipliers,[axis]:1.4}})[axis]>personaWeights(base)[axis]);}
});
test('v42 ingredient archetypes produce aggressive/cooperative/vengeful/catch-bluff specializations',()=>{
 const actor=(id:string)=>createFoodSeasonPlayers(2,createSeededRng(1),[id])[1]!;
 const beef=personaWeights(actor('lin-mo')),radish=personaWeights(actor('xia-zhi')),pepper=personaWeights(actor('chen-yu')),ginger=personaWeights(actor('zhou-mingyuan'));
 assert.ok(beef.offense>radish.offense);assert.ok(radish.cooperate>beef.cooperate);assert.ok(pepper.retaliate>radish.retaliate);assert.ok(ginger.callBluff>beef.callBluff);
});
test('v42 retained IDs never override ingredient vectors with their previous human occupations',()=>{
 const context={game:'minority' as const,round:4,participantCount:8,maxGrudge:100,hasDeceptiveSignal:true,allyCount:3,signal:'warn' as const,scoreGap:-8,pledgeCost:1};
 for(const id of ['lin-mo','chen-yu','xia-zhi','zhou-mingyuan','gu-an']){const food=createFoodSeasonPlayers(2,createSeededRng(4),[id])[1]!;assert.deepEqual(debtPersonality(food,context),food.personality);}
 const chili=createFoodSeasonPlayers(2,createSeededRng(4),['chen-yu'])[1]!,radish=createFoodSeasonPlayers(2,createSeededRng(4),['xia-zhi'])[1]!;
 assert.equal(debtPersonality(chili,context).vengeance,1);assert.equal(debtPersonality(chili,context).loyalty,.6);assert.equal(debtPersonality(radish,context).loyalty,.96);assert.equal(debtPersonality(radish,context).vengeance,.35);
 const legacy=createV2SeasonPlayers(8,createSeededRng(4)).find(p=>p.id==='chen-yu')!;assert.equal(debtPersonality(legacy,context).loyalty,.95);
});
test('v42 fragile egg panics earlier while cold saury retains measured AI weights',()=>{
 const a=createFoodSeasonPlayers(2,createSeededRng(5),['gu-an'])[1]!,b=createFoodSeasonPlayers(2,createSeededRng(5),['frost-saury'])[1]!;
 const pressure={panic:60,trust:50,grudge:0} as never;
 assert.ok(personaWeights({...a,psyche:pressure}).offense>personaWeights({...a,foodPersona:{...a.foodPersona!,panicSensitivity:.15},psyche:pressure}).offense);
 assert.ok(personaSamplingOptions(a,'god').temperature!>personaSamplingOptions(b,'god').temperature!);
});
test('v42 profile acuity magnifies only publicly observed habits; rookie still ignores them',()=>{
 let profile=neutralProfiler();for(let i=0;i<6;i++)profile=observeAction(profile,{id:`shown:${i}`,gameId:'indianPoker',round:i+1,visibility:'revealed',values:{bluffRate:.7}});
 const egg=createFoodSeasonPlayers(2,createSeededRng(1),['gu-an'])[1]!,ginger=createFoodSeasonPlayers(2,createSeededRng(1),['zhou-mingyuan'])[1]!;
 const e=personaProfile(egg,profile),g=personaProfile(ginger,profile);assert.ok(readProfileMetrics(g).bluffRate>readProfileMetrics(e).bluffRate);assert.ok(counterWeights('god',g).callBluff>counterWeights('god',e).callBluff);assert.deepEqual(counterWeights('rookie',g),counterWeights('rookie',e));
 const hidden=observeAction(neutralProfiler(),{id:'unopened',gameId:'onePoker',round:1,visibility:'public',values:{bluffRate:1}});assert.equal(readProfileMetrics(personaProfile(ginger,hidden)).bluffRate,.5);
});
test('v42 unified utility remains seeded and legal for each food persona and difficulty',()=>{
 const candidates:AiCandidate<string>[]=[{action:'raise',baseScore:8,tags:['offense']},{action:'fold',baseScore:7,tags:['defense']},{action:'call',baseScore:7.5,tags:['callBluff']},{action:'promise',baseScore:6,tags:['cooperate']}];
 for(const food of FOOD_NPC_PRESETS)for(const difficulty of ['rookie','master','gambler'] as const){const actor=createFoodSeasonPlayers(2,createSeededRng(2),[food.id])[1]!,context={gameId:'eCard',actor,difficulty};const a=chooseUtilityAction(context,candidates,createSeededRng(91)),b=chooseUtilityAction(context,candidates,createSeededRng(91));assert.equal(a,b);assert.ok(candidates.some(c=>c.action===a));}
});
test('v42 explicit arena point selection survives pure-mode save without changing old defaults',()=>{
 const config={gameId:'minorityGame',kind:'MAIN_MATCH' as const,count:4,difficulty:'pro' as const,seed:34,archetypes:['loyal','bluffer','calculator'],modifierId:null};
 const legacy=createArena(config),arena=createArena({...config,foodOpponentIds:['nine-lotus','soft-tofu','fresh-lemon']});assert.equal(legacy.current.players[0]!.foodNumber,undefined);assert.deepEqual(arena.current.players.slice(1).map(p=>p.id),['nine-lotus','soft-tofu','fresh-lemon']);
 assert.ok(arena.current.players[1]!.foodPersona);assert.equal(arena.current.players[1]!.personality.loyalty,.98);
 const saved={...emptyModeSaves(),arena};assert.deepEqual(parseModeSaves(serializeModeSaves(saved)).state.arena,arena);
});
test('v42 explicitly enabled endless uses food seats while historical constructor remains exact',()=>{
 const legacy=createEndlessRun(41,'pro',false,'legacy'),food=createEndlessRun(41,'pro',false,'food',true);assert.equal(legacy.foodRoster,undefined);assert.ok(legacy.current.players.every(p=>p.foodNumber===undefined));assert.equal(food.foodRoster,true);assert.ok(food.current.players.every(p=>p.foodNumber!==undefined));
 assert.deepEqual(parseModeSaves(serializeModeSaves({...emptyModeSaves(),endless:food})).state.endless,food);
});
test('v42 legacy endless cognition keeps eight defaults and restores only explicitly imported ingredient memories',()=>{
 const legacy=createEndlessRun(41,'pro',false,'legacy-mind');legacy.psycheByActor={};
 const decode=(run:typeof legacy)=>parseModeSaves(serializeModeSaves({...emptyModeSaves(),endless:run})).state.endless!;
 assert.equal(Object.keys(decode(legacy).psycheByActor!).length,8);
 const actor=createFoodSeasonPlayers(2,createSeededRng(1),['frost-saury'])[1]!,psyche={...createPsyche(actor),panic:72};
 const imported=decode({...legacy,psycheByActor:{[actor.id]:psyche}});assert.equal(Object.keys(imported.psycheByActor!).length,9);assert.deepEqual(imported.psycheByActor![actor.id],psyche);
 const food=decode({...legacy,foodRoster:true});assert.equal(Object.keys(food.psycheByActor!).length,17);
});
