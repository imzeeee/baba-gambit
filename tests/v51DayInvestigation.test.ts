import assert from 'node:assert/strict';
import test from 'node:test';
import {createSeasonConfig} from '../src/v2/types';
import {createConfiguredSeason} from '../src/season/engine';
import {startColdroom} from '../src/story/campaign';
import type {SeasonState} from '../src/types/season';
import type {SecretId} from '../src/coldroom/coldroomSecrets';
import {createFoodSeasonPlayers} from '../src/story/foodRoster';
import {createSeededRng} from '../src/utils/rng';
import {TRACE_GROUPS} from '../src/narrative/judasRoster';
import {availableActions,clues,dailyMenu,investigate,menuText,questionSuspect,redNoteFor,syncMystery,type MysteryAction} from '../src/narrative/coldroomMystery';
import {inspectionText} from '../src/coldroom/MysteryInspection';
import {createSaveRecord,emptySaveSlots,parseSaveSlots,serializeSaveSlots} from '../src/v2/saves';

function start(days:3|5,wallet=0) {
  const s=startColdroom(createConfiguredSeason('m2-case',createSeasonConfig(days===3?'compact_3d':'grand_5d','pro',8765)));
  return syncMystery(undefined,{...s,players:s.players.map(p=>p.isHuman?{...p,pieces:Array.from({length:wallet},(_,i)=>({
    id:'chip-'+i,source:'TRADE' as const,glyphId:'NONE' as const,isFlipped:false,rotation:0 as const
  }))}:p)});
}
function save(s:SeasonState){
  const slots=emptySaveSlots();
  slots.autosave=createSaveRecord('autosave',{season:s,runtimeSnapshots:{},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:1});
  const result=parseSaveSlots(serializeSaveSlots(slots));
  assert.ok(!result.notice,result.notice??'');
  return result.slots.autosave!.snapshot.season;
}
const look=(s:SeasonState,id:SecretId)=>investigate(s,id,'look');
const use=(s:SeasonState,id:SecretId,action:MysteryAction)=>investigate(look(s,id),id,action);
const out=(s:SeasonState,id:string)=>syncMystery(s,{...s,phase:'NIGHT_SHIFT',players:s.players.map(p=>p.id===id?{...p,isAlive:false}:p)});
const next=(s:SeasonState)=>syncMystery(s,{...s,day:s.day+1,phase:'PRE_MATCH_SOCIAL'});

for(const days of [3,5] as const){
  test('M2 · '+days+' days · all 12 outdoor discoveries lead to usable, unique second actions and ink',()=>{
    let s:SeasonState={...start(days,10),actionPoints:0};
    for(const c of clues)s=look(s,c.id);
    assert.equal(s.mystery!.seen.length,12);
    assert.equal(s.actionPoints,0);
    const witness=s.players.find(p=>!p.isHuman&&p.id!==s.judas!.judasId)!;
    s=next(out(s,witness.id));
    for(const c of clues){
      assert.ok(availableActions(s,c.id).includes(c.revisitAction),c.id);
      s=investigate(s,c.id,c.revisitAction);
      assert.ok(redNoteFor(s,c.id).trim(),c.id);
      assert.doesNotMatch(redNoteFor(s,c.id),/SOL-12|估值榜首|特级溢价回执|系统提示/);
      assert.equal(investigate(s,c.id,c.revisitAction),s,c.id);
    }
    assert.equal(s.mystery!.revisited.length,12);
    assert.equal(s.actionPoints,0);
    assert.ok(s.mystery!.revised&&s.mystery!.collectedMenu);
    assert.match(redNoteFor(s,'egg_photo_wall'),/第十届/);
    assert.match(redNoteFor(s,'egg_wall_scratches'),/插销/);
    assert.match(redNoteFor(s,'egg_alliance_napkin'),/互相作证/);
    assert.match(redNoteFor(s,'egg_lucky_toothpick'),/熟淀粉/);
    assert.match(redNoteFor(s,'egg_market_scale'),/09/);
    assert.match(clues.find(c=>c.id==='egg_market_scale')!.firstLook,/238g.*12 克/);
    assert.match(redNoteFor(s,'egg_market_scale'),/12 克/);
    const sprouted=investigate(s,'egg_damp_soil','sprout');
    assert.match(inspectionText(sprouted,'egg_box_mirror',''),/绿芽/);
    assert.match(redNoteFor(sprouted,'egg_box_mirror'),/绿芽/);
    assert.match(redNoteFor(s,'egg_damp_soil'),/拖痕/);
    assert.match(redNoteFor(s,'egg_sprout_memo'),/匹斯/);
    assert.ok(availableActions(s,'egg_vent_draft').includes('confront'));
    const told=investigate(s,'egg_vent_draft','confront');
    assert.match(redNoteFor(told,'egg_vent_draft'),/徒弟/);
    assert.equal(investigate(told,'egg_vent_draft','confront'),told);
  });
  test('M2 · '+days+' days · vent demand, once-only payment and saved reserve',()=>{
    const [limit,cost]=days===3?[4,2]:[6,3];
    const poor=look(start(days,limit-1),'egg_vent_draft');
    assert.match(inspectionText(poor,'egg_vent_draft',''),/闭眼/);
    assert.equal(investigate(poor,'egg_vent_draft','buy'),poor);
    const enough=look(start(days,limit),'egg_vent_draft');
    assert.match(inspectionText(enough,'egg_vent_draft',''),/睁开/);
    const paid=save(investigate(enough,'egg_vent_draft','buy'));
    assert.equal(paid.mystery!.elderPaid,cost);
    assert.equal(paid.players.find(p=>p.isHuman)!.pieces.length,limit-cost);
    assert.equal(investigate(paid,'egg_vent_draft','buy'),paid);
    assert.equal(investigate(paid,'egg_vent_draft','confront'),paid);
    assert.ok(availableActions(look(paid,'egg_damp_soil'),'egg_damp_soil').includes('lift'));
  });
}

for(const day of [1,2,3,4])test('M2 · menu after Day '+day+' reports the real loss only the next morning',()=>{
  let s=use(look(start(5,10),'egg_torn_menu'),'egg_torn_menu','receipt');
  const target=s.judas!.judasId!;
  const others=s.players.filter(p=>!p.isHuman&&p.id!==target);
  for(let i=1;i<day;i++){
    s=next(out(s,others[i-1]!.id));
    assert.ok(menuText(s).includes(others[i-1]!.name));
    assert.ok(!dailyMenu(s)!.shock);
    s=investigate(s,'egg_torn_menu','receipt');
  }
  const night=out(s,target);
  assert.equal(!!night.judas?.judasEliminatedEarly,day<=3);
  assert.doesNotMatch(menuText(night),/领班/);
  const dawn=save(next(night));
  const dish=dailyMenu(dawn)!;
  assert.equal(dish.name,dawn.players.find(p=>p.id===target)!.name);
  assert.equal(dish.day,day);
  assert.equal(!!dish.shock,day<=3);
  assert.ok(availableActions(dawn,'egg_torn_menu').includes('receipt'));
  assert.ok(dawn.mystery!.unread.includes('egg_torn_menu'));
  const armed=use(look(dawn,'egg_alliance_napkin'),'egg_rule_poster','wipe');
  assert.equal(questionSuspect(armed,target,'A'),armed);
});

test('M2 · incompatible v5.0 seating still supports the 12 first looks and no dead case prompts',()=>{
  const base=start(3);
  const players=createFoodSeasonPlayers(6,createSeededRng(5),Object.values(TRACE_GROUPS).flatMap(g=>g.innocent).slice(0,5));
  let s=syncMystery(undefined,{...base,players,judas:undefined,mystery:undefined,actionPoints:0});
  assert.equal(s.judas!.judasId,null);
  for(const c of clues){
    s=look(s,c.id);
    assert.ok(inspectionText(s,c.id,c.firstLook).trim());
    assert.doesNotMatch(redNoteFor(s,c.id),/undefined|null|领班/);
  }
  assert.equal(s.mystery!.seen.length,12);
  assert.equal(s.actionPoints,0);
  assert.equal(s.judas!.statements.length,0);
  assert.deepEqual(availableActions(s,'egg_box_mirror'),[]);
});
test('M2 · reading clears the transcript dot without losing the actual quote',()=>{
  const s=use(look(start(5),'egg_alliance_napkin'),'egg_rule_poster','wipe');
  const answered=save(questionSuspect(s,s.judas!.judasId!,'A'));
  assert.equal(answered.mystery!.testimonyUnread,true);
  const read=save(investigate(answered,'egg_box_mirror','read'));
  assert.equal(read.mystery!.testimonyUnread,false);
  assert.equal(read.judas!.statements[0].mark,'?');
  assert.equal(read.judas!.statements[0].quote,answered.judas!.statements[0].quote);
});

test('M2 · short Day 3 order reaches the last patrol without overwriting it with the semifinal loss',()=>{
  let s=look(start(3),'egg_torn_menu');
  const others=s.players.filter(p=>!p.isHuman&&p.id!==s.judas!.judasId);
  for(const p of others.slice(0,2))s=next(out(s,p.id));
  const night=out(s,s.judas!.judasId!);
  assert.equal(dailyMenu(night)?.day,2);
  const signed=investigate(night,'egg_torn_menu','receipt');
  const semifinal:SeasonState={...signed,phase:'DEATH_MATCH',finalStage:'SEMIFINAL'};
  const eve=save(out(semifinal,others[2]!.id));
  assert.equal(dailyMenu(eve)?.day,3);
  assert.ok(dailyMenu(eve)?.shock);
  assert.ok(availableActions(eve,'egg_torn_menu').includes('receipt'));
});

test('M2 · M1 slot recovers the second loss from public receipts, without replacing the first',()=>{
  const startCase=start(5);
  const culprit=startCase.players.find(p=>p.id===startCase.judas!.judasId)!;
  const first=startCase.players.find(p=>!p.isHuman&&p!==culprit)!;
  const s=next(out(next(out(startCase,first.id)),culprit.id));
  const restored=syncMystery(undefined,{...s,judas:{...s.judas!,judasEliminatedEarly:undefined,eliminatedDay:undefined},
    mystery:{...s.mystery!,losses:undefined},log:[first.name+'被淘汰，…',culprit.name+'被淘汰，…']});
  assert.equal(restored.mystery!.firstLoss?.id,first.id);
  assert.equal(restored.judas!.eliminatedDay,2);
  assert.ok(dailyMenu(restored)?.shock);
});
