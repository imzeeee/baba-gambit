import test from 'node:test';
import assert from 'node:assert/strict';
import {startColdroom} from '../src/story/campaign';
import {createConfiguredSeason} from '../src/season/engine';
import {createSeasonConfig,type SeasonMode} from '../src/v2/types';
import {ensureM2} from '../src/m2/engine';
import {visibleColdroomSecrets,type SecretId} from '../src/coldroom/coldroomSecrets';
import {inspectionText} from '../src/coldroom/MysteryInspection';
import {createSaveRecord,emptySaveSlots,parseSaveSlots,serializeSaveSlots,SAVE_SLOT_IDS} from '../src/v2/saves';
import {availableActions,clues,investigate,isFinalEve,menuText,readMystery,redNoteFor,resolveMysteryEnding,signatures,syncMystery,type MysteryAction} from '../src/narrative/coldroomMystery';
import type {SeasonState} from '../src/types/season';
import {useSeasonStore} from '../src/store/useSeasonStore';

function create(mode:SeasonMode='grand_5d',wallet=6) {
  const season=ensureM2(startColdroom(createConfiguredSeason('mystery-test',createSeasonConfig(mode,'pro',231))));
  return syncMystery(undefined,bank(season,wallet,9));
}
function bank(s:SeasonState,human:number,other:number){
  return {...s,players:s.players.map(p=>({...p,pieces:Array.from({length:p.isHuman?human:other},(_,i)=>({
    id:p.id+'-'+i,source:'TRADE' as const,glyphId:'NONE' as const,isFlipped:false,rotation:0 as const
  }))}))};
}
const look=(s:SeasonState,id:SecretId)=>investigate(s,id,'look');
function action(s:SeasonState,id:SecretId,a:MysteryAction){
  const next=look(s,id);
  assert.ok(availableActions(next,id).includes(a),id+' / '+a);
  return investigate(next,id,a);
}
function eve(s:SeasonState){
  const other=s.players.find(p=>!p.isHuman&&p.isAlive)!;
  return syncMystery(s,{...s,day:s.config!.days,phase:'NIGHT_SHIFT',finalStage:'SEMIFINAL',
    players:s.players.map(p=>({...p,isAlive:p.isHuman||p.id===other.id}))});
}
function champion(s:SeasonState):SeasonState{
  return {...s,phase:'SEASON_END',finalStage:'FINAL',championId:s.players.find(p=>p.isHuman)!.id,endReason:'CHAMPION'};
}
for(const mode of ['compact_3d','grand_5d'] as const){
  const [price,threshold,cost]=mode==='compact_3d'?[6,4,2] as const:[10,6,3] as const;
  test(mode+' · all 12 first looks are independent of light, pieces, AP and permanent progress',()=>{
    const start={...create(mode,0),actionPoints:0};
    const entries=visibleColdroomSecrets({stage:0});
    let s=start;
    assert.equal(entries.length,12);
    assert.equal(new Set(clues.map(c=>c.id)).size,12);
    for(const c of clues){
      assert.ok(c.firstLook&&c.redNote&&c.revisitAction);
      s=look(s,c.id);
      assert.equal(look(s,c.id),s);
    }
    assert.equal(s.mystery?.seen.length,12);
    assert.deepEqual(s.mystery?.keys,['KEY_OIL']);
    assert.equal(s.actionPoints,0);assert.equal(s.rngStep,start.rngStep);
    assert.equal(s.players,start.players);
    assert.equal(s.relationships,start.relationships);
    assert.deepEqual(create(mode).mystery?.seen,[]);
  });
  test(mode+' · first loss queues a named menu only on the next day',()=>{
    const s=look(create(mode),'egg_torn_menu'),out=s.players.filter(p=>!p.isHuman)[2];
    const night=syncMystery(s,{...s,phase:'NIGHT_SHIFT',players:s.players.map(p=>p===out?{...p,isAlive:false}:p)});
    assert.equal(menuText(night),'');assert.ok(!night.mystery?.keys.includes('KEY_MENU'));
    const day2=syncMystery(night,{...night,day:2,phase:'PRE_MATCH_SOCIAL'});
    assert.ok(menuText(day2).includes(out.name)&&menuText(day2).includes('NO.'+out.foodNumber));
    assert.match(menuText(day2),/PCS/);
    assert.ok(day2.mystery?.unread.includes('egg_torn_menu'));
    const old=syncMystery(undefined,{...day2,mystery:undefined});
    assert.equal(menuText(old),menuText(day2));
  });
  test(mode+' · price needs '+price+' or a sole lead after day one, never a tied lead',()=>{
    const s=create(mode,price-1);
    assert.deepEqual(syncMystery(s,bank(s,price-1,0)).mystery?.keys,[]);
    const next=syncMystery(s,{...bank(s,price-1,price-1),day:2});
    assert.deepEqual(next.mystery?.keys,[]);
    const first=syncMystery(next,bank(next,4,3));
    assert.equal(first.mystery?.priceAt,4);
    assert.deepEqual(syncMystery(first,bank(first,0,10)).mystery?.keys,['KEY_PRICE']);
    assert.deepEqual(create(mode,price).mystery?.keys,['KEY_PRICE']);
  });
  test(mode+' · poster requires napkin, amendment survives either acquisition order and marks old clues unread',()=>{
    let s=look(create(mode,price-1),'egg_rule_poster');
    assert.equal(investigate(s,'egg_rule_poster','wipe'),s);
    s=look(s,'egg_alliance_napkin');
    assert.ok(s.mystery!.unread.includes('egg_rule_poster'));
    assert.match(redNoteFor(s,'egg_rule_poster'),/油圈/);
    const wipe=action(s,'egg_rule_poster','wipe');
    assert.equal(wipe.mystery!.revised,false);
    const revised=syncMystery(wipe,bank(wipe,10,3));
    assert.equal(revised.mystery?.revised,true);
    const read=investigate(revised,'egg_rule_poster','read');
    assert.deepEqual(syncMystery(read,read).mystery?.unread,[]);
    const second=action(look(create(mode,10),'egg_alliance_napkin'),'egg_rule_poster','wipe');
    assert.equal(second.mystery?.revised,true);
    assert.equal(investigate(second,'egg_rule_poster','wipe'),second);
  });
  test(mode+' · SOL-12 requires '+threshold+', costs '+cost+' once and leaves existing counter ids untouched',()=>{
    const s=look(create(mode,threshold-1),'egg_vent_draft');
    assert.ok(inspectionText(s,'egg_vent_draft','').includes('亮 '+threshold+' 枚，再留下 '+cost+' 枚'));
    assert.equal(investigate(s,'egg_vent_draft','buy'),s);
    for(const n of [threshold,10]){
      const before=create(mode,n),next=action(before,'egg_vent_draft','buy');
      assert.deepEqual(next.players.find(p=>p.isHuman)!.pieces,before.players.find(p=>p.isHuman)!.pieces.slice(0,-cost));
      assert.ok(next.log.at(-1)?.includes('交付 '+cost+' 匹斯'));
      assert.equal(investigate(next,'egg_vent_draft','buy'),next);
      assert.equal(next.actionPoints,before.actionPoints);
      assert.ok(next.mystery?.keys.includes('KEY_SOL12'));
    }
  });
  test(mode+' · only the two-seat semifinal night opens safe sprouting, A/C require victory',()=>{
    const s=action(action(create(mode,10),'egg_vent_draft','buy'),'egg_damp_soil','lift');
    const last=eve(s);
    assert.ok(isFinalEve(last));assert.equal(isFinalEve({...last,finalStage:'NONE'}),false);
    const early=action(s,'egg_damp_soil','sprout');
    assert.ok(early.players.some(p=>!p.isHuman&&p.memory.trustTowardPlayer===-35));
    assert.equal(investigate(eve(early),'egg_damp_soil','sprout').mystery?.sprout,'early');
    assert.equal(resolveMysteryEnding(champion(early)),'A');
    const timely=action(last,'egg_damp_soil','sprout');
    assert.deepEqual(timely.relationships,last.relationships);
    assert.equal(resolveMysteryEnding(timely),undefined);
    assert.equal(resolveMysteryEnding({...champion(timely),championId:null}),undefined);
    assert.equal(resolveMysteryEnding(champion(timely)),'C');
  });
  test(mode+' · B requires knowledge, evidence and the final night, and cannot coexist with C',()=>{
    const s=action(look(create(mode,10),'egg_alliance_napkin'),'egg_rule_poster','wipe');
    const paper=action(s,'egg_market_scale','pry');
    assert.deepEqual(paper.mystery!.evidence,['scale']);
    const target='egg_claw_shadow';
    assert.equal(availableActions(look(eve(paper),target),target).includes('report'),false);
    const ready=action(look(paper,target),'egg_vent_draft','buy');
    assert.equal(investigate(ready,target,'report'),ready);
    const end=action(eve(ready),target,'report');
    assert.equal(end.phase,'SEASON_END');assert.equal(end.championId,null);
    assert.equal(resolveMysteryEnding(end),'B');
    const sprout=action(action(eve(ready),'egg_damp_soil','lift'),'egg_damp_soil','sprout');
    assert.equal(investigate(sprout,target,'report'),sprout);
  });
}
test('three stage whispers are heard once each and accumulate in the note',()=>{
  const id='egg_claw_shadow';
  const first=action(create(),id,'listen');
  assert.equal(investigate(first,id,'listen'),first);
  const second=action({...first,day:2},id,'listen');
  const third=action(eve(second),id,'listen');
  assert.deepEqual(third.mystery!.heard,[0,1,2]);
  assert.match(redNoteFor(third,id),/九号.*粗烹.*八号门/);
});
test('napkin refreshes only from day two after pickup, without squad goal, target or intention',()=>{
  const s=create(),npcs=s.players.filter(p=>!p.isHuman);
  const dayWithSquad=(day:number,a:number)=>({...s,day,m2:{...s.m2!,day,npcSquads:[{
    id:'a',leaderId:npcs[a].id,members:npcs.slice(a,a+2).map(p=>p.id),day,
    goal:'vote_split' as const,targetId:npcs[2].id,roomId:'hall' as const,discovered:false
  }]}});
  const id='egg_alliance_napkin';
  const first=investigate(look(dayWithSquad(1,0),id),id,'read');
  assert.equal(signatures(first),'');
  assert.equal(signatures(dayWithSquad(2,0)),'');
  const second=syncMystery(first,{...dayWithSquad(2,0),mystery:first.mystery});
  assert.ok(signatures(second).includes(npcs[0].name)&&signatures(second).includes(npcs[1].name));
  assert.ok(!signatures(second).includes(npcs[2].name));assert.doesNotMatch(signatures(second),/vote_split/);
  assert.ok(second.mystery?.unread.includes(id));
  assert.doesNotMatch(signatures({...second,day:3}),/今日同签/);
  const third=syncMystery(second,{...dayWithSquad(3,3),mystery:second.mystery});
  assert.ok(signatures(third).includes(npcs[3].name)&&!signatures(third).includes(npcs[0].name));
});
test('same-day reload and duplicate pickup cannot grant multiple copies of a key',()=>{
  const s=look(create(),'egg_alliance_napkin');
  const recovered=look({...s,mystery:readMystery({keys:['KEY_OIL']})},'egg_alliance_napkin');
  assert.deepEqual(recovered.mystery?.keys,['KEY_OIL']);
  assert.deepEqual(syncMystery(undefined,recovered).mystery?.keys,['KEY_OIL']);
});
test('save slots migrate old records without granting inventory, preserve red notes and one-time fees',()=>{
  const base=create(),slots=emptySaveSlots(),paid=action(base,'egg_vent_draft','buy');
  for(const [i,slot] of SAVE_SLOT_IDS.entries()){
    const season=i%2?paid:{...base,mystery:undefined};
    slots[slot]=createSaveRecord(slot,{season,runtimeSnapshots:{},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:4});
  }
  const loaded=parseSaveSlots(serializeSaveSlots(slots));
  assert.ok(!loaded.notice,loaded.notice??'');
  for(const [i,slot] of SAVE_SLOT_IDS.entries()){
    const s=loaded.slots[slot]!.snapshot.season;
    assert.deepEqual(s.mystery,i%2?paid.mystery:readMystery());
    assert.deepEqual(s.players.map(p=>p.pieces),(i%2?paid:base).players.map(p=>p.pieces));
  }
});
test('pure mode, completed campaigns and malformed discovery lists grant no actions',()=>{
  const base=create();
  const pure={...base,config:{...base.config!,playMode:'pure' as const}};
  for(const s of [pure,champion(base)])assert.equal(look(s,'egg_alliance_napkin'),s);
  assert.deepEqual(readMystery({seen:['x' as SecretId],keys:['x' as never]}).seen,[]);
});
test('night report through the campaign store rejects stale clicks and archives B exactly once without a champion',()=>{
  const previous=useSeasonStore.getState();
  const receipt=action(look(create('compact_3d',10),'egg_alliance_napkin'),'egg_rule_poster','wipe');
  const evidence=action(receipt,'egg_market_scale','pry');
  const ready=look(look(eve(evidence),'egg_vent_draft'),'egg_claw_shadow');
  try{
    useSeasonStore.setState({season:ready,loadEpoch:123,debugSession:false,hasRun:true});
    const submit=(epoch:number)=>useSeasonStore.getState().investigate('egg_claw_shadow','report',epoch);
    submit(122);
    assert.equal(useSeasonStore.getState().season,ready);
    submit(123);
    const {season,error}=useSeasonStore.getState();
    assert.equal(error,null);
    assert.equal(season.phase,'SEASON_END');
    assert.equal(season.championId,null);
    assert.ok(season.storyState!.unlockedStoryNodes.includes('mystery_inspector'));
    assert.equal(season.storyState!.unlockedStoryNodes.includes('victory'),false);
    submit(123);
    assert.equal(useSeasonStore.getState().season,season);
  }finally{useSeasonStore.setState(previous,true);}
});
test('post-season piece grants cannot retroactively replace a settled ending',()=>{
  const before=create('grand_5d',5);
  const after=syncMystery(before,champion(bank(before,14,0)));
  assert.equal(after.mystery!.keys.includes('KEY_PRICE'),false);
  assert.equal(resolveMysteryEnding(after),undefined);
});
