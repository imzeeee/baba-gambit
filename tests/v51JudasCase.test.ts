import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import '../src/v40/bootstrap';
import {createSeededRng} from '../src/utils/rng';
import {encodeSeedCode,parseSeedCode} from '../src/season/seedCode';
import {completeSeasonDuel, createConfiguredSeason, nextDay} from '../src/season/engine';
import {createSeasonConfig} from '../src/v2/types';
import {createSaveRecord,emptySaveSlots,parseSaveSlots,serializeSaveSlots,SAVE_SLOT_IDS} from '../src/v2/saves';
import {startColdroom} from '../src/story/campaign';
import {FOOD_NPC_PRESETS,createFoodSeasonPlayers} from '../src/story/foodRoster';
import {createRelationshipMatrix} from '../src/ai/relationships';
import {JUDAS_CANDIDATES,JUDAS_SLIPS,TRACE_GROUPS,traceFor,TRAP_PROMPTS,trapReply,type TrapId} from '../src/narrative/judasRoster';
import {accuseSuspect,deduceSuspects,generateJudasRoster,investigate,observedEvidence,questionSuspect,redNoteFor,syncMystery} from '../src/narrative/coldroomMystery';
import type {SeasonState} from '../src/types/season';

function open(seed:number, days:3|5) {
  return startColdroom(createConfiguredSeason('seed-'+seed,createSeasonConfig(days===3?'compact_3d':'grand_5d','pro',seed)));
}
function wallets(s:SeasonState, count:(id:string)=>number):SeasonState {
  return {...s,players:s.players.map(p=>({...p,pieces:Array.from({length:count(p.id)},(_,i)=>({
    id:p.id+'-'+i, source:'MAIN_MATCH' as const, glyphId:'C' as const, isFlipped:true, rotation:90 as const,
  }))}))};
}
function night(s:SeasonState, winner:string, loser:string) {
  const duel:SeasonState={...s,phase:'DEATH_MATCH',duelId:s.duelId+1,eliminationPair:[winner,loser]};
  const result={winnerIds:[winner],loserId:loser,summaryLog:[],pieceRewards:{},
    playerStatsDelta:{bluffsAttempted:0,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:0}};
  return syncMystery(duel,completeSeasonDuel(duel,result,duel.duelId));
}
function dawn(s:SeasonState){return syncMystery(s,nextDay(s));}
function trace(s:SeasonState) {
  const mirror=investigate(s,'egg_box_mirror','look');
  const napkin=investigate(mirror,'egg_alliance_napkin','look');
  return investigate(napkin,'egg_box_mirror','inspect');
}
const traps=['A','B','C'] as const;
function getTrap(s:SeasonState,trap:TrapId) {
  if(trap==='A')return investigate(investigate(s,'egg_rule_poster','look'),'egg_rule_poster','wipe');
  if(trap==='B')return investigate(investigate(s,'egg_market_scale','look'),'egg_market_scale','pry');
  return investigate(investigate(s,'egg_wall_scratches','look'),'egg_wall_scratches','inspect');
}

test('M1 · 16 seats, 8 eligible and 8 exempt, all 24 printed slips match the PRD',()=>{
  const spec=readFileSync('PRD_Narrative_v5_1.md','utf8').replaceAll('**','');
  const groups=Object.values(TRACE_GROUPS);
  const ids=groups.flatMap(g=>[...g.candidates,...g.innocent]);
  assert.deepEqual(ids.sort(),FOOD_NPC_PRESETS.map(p=>p.id).sort());
  assert.equal(traceFor('human'),undefined);
  assert.equal(JUDAS_CANDIDATES.length,8);
  assert.deepEqual(Object.keys(JUDAS_SLIPS).sort(),[...JUDAS_CANDIDATES].sort());
  const lines=new Set<string>();
  for(const g of groups) {
    assert.equal(g.candidates.length,2);
    assert.ok(spec.includes(g.clue));
    for(const actor of [...g.candidates,...g.innocent])for(const trap of traps) {
      const innocent=trapReply(actor,trap,false);
      assert.ok(innocent.length);
      assert.doesNotMatch(innocent+TRAP_PROMPTS[trap],/冷猪油|赛前两小时|锈插销/);
      if(!JUDAS_CANDIDATES.includes(actor))continue;
      const quote=trapReply(actor,trap,true);
      assert.notEqual(quote,innocent);
      assert.ok(spec.includes(quote));
      lines.add(quote);
    }
  }
  assert.equal(lines.size,24);
});

/** Play a legal clue path using only discovered facts to select interviewees.
 * The answer key is used to assert the outcome, never to pick a witness. */
function verifySeedSolvability(seed:number, days:3|5, trap:TrapId) {
  const game=open(seed,days);
  const ids=game.players.filter(p=>!p.isHuman).map(p=>p.id);
  const plan=generateJudasRoster(seed,days);
  assert.deepEqual(ids,plan.opponentIds);
  assert.equal(game.judas!.judasId,plan.judasId);
  assert.equal(new Set(ids).size,days+2);
  assert.ok(new Set(ids.map(traceFor)).size>=3);
  assert.ok(ids.some(id=>['xia-zhi','zhou-mingyuan','solo-garlic'].includes(id)));
  assert.deepEqual(deduceSuspects(observedEvidence(game)).intersection,ids);
  const sampled=trace(game);
  const physical=deduceSuspects(observedEvidence(sampled)).physical;
  assert.ok(physical.length===2||physical.length===3);
  assert.equal(physical.filter(id=>JUDAS_CANDIDATES.includes(id)).length,2);
  assert.equal(sampled.actionPoints,game.actionPoints);
  assert.equal(sampled.rngStep,game.rngStep);
  // Independent zero-wallet route. Even if a suspect loses the first duel,
  // their Day 1 remarks can still be corroborated by the Day 2 register.
  let early=getTrap(sampled,'A');
  for(const actor of physical) early=questionSuspect(early,actor,'A');
  assert.equal(early.actionPoints,game.actionPoints-physical.length);
  assert.equal(deduceSuspects(observedEvidence(early)).confirmed,undefined);
  for(const loser of physical){
    const winner=ids.find(id=>id!==loser)!;
    const secondDay=dawn(night(early,winner,loser));
    assert.equal(secondDay.players[0]!.pieces.length,0);
    assert.equal(deduceSuspects(observedEvidence(secondDay)).confirmed,plan.judasId);
  }
  const outsiders=ids.filter(id=>!physical.includes(id));
  // A possible first elimination outside the physical group. Use the real
  // settlement and nextDay transitions, never insert a key or answer by hand.
  const funded=wallets(sampled,id=>id==='human'?(days===3?6:10):ids.indexOf(id)%4);
  const second=dawn(night(funded,outsiders[0]!,outsiders[1]!));
  assert.ok(second.mystery!.keys.includes('KEY_MENU'));
  const armed=getTrap(second,trap);
  const dossier=observedEvidence(armed);
  assert.ok(!('judasId' in dossier));
  assert.ok(dossier.alibis.length>=2);
  const pending=deduceSuspects(dossier);
  assert.equal(pending.intersection.length,2);
  assert.ok(pending.intersection.every(id=>JUDAS_CANDIDATES.includes(id)));
  assert.equal(pending.confirmed,undefined);
  // A single trap response never clears everyone who has not been heard.
  let interviewed=armed;
  for(const id of pending.intersection)interviewed=questionSuspect(interviewed,id,trap);
  assert.equal(interviewed.actionPoints,armed.actionPoints-2);
  const evidence=observedEvidence(interviewed);
  const proof=deduceSuspects(evidence);
  for(const single of [proof.physical,proof.accounts,proof.testimony])assert.ok(single.length>=2);
  assert.deepEqual(proof.intersection,[plan.judasId]);
  assert.equal(proof.confirmed,plan.judasId);
  assert.equal(evidence.statements.filter(t=>t.mark==='?').length,1);
  assert.equal(evidence.statements.find(t=>t.mark==='?')!.quote,JUDAS_SLIPS[plan.judasId]![trap]);
  for(const reduced of [{...evidence,alibis:[]},{...evidence,trace:undefined},{...evidence,statements:[]}])
    assert.equal(deduceSuspects(reduced).confirmed,undefined);
  return plan.judasId;
}

const random=createSeededRng('PRD_Narrative_v5_1:M1:1000');
const seeds=Array.from({length:1000},()=>Math.floor(random()*0x100000000));
for(const days of [3,5] as const){
  test(`M1 · verifySeedSolvability · ${days} days × 1,000 reproducible random seeds`,t=>{
    assert.equal(new Set(seeds).size,1000);
    const covered=new Map<string,number>();
    for(const [index,seed] of seeds.entries()){
      const trap=traps[index%3]!;
      try{
        const id=verifySeedSolvability(seed,days,trap);
        covered.set(id+'/'+trap,(covered.get(id+'/'+trap)??0)+1);
      }catch(error){throw new Error(`seed=${seed}, days=${days}, trap=${trap}`,{cause:error});}
    }
    assert.equal(covered.size,24);
    t.diagnostic(`${days} days: 1000/1000, 8 actors × 3 traps, minimum ${Math.min(...covered.values())} cases per combination, zero-wallet and early losses verified`);
  });
  test(`M1 · ${days} days · PCS receipts conserve IDs, prevent duplicate transfers and do not change the player`,()=>{
    const game=open(0xffffffff,days),id=game.judas!.judasId!;
    const others=game.players.filter(p=>!p.isHuman&&p.id!==id);
    const first=wallets(game,who=>who===id?15:who==='human'?7:3);
    const before=night(first,id,others[0]!.id);
    const after=dawn(before),receipt=after.judas!.ledger.at(-1)!;
    assert.equal(before.judas!.ledger[0]!.closeCall,id);
    assert.equal(receipt.day,2);
    assert.equal(receipt.transfers.length,1);
    assert.equal(receipt.transfers[0]!.from,id);
    assert.notEqual(receipt.transfers[0]!.to,'human');
    const all=(s:SeasonState)=>s.players.flatMap(p=>p.pieces).sort((a,b)=>a.id.localeCompare(b.id));
    assert.deepEqual(all(after),all(before));
    assert.deepEqual(before.players[0]!.pieces,after.players[0]!.pieces);
    assert.deepEqual(syncMystery(before,after),after);
    assert.deepEqual(syncMystery(undefined,after),after);
    assert.deepEqual(after.judas!.ledger.map(d=>d.day),[1,2]);
    assert.deepEqual(observedEvidence(after).alibis,[]);
    const me=receipt.standings.find(r=>r.id===id)!;
    assert.ok(me.rank<=(days===3?4:5)&&me.tiedThrough>=(days===3?2:3));
    const final={...before,day:days,finalStage:'SEMIFINAL' as const,players:before.players.map(p=>({...p,isAlive:p.id===id||p.isHuman}))};
    const finals=dawn(final);
    assert.equal(finals.finalStage,'FINAL');
    assert.deepEqual(finals.players.map(p=>p.pieces),final.players.map(p=>p.pieces));
  });
}

test('M1 · false accusation stands, and refused/repeated traps never debit AP',()=>{
  const first=open(0,5),target=first.judas!.judasId!;
  for(const trap of traps)assert.equal(questionSuspect(first,target,trap),first);
  const armed=getTrap(trace(first),'A');
  const innocent=armed.players.find(p=>!p.isHuman&&p.id!==target)!.id;
  assert.equal(questionSuspect(armed,'human','A'),armed);
  for(const blocked of [{...armed,actionPoints:0},{...armed,phase:'NIGHT_SHIFT' as const},
    {...armed,players:armed.players.map(p=>p.id===target?{...p,isAlive:false}:p)}]){
    assert.equal(questionSuspect(blocked,target,'A'),blocked);
  }
  const questioned=questionSuspect(armed,innocent,'A');
  assert.equal(questionSuspect(questioned,innocent,'A'),questioned);
  assert.equal(questioned.judas!.statements[0]!.mark,'');
  const accused=accuseSuspect(questioned,innocent);
  assert.equal(accused.judas!.accusedId,innocent);
  assert.equal(accuseSuspect(accused,target),accused);
  assert.equal(accused.judas!.judasId,target);
  assert.ok(redNoteFor(armed,'egg_box_mirror').includes(TRACE_GROUPS[traceFor(target)!].clue));
});

test('M1 · old seats and existing inventories survive four-slot migration, no invented culprit',()=>{
  const first=open(71,3);
  const exempt=Object.values(TRACE_GROUPS).flatMap(g=>g.innocent).slice(0,5);
  const players=createFoodSeasonPlayers(6,createSeededRng(1),exempt);
  const old={...first,players,relationships:createRelationshipMatrix(players),judas:undefined,mystery:undefined};
  const noCase=syncMystery(undefined,old);
  assert.equal(noCase.judas!.judasId,null);
  assert.deepEqual(noCase.players,players);
  assert.equal(noCase.mystery!.keys.length,0);
  const saved=questionSuspect(getTrap(trace(first),'A'),first.judas!.judasId!,'A');
  const slots=emptySaveSlots();
  const cases=[saved,old,{...first,judas:undefined,mystery:undefined},saved];
  for(const [i,slot] of SAVE_SLOT_IDS.entries()){
    slots[slot]=createSaveRecord(slot,{season:cases[i]!,runtimeSnapshots:{},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:1});
  }
  const result=parseSaveSlots(serializeSaveSlots(slots));
  assert.equal(result.notice,null);
  for(const [i,slot] of SAVE_SLOT_IDS.entries()){
    const loaded=result.slots[slot]!.snapshot.season;
    assert.deepEqual(loaded.players,cases[i]!.players);
    assert.deepEqual(loaded.judas,[saved,noCase,first,saved][i]!.judas);
    assert.equal(loaded.rngStep,first.rngStep);
  }
  const pure=startColdroom(createConfiguredSeason('pure',createSeasonConfig({rngSeed:1,playMode:'pure'})));
  assert.equal(pure.judas,undefined);
});

test('M1 · BABA share code, different session IDs, same roster, same dossier and no gameplay RNG drift',()=>{
  for (const days of [3,5] as const) {
    const s=open(0,days);
    const decoded=parseSeedCode(encodeSeedCode(s.config!));
    assert.ok(decoded.ok);
    const base=createConfiguredSeason('another-device',decoded.value.config);
    const restored=startColdroom(base);
    assert.deepEqual(restored.players,s.players);
    assert.deepEqual(restored.judas,s.judas);
    assert.deepEqual(restored.mainSchedule,base.mainSchedule);
    assert.equal(restored.rngStep,base.rngStep);
    assert.deepEqual(observedEvidence(restored),{suspects:s.players.slice(1).map(p=>p.id),trace:undefined,alibis:[],statements:[]});
    const damaged={...s,judas:{...s.judas!,judasId:'human',statements:[null],ledger:[null]}} as unknown as SeasonState;
    assert.deepEqual(syncMystery(undefined,damaged).judas,s.judas);
  }
});

test('M1 · PCS control fits the middle band for unequal, tied, rich and empty wallets across every regular dawn',()=>{
  const rng=createSeededRng('PCS:regular-dawns');
  for (const days of [3,5] as const) {
    const game=open(231,days), id=game.judas!.judasId!;
    for(let day=2;day<=days;day++){
      const eliminated=game.players.filter(p=>!p.isHuman&&p.id!==id).slice(0,day-1);
      const previous:SeasonState={...game,phase:'NIGHT_SHIFT',day:day-1,players:game.players.map(p=>eliminated.includes(p)?{...p,isAlive:false}:p)};
      for(let trial=0;trial<120;trial++){
        const first=wallets(previous,who=>eliminated.some(p=>p.id===who)?0:trial<3?trial:Math.floor(rng()*12));
        const after=dawn(first),page=after.judas!.ledger.at(-1)!;
        const own=page.standings.find(row=>row.id===id)!;
        assert.ok(own.rank<=(days===3?4:5)&&own.tiedThrough>=(days===3?2:3));
        assert.equal(page.alibis.includes(id),false);
        assert.deepEqual(after.players.flatMap(p=>p.pieces.map(c=>c.id)).sort(),first.players.flatMap(p=>p.pieces.map(c=>c.id)).sort());
        assert.deepEqual(after.players[0]!.pieces,first.players[0]!.pieces);
        assert.equal(after.rngStep,first.rngStep);
      }
    }
  }
});
