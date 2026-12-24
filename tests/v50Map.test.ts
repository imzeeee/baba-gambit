import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {archiveProgress,INGREDIENTS,selectZone} from '../src/v50/archiveData';
import {hotspotStyle,onPlate,parseFloorPlan,storyMarker,ZONE_IDS,ZONE_NAMES,zoneCode} from '../src/v50/mapData';
import {readColdroomLibrary,observeColdroom} from '../src/story/library';
import {createConfiguredSeason} from '../src/season/engine';
import {createSeasonConfig} from '../src/v2/types';
import {startColdroom} from '../src/story/campaign';
const raw=JSON.parse(readFileSync('public/art/map/map-hotspots.json','utf8'));
const plan=parseFloorPlan(raw);
const empty={library:readColdroomLibrary(null),chefUnlocked:false,trueEnding:false};

for(const [index,id] of ZONE_IDS.entries()){
  test('B1 plate, keyboard, neighbors and destination '+id,()=>{
    const r=plan.rooms.find(room=>room.id===id)!;
    assert.equal(r.code,zoneCode(id));
    assert.equal(r.name,ZONE_NAMES[id]);
    const style=hotspotStyle(r);
    assert.equal(parseFloat(style.width),r.bbox.width*100);
    assert.equal(parseFloat(style.top),r.bbox.y*100);
    assert.match(style.clipPath,/^polygon\(/);
    assert.ok(r.bbox.height*740*294/1200>=44);
    assert.equal(selectZone('Z02_screening',String(index+1)),id);
    assert.equal(selectZone(id,'ArrowDown'),ZONE_IDS[(index+1)%7]);
    assert.equal(selectZone(id,'ArrowLeft'),ZONE_IDS[(index+6)%7]);
    assert.equal(archiveProgress(empty).cards[id].action,['stories','start','modes','challenge','receipts','stickers','sealed'][index]);
    for(const other of r.neighbors){
      const door=plan.doors.find(d=>d.rooms.includes(id)&&d.rooms.includes(other))!;
      assert.ok(door&&!door.exterior);
      assert.ok(plan.rooms.find(room=>room.id===other)!.neighbors.includes(id));
      for(const {bbox} of plan.rooms.filter(room=>door.rooms.includes(room.id))){
        const [x,y]=door.center;
        assert.ok(x>=bbox.x-1e-7&&x<=bbox.x+bbox.width+1e-7);
        assert.ok(y>=bbox.y-1e-7&&y<=bbox.y+bbox.height+1e-7);
      }
    }
  });
  test('B1 single story pin stays within '+id+' and clear of its printed number',()=>{
    const {bbox,label}=plan.rooms.find(room=>room.id===id)!;
    const [x,y]=storyMarker(plan,id);
    const [cx,cy]=onPlate(label);
    assert.equal(x,cx);
    assert.ok(x-24>bbox.x*1200&&x+24<(bbox.x+bbox.width)*1200);
    assert.ok(y-24>bbox.y*740&&y+24<cy-22);
  });
}
for(const [index,corrupt] of [
  {viewBox:[0,0,900,900]},{units:'px'},{image:'https://invalid.test/plate.svg'},{rooms:raw.rooms.slice(1)},
  {doors:raw.doors.slice(1)}, {rooms:raw.rooms.map((r:object,i:number)=>i?r:{...r,label:[1.01,.2]})},
  {rooms:raw.rooms.map((r:object,i:number)=>i?r:{...r,polygon:[[0,0],[0,1],[1,1]]})}
].entries())test('B1 rejects malformed map '+index,()=>assert.throws(()=>parseFloorPlan({...raw,...corrupt})));

test('B1 dock has one neighbor through tasting, exterior shutter is not a destination',()=>{
  const dock=plan.rooms.find(room=>room.id==='Z07_dock')!;
  assert.deepEqual(dock.neighbors,['Z06_tasting']);
  assert.deepEqual(plan.doors.filter(d=>d.exterior).map(d=>d.rooms),[['Z07_dock']]);
});
test('B1 archive mirrors save day, five chef modifiers and true ending without granting it',()=>{
  const library=readColdroomLibrary({nodes:['prologue','eliminated','hidden_forgotten_root']});
  const progress=archiveProgress({...empty,autoDay:3,chefUnlocked:true,library});
  assert.equal(progress.cards.Z02_screening.action,'resume');
  assert.match(progress.cards.Z02_screening.stat,/3/);
  assert.match(progress.cards.Z04_duel.stat,/5 \/ 5/);
  assert.equal(progress.scenes,3);
  assert.equal(progress.cleared,false);
  assert.equal(archiveProgress({...empty,trueEnding:true}).cards.Z07_dock.action,'receipts');
  const cleared=readColdroomLibrary({nodes:['prologue','first_blood','mid_pressure','final_eve','victory','eliminated','hidden_uprising']});
  const all=archiveProgress({...empty,library:cleared});
  assert.equal(all.scenes,10);
  assert.equal(all.cards.Z07_dock.action,'finale');
  assert.equal(selectZone('Z01_alley','8'),undefined);
});
test('B1 counts enrolled ingredients once, not unknown IDs or inherited hand ledger seals',()=>{
  const roster=Object.fromEntries([...INGREDIENTS.map(f=>f.id),'unknown'].map(id=>[id,{appearances:2,eliminations:1}]));
  assert.equal(archiveProgress({...empty,library:readColdroomLibrary({roster})}).foods,17);
  assert.equal(archiveProgress(empty).foods,0);
});
test('B1 receipts ignore abandoned runs and legacy missing results, count each ending once',()=>{
  const old=readColdroomLibrary({receipts:['old:entry:human'],roster:{human:{appearances:2,eliminations:1}}});
  const game=startColdroom(createConfiguredSeason('receipts',createSeasonConfig('grand_5d','pro',4907)));
  const started=observeColdroom(old,game);
  assert.equal(archiveProgress({...empty,library:started}).rate,'—');
  const win={...game,phase:'SEASON_END' as const,championId:'human',endReason:'CHAMPION' as const};
  const once=observeColdroom(started,win);
  const both=observeColdroom(observeColdroom(once,win),{...win,runInstanceId:'next',championId:null,endReason:'HUMAN_ELIMINATED'});
  const {wins,losses,rate}=archiveProgress({...empty,library:readColdroomLibrary(JSON.parse(JSON.stringify(both)))});
  assert.deepEqual([wins,losses,rate],[1,1,'50%']);
  assert.deepEqual(old.receipts,['old:entry:human']);
});
