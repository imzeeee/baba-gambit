import {readExploreState,type ColdroomExploreState} from './exploreState';
import {COLDROOM_MAP_REVISION,COLDROOM_ROOMS,getColdroomRoom,nearestColdroomWalkable,type Point,type ColdroomRoomId} from './coldroomMap';
import type {ColdroomNpcPlacement} from './roomPlacement';
import {createSeededRng,shuffle} from '../utils/rng';
import type {SecretId} from './coldroomSecrets';
import {PIXEL_TABLE_BASELINE} from './pixelRendering';
export const PIXEL_ROOM_WIDTH=960,PIXEL_ROOM_HEIGHT=540;
export const PIXEL_FLOOR_BOTTOM=444,PIXEL_NPC_BOTTOM=426,PIXEL_NPC_SPACING=104;
export const PIXEL_NPC_DOOR_ZONE={width:PIXEL_ROOM_WIDTH*.14,height:PIXEL_ROOM_HEIGHT*.16};
export interface PixelLocation {roomId:ColdroomRoomId;position:Point}
export interface PixelDoor {id:string;target:ColdroomRoomId;point:Point;approach:Point;label:string}
export const PIXEL_TABLE={center:{x:480,y:355},rx:86,ry:30,baselineY:PIXEL_TABLE_BASELINE};
export const PIXEL_SECRETS:Record<SecretId,{roomId:ColdroomRoomId;point:Point;approach:Point}>={
 egg_market_scale:{roomId:'potato_box',point:{x:732,y:252},approach:{x:735,y:355}},egg_damp_soil:{roomId:'potato_box',point:{x:226,y:351},approach:{x:315,y:390}},egg_box_mirror:{roomId:'potato_box',point:{x:245,y:276},approach:{x:285,y:370}},
 egg_photo_wall:{roomId:'central_hall',point:{x:467,y:156},approach:{x:462,y:260}},egg_rule_poster:{roomId:'central_hall',point:{x:547,y:150},approach:{x:550,y:265}},
 egg_vent_draft:{roomId:'shelf_alcove',point:{x:530,y:127},approach:{x:530,y:320}},
 // Pin the slip to the crate beside the bench, clear of both arguing actors.
 egg_alliance_napkin:{roomId:'shelf_alcove',point:{x:831,y:273},approach:{x:680,y:390}},
 egg_wall_scratches:{roomId:'waiting_room',point:{x:183,y:206},approach:{x:285,y:350}},egg_lucky_toothpick:{roomId:'waiting_room',point:{x:265,y:329},approach:{x:350,y:370}},
 egg_torn_menu:{roomId:'kitchen_door',point:{x:530,y:314},approach:{x:540,y:370}},egg_claw_shadow:{roomId:'kitchen_door',point:{x:480,y:185},approach:{x:480,y:320}},egg_sprout_memo:{roomId:'central_hall',point:{x:416,y:372},approach:{x:406,y:407}},
};
export const PIXEL_DOORS:Record<ColdroomRoomId,readonly PixelDoor[]>={
 central_hall:[{id:'hall-shelf',target:'shelf_alcove',point:{x:307,y:179},approach:{x:309,y:268},label:'货架暗角'},{id:'hall-kitchen',target:'kitchen_door',point:{x:700,y:178},approach:{x:700,y:268},label:'后厨玻璃门'},{id:'hall-waiting',target:'waiting_room',point:{x:480,y:490},approach:{x:480,y:438},label:'死斗候场小黑屋'},{id:'hall-box',target:'potato_box',point:{x:105,y:247},approach:{x:150,y:312},label:'储物纸箱'}],
 potato_box:[{id:'box-hall',target:'central_hall',point:{x:888,y:315},approach:{x:850,y:375},label:'中央大厅'},{id:'box-waiting',target:'waiting_room',point:{x:480,y:500},approach:{x:480,y:438},label:'死斗候场小黑屋'}],
 shelf_alcove:[{id:'shelf-hall',target:'central_hall',point:{x:480,y:500},approach:{x:480,y:356},label:'中央大厅'}],
 waiting_room:[{id:'waiting-hall',target:'central_hall',point:{x:480,y:475},approach:{x:480,y:368},label:'中央大厅'}],
 kitchen_door:[{id:'kitchen-hall',target:'central_hall',point:{x:480,y:500},approach:{x:480,y:438},label:'中央大厅'}],
};
export function getPixelRoom(roomId:ColdroomRoomId){const top=roomId==='central_hall'?254:300,bottom=roomId==='central_hall'?438:PIXEL_FLOOR_BOTTOM;return {id:roomId,doors:PIXEL_DOORS[roomId],walkbounds:{x:100,y:top,width:770,height:bottom-top}};}
const finite=(p:Point)=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y);
// One source for collision, path segment checks and the live plan. Bounds run
// to the image edges. The two bottom door beams include their inner edges.
type Cutout = readonly [left:number, top:number, right:number, bottom:number];
export const PIXEL_CUTOUTS: Record<ColdroomRoomId, readonly Cutout[]> = {
 central_hall:[[0,0,240,295],[0,382,225,540],[780,368,960,540]],
 potato_box:[[0,0,280,350],[0,410,200,540],[820,415,960,540]],
 shelf_alcove:[[700,0,960,330],[0,405,145,540],[810,410,960,540],[408,370,552,540]],
 waiting_room:[[0,0,260,335],[0,410,190,540],[800,410,960,540],[420,382,540,540]],
 kitchen_door:[[0,410,190,540],[790,410,960,540]]
};
export const TABLE_CLEARANCE = { ...PIXEL_TABLE.center, rx:PIXEL_TABLE.rx+16, ry:PIXEL_TABLE.ry+12 };

export function pixelIsWalkable(roomId:ColdroomRoomId,p:Point):boolean {
 const b=getPixelRoom(roomId).walkbounds;
 if(!finite(p)||p.x<b.x||p.x>b.x+b.width||p.y<b.y||p.y>b.y+b.height)return false;
 if(roomId==='central_hall'){
  const {x,y,rx,ry}=TABLE_CLEARANCE;
  if(((p.x-x)/rx)**2+((p.y-y)/ry)**2<1)return false;
 }
 for(const [left,top,right,bottom] of PIXEL_CUTOUTS[roomId]){
  const beam=left>0 && right<PIXEL_ROOM_WIDTH;
  if(beam ? p.x>=left&&p.x<=right&&p.y>=top&&p.y<=bottom
          : p.x>left&&p.x<right&&p.y>top&&p.y<bottom)return false;
 }
 return true;
}
export function nearestPixelWalkable(room:ColdroomRoomId,p:Point):Point {
 if(pixelIsWalkable(room,p))return{x:p.x,y:p.y};const bounds=getPixelRoom(room).walkbounds;let nearest={x:480,y:420},distance=Infinity;
 for(let y=bounds.y;y<=bounds.y+bounds.height;y+=4)for(let x=100;x<=870;x+=4)if(pixelIsWalkable(room,{x,y})){const d=(x-(finite(p)?p.x:480))**2+(y-(finite(p)?p.y:420))**2;if(d<distance){distance=d;nearest={x,y};}}return nearest;
}
export function movePixelWithCollision(room:ColdroomRoomId,position:Point,dx:number,dy:number):Point {let p=nearestPixelWalkable(room,position);if(!Number.isFinite(dx)||!Number.isFinite(dy))return p;const n=Math.max(1,Math.ceil(Math.max(Math.abs(dx),Math.abs(dy))/3));for(let i=0;i<n;i++){const next={x:p.x+dx/n,y:p.y+dy/n};if(pixelIsWalkable(room,next))p=next;else{const x={x:p.x+dx/n,y:p.y};if(pixelIsWalkable(room,x))p=x;const y={x:p.x,y:p.y+dy/n};if(pixelIsWalkable(room,y))p=y;}}return p;}
/** Analytic segment tests avoid sub-pixel corner cuts between navigation samples. */
function lineClear(room:ColdroomRoomId,a:Point,b:Point){
 if(!pixelIsWalkable(room,a)||!pixelIsWalkable(room,b))return false;
 if(room==='central_hall'){const {rx,ry}=TABLE_CLEARANCE,x=(a.x-TABLE_CLEARANCE.x)/rx,y=(a.y-TABLE_CLEARANCE.y)/ry,dx=(b.x-a.x)/rx,dy=(b.y-a.y)/ry,t=Math.max(0,Math.min(1,-(x*dx+y*dy)/(dx*dx+dy*dy||1)));if((x+dx*t)**2+(y+dy*t)**2<1-1e-10)return false;}
 for(const[left,top,right,bottom]of PIXEL_CUTOUTS[room]){let enter=0,leave=1,possible=true;for(const[p,d,min,max]of[[a.x,b.x-a.x,left,right],[a.y,b.y-a.y,top,bottom]]){if(Math.abs(d)<1e-12){if(p<=min||p>=max){possible=false;break;}}else{const t1=(min-p)/d,t2=(max-p)/d;enter=Math.max(enter,Math.min(t1,t2));leave=Math.min(leave,Math.max(t1,t2));if(enter>=leave-1e-12){possible=false;break;}}}if(possible&&enter<leave-1e-12){const t=(enter+leave)/2,x=a.x+(b.x-a.x)*t,y=a.y+(b.y-a.y)*t;if(x>left&&x<right&&y>top&&y<bottom)return false;}}
 return true;
}
export function findPixelPath(room:ColdroomRoomId,from:Point,to:Point):Point[]{
 const a=nearestPixelWalkable(room,from),b=nearestPixelWalkable(room,to);if(lineClear(room,a,b))return[a,b];const nodes:Point[]=[],bounds=getPixelRoom(room).walkbounds;
 for(let y=bounds.y;y<=bounds.y+bounds.height;y+=12)for(let x=100;x<=868;x+=12)if(pixelIsWalkable(room,{x,y}))nodes.push({x,y});
 const closest=(p:Point)=>nodes.map((n,i)=>({i,d:Math.hypot(n.x-p.x,n.y-p.y)})).sort((a,b)=>a.d-b.d).find(x=>lineClear(room,p,nodes[x.i]))?.i??-1,start=closest(a),end=closest(b);if(start<0||end<0)return[];
 const prev=new Map<number,number>([[start,-1]]),queue=[start],ids=new Map(nodes.map((p,i)=>[`${p.x},${p.y}`,i]));
 for(let n=0;n<queue.length&&!prev.has(end);n++){const id=queue[n],p=nodes[id];for(const[dx,dy]of[[12,0],[-12,0],[0,12],[0,-12]]){const j=ids.get(`${p.x+dx},${p.y+dy}`);if(j!==undefined&&!prev.has(j)&&lineClear(room,p,nodes[j])){prev.set(j,id);queue.push(j);}}}
 if(!prev.has(end))return[];const chain=[b];let cursor=end;while(cursor>=0){chain.push(nodes[cursor]);cursor=prev.get(cursor)!;}chain.push(a);chain.reverse();const out=[chain[0]];
 for(let i=0;i<chain.length-1;){let j=chain.length-1;while(j>i+1&&!lineClear(room,chain[i],chain[j]))j--;out.push(chain[j]);i=j;}return out;
}
export function pixelArrival(from:ColdroomRoomId,to:ColdroomRoomId):Point {if(to==='central_hall')return from==='shelf_alcove'?{x:309,y:290}:from==='kitchen_door'?{x:700,y:290}:from==='potato_box'?{x:175,y:320}:{x:480,y:422};if(to==='shelf_alcove')return{x:480,y:330};if(to==='waiting_room')return{x:480,y:340};if(to==='potato_box')return{x:805,y:390};return{x:480,y:390};}
export function readPixelLocation(explore?:ColdroomExploreState):PixelLocation {const raw=explore?.pixel;if(raw&&COLDROOM_ROOMS.some(r=>r.id===raw.roomId))return{roomId:raw.roomId,position:nearestPixelWalkable(raw.roomId,raw.position)};const normalized=explore?readExploreState(explore,explore.scope):undefined;const room=getColdroomRoom(normalized?.position??{x:288,y:864})??COLDROOM_ROOMS.find(r=>r.id==='potato_box')!;return{roomId:room.id,position:nearestPixelWalkable(room.id,{x:480,y:410})};}
export function withPixelLocation(explore:ColdroomExploreState,pixel:PixelLocation):ColdroomExploreState {const location={roomId:pixel.roomId,position:nearestPixelWalkable(pixel.roomId,pixel.position)},room=COLDROOM_ROOMS.find(r=>r.id===location.roomId)!;const projected={x:room.bounds.x+room.bounds.width*location.position.x/960,y:room.bounds.y+room.bounds.height*(location.position.y-270)/270};const position=nearestColdroomWalkable(projected);return{...explore,mapRevision:COLDROOM_MAP_REVISION,pixel:location,position,revealedRooms:explore.revealedRooms.includes(location.roomId)?explore.revealedRooms:[...explore.revealedRooms,location.roomId]};}
export function pixelNpcExclusionZones(room:ColdroomRoomId):readonly{center:Point;width:number;height:number}[]{return [...PIXEL_DOORS[room].flatMap(d=>[d.point,d.approach]),...COLDROOM_ROOMS.map(from=>pixelArrival(from.id,room))].map(center=>({center,width:PIXEL_NPC_DOOR_ZONE.width,height:PIXEL_NPC_DOOR_ZONE.height}));}
export function isPixelNpcSpawn(room:ColdroomRoomId,p:Point):boolean {return p.y<=PIXEL_NPC_BOTTOM&&pixelIsWalkable(room,p)&&pixelNpcExclusionZones(room).every(z=>Math.abs(p.x-z.center.x)>z.width/2||Math.abs(p.y-z.center.y)>z.height/2);}
const COMPOSED_SLOTS:Record<ColdroomRoomId,readonly Point[]>={
 central_hall:[{x:440,y:280},{x:565,y:282},{x:310,y:374},{x:630,y:368},{x:300,y:420},{x:670,y:414},{x:810,y:326},{x:120,y:395},{x:480,y:270},{x:600,y:420}],
 potato_box:[{x:340,y:322},{x:530,y:326},{x:660,y:360},{x:260,y:405},{x:615,y:420}],
 shelf_alcove:[{x:215,y:355},{x:675,y:380},{x:800,y:397},{x:280,y:426},{x:600,y:320}],
 waiting_room:[{x:300,y:340},{x:660,y:330},{x:245,y:402},{x:735,y:400},{x:350,y:425},{x:610,y:418},{x:530,y:305},{x:815,y:330}],
 kitchen_door:[{x:250,y:345},{x:680,y:338},{x:315,y:420},{x:650,y:412},{x:790,y:370}],
};
export function placePixelNpcs(base:readonly ColdroomNpcPlacement[],seed:number|string,round=0):ColdroomNpcPlacement[]{
 const out:ColdroomNpcPlacement[]=[];
 for(const room of COLDROOM_ROOMS){const members=base.filter(x=>x.roomId===room.id).sort((a,b)=>a.id.localeCompare(b.id));
  const pair=members.filter(p=>p.banterId);for(const[i,p]of pair.entries())out.push({...p,position:{x:600+i*140,y:350}});
  const overflow:Point[]=[],bounds=getPixelRoom(room.id).walkbounds;for(let y=bounds.y+6;y<=PIXEL_NPC_BOTTOM;y+=20)for(let x=120;x<=850;x+=32){const p={x,y:y+((x/32)%3)*2};if(isPixelNpcSpawn(room.id,p))overflow.push(p);}
  for(const p of members.filter(p=>!p.banterId)){const rng=createSeededRng(`pixel-place:${seed}:${round}:${room.id}:${p.id}`),candidates=[...shuffle(COMPOSED_SLOTS[room.id].filter(p=>isPixelNpcSpawn(room.id,p)),rng),...shuffle(overflow,rng)];
   const position=candidates.find(pos=>out.filter(x=>x.roomId===room.id).every(other=>Math.hypot(pos.x-other.position.x,pos.y-other.position.y)>=PIXEL_NPC_SPACING));
   if(position)out.push({...p,position:{...position}});else throw Error(`冷库站位容量不足：${room.id}`);
  }
 }
 return out;
}

/** Stop beside the speaker instead of placing the player on the same feet. */
export function pixelNpcApproach(room:ColdroomRoomId,npc:Point,player:Point,others:readonly Point[]=[]):Point {
 const distance=Math.hypot(player.x-npc.x,player.y-npc.y);if(distance>=58&&distance<=100&&pixelIsWalkable(room,player))return{...player};
 const candidates=Array.from({length:16},(_,i)=>({x:npc.x+Math.cos(i*Math.PI/8)*72,y:npc.y+Math.sin(i*Math.PI/8)*72})).filter(p=>pixelIsWalkable(room,p)&&others.every(o=>Math.hypot(o.x-p.x,o.y-p.y)>=55));
 return candidates.sort((a,b)=>Math.hypot(a.x-player.x,a.y-player.y)-Math.hypot(b.x-player.x,b.y-player.y))[0]??nearestPixelWalkable(room,{x:npc.x+72,y:npc.y});
}
