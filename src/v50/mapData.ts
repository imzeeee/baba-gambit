/** Both exported plates use the same top-left, normalized floor coordinates. */
export const ZONE_IDS = ['Z01_alley','Z02_screening','Z03_prep','Z04_duel','Z05_fryer','Z06_tasting','Z07_dock'] as const;
export type ZoneId = typeof ZONE_IDS[number];
export const ZONE_NAMES:Record<ZoneId,string> = {
  Z01_alley:'西侧雨巷', Z02_screening:'特级食材筛选室', Z03_prep:'风味处理区',
  Z04_duel:'强光决斗室', Z05_fryer:'油炸生产线', Z06_tasting:'主厨品鉴室', Z07_dock:'冷链卸货区',
};
export const zoneCode = (id:ZoneId) => 'Z-'+id.slice(1,3);
export type Point=[number,number];
interface Room {
  id:ZoneId;code:string;name:string;polygon:Point[];label:Point;
  bbox:{x:number;y:number;width:number;height:number};neighbors:ZoneId[];
}
export interface FloorPlan {
  image:string;compactImage:string;rooms:Room[];
  doors:{id:string;rooms:ZoneId[];center:Point;exterior?:boolean}[];
}
const unit=(x:number)=>Number.isFinite(x)&&x>=0&&x<=1;
const point=(p:Point)=>Array.isArray(p)&&p.length===2&&p.every(unit);
const close=(a:number,b:number)=>Math.abs(a-b)<1e-7;
function validRoom(r:Room) {
  if(!r||!ZONE_IDS.includes(r.id)||r.code!==zoneCode(r.id)||!r.bbox||!point(r.label)||
    !Array.isArray(r.neighbors)||!r.neighbors.every(id=>ZONE_IDS.includes(id)&&id!==r.id)||
    !Array.isArray(r.polygon)||r.polygon.length<3||!r.polygon.every(point))return false;
  const {x,y,width:w,height:h}=r.bbox;
  const xs=r.polygon.map(p=>p[0]),ys=r.polygon.map(p=>p[1]);
  return w>0 && h>0 && close(x,Math.min(...xs)) && close(y,Math.min(...ys)) &&
    close(x+w,Math.max(...xs))&&close(y+h,Math.max(...ys)) &&
    r.label[0]>=x && r.label[0]<=x+w && r.label[1]>=y && r.label[1]<=y+h;
}
export function parseFloorPlan(raw:unknown):FloorPlan {
  const plan=raw as FloorPlan&{version:number;viewBox:number[];origin:string;units:string};
  if(!plan||plan.version!==1||plan.units!=='normalized'||plan.origin!=='top-left'||
    JSON.stringify(plan.viewBox)!=='[0,0,1200,740]'||plan.image!=='cold-storage-blueprint.svg'||
    plan.compactImage!=='cold-storage-blueprint-compact.svg'||
    !Array.isArray(plan.rooms)||plan.rooms.length!==ZONE_IDS.length||!plan.rooms.every(validRoom)||
    new Set(plan.rooms.map(r=>r.id)).size!==ZONE_IDS.length||!Array.isArray(plan.doors)||
    !plan.doors.every(d=>d&&point(d.center)&&Array.isArray(d.rooms)&&d.rooms.length===(d.exterior?1:2)&&d.rooms.every(id=>ZONE_IDS.includes(id)))||
    !plan.rooms.every(room=>room.neighbors.every(id=>plan.rooms.some(other=>other.id===id&&other.neighbors.includes(room.id))&&
      plan.doors.some(d=>d.rooms.includes(room.id)&&d.rooms.includes(id)))))throw new Error('冷库平面坐标不完整');
  return plan;
}
const pct=(n:number)=>n*100+'%';
export function hotspotStyle({bbox:{x,y,width,height},polygon}:Room) {
  const points=polygon.map(([u,v])=>pct((u-x)/width)+' '+pct((v-y)/height));
  return {left:pct(x),top:pct(y),width:pct(width),height:pct(height),clipPath:'polygon('+points.join(',')+')'};
}
export function onPlate([x,y]:Point):Point {return [x*1200,y*740];}

// Join recorded stops through real thresholds. A pass-through does not unlock a stop.
export function tracePassage(plan:FloorPlan,stops:readonly ZoneId[]):Point[] {
  const room=(id:ZoneId)=>plan.rooms.find(r=>r.id===id)!;
  const points:Point[]=[];
  let last:ZoneId|undefined;
  for(const stop of stops) {
    if(!last)points.push(onPlate(room(stop).label));
    else if(last!==stop) {
      const paths:ZoneId[][]=[[last]],seen=new Set([last]);
      for(const path of paths) {
        const end=path[path.length-1]!;
        if(end===stop) {
          for(let i=1;i<path.length;i++) {
            const door=plan.doors.find(d=>d.rooms.includes(path[i-1]!)&&d.rooms.includes(path[i]!))!;
            points.push(onPlate(door.center),onPlate(room(path[i]!).label));
          }
          break;
        }
        for(const id of room(end).neighbors)if(!seen.has(id)){seen.add(id);paths.push([...path,id]);}
      }
    }
    last=stop;
  }
  return points;
}
