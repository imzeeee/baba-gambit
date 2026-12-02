import test from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {createV2SeasonPlayers} from '../src/data/npcs';
import {createRelationshipMatrix} from '../src/ai/relationships';
import {createSeededRng} from '../src/utils/rng';
import {createPsyche} from '../src/v3/psychology/engine';
import type {MainMatchInitContext} from '../src/v2/pluginTypes';
import {quickLookCopyLength} from '../src/v31/quicklookData';
import {AUDIT_META} from '../src/minigames/auditLedger/data';
import AuditView,{AuditBoard} from '../src/minigames/auditLedger/View';
import {createAuditLedger,generateAuditBrief,questionAudit,auditConflicts,planAuditCrosscheck,openAuditBetting,buildAuditObservation,chooseAuditBet,lockAuditBet,submitAuditPlayerBet,auditPayoff,resolveAuditRound,advanceAuditRound,canCheckAudit,burnAuditCheck,getAuditPublicView,getAuditLedger,getAuditResult,validateAuditRuntime,readAuditDraft,type AuditState} from '../src/minigames/auditLedger/engine';

function context(n=8,seed=43):MainMatchInitContext {
 const players=createV2SeasonPlayers(8,createSeededRng(seed)).slice(0,n).map(p=>({...p,psyche:createPsyche(p),pieces:[{id:`audit-${p.id}`,source:'TRADE' as const,glyphId:'NONE' as const,isFlipped:false,rotation:0 as const}]}));
 const relationships=createRelationshipMatrix(players);for(const p of players.filter(p=>!p.isHuman))relationships[p.id]!.human!.trust=60;
 return {players,relationships,contracts:[],socialSignals:[],day:1,matchId:`audit-${seed}-${n}`,rngSeed:seed,difficulty:'pro',m2Enabled:true};
}
function conflict(seed=43){let s=createAuditLedger(context(8,seed));const b=s.briefs[0]!,faker=b.fakerIds[0]!,normal=s.players.find(p=>!p.isHuman&&!b.fakerIds.includes(p.id))!.id,index=b.fragments[normal]!.clauseIndex;s=questionAudit(s,'human',normal,index,false,()=>.8);s=questionAudit(s,'human',faker,index,false,()=>.8);return {s,faker,normal,index};}
function settle(s:AuditState,guess=s.briefs[s.round-1]!.truth,multiplier:1|2=2){if(s.status==='QUESTION')s=openAuditBetting(s);return resolveAuditRound(submitAuditPlayerBet(s,'human',{truth:guess,multiplier},createSeededRng(9)));}
const forbid=()=>{throw Error('private field read');};

test('audit four dossiers and one/two NPC faker roles are deterministic for every legal table size',()=>{
 for(let n=4;n<=8;n++)for(let seed=1;seed<=12;seed++){
  const c=context(n,seed),s=createAuditLedger(c);assert.deepEqual(s,createAuditLedger(c));assert.equal(s.briefs.length,4);assert.equal(s.questionRemaining,2);assert.equal(validateAuditRuntime(s),true);
  for(const b of s.briefs){assert.equal(b.clauses.length,4);assert.equal(b.fakerIds.length,n>=6?2:1);assert.ok(!b.fakerIds.includes('human'));assert.equal(b.clauses.every((t,i)=>t.amount===b.actual[i]),b.truth);assert.equal(b.clauses.filter((t,i)=>t.amount!==b.actual[i]).length,b.truth?0:1);for(const f of Object.values(b.fragments))assert.equal(f.recordedAmount,b.actual[f.clauseIndex]);}
 }
});
test('brief generation contains concrete financial vouchers without an exposed truth or role in its printed clauses',()=>{
 const b=generateAuditBrief(context().players,19,1);for(const c of b.clauses){assert.match(c.reference,/GW-/);assert.match(c.text,/万元|万/);assert.ok(!('truth'in c)&&!('fakerIds'in c));}assert.equal(AUDIT_META.minPlayers,4);assert.equal(AUDIT_META.maxRounds,4);assert.ok(quickLookCopyLength(AUDIT_META.quickLook!)>=60&&quickLookCopyLength(AUDIT_META.quickLook!)<=80,String(quickLookCopyLength(AUDIT_META.quickLook!)));
});
test('fresh init white-lists data and never tries to clone callbacks or unknown extension getters',()=>{
 const c={...context(),onComplete:()=>{},onBurnPiece:()=>true};Object.defineProperty(c,'unknownSecret',{get:forbid,enumerable:true});const s=createAuditLedger(c);assert.ok(!('onComplete'in s)&&!('unknownSecret'in s));assert.doesNotThrow(()=>structuredClone(s));assert.throws(()=>createAuditLedger({...context(4),players:context(4).players.slice(0,3)}));
});
test('each question or exchange consumes one action, including refusal, and cannot mutate the source',()=>{
 const original=createAuditLedger(context()),b=original.briefs[0]!,normal=original.players.find(p=>!p.isHuman&&!b.fakerIds.includes(p.id))!.id,index=b.fragments[normal]!.clauseIndex;
 const before=JSON.stringify(original);let s=questionAudit(original,'human',normal,index,false,()=>.8);assert.equal(s.questionRemaining,1);assert.equal(s.testimonies[0]!.claim,b.fragments[normal]!.claim);assert.equal(JSON.stringify(original),before);
 s=questionAudit(s,'human',normal,index,true,()=>.8);assert.equal(s.questionRemaining,0);assert.throws(()=>questionAudit(s,'human',normal,index));assert.throws(()=>questionAudit(original,'human',normal,4));assert.throws(()=>questionAudit(original,'human','human',0));assert.throws(()=>questionAudit(original,normal,'human',0));
});
test('low trust witnesses can retain their fragment; the failed exchange gives neither party new information',()=>{
 const c=context(),s=createAuditLedger(c),b=s.briefs[0]!,normal=s.players.find(p=>!p.isHuman&&!b.fakerIds.includes(p.id))!.id;s.relationships[normal]!.human!.trust=-90;
 const next=questionAudit(s,'human',normal,b.fragments[normal]!.clauseIndex,true,()=>.99);assert.equal(next.testimonies[0]!.claim,null);assert.equal(next.exchanges.length,0);assert.equal(next.questionRemaining,1);
});
test('a successful exchange actually returns both fragments and changes only each receiver legal evidence',()=>{
 const s=createAuditLedger(context()),b=s.briefs[0]!,normal=s.players.find(p=>!p.isHuman&&!b.fakerIds.includes(p.id))!.id,next=questionAudit(s,'human',normal,0,true,()=>.9);
 assert.equal(next.exchanges.length,2);const normalObservation=buildAuditObservation(next,normal);assert.equal(normalObservation.receivedFragments.length,1);assert.deepEqual(normalObservation.receivedFragments[0]!.fragment,b.fragments.human);assert.deepEqual(getAuditPublicView(next).receivedFragments[0]!.fragment,b.fragments[normal]);
 const outsider=next.players.find(p=>p.id!==normal&&!p.isHuman)!.id;assert.equal(buildAuditObservation(next,outsider).receivedFragments.length,0);assert.equal(getAuditPublicView(next,outsider).receivedFragments.length,0);
});
test('faker testimony opposes the real clause, while both normal and faker can show or suppress nervous cues',()=>{
 const {s,faker,normal,index}=conflict();assert.equal(s.testimonies[0]!.claim,!s.testimonies[1]!.claim);assert.deepEqual(auditConflicts(s,'human'),[index]);
 const start=createAuditLedger(context());for(const id of [faker,normal]){const calm=questionAudit(start,'human',id,index,false,()=>.99),nervous=questionAudit(start,'human',id,index,false,()=>.01);assert.equal(calm.players.find(p=>p.id===id)!.emotion,'calm');assert.equal(nervous.players.find(p=>p.id===id)!.emotion,'sweat');}
});
test('crosschecking requires two contradictory receipts, cannot award points early or accuse a speaker by claim alone',()=>{
 const {s,index}=conflict();assert.throws(()=>planAuditCrosscheck(createAuditLedger(context()),'human'));const next=planAuditCrosscheck(s,'human');assert.deepEqual(next.challengedClauses,[index]);assert.equal(next.loopholes!.uses[0]!.targetId,undefined);assert.equal(next.loopholes!.uses[0]!.benefit,undefined);assert.equal(next.scores.human,0);assert.throws(()=>planAuditCrosscheck(next,'human'));assert.equal(next.publicStatements.length,2);
});
test('crosscheck only earns one point after a real correct bet and writes the actual liar after checking the source',()=>{
 for(let seed=1;seed<=20;seed++){const {s,faker}=conflict(seed),planned=planAuditCrosscheck(s,'human');const good=settle(planned),bad=settle(planned,!s.briefs[0]!.truth);assert.equal(good.history[0]!.gains.human,7);assert.equal(good.loopholes!.uses[0]!.benefit,true);assert.equal(good.loopholes!.uses[0]!.targetId,faker);assert.equal(bad.history[0]!.gains.human,-2);assert.equal(bad.loopholes!.uses[0]!.benefit,false);assert.ok(good.history[0]!.forgedActorIds.includes(faker));}
});
test('checker scoring honors true/false and 1x/2x without counting the faker as another checker',()=>{
 for(const truth of [true,false])for(const multiplier of [1,2] as const){const out=auditPayoff(truth,{a:{truth,multiplier},b:{truth:!truth,multiplier},c:{truth,multiplier}},['f']);assert.equal(out.gains.a,3*multiplier);assert.equal(out.gains.b,-multiplier);assert.equal(out.checkerWrong,1);assert.equal(out.checkerCount,3);assert.equal(out.gains.f,-2);}
});
test('strict wrong majority splits exactly six points between fakers and a checker tie gives zero',()=>{
 const truth=true,out=auditPayoff(truth,{a:{truth:false,multiplier:1},b:{truth:false,multiplier:2},c:{truth:false,multiplier:1},d:{truth:true,multiplier:2}},['f','g']);assert.equal(out.gains.f,3);assert.equal(out.gains.g,3);
 const tied=auditPayoff(truth,{a:{truth:false,multiplier:1},b:{truth:false,multiplier:2},c:{truth:true,multiplier:1},d:{truth:true,multiplier:2}},['f','g']);assert.equal(tied.gains.f,0);assert.equal(tied.gains.g,0);
});
test('NPC votes and player locking share the same stage guard; bad player input consumes no random sample',()=>{
 let s=openAuditBetting(createAuditLedger(context()));let consumed=0;assert.throws(()=>submitAuditPlayerBet(s,'human',{truth:true,multiplier:3} as never,()=>{consumed++;return .4;}));assert.equal(consumed,0);
 s=submitAuditPlayerBet(s,'human',{truth:true,multiplier:2},()=>.5);assert.equal(s.status,'AWAITING_REVEAL');assert.throws(()=>submitAuditPlayerBet(s,'human',{truth:false,multiplier:1},()=>.5));assert.throws(()=>lockAuditBet(s,s.briefs[0]!.fakerIds[0]!,{truth:true,multiplier:1}));assert.equal(validateAuditRuntime(s),true);
});
test('paid identity check charges once, confirms only one target, survives JSON restore, and never gives the answer',()=>{
 let s=createAuditLedger(context());const faker=s.briefs[0]!.fakerIds[0]!,other=s.players.find(p=>!p.isHuman&&p.id!==faker)!.id;s=burnAuditCheck(s,'human',faker);assert.equal(s.players[0]!.pieces.length,0);assert.equal(canCheckAudit(s,'human',other),false);assert.throws(()=>burnAuditCheck(s,'human',faker));assert.deepEqual(getAuditPublicView(s).paidCheck,{round:1,targetId:faker,isFaker:true});assert.ok(!('truth'in getAuditPublicView(s)));assert.equal(getAuditPublicView(s,other).paidCheck,null);assert.equal(validateAuditRuntime(JSON.parse(JSON.stringify(s))),true);
});
test('identity check rejects empty funds, no-burn, wrong target and closed phases without spending',()=>{
 const s=createAuditLedger(context()),target=s.players[1]!.id;for(const state of [{...s,players:s.players.map(p=>({...p,pieces:[]}))},{...s,modifier:{id:'no-burn',name:'裸装',description:'',appliesTo:'both' as const,disablePieceBurn:true}},{...s,status:'ROUND_RESULT' as const}]){const before=JSON.stringify(state);assert.equal(canCheckAudit(state,'human',target),false);assert.throws(()=>burnAuditCheck(state,'human',target));assert.equal(JSON.stringify(state),before);}assert.equal(canCheckAudit(s,'human','human'),false);assert.equal(canCheckAudit(s,'human','unknown'),false);
});
test('public board and replay never read sealed truth, faker list, opponent fragments, votes or unknown extension payloads',()=>{
 const s=createAuditLedger(context()),b=s.briefs[0]!;for(const key of ['truth','fakerIds','actual'])Object.defineProperty(b,key,{get:forbid,enumerable:true});for(const p of s.players.filter(p=>!p.isHuman))Object.defineProperty(b.fragments,p.id,{get:forbid,enumerable:true});Object.defineProperty(s,'bets',{get:forbid});Object.defineProperty(b.clauses[0]!,'secretPayload',{get:forbid,enumerable:true});Object.defineProperty(b.fragments.human!,'secretPayload',{get:forbid,enumerable:true});
 const view=getAuditPublicView(s),html=renderToStaticMarkup(createElement(AuditBoard,{view}));assert.match(html,/审计简报/);assert.ok(!JSON.stringify(view).includes('fakerIds')&&!JSON.stringify(view).includes('actual'));assert.equal(getAuditLedger(s).events.length,0);
});
test('every legal AI difficulty sees only own identity/fragment and excludes other actors intent',()=>{
 const s=createAuditLedger(context());for(const p of s.players){const obs=buildAuditObservation(s,p.id);assert.equal('fakerIds'in obs,false);assert.equal('bets'in obs,false);assert.equal('actual'in obs,false);assert.equal('authorizedTruth'in obs,s.briefs[0]!.fakerIds.includes(p.id));for(const difficulty of ['rookie','pro','god'] as const){const choice=chooseAuditBet({...obs,difficulty},()=>.25);assert.equal(typeof choice.truth,'boolean');assert.ok([1,2].includes(choice.multiplier));}}
});
test('coerced vote commands override normal inference without disclosing another role',()=>{
 const s=createAuditLedger(context()),normal=s.players.find(p=>!p.isHuman&&!s.briefs[0]!.fakerIds.includes(p.id))!;for(const kind of ['VOTE_A','VOTE_B'] as const){normal.psyche={...normal.psyche!,intelDirectives:[{id:'coerce',kind:'BLACKMAIL',gameId:'auditLedger',matchId:s.matchId,targetId:normal.id,day:1,command:{kind}}]};const o=buildAuditObservation(s,normal.id),bet=chooseAuditBet(o,()=>.9);assert.equal(bet.truth,kind==='VOTE_A');}
});
test('three-tier full four-round games terminate, preserve deterministic choices and resume every checkpoint',()=>{
 for(const difficulty of ['rookie','pro','god'] as const)for(let n=4;n<=8;n++){
  const run=()=>{let s=createAuditLedger({...context(n,21),difficulty}),rng=createSeededRng(21);for(let r=1;r<=4;r++){s=openAuditBetting(s,rng);s=submitAuditPlayerBet(s,'human',{truth:r%2===0,multiplier:r%2===0?2:1},rng);assert.equal(validateAuditRuntime(s),true);s=JSON.parse(JSON.stringify(s));s=resolveAuditRound(s);assert.equal(validateAuditRuntime(s),true);if(r<4)s=advanceAuditRound(s);}return s;};
  const a=run(),b=run();assert.deepEqual(a,b);const result=getAuditResult(a);assert.equal(result.rankingIds.length,n);assert.equal(new Set(result.rankingIds).size,n);assert.equal(result.profileDelta!.auditRounds,4);assert.throws(()=>advanceAuditRound(a));
 }
});
test('late-day games preserve expired contracts with retired contestants and ignore them in current adjudication',()=>{
 const c=context(),retired=c.players.at(-1)!.id,s=createAuditLedger({...c,day:3,players:c.players.slice(0,-1),contracts:[{id:'old',members:['human',retired],scope:'NO_ATTACK',dayCreated:1,isBroken:false,plannedBetrayerIds:[]}]});assert.equal(validateAuditRuntime(s),true);assert.equal(validateAuditRuntime(JSON.parse(JSON.stringify(settle(s)))),true);assert.equal(settle(s).breaches.length,0);
});
test('current snapshots reject forged totals, malformed fragments, duplicate roles, bad phase and forged paid receipt',()=>{
 const initial=createAuditLedger(context());const malformed=structuredClone(initial);malformed.scores.human=99;assert.equal(validateAuditRuntime(malformed),false);
 for(const change of [(s:AuditState)=>{s.briefs[0]!.fragments.human!.recordedAmount++;},(s:AuditState)=>{s.briefs[0]!.fakerIds=['human','human'];},(s:AuditState)=>{s.status='FINISHED';},(s:AuditState)=>{s.paidChecks.human={round:1,targetId:s.players[1]!.id,isFaker:false};}]){const s=structuredClone(initial);change(s);assert.equal(validateAuditRuntime(s),false);}
});
test('fresh React view renders from live props without leaking or trying to clone callback functions',()=>{
 const ctx=context(),html=renderToStaticMarkup(createElement(AuditView,{...ctx,secretContracts:ctx.contracts,onBurnPiece:()=>true,onComplete:()=>{},runtime:undefined}));assert.match(html,/真伪账本/);assert.match(html,/四条款审计简报/);assert.ok(!html.includes('fakerIds'));
});


test('interface draft preserves target clause truth and multiplier across JSON saves without authorizing a bet',()=>{
 const c=context(),target=c.players[3]!.id,input={tableSignals:{used:1},auditDraft:{targetId:target,clauseIndex:3,bet:{truth:false,multiplier:2},answer:'HIDDEN'}};
 const draft=readAuditDraft(input,c.players);assert.deepEqual(draft,{targetId:target,clauseIndex:3,bet:{truth:false,multiplier:2}});
 assert.deepEqual(readAuditDraft(JSON.parse(JSON.stringify({auditDraft:draft})),c.players),draft);
 const s=createAuditLedger(c);assert.deepEqual(s.bets,{});assert.ok(!JSON.stringify(draft).includes('HIDDEN'));
 const html=renderToStaticMarkup(createElement(AuditView,{...c,secretContracts:c.contracts,onComplete:()=>{},onBurnPiece:()=>true,runtime:{pluginId:'auditLedger',matchId:c.matchId,state:openAuditBetting(s),rngStep:7,profileDelta:{},ui:{auditDraft:draft}}}));
 assert.match(html,/value="3" selected=""/);assert.match(html,/data-testid="audit-bet-false" aria-pressed="true"/);assert.match(html,/data-testid="audit-mult-2" aria-pressed="true"/);
});

test('malformed or missing interface draft falls back field by field without retaining private payloads',()=>{
 const c=context(),fallback=readAuditDraft(undefined,c.players);
 assert.equal(fallback.targetId,c.players.find(p=>!p.isHuman)!.id);assert.deepEqual(fallback.bet,{truth:true,multiplier:1});
 for(const input of [null,[],{auditDraft:null},{auditDraft:{targetId:'human',clauseIndex:9,bet:{truth:'false',multiplier:99}}}])assert.deepEqual(readAuditDraft(input,c.players),fallback);
 assert.deepEqual(readAuditDraft({auditDraft:{targetId:c.players[2]!.id,clauseIndex:1,bet:{truth:false,multiplier:1}}},c.players).bet,{truth:false,multiplier:1});
});

test('snapshot history recomputes strict majority dividends, disclosure and winner lists instead of trusting numeric ranges',()=>{
 const valid=settle(createAuditLedger(context())),checks=[
  (s:AuditState)=>{const id=s.briefs[0]!.fakerIds[0]!;s.history[0]!.gains[id]=s.history[0]!.gains[id]===3?0:3;s.scores[id]=s.history[0]!.gains[id]!;},
  (s:AuditState)=>{s.history[0]!.checkerWrong=(s.history[0]!.checkerWrong+1)%s.history[0]!.checkerCount;},
  (s:AuditState)=>{s.history[0]!.winnerIds=['human'];if(valid.history[0]!.winnerIds.length===1&&valid.history[0]!.winnerIds[0]==='human')s.history[0]!.winnerIds=[s.players[1]!.id];},
  (s:AuditState)=>{s.history[0]!.forgedActorIds=[];},
  (s:AuditState)=>{s.bets.human={truth:!s.bets.human!.truth,multiplier:2};},
 ];
 assert.equal(validateAuditRuntime(valid),true);for(const mutate of checks){const forged=structuredClone(valid);mutate(forged);assert.equal(validateAuditRuntime(forged),false);}
 let next=advanceAuditRound(valid);next=settle(next);assert.equal(validateAuditRuntime(next),true);
 const forged=structuredClone(next),liar=forged.briefs[0]!.fakerIds[0]!;forged.history[0]!.gains[liar]=1;forged.scores[liar]=(forged.history[1]!.gains[liar]??0)+1;assert.equal(validateAuditRuntime(forged),false);
});

test('forged bonuses, unknown contract members and inconsistent phase guards cannot create accepted snapshots',()=>{
 const {s}=conflict(),valid=settle(planAuditCrosscheck(s,'human'));assert.equal(validateAuditRuntime(valid),true);
 const withoutUse=structuredClone(valid);delete withoutUse.loopholes;assert.equal(validateAuditRuntime(withoutUse),false);
 const fakeBonus=settle(createAuditLedger(context()));fakeBonus.history[0]!.gains.human=7;fakeBonus.scores.human=7;assert.equal(validateAuditRuntime(fakeBonus),false);
 const before=createAuditLedger(context());before.contracts=[{id:'unknown',members:['human','not-a-participant'],scope:'NO_ATTACK',dayCreated:1,isBroken:false,plannedBetrayerIds:[]}];assert.equal(validateAuditRuntime(before),false);
 const closed=submitAuditPlayerBet(openAuditBetting(createAuditLedger(context())),'human',{truth:true,multiplier:1},()=>.5);closed.status='BETTING';assert.equal(validateAuditRuntime(closed),false);
});


test('audit verification pact can secure truthful faker evidence, while planned breach is publicly adjudicated',()=>{
 const c=context(),first=createAuditLedger(c),faker=first.briefs[0]!.fakerIds[0]!;
 for(const betrays of [false,true]){
  const contract={id:'audit-contract',members:['human',faker] as [string,string],scope:'NO_ATTACK' as const,dayCreated:1,isBroken:false,plannedBetrayerIds:betrays?[faker]:[],tactical:{proposalId:'audit-contract',type:'audit_verify' as const,roundsCovered:4}};
  let s=createAuditLedger({...c,contracts:[contract]});const i=s.briefs[0]!.fragments[faker]!.clauseIndex,truth=s.briefs[0]!.actual[i]===s.briefs[0]!.clauses[i]!.amount;
  // Some personas refuse to betray first; clear that signature only by choosing a willing faker context.
  const row=questionAudit(s,'human',faker,i,false,()=>.9).testimonies[0]!;
  s=settle(s);assert.equal(validateAuditRuntime(s),true);
  if(!betrays){assert.equal(row.claim,truth);assert.ok(s.keptPacts.some(k=>k.contractId===contract.id));assert.ok(!s.breaches.some(b=>b.contractId===contract.id));}
  if(s.breaches.some(b=>b.contractId===contract.id)){assert.equal(row.claim,!truth);assert.equal(s.contracts[0]!.isBroken,true);assert.ok(s.relationships.human![faker]!.grudge>0);}
 }
});

test('agreed public misdirection changes actual witness evidence and remains separately accountable from role',()=>{
 const c=context(),first=createAuditLedger(c),normal=first.players.find(p=>!p.isHuman&&!first.briefs[0]!.fakerIds.includes(p.id))!.id;
 const contract={id:'public-misdirect',members:['human',normal] as [string,string],scope:'NO_ATTACK' as const,dayCreated:1,isBroken:false,plannedBetrayerIds:[],tactical:{proposalId:'public-misdirect',type:'audit_mislead' as const,roundsCovered:4}};
 const start=createAuditLedger({...c,contracts:[contract]}),open=openAuditBetting(start),t=open.publicStatements.find(t=>t.actorId===normal)!;
 assert.equal(t.claim,!start.briefs[0]!.fragments[normal]!.claim);assert.equal(buildAuditObservation(open,'human').pacts[0]!.type,'audit_mislead');
 const finished=resolveAuditRound(submitAuditPlayerBet(open,'human',{truth:start.briefs[0]!.truth,multiplier:1},()=>.6));
 assert.ok(finished.history[0]!.forgedActorIds.includes(normal));assert.ok(finished.keptPacts.some(k=>k.contractId===contract.id));assert.equal(finished.contracts[0]!.isBroken,false);assert.equal(validateAuditRuntime(finished),true);
});
