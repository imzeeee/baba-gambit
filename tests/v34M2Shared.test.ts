import test from 'node:test';
import assert from 'node:assert/strict';
import {createV2SeasonPlayers} from '../src/data/npcs';
import {createRelationshipMatrix} from '../src/ai/relationships';
import {createSeededRng} from '../src/utils/rng';
import type {PluginRuntimeSnapshot,MainMatchInitContext} from '../src/v2/pluginTypes';
import {LOOPHOLE_DEFINITIONS,getLoopholeDefinition,listLoopholeDefinitions,getRulebookDefinition} from '../src/v3/intrigue/rulebookData';
import {markRuleClause,readBookState,pickRuleClue,isLoopholeKnown} from '../src/v3/intrigue/rulebook';
import {createLoopholeRecordStore,LOOPHOLE_STORAGE_KEY} from '../src/v3/intrigue/records';
import {loopholeOptions,executeLoophole,getLoopholeBenefits,evolveLoopholeReactions} from '../src/v3/intrigue/loopholes';
import {readLoopholeRuntime} from '../src/v3/intrigue/loopholeTypes';
import {createUniqueMinimum,lockUniqueChoice,resolveUniqueRound,type UniqueState} from '../src/minigames/uniqueMinimum/engine';
import {createLifetimeAuction,lockLifetimeBid,resolveLifetimeRound} from '../src/minigames/lifetimeAuction/engine';
import {publicPsychFacts,evolveMatchRuntime,mindActors,betweenPsychRounds} from '../src/v3/psychology/runtime';
import {createPsyche} from '../src/v3/psychology/engine';
import {createInsightRuntime,performMindAction,physicalCue} from '../src/v3/psychology/mindReading';
import {readMindReceipts} from '../src/v3/psychology/persistence';
import {selectTableDialogue,readTableLog,type TableEvent} from '../src/v3/psychology/tableDialogue';
import {validateTacticalTerms} from '../src/m2/persistence';
import {canSendSignal,emptySignalUi,sendMatchSignal} from '../src/m2/matchTactics';
import {readIntelCommand,readIntelDirectives} from '../src/v3/intrigue/intelTypes';

const trap=()=>{throw Error('private field was read');};
function context():MainMatchInitContext {
  const players=createV2SeasonPlayers(8,createSeededRng(3)).slice(0,4).map(p=>({...p,pieces:Array.from({length:3},(_,i)=>({id:`shared-${p.id}-${i}`,source:'TRADE' as const,glyphId:'NONE' as const,isFlipped:false,rotation:0 as const})),psyche:{...createPsyche(p),panic:20}}));
  const relationships=createRelationshipMatrix(players);for(const p of players.filter(p=>!p.isHuman))relationships[p.id]!.human!.trust=60;
  return {players,relationships,contracts:[],socialSignals:[],day:2,matchId:'m2-shared',difficulty:'pro',rngSeed:63,m2Enabled:true};
}
const wrap=(id:string,state:unknown):PluginRuntimeSnapshot=>({pluginId:id,matchId:'m2-shared',state,rngStep:5,profileDelta:{}});
const useContext={humanId:'human',day:2,seed:63,difficulty:'pro' as const};
function escortState(){
  const s=createUniqueMinimum(context()),ids=s.players.map(p=>p.id),a=ids[1]!,b=ids[2]!,c=ids[3]!;
  return {s:{...s,status:'LOCK' as const,offers:{human:[3,4] as [number,number],[a]:[1,2] as [number,number],[b]:[1,5] as [number,number],[c]:[6,7] as [number,number]},choices:{[a]:2,[b]:1,[c]:6}},a,b,c};
}

test('M2 printed rules and blind clauses exist before playable registration and survive old book upgrade',()=>{
  assert.equal(LOOPHOLE_DEFINITIONS.length,6);assert.equal(listLoopholeDefinitions().length,8);
  for(const id of ['uniqueMinimum','lifetimeAuction']){
    const book=getRulebookDefinition(id)!,definition=getLoopholeDefinition(id)!;assert.ok(book.clauses.length>=6);
    assert.equal(book.clauses.filter(c=>c.isLoopholeClause).length,1);assert.equal(definition.clauseId,`${id}:clause-3`);
    const marked=markRuleClause(undefined,id,definition.clauseId);assert.equal(marked.hit,true);assert.equal(isLoopholeKnown(marked.state,id),true);
    assert.deepEqual(readBookState(JSON.parse(JSON.stringify(marked.state))),marked.state);assert.equal(markRuleClause(marked.state,id,definition.clauseId).changed,false);
  }
  assert.deepEqual(readBookState({marks:['unknown:clause-1'],clues:['not-a-game']}),{version:1,marks:[],clues:[]});
});

test('room and night clues can deterministically teach both new legal loopholes',()=>{
  const found=new Set<string>();for(let seed=0;seed<200;seed++)for(const source of ['room','night'] as const){const c={seed,day:2,source,roomId:'smoking'},a=pickRuleClue(c,undefined);assert.deepEqual(a,pickRuleClue(c,undefined));if(a){found.add(a.gameId);assert.equal(isLoopholeKnown(a.state,a.gameId),true);if(source==='night')assert.match(a.text,/残缺笔记/);}}
  assert.ok(found.has('uniqueMinimum'));assert.ok(found.has('lifetimeAuction'));
});

test('new loophole records hydrate without losing the original six records or duplicating rewards',()=>{
  const values=new Map<string,string>(),storage={getItem:(k:string)=>values.get(k)??null,setItem:(k:string,v:string)=>{values.set(k,v);},removeItem:(k:string)=>{values.delete(k);}};
  const store=createLoopholeRecordStore({storage});for(const gameId of ['blindAuction','uniqueMinimum','lifetimeAuction']){store.getState().unlock(gameId,{matchId:`success-${gameId}`,day:2,benefit:1});store.getState().unlock(gameId,{matchId:`success-${gameId}`,day:2,benefit:1});}
  const restored=createLoopholeRecordStore({storage});assert.equal(Object.keys(restored.getState().entries).length,3);assert.equal(restored.getState().entries.uniqueMinimum!.successes,1);assert.ok(values.has(LOOPHOLE_STORAGE_KEY));
  assert.ok(!JSON.stringify(restored.getState().entries).includes('balances'));
});

test('escort changes the agreeing ally immediately, does not grant points and locks after an exact peek',()=>{
  const {s,a}=escortState(),runtime=wrap('uniqueMinimum',s),before=JSON.stringify(s),options=loopholeOptions(runtime,useContext);assert.equal(options[0]!.enabled,true);
  const out=executeLoophole(runtime,useContext,{gameId:'uniqueMinimum',targetId:a})!;assert.ok(out);const agreed=out.runtime.state as UniqueState;
  assert.equal(agreed.choices[a],1);assert.equal(agreed.scores.human,0);assert.equal(JSON.stringify(s),before);assert.deepEqual(getLoopholeBenefits(out.runtime),[]);
  assert.equal(executeLoophole(out.runtime,useContext,{gameId:'uniqueMinimum',targetId:a}),null);
  const peeked={...s,peeks:{human:{round:1,targetId:a,value:2}}};assert.equal(loopholeOptions(wrap('uniqueMinimum',peeked),useContext)[0]!.targets.some(p=>p.id===a),false);assert.equal(executeLoophole(wrap('uniqueMinimum',peeked),useContext,{gameId:'uniqueMinimum',targetId:a}),null);
});

test('escort lights the record only after a real collision protects a higher unique winner',()=>{
  const {s,a}=escortState(),out=executeLoophole(wrap('uniqueMinimum',s),useContext,{gameId:'uniqueMinimum',targetId:a})!;
  const finished=resolveUniqueRound(lockUniqueChoice(out.runtime.state as UniqueState,'human',3));assert.equal(finished.scores.human,3);assert.deepEqual(getLoopholeBenefits(wrap('uniqueMinimum',finished)),['uniqueMinimum']);
  const failed=resolveUniqueRound(lockUniqueChoice({...out.runtime.state as UniqueState,offers:{...s.offers,human:[1,3]}},'human',1));assert.deepEqual(getLoopholeBenefits(wrap('uniqueMinimum',failed)),[]);
  const forged=wrap('uniqueMinimum',{...s,loopholes:{version:1,uses:[{gameId:'uniqueMinimum',round:1,humanId:'human',targetId:a,accepted:true,fulfilled:true,benefit:true}]}});assert.deepEqual(getLoopholeBenefits(forged),[]);
});

test('zero-second bluff is an ordinary irreversible auction action, not a new reward source',()=>{
  const start=createLifetimeAuction(context()),runtime=wrap('lifetimeAuction',start),out=executeLoophole(runtime,useContext,{gameId:'lifetimeAuction'})!;assert.ok(out);assert.deepEqual(getLoopholeBenefits(out.runtime),[]);
  let s=out.runtime.state as typeof start;assert.deepEqual(s.zeroClaims,['human']);assert.equal(s.balances.human,600);
  for(const p of s.players)s=lockLifetimeBid(s,p.id,p.isHuman?5:0);s=resolveLifetimeRound(s);assert.equal(s.balances.human,595);assert.equal(s.scores.human,1);assert.deepEqual(getLoopholeBenefits(wrap('lifetimeAuction',s)),['lifetimeAuction']);
  const reaction=evolveLoopholeReactions(wrap('lifetimeAuction',s),useContext),again=evolveLoopholeReactions(reaction,useContext);assert.deepEqual(again,reaction);
  assert.equal(executeLoophole(wrap('lifetimeAuction',s),useContext,{gameId:'lifetimeAuction'}),null);
});

test('time loophole preparation never inspects a hidden amount or balance',()=>{
  const s=createLifetimeAuction(context());for(const key of ['balances','privateRounds'])Object.defineProperty(s,key,{get:trap});
  assert.doesNotThrow(()=>loopholeOptions(wrap('lifetimeAuction',s),useContext));
  const fake={...context(),round:1,status:'BIDDING',bids:{}};Object.defineProperty(fake.bids,'npc-hidden',{enumerable:true,get:trap});
  assert.equal(loopholeOptions(wrap('lifetimeAuction',fake),useContext)[0]!.enabled,false);
});

test('public psychology sees lifetime winners only and ignores bids, participation and balances',()=>{
  const c=context(),winner=c.players[1]!.id,s={...c,status:'ROUND_RESULT',round:1,history:[{round:1,winnerId:winner,points:1}]};
  for(const key of ['bids','balances','privateRounds','peekInfo'])Object.defineProperty(s,key,{get:trap});
  const facts=publicPsychFacts(wrap('lifetimeAuction',s),c.players);assert.deepEqual(facts,[{round:1,wins:[winner],losses:[],profit:{[winner]:1},heavy:[],cooperative:[]}]);
  const evolved=evolveMatchRuntime(wrap('lifetimeAuction',s),{...c,gameId:'lifetimeAuction',seed:63});assert.ok((evolved.ui!.psycheLog as {event?:string}[]).some(l=>l.event==='TIME_WIN'));
  assert.ok(!(evolved.ui!.psycheLog as {event?:string}[]).some(l=>l.event==='OUTBID'||l.event==='BETRAYER'));
});

test('private time-pact accounting cannot create a public betrayal or participation utterance',()=>{
  const c=context(),target=c.players[1]!.id,pact={id:'hidden-time-pact',members:['human',target] as [string,string],scope:'NO_ATTACK' as const,dayCreated:2,isBroken:false,plannedBetrayerIds:[],tactical:{proposalId:'time',type:'time_yield' as const,roundsCovered:4}},s={...c,status:'ROUND_RESULT',round:1,history:[{round:1,winnerId:null,points:0}],contracts:[pact],breaches:[{contractId:pact.id,betrayerId:target,round:1}]};
  const evolved=evolveMatchRuntime(wrap('lifetimeAuction',s),{...c,gameId:'lifetimeAuction',seed:63});
  assert.ok(!(evolved.ui!.psycheLog as {event?:string}[]).some(l=>l.event==='BETRAYER'||l.event==='BETRAYED'||l.event==='OUTBID'));
});

test('paid time insight and verbal probes provide a coarse risk band, never exact seconds',()=>{
  const c=context(),s=createLifetimeAuction(c);s.balances[c.players[1]!.id]=499;s.balances[c.players[2]!.id]=245;s.balances[c.players[3]!.id]=21;Object.defineProperty(s,'bids',{get:trap});Object.defineProperty(s,'privateRounds',{get:trap});
  const actors=mindActors(wrap('lifetimeAuction',s),{...c,gameId:'lifetimeAuction',seed:63});assert.deepEqual(actors.map(a=>a.truth!.resourceBand),['充裕','过半','告急']);
  for(const a of actors){assert.deepEqual(physicalCue(a,a.truth),physicalCue(a,{bluff:a.truth!.bluff,concealing:a.truth!.concealing}));const action={kind:'INSIGHT' as const,token:a.id,actorId:a.id,round:1,day:2,gameId:'lifetimeAuction',seed:63,betweenRounds:true};const got=performMindAction(createInsightRuntime('m2-shared'),action,a)!;assert.match(got.runtime.clues[0]!.behavioralHint,/充裕|过半|告急/);assert.doesNotMatch(JSON.stringify(got.runtime.clues),/499|245|"seconds"|"balances"|"bid"/);const archived=readMindReceipts([{...wrap('lifetimeAuction',s),ui:{mindReading:got.runtime}}]);assert.equal(archived.length,1);assert.equal(archived[0]!.state,null);assert.equal(archived[0]!.ui!.mindReading&&JSON.stringify(archived[0]!.ui!.mindReading).includes('寿命耗用判断'),true);}
  const a=actors[0]!,probe=performMindAction(createInsightRuntime('m2-probe'),{kind:'PROBE',token:'probe',actorId:a.id,round:1,day:2,gameId:'lifetimeAuction',seed:63,betweenRounds:true,probeType:'question_hand'},a)!;assert.match(probe.runtime.clues[0]!.behavioralHint,/充裕/);
});

test('new tactical terms, intel commands and safe signal windows keep the original closed windows closed',()=>{
  for(const type of ['unique_escort','unique_collision','time_yield','time_pressure'])assert.equal(validateTacticalTerms({proposalId:'pact',type,roundsCovered:3}),true);
  assert.deepEqual(readIntelCommand({kind:'LOW_NUMBER'},'uniqueMinimum'),{kind:'LOW_NUMBER'});assert.deepEqual(readIntelCommand({kind:'YIELD_AUCTION'},'lifetimeAuction'),{kind:'YIELD_AUCTION'});assert.equal(readIntelCommand({kind:'PUSH_LANE',lane:1},'lifetimeAuction'),undefined);
  assert.equal(readIntelDirectives([{id:'new-intel',kind:'BLACKMAIL',gameId:'lifetimeAuction',matchId:'m2-shared',targetId:'lin-mo',day:2,command:{kind:'YIELD_AUCTION'}}]).length,1);
  const c=context(),target=c.players[1]!.id,contract={id:'signal',members:['human',target] as [string,string],scope:'NO_ATTACK' as const,dayCreated:2,isBroken:false,plannedBetrayerIds:[],tactical:{proposalId:'signal',type:'time_yield' as const,roundsCovered:3}},state={...c,contracts:[contract],round:1,gameId:'lifetimeAuction',status:'BIDDING',bids:{}};
  assert.equal(canSendSignal(state,emptySignalUi()),true);assert.ok(sendMatchSignal(state,emptySignalUi(),target,'hold',()=>.8));assert.equal(canSendSignal({...state,bids:{human:0}},emptySignalUi()),false);assert.equal(canSendSignal({...state,gameId:'blindAuction'},emptySignalUi()),false);
  assert.equal(betweenPsychRounds(wrap('lifetimeAuction',state),'lifetimeAuction'),true);assert.equal(betweenPsychRounds(wrap('lifetimeAuction',{...state,bids:{human:0}}),'lifetimeAuction'),false);assert.equal(betweenPsychRounds(wrap('uniqueMinimum',{...state,status:'OFFER'}),'uniqueMinimum'),true);
});

test('new public-event bubbles remain capped at two voices, seeded, deduplicated and saveable',()=>{
  const c=context(),events:TableEvent[]=c.players.filter(p=>!p.isHuman).map((p,i)=>({id:`new-event-${i}`,actorId:p.id,round:1,kind:i===0?'COLLISION':i===1?'UPSET':'TIME_WIN',priority:80-i}));
  const first=selectTableDialogue(c.players,events,[],63);assert.deepEqual(first,selectTableDialogue(c.players,events,[],63));assert.equal(first.logs.length,2);assert.equal(new Set(first.logs.map(l=>l.line)).size,2);assert.ok(first.logs.every(l=>!l.line.includes('在《')));assert.deepEqual(readTableLog(JSON.parse(JSON.stringify(first.logs))),first.logs);
  const next=selectTableDialogue(first.players,events.map(e=>({...e,id:`${e.id}:next`,round:2})),first.logs,63);assert.equal(new Set(next.logs.map(l=>l.line)).size,next.logs.length);
  const saved=readLoopholeRuntime({version:1,uses:[{gameId:'uniqueMinimum',round:1,humanId:'human',accepted:true},{gameId:'lifetimeAuction',round:2,humanId:'human',accepted:true}]});assert.equal(saved!.uses.length,2);
});
