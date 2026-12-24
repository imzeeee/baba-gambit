import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {COLDROOM_ROOMS,type Point} from '../src/coldroom/coldroomMap';
import {readExploreState} from '../src/coldroom/exploreState';
import {pixelIsWalkable,movePixelWithCollision,pixelArrival,PIXEL_DOORS,readPixelLocation,withPixelLocation,TABLE_CLEARANCE} from '../src/coldroom/pixelRooms';
import {doorTransform,FLOOR_VIEW,floorContour,placeFootPin} from '../src/coldroom/pixelPlan';
import {motionBlocked,keyboardDirection,facingAfterStep,type PixelMotion} from '../src/coldroom/pixelMotion';

const inputs={target:null,secret:null,journal:false,stickers:false,settings:false,banter:null,transitioning:false};
function mockPin(room:string) {
 const attrs:Record<string,string>={};
 const pin={dataset:{room},setAttribute:(key:string,value:string)=>{attrs[key]=value;},
  querySelector:()=>({setAttribute:(_:string,v:string)=>{attrs.arrow=v;}})} as unknown as SVGGElement;
 return {pin,attrs};
}
function inside(poly:Point[],x:number,y:number){
 let result=false;
 for(let i=0,j=poly.length-1;i<poly.length;j=i++){
  const a=poly[i],b=poly[j];
  if((a.y>y)!==(b.y>y)&&x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x)result=!result;
 }
 return result;
}
const [left,top,w,h]=FLOOR_VIEW.split(' ').map(Number);
test('arrow tip and ink stroke clear both edges at the outermost legal feet',()=>{
 const tipAndStroke=67+4;
 assert.ok(100-tipAndStroke>=left && 870+tipAndStroke<=left+w);
});
const expected=[110154,92025,93132,106015,97945];
for(const [index,{id}] of COLDROOM_ROOMS.entries()){
 test('map contour follows collision not bitmap · '+id,()=>{
  const polygon=floorContour(id);
  assert.ok(polygon.every(p=>p.x>=left&&p.x<=left+w&&p.y>=top&&p.y<=top+h));
  let count=0;
  for(let y=250;y<=450;y++)for(let x=95;x<=875;x++){
   if(pixelIsWalkable(id,{x,y}))count++;
   const u=x+.5,v=y+.5;
   const desk=id==='central_hall' && ((u-480)/102)**2+((v-355)/42)**2<1;
   assert.equal(inside(polygon,u,v)&&!desk,pixelIsWalkable(id,{x:u,y:v}));
  }
  assert.equal(count,expected[index]);
  assert.deepEqual(TABLE_CLEARANCE,{x:480,y:355,rx:102,ry:42});
 });
 test('stop, serialize and resume exact feet · '+id,()=>{
  const value={roomId:id,position:{x:352.1234,y:353.6567}};
  const checkpoint=withPixelLocation(readExploreState(undefined,'save'),value);
  const restored=readPixelLocation(readExploreState(JSON.parse(JSON.stringify(checkpoint)),'save'));
  assert.deepEqual(restored,value);
  const {pin,attrs}=mockPin(id);
  placeFootPin(pin,{...restored,facing:'right'});
  assert.equal(attrs.transform,'translate(352.1234 353.6567)');
  assert.equal(pin.dataset.facing,'right');
 });
 for(const door of PIXEL_DOORS[id])test('door shows exact trigger and rebinds only after crossing · '+door.id,()=>{
  const p=door.approach;
  assert.ok(doorTransform(door).startsWith(`translate(${p.x} ${p.y})`));
  assert.ok(pixelIsWalkable(id,p));
  const before=mockPin(id),after=mockPin(door.target);
  const pose:PixelMotion={roomId:id,position:p,moving:true,facing:'left'};
  placeFootPin(before.pin,pose);
  pose.roomId=door.target;
  pose.position=pixelArrival(id,door.target);
  assert.ok(pixelIsWalkable(door.target,pose.position));
  placeFootPin(before.pin,pose);
  assert.equal(before.attrs.transform,`translate(${p.x} ${p.y})`);
  placeFootPin(after.pin,pose);
  assert.equal(after.attrs.transform,`translate(${pose.position.x} ${pose.position.y})`);
 });
}
test('nine directed thresholds include the one-way box shortcut',()=>{
 assert.equal(Object.values(PIXEL_DOORS).flat().length,9);
 assert.ok(PIXEL_DOORS.potato_box.some(d=>d.target==='waiting_room'));
 assert.ok(!PIXEL_DOORS.waiting_room.some(d=>d.target==='potato_box'));
});
test('both plan sizes allow uninterrupted movement to the wall and back',()=>{
 const pose:PixelMotion={roomId:'potato_box',position:{x:120,y:375},facing:'left',moving:true};
 const {pin,attrs}=mockPin(pose.roomId);
 for(const [i,key] of ['a','a','a','d','d','d'].entries()){
  const panels={...inputs,mapOpen:i%2===0};
  assert.equal(motionBlocked(panels),false);
  const from=pose.position,axis=keyboardDirection(new Set([key]));
  pose.position=movePixelWithCollision(pose.roomId,from,axis.x*10,0);
  pose.facing=facingAfterStep(pose.facing,pose.position.x-from.x);
  placeFootPin(pin,pose);
  assert.equal(attrs.transform,`translate(${[110,100,100,110,120,130][i]} 375)`);
  assert.equal(pin.dataset.facing,i<3?'left':'right');
  assert.equal(attrs.arrow,i<3?'scale(-1 1)':'scale(1 1)');
 }
 for(const key of Object.keys(inputs))assert.equal(motionBlocked({...inputs,[key]:true}),true);
});
test('room frame uses a shared live reference without a story graph or React position setters',()=>{
 const source=(file:string)=>readFileSync(new URL('../src/coldroom/'+file,import.meta.url),'utf8');
 const scene=source('ColdroomExploreView.tsx');
 assert.doesNotMatch(scene,/SeasonLocation|v50\/location|setExplore\(|setFacing\(|setMoving\(/);
 assert.doesNotMatch(source('PixelCanvasRoom.tsx').split('const draw=')[1].split('return <div')[0],/setRect\(/);
 assert.doesNotMatch(source('PixelMiniMap.tsx'),/requestAnimationFrame|setInterval|showModal/);
});
