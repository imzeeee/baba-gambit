import assert from 'node:assert/strict';
import test from 'node:test';
import {createConfiguredSeason} from '../src/season/engine';
import {createSeasonConfig} from '../src/v2/types';
import {createSeededRng} from '../src/utils/rng';
import {createTrackedRng} from '../src/v2/random';
import type {MainMatchInitContext} from '../src/v2/pluginTypes';
import type {SecretContract} from '../src/types/social';
import {createSilentContact,getSilentContactObservation,inferContactRisk,chooseContactInvitation,chooseContactAcceptance,prepareContactRound,setContactTarget,lockContactChoice,respondToContactInvitations,contactPairs,resolveContactRound,advanceContactRound,canTestContact,testContact,getSilentContactResult,validateSilentContactRuntime,type SilentContactState,type ContactChoice} from '../src/minigames/silentContact/engine';

function context(n=6):MainMatchInitContext {
  const season=createConfiguredSeason('contact-test',createSeasonConfig('grand_5d','pro',14));
  return {players:season.players.slice(0,n),relationships:season.relationships,contracts:[],socialSignals:[],day:1,matchId:'contact-match',rngSeed:14,m2Enabled:true,difficulty:'pro'};
}
function game(n=3):SilentContactState{return createSilentContact(context(n),createSeededRng(14));}
function carrier(s:SilentContactState,id:string):SilentContactState {const infected=Object.fromEntries(s.players.map(p=>[p.id,p.id===id]));return {...s,initialCarrierIds:[id],infected,knownInfected:{...infected}};}
function sealed(s:SilentContactState,choices:Record<string,ContactChoice>,responses?:Record<string,boolean>):SilentContactState {
  const all=Object.fromEntries(s.players.map(p=>[p.id,choices[p.id]??null]));
  return {...s,status:'AWAITING_REVEAL',choices:all,responses:responses??Object.fromEntries(Object.entries(all).filter((entry):entry is [string,string]=>entry[1]!==null).map(([a,b])=>[`${a}>${b}`,true]))};
}
function funded(s:SilentContactState):SilentContactState{return {...s,players:s.players.map(p=>({...p,pieces:[1,2].map(n=>({id:`${p.id}-${n}`,source:'TRADE' as const,glyphId:'NONE' as const,isFlipped:false,rotation:0 as const}))}))};}
function guard(a='human',b='lin-mo'):SecretContract{return {id:`guard-${a}-${b}`,members:[a,b],dayCreated:1,scope:'NO_ATTACK',isBroken:false,plannedBetrayerIds:[],tactical:{proposalId:'proposal',type:'contact_guard',roundsCovered:5}};}

test('contact setup is reproducible at all legal sizes, privately assigns one/two initial carriers and never mutates inputs',()=>{
  for(let n=3;n<=8;n++){
    const ctx=context(n),before=JSON.stringify(ctx),s=createSilentContact(ctx,createSeededRng(1));
    assert.equal(s.initialCarrierIds.length,n>=7?2:1);assert.equal(Object.values(s.infected).filter(Boolean).length,n>=7?2:1);
    assert.deepEqual(s,createSilentContact(ctx,createSeededRng(1)));assert.equal(JSON.stringify(ctx),before);assert.equal(validateSilentContactRuntime(s),true);
  }
});
test('contact AI observes no other real infections, carrier identities, test ledgers or sealed choices',()=>{
  const s=game(),actor=s.players[1]!.id,a=getSilentContactObservation(s,actor);
  const changed={...s,infected:{human:!s.infected.human,[actor]:s.infected[actor]!,[s.players[2]!.id]:!s.infected[s.players[2]!.id]},initialCarrierIds:['human'],choices:{human:actor},tests:{human:{[actor]:{round:1,infected:true}}}};
  assert.deepEqual(a,getSilentContactObservation(changed,actor));
  assert.deepEqual(chooseContactInvitation(a,createSeededRng(7)),chooseContactInvitation(getSilentContactObservation(changed,actor),createSeededRng(7)));
  assert.deepEqual(chooseContactAcceptance(a,'human',createSeededRng(8)),chooseContactAcceptance(getSilentContactObservation(changed,actor),'human',createSeededRng(8)));
  assert.equal('infected' in a,false);assert.equal('initialCarrierIds' in a,false);assert.equal('choices' in a,false);
});
test('an actor sees only its own hidden betrayal intention and legal private tests',()=>{
  const s={...game(),contracts:[{...guard(),plannedBetrayerIds:['human','lin-mo']}]};
  const o=getSilentContactObservation(s,'lin-mo');assert.deepEqual(o.contracts[0]!.plannedBetrayerIds,['lin-mo']);
  assert.deepEqual(getSilentContactObservation({...s,tests:{human:{'lin-mo':{round:1,infected:true}}}},'lin-mo').confirmed,{});
});
test('directed trust strongly changes invitation acceptance without using hidden infection truth',()=>{
  const s=carrier(game(),'lu-xiao'),o=getSilentContactObservation(s,'lin-mo');
  const trusted={...o,relationships:{...o.relationships,human:{trust:100,grudge:0}}},hostile={...o,relationships:{...o.relationships,human:{trust:-100,grudge:100}}};
  assert.equal(chooseContactAcceptance(trusted,'human',()=>.5),true);assert.equal(chooseContactAcceptance(hostile,'human',()=>.5),false);
});
test('unconfirmed infection risk follows observed contact history and a previous negative test becomes stale',()=>{
  const s=carrier(game(),'lu-xiao'),o=getSilentContactObservation(s,'human'),target='lin-mo';
  const current={...o,confirmed:{[target]:{round:1,infected:false}}};assert.equal(inferContactRisk(current,target),.02);
  const later={...current,round:2,history:[{round:1,pairs:[[target,'lu-xiao'] as [string,string]],byes:['human'],aloneIds:[],gains:{human:0,'lin-mo':3,'lu-xiao':3},summary:'公开链'}]};
  assert.ok(inferContactRisk(later,target)>.02);
});
test('successful contact spreads secretly and only the newly infected actor learns it on the next round',()=>{
  const s=carrier(game(),'human'),next=resolveContactRound(sealed(s,{human:'lin-mo','lin-mo':'human'}));
  assert.equal(next.infected['lin-mo'],true);assert.equal(getSilentContactObservation(next,'lin-mo').ownInfected,false);
  assert.equal(getSilentContactObservation(next,'lu-xiao').ownInfected,false);assert.equal(next.scores.human,3);
  const advanced=advanceContactRound(next);assert.equal(getSilentContactObservation(advanced,'lin-mo').ownInfected,true);assert.equal(advanced.knownInfected['lu-xiao'],false);
});
test('one participant cannot join multiple pairs even if several accepted invitations target them',()=>{
  const s=sealed(game(),{human:'lin-mo','lin-mo':'human','lu-xiao':'human'});assert.deepEqual(contactPairs(s),[['human','lin-mo']]);
  const result=resolveContactRound(s);assert.deepEqual(result.history[0]!.byes,['lu-xiao']);assert.equal(result.scores['lu-xiao'],0);assert.equal(result.solitudeStreak['lu-xiao'],0);
});
test('odd-number rotation distributes unavoidable byes and never calls an attempted invitation voluntary solitude',()=>{
  let s=game(5);const ids=s.players.map(p=>p.id),byes:string[]=[];
  for(let r=1;r<=5;r++){
    const choices=Object.fromEntries(ids.map((id,i)=>[id,ids[(i+1)%ids.length]!]));s=resolveContactRound(sealed(s,choices));
    assert.equal(s.history.at(-1)!.pairs.length,2);assert.equal(s.history.at(-1)!.aloneIds.length,0);byes.push(...s.history.at(-1)!.byes);
    assert.ok(Object.values(s.solitudeStreak).every(n=>n===0));if(r<5)s=advanceContactRound(s);
  }
  assert.equal(new Set(byes).size,5);
});
test('second consecutive voluntary solitude loses points and too few contacts receive the disclosed final penalty',()=>{
  let s=game();for(let r=1;r<=5;r++){s=resolveContactRound(sealed(s,{}));if(r<5)s=advanceContactRound(s);}
  assert.equal(s.scores.human,-6);assert.equal(s.solitudeStreak.human,5);assert.equal(s.contactCounts.human,0);assert.equal(validateSilentContactRuntime(s),true);
});
test('a player explicitly chooses an incoming invitation and replaces their old outgoing request',()=>{
  let s={...game(),status:'CHOOSING' as const,choices:{'lin-mo':'human','lu-xiao':'human'},drafts:{human:'lu-xiao'}};
  s=lockContactChoice(s,'human','lu-xiao',()=>0) as typeof s;
  assert.equal(s.status,'RESPONDING');const accepted=respondToContactInvitations(s,'human','lin-mo');
  assert.equal(accepted.choices.human,'lin-mo');assert.equal(accepted.responses['lin-mo>human'],true);assert.equal(accepted.responses['lu-xiao>human'],false);
  assert.deepEqual(contactPairs(accepted),[['lin-mo','human']]);assert.throws(()=>respondToContactInvitations(accepted,'human','lin-mo'));
});
test('rejecting all incoming invitations preserves the human outgoing plan without granting anyone unilateral contact',()=>{
  let s={...game(),status:'CHOOSING' as const,choices:{'lin-mo':'human','lu-xiao':null},drafts:{human:'lu-xiao'}};
  s=lockContactChoice(s,'human','lu-xiao',()=>0) as typeof s;const rejected=respondToContactInvitations(s,'human',null);
  assert.equal(rejected.choices.human,'lu-xiao');assert.equal(rejected.responses['lin-mo>human'],false);assert.equal(contactPairs(rejected).flat().includes('lin-mo'),false);
});
test('private tests require a proposed or previous contact target, cost once per round and do not leak to another observation',()=>{
  let s=prepareContactRound(funded(game()),createSeededRng(1));s=setContactTarget(s,'human','lin-mo');
  assert.equal(canTestContact(s,'human','lu-xiao'),false);assert.throws(()=>testContact(s,'human','lu-xiao'));
  const other=getSilentContactObservation(s,'lu-xiao'),next=testContact(s,'human','lin-mo');
  assert.equal(next.players[0]!.pieces.length,1);assert.equal(next.tests.human!['lin-mo']!.infected,s.infected['lin-mo']);assert.throws(()=>testContact(next,'human','lin-mo'));assert.deepEqual(getSilentContactObservation(next,'lu-xiao'),other);
  assert.equal(validateSilentContactRuntime(JSON.parse(JSON.stringify(next))),true);
});
test('a known infected actor deliberately contacting an ally reports one severe betrayal and no premature infection notification',()=>{
  let s=carrier(game(),'human');s={...s,contracts:[guard()]};s=resolveContactRound(sealed(s,{human:'lin-mo','lin-mo':'human'}));
  assert.equal(s.breaches.length,1);assert.equal(s.breaches[0]!.betrayerId,'human');assert.equal(s.breaches[0]!.severity,'severe');assert.equal(s.contracts[0]!.isBroken,true);assert.equal(s.knownInfected['lin-mo'],false);
  s=resolveContactRound(sealed(advanceContactRound(s),{human:'lin-mo','lin-mo':'human'}));assert.equal(s.breaches.length,1);
});
test('three allied people are never required to contact two partners in a single round',()=>{
  let s=carrier(game(4),'xia-zhi');s={...s,contracts:[guard('human','lin-mo'),guard('human','lu-xiao'),guard('lin-mo','lu-xiao')]};
  s=resolveContactRound(sealed(s,{human:'lin-mo','lin-mo':'human','lu-xiao':'human'}));assert.equal(s.breaches.length,0);assert.equal(s.keptPacts.length,1);
});
test('healthy unprovoked rejection of a real ally invitation is a normal breach; an infected ally may refuse safely',()=>{
  const base={...carrier(game(),'lu-xiao'),contracts:[guard()]};const choices={human:null,'lin-mo':'human','lu-xiao':null};
  const healthy=resolveContactRound(sealed(base,choices,{'lin-mo>human':false}));assert.equal(healthy.breaches[0]!.betrayerId,'human');assert.equal(healthy.breaches[0]!.severity,undefined);
  const sick=resolveContactRound(sealed({...carrier(base,'human')},choices,{'lin-mo>human':false}));assert.equal(sick.breaches.length,0);
});
test('an isolation pact is broken by actual consensual contact with its target and otherwise remains effective',()=>{
  const c={...guard(),tactical:{proposalId:'isolate',type:'contact_isolate' as const,roundsCovered:2,targetId:'lu-xiao'}};
  const base={...carrier(game(),'lin-mo'),contracts:[c]};
  const violated=resolveContactRound(sealed(base,{human:'lu-xiao','lu-xiao':'human'}));assert.equal(violated.breaches[0]!.betrayerId,'human');
  const safe=resolveContactRound(sealed(base,{}));assert.equal(safe.breaches.length,0);assert.equal(safe.keptPacts.length,1);
});
test('final ranking gives healthy survivors priority and initial carriers win the all-infected reversal',()=>{
  let s=carrier(game(),'lin-mo');s={...s,status:'FINISHED',scores:{human:1,'lin-mo':15,'lu-xiao':5}};
  const healthy=getSilentContactResult(s);assert.equal(healthy.rankingIds[0],'lu-xiao');assert.equal(healthy.loserId,'lin-mo');
  const reversal=getSilentContactResult({...s,infected:{human:true,'lin-mo':true,'lu-xiao':true}});assert.equal(reversal.winnerIds[0],'lin-mo');
});
test('contact invitation and response RNG streams resume exactly from a serialized checkpoint',()=>{
  const rng=createTrackedRng(71),initial=createSilentContact(context(8),rng.next),prepared=prepareContactRound(initial,rng.next),step=rng.getStep();
  const loaded=JSON.parse(JSON.stringify(prepared)),a=lockContactChoice(prepared,'human','lin-mo',rng.next),b=lockContactChoice(loaded,'human','lin-mo',createTrackedRng(71,step).next);
  assert.deepEqual(a,b);assert.equal(validateSilentContactRuntime(b),true);
});
test('every population and difficulty finishes five deterministic rounds with a complete ranking and valid checkpoint shapes',()=>{
  for(const difficulty of ['rookie','pro','god'] as const)for(let n=3;n<=8;n++){
    const play=()=>{const rng=createTrackedRng(981);let s=createSilentContact({...context(n),difficulty},rng.next);
      for(let r=1;r<=5;r++){
        s=prepareContactRound(s,rng.next);assert.equal(validateSilentContactRuntime(s),true);
        s=lockContactChoice(s,'human',chooseContactInvitation(getSilentContactObservation(s,'human'),rng.next),rng.next);
        if(s.status==='RESPONDING'){const from=Object.entries(s.choices).find(([id,to])=>id!=='human'&&to==='human')?.[0]??null;s=respondToContactInvitations(s,'human',from);}
        s=resolveContactRound(s);assert.equal(validateSilentContactRuntime(s),true);if(r<5)s=advanceContactRound(s);
      }
      return s;
    };
    const s=play();assert.deepEqual(s,play());assert.equal(getSilentContactResult(s).rankingIds.length,n);assert.equal(getSilentContactResult(s).profileDelta!.contactRounds,5);
  }
});
test('malformed contact runtime ledgers, duplicate participants and hidden-state shapes are rejected safely',()=>{
  const s=game();assert.equal(validateSilentContactRuntime({...s,players:[null,null,null]}),false);
  assert.equal(validateSilentContactRuntime({...s,testRounds:{human:[1,1]}}),false);assert.equal(validateSilentContactRuntime({...s,infected:{human:'yes'}}),false);
  assert.equal(validateSilentContactRuntime({...s,choices:{human:'human'}}),false);assert.equal(validateSilentContactRuntime({...s,status:'FINISHED'}),false);
});
