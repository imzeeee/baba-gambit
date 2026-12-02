import test from 'node:test';
import assert from 'node:assert/strict';
import {createV2SeasonPlayers} from '../src/data/npcs';
import {createRelationshipMatrix} from '../src/ai/relationships';
import {createSeededRng} from '../src/utils/rng';
import {getMainMetadata,registerMainMetadata} from '../src/minigames/catalog';
import {AUDIT_RULES,SMUGGLING_RULES} from '../src/v34m3/ruleData';
import {getRulebookDefinition,getLoopholeDefinition,listLoopholeDefinitions,LOOPHOLE_DEFINITIONS} from '../src/v3/intrigue/rulebookData';
import {markRuleClause,readBookState,pickRuleClue} from '../src/v3/intrigue/rulebook';
import {readLoopholeProgress,recordLoopholeBenefit,createLoopholeRecordStore} from '../src/v3/intrigue/records';
import {readLoopholeRuntime} from '../src/v3/intrigue/loopholeTypes';
import {loopholeOptions,executeLoophole,getLoopholeBenefits,evolveLoopholeReactions} from '../src/v3/intrigue/loopholes';
import {readIntelCommand,readIntelDirectives} from '../src/v3/intrigue/intelTypes';
import {validateTacticalTerms} from '../src/m2/persistence';
import {canSendSignal,emptySignalUi,sendMatchSignal} from '../src/m2/matchTactics';
import {publicPsychFacts,evolveMatchRuntime,mindActors,betweenPsychRounds} from '../src/v3/psychology/runtime';
import {createPsyche,readPsyche,evolvePsyche,getBehaviorPolicy} from '../src/v3/psychology/engine';
import {memoryReminder} from '../src/v3/psychology/decision';
import {memoryLine} from '../src/v3/psychology/dialogue';
import {createInsightRuntime,performMindAction} from '../src/v3/psychology/mindReading';
import {readMindReceipts} from '../src/v3/psychology/persistence';
import {selectTableDialogue,readTableLog,type TableEvent} from '../src/v3/psychology/tableDialogue';
import type {PluginRuntimeSnapshot} from '../src/v2/pluginTypes';
import {createAuditLedger,questionAudit,type AuditState} from '../src/minigames/auditLedger/engine';
import {createSmuggling,lockSmugglingLoad,resolveNpcSmuggling,resolveSmugglingInspection,advanceSmugglingRound,offerSmugglingTip,type SmugglingState} from '../src/minigames/smuggling/engine';

function context(){const players=createV2SeasonPlayers(8,createSeededRng(343)).map(p=>({...p,psyche:createPsyche(p)}));return {players,relationships:createRelationshipMatrix(players),contracts:[],socialSignals:[],day:2,matchId:'m3-shared',seed:343,round:1,m2Enabled:true};}
const wrap=(id:string,state:unknown):PluginRuntimeSnapshot=>({pluginId:id,matchId:'m3-shared',state,rngStep:3,profileDelta:{}});
const ctx={humanId:'human',day:2,seed:343,difficulty:'pro' as const};
const trap=()=>{throw Error('private data read');};

test('M3 printed books and exact blind clauses hydrate before gameplay registration',()=>{
 assert.equal(LOOPHOLE_DEFINITIONS.length,6);assert.equal(listLoopholeDefinitions().length,8);
 for(const id of ['auditLedger','smuggling']){const book=getRulebookDefinition(id)!,def=getLoopholeDefinition(id)!;assert.equal(book.clauses.length,8);const marked=markRuleClause(undefined,id,def.clauseId);assert.ok(marked.hit);assert.equal(book.clauses.filter(c=>c.isLoopholeClause).length,1);assert.deepEqual(readBookState(JSON.parse(JSON.stringify(marked.state))),marked.state);}
 assert.match(AUDIT_RULES.join(''),/4–5人设1名/);assert.match(AUDIT_RULES.join(''),/6–8人设2名/);assert.match(SMUGGLING_RULES.join(''),/300万/);
});

test('M3 permanent atlas survives early hydration and repeat benefits do not duplicate',()=>{
 let progress=recordLoopholeBenefit(undefined,'auditLedger',{matchId:'audit-benefit',day:2,benefit:1});progress=recordLoopholeBenefit(progress,'smuggling',{matchId:'tip-benefit',day:3,benefit:1});assert.equal(Object.keys(readLoopholeProgress(progress).entries).length,2);
 const data=new Map<string,string>(),storage={getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>{data.set(k,v);},removeItem:(k:string)=>{data.delete(k);}};
 const store=createLoopholeRecordStore({storage});for(let i=0;i<2;i++)store.getState().unlock('auditLedger',{matchId:'once',day:2,benefit:1});assert.equal(createLoopholeRecordStore({storage}).getState().entries.auditLedger!.successes,1);
});

test('new loophole checkpoints retain only known M3 data, not arbitrary hidden payloads',()=>{
 const input={version:1,uses:[{gameId:'auditLedger',round:1,humanId:'human',targetId:'lin-mo',trackIndex:2,accepted:true,secretAnswer:'PRIVATE'},{gameId:'smuggling',round:3,humanId:'human',accepted:true,benefit:true}]};const out=readLoopholeRuntime(input)!;assert.equal(out.uses.length,2);assert.ok(!JSON.stringify(out).includes('PRIVATE'));assert.deepEqual(out,readLoopholeRuntime(JSON.parse(JSON.stringify(out))));
});

test('new intel coercion commands validate per game and reject unrelated scan powers',()=>{
 assert.deepEqual(readIntelCommand({kind:'VOTE_A'},'auditLedger'),{kind:'VOTE_A'});assert.deepEqual(readIntelCommand({kind:'VOTE_B'},'auditLedger'),{kind:'VOTE_B'});assert.deepEqual(readIntelCommand({kind:'YIELD_AUCTION'},'smuggling'),{kind:'YIELD_AUCTION'});assert.equal(readIntelCommand({kind:'PUSH_LANE',lane:0},'auditLedger'),undefined);
 const directives=readIntelDirectives([{id:'coerce',kind:'BLACKMAIL',gameId:'auditLedger',matchId:'m3-shared',targetId:'lin-mo',day:2,command:{kind:'VOTE_B'}}]);assert.equal(directives.length,1);
});

test('new tactical terms and safe windows remain closed for unrelated old games',()=>{
 const c=context(),target=c.players.find(p=>!p.isHuman)!,contract={id:'pact',members:['human',target.id] as [string,string],scope:'NO_ATTACK' as const,dayCreated:2,isBroken:false,plannedBetrayerIds:[],tactical:{proposalId:'pact',type:'audit_verify' as const,roundsCovered:3}};
 for(const type of ['audit_verify','audit_mislead','smuggle_cover','smuggle_tip'])assert.ok(validateTacticalTerms({proposalId:'p',type,roundsCovered:2}));
 for(const [gameId,status] of [['auditLedger','QUESTION'],['auditLedger','BETTING'],['smuggling','LOAD'],['smuggling','INSPECT']]){const s={...c,contracts:[contract],gameId,status};assert.ok(canSendSignal(s,emptySignalUi()));assert.ok(sendMatchSignal(s,emptySignalUi(),target.id,'hold',()=>.9));assert.ok(betweenPsychRounds(wrap(gameId!,s),gameId!));assert.equal(canSendSignal({...s,gameId:'blindAuction'},emptySignalUi()),false);}
});

test('audit public facts never touch sealed brief answers, role lists or unopened bets',()=>{
 const c=context(),gains=Object.fromEntries(c.players.map(p=>[p.id,p.isHuman?3:-1])),s={...c,history:[{round:1,gains,winnerIds:['human'],forgedActorIds:[],checkerWrong:2,checkerCount:6,exposedFakerIds:[]}]};for(const key of ['briefs','fakerIds','bets','paidChecks'])Object.defineProperty(s,key,{get:trap});
 const facts=publicPsychFacts(wrap('auditLedger',s),c.players);assert.equal(facts[0]!.profit.human,3);assert.deepEqual(facts[0]!.wins,['human']);assert.doesNotThrow(()=>evolveMatchRuntime(wrap('auditLedger',s),{...c,gameId:'auditLedger'}));
});

test('customs public facts read past revealed amounts, not the current private load or unexposed deals',()=>{
 const c=context(),s={...c,status:'INSPECT',history:[{round:1,smugglerId:'human',inspectorId:c.players[1]!.id,amount:0,compensation:50,decision:'DOUBT',suspicion:100,outcome:'COMPENSATED'}]};for(const key of ['privateLoad','scan','tips'])Object.defineProperty(s,key,{get:trap});
 const facts=publicPsychFacts(wrap('smuggling',s),c.players);assert.equal(facts[0]!.profit.human,50);assert.deepEqual(facts[0]!.losses,[c.players[1]!.id]);assert.doesNotThrow(()=>evolveMatchRuntime(wrap('smuggling',s),{...c,gameId:'smuggling'}));
});

test('false-testimony memory blames the NPC own exposed evidence rather than accusing the player',()=>{
 const c=context(),actor=c.players[1]!,base=actor.psyche,event={id:'false-once',kind:'FALSE_TESTIMONY' as const,day:2,round:1,gameId:'auditLedger',gameName:'真伪账本',targetId:'human',severity:65},p=evolvePsyche(base,actor,event);
 assert.ok(p.panic>base.panic);assert.equal(p.caughtPlayerLying,false);assert.equal(p.memoryTags[0]!.kind,'false_testimony_exposed');assert.deepEqual(evolvePsyche(p,actor,event),p);assert.equal(readPsyche(JSON.parse(JSON.stringify(p)),actor).memoryTags.length,1);
 assert.match(memoryLine(p.memoryTags[0]),/我那份证词/);assert.match(memoryReminder({...actor,psyche:p}),/我出具的证词/);assert.ok(getBehaviorPolicy({...actor,psyche:p}).aggression<getBehaviorPolicy(actor).aggression);
});

test('publicly exposed forged testimony writes one stable memory and event through refresh',()=>{
 const c=context(),actor=c.players[1]!,s={...c,history:[{round:1,gains:{human:4,[actor.id]:-2},winnerIds:['human'],forgedActorIds:[actor.id],exposedFakerIds:[actor.id],checkerWrong:1,checkerCount:6}]};const initial=wrap('auditLedger',s),first=evolveMatchRuntime(initial,{...c,gameId:'auditLedger'}),again=evolveMatchRuntime(first,{...c,gameId:'auditLedger'},first);
 const p=(again.state as typeof s).players.find(p=>p.id===actor.id)!;assert.equal(p.psyche.memoryTags.filter(t=>t.kind==='false_testimony_exposed').length,1);assert.ok((again.ui!.psycheLog as {event:string}[]).some(l=>l.event==='AUDIT_CAUGHT'));assert.deepEqual(again,first);
});

test('M3 mind-reading never reads hidden answer, identity or exact load and archives only physiological reports',()=>{
 const c=context(),s={...c,status:'QUESTION'};for(const key of ['fakerIds','briefs','privateLoad','paidChecks','tips'])Object.defineProperty(s,key,{get:trap});
 for(const gameId of ['auditLedger','smuggling']){const actor=mindActors(wrap(gameId,s),{...c,gameId})[0]!,got=performMindAction(createInsightRuntime('m3-shared'),{kind:'INSIGHT',actorId:actor.id,token:'insight',round:1,day:2,gameId,seed:343,betweenRounds:true},actor)!;const text=JSON.stringify(got.runtime.clues);assert.ok(!/isFaker|privateLoad|fakerIds|truth|账本答案/.test(text));const receipts=readMindReceipts([{...wrap(gameId,s),ui:{mindReading:got.runtime}}]);assert.equal(receipts.length,1);assert.equal(receipts[0]!.state,null);}
});

test('M3 central loophole controls cannot be duplicated through the generic drawer',()=>{
 const c=context(),s={...c,status:'QUESTION'};for(const key of ['fakerIds','privateLoad','tips'])Object.defineProperty(s,key,{get:trap});
 for(const id of ['auditLedger','smuggling']){const option=loopholeOptions(wrap(id,s),ctx)[0]!;assert.equal(option.enabled,false);assert.match(option.reason!,/中央/);assert.equal(executeLoophole(wrap(id,s),ctx,{gameId:id}),null);}
});

test('M3 atlas benefit requires an actually settled round and true successful operation',()=>{
 const c=context(),actor=c.players[1]!.id,use={gameId:'auditLedger',round:1,humanId:'human',accepted:true,fulfilled:true,benefit:true};assert.deepEqual(getLoopholeBenefits(wrap('auditLedger',{...c,loopholes:{version:1,uses:[use]},history:[]})),[]);
 const s={...c,loopholes:{version:1,uses:[use]},history:[{round:1,gains:{human:4},forgedActorIds:[actor]}]};assert.deepEqual(getLoopholeBenefits(wrap('auditLedger',s)),['auditLedger']);const reacted=evolveLoopholeReactions(wrap('auditLedger',s),ctx);assert.deepEqual(evolveLoopholeReactions(reacted,ctx),reacted);
 assert.deepEqual(getLoopholeBenefits(wrap('smuggling',{...c,loopholes:{version:1,uses:[{...use,gameId:'smuggling'}]},history:[{round:1}]})),['smuggling']);
});

test('five M3 public event voices are seeded, capped, naturally phrased and globally deduplicated',()=>{
 const c=context(),kinds=['AUDIT_CAUGHT','AUDIT_DECEIVED','EMPTY_TRAP','SMUGGLE_CAUGHT','TIP_EXPOSED'] as const;let logs:ReturnType<typeof readTableLog>=[],players=c.players;
 for(let r=1;r<=6;r++){const events:TableEvent[]=players.filter(p=>!p.isHuman).map((p,i)=>({id:`event-${r}-${p.id}`,actorId:p.id,round:r,kind:kinds[(r+i)%kinds.length]!,priority:80-i})),first=selectTableDialogue(players,events,logs,343);assert.deepEqual(first,selectTableDialogue(players,events,logs,343));assert.ok(first.logs.filter(l=>l.round===r).length<=2);assert.equal(new Set(first.logs.map(l=>l.line)).size,first.logs.length);assert.ok(first.logs.every(l=>!l.line.includes('在《')));logs=first.logs;players=first.players;}
 assert.deepEqual(readTableLog(JSON.parse(JSON.stringify(logs))),logs);
});

test('registered M3 metadata activates both room/night clue entries without changing legacy static lists',()=>{
 for(const id of ['auditLedger','smuggling'])registerMainMetadata({...getMainMetadata('blindAuction'),id,name:id,title:id,minPlayers:4,rules:id==='auditLedger'?AUDIT_RULES:SMUGGLING_RULES});
 assert.equal(LOOPHOLE_DEFINITIONS.length,6);assert.equal(listLoopholeDefinitions().length,10);const seen=new Set<string>();for(let seed=0;seed<250;seed++)for(const source of ['room','night'] as const){const arg={seed,day:2,source,roomId:'hall'},a=pickRuleClue(arg,undefined);assert.deepEqual(a,pickRuleClue(arg,undefined));if(a)seen.add(a.gameId);}assert.ok(seen.has('auditLedger'));assert.ok(seen.has('smuggling'));
});


test('audit question pressure survives the real host, repeated input and serialized refresh exactly once',()=>{
 const c={...context(),rngSeed:343,difficulty:'pro' as const},psych={...c,gameId:'auditLedger'};
 const initial=evolveMatchRuntime(wrap('auditLedger',createAuditLedger(c)),psych),before=initial.state as AuditState,target=before.briefs[0]!.fakerIds[0]!;
 const old=before.players.find(p=>p.id===target)!.psyche!.panic;
 const questioned=questionAudit(before,'human',target,0,false,()=>.2),raw=wrap('auditLedger',questioned),next=evolveMatchRuntime(raw,psych,initial);
 assert.equal(questioned.players.find(p=>p.id===target)!.psyche!.panic,Math.min(100,old+5));
 assert.equal((next.state as AuditState).players.find(p=>p.id===target)!.psyche!.panic,questioned.players.find(p=>p.id===target)!.psyche!.panic);
 assert.deepEqual(evolveMatchRuntime(raw,psych,next),next,'repeated original engine input must not undo the host receipt');
 const restored=JSON.parse(JSON.stringify(next)) as PluginRuntimeSnapshot;
 assert.deepEqual(evolveMatchRuntime(restored,psych,restored),restored);
 assert.equal((restored.state as AuditState).questionRemaining,1);
});

test('actual smuggling buyer gratitude and exposed betrayal survive host checkpoints and refresh',()=>{
 const c={...context(),rngSeed:343,difficulty:'pro' as const},psych={...c,gameId:'smuggling'};
 let saved=evolveMatchRuntime(wrap('smuggling',createSmuggling(c)),psych);
 const commit=(s:SmugglingState)=>{const raw=wrap('smuggling',s);saved=evolveMatchRuntime(raw,psych,saved);return saved.state as SmugglingState;};
 let s=commit(resolveNpcSmuggling(lockSmugglingLoad(saved.state as SmugglingState,'human',0),()=>.1));
 s=commit(advanceSmugglingRound(s,()=>.1));s=commit(resolveSmugglingInspection(s,'human','PASS'));s=commit(advanceSmugglingRound(s,()=>.1));
 const offered=offerSmugglingTip(s,'human','REBATE',()=>0),deal=offered.tips.at(-1)!;assert.ok(deal.accepted);
 s=commit(offered);const buyer=s.players.find(p=>p.id===deal.inspectorId)!;
 assert.ok(buyer.psyche!.memoryTags.some(t=>t.kind==='saved_by_player'&&t.gameId==='smuggling'));
 const rawResult=wrap('smuggling',resolveNpcSmuggling(s,()=>.1));saved=evolveMatchRuntime(rawResult,psych,saved);
 const victim=(saved.state as SmugglingState).players.find(p=>p.id===deal.smugglerId)!;
 assert.ok(victim.psyche!.memoryTags.some(t=>t.kind==='betrayed_by_player'&&t.gameId==='smuggling'));
 assert.ok(victim.psyche!.grudge>=40);
 assert.ok((saved.state as SmugglingState).history.at(-1)!.tipExposed);
 assert.deepEqual(evolveMatchRuntime(rawResult,psych,saved),saved,'a repeated input cannot re-emit or erase the betrayal');
 const restored=JSON.parse(JSON.stringify(saved)) as PluginRuntimeSnapshot;
 assert.deepEqual(evolveMatchRuntime(restored,psych,restored),restored);
 assert.equal((restored.state as SmugglingState).players.find(p=>p.id===deal.smugglerId)!.psyche!.memoryTags.filter(t=>t.kind==='betrayed_by_player'&&t.gameId==='smuggling').length,1);
});

test('M3 input receipts are optional, bounded and do not alter the original sixteen-game precedence',()=>{
 const c=context(),target=c.players.find(p=>!p.isHuman)!.id,state={...c,status:'DECLARE',history:[]},initial=evolveMatchRuntime(wrap('blindAuction',state),{...c,gameId:'blindAuction'});
 const before=structuredClone(initial.state) as typeof state,old=before.players.find(p=>p.id===target)!.psyche.panic;
 before.players.find(p=>p.id===target)!.psyche.panic=99;
 const legacy=evolveMatchRuntime(wrap('blindAuction',before),{...c,gameId:'blindAuction'},initial);
 assert.equal((legacy.state as typeof state).players.find(p=>p.id===target)!.psyche.panic,old);assert.ok(!Object.hasOwn(legacy.ui!,'m3PsycheInputs'));
 const malformed=wrap('auditLedger',{...c,history:[]});malformed.ui={m3PsycheInputs:{[target]:7,unknown:'discard',oversize:'x'.repeat(200001)}};
 const safe=evolveMatchRuntime(malformed,{...c,gameId:'auditLedger'});const inputs=safe.ui!.m3PsycheInputs as Record<string,string>;assert.ok(!Object.hasOwn(inputs,'unknown'));assert.ok(!Object.hasOwn(inputs,'oversize'));assert.ok(Object.values(inputs).every(key=>typeof key==='string'&&key.length<200000));
});
