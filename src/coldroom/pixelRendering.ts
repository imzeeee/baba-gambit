import type {Point} from './coldroomMap';
/** Pure render math. No rule state, RNG, private cards or exact cognition enters here. */
export const PIXEL_SCENE_WIDTH=960,PIXEL_SCENE_HEIGHT=540;
export const PIXEL_TABLE_BASELINE=414;
export interface PixelStageRect {width:number;height:number;viewX:number;viewWidth:number;scale:number}
export function pixelStageRect(width:number,height:number,focusX:number):PixelStageRect {
 const w=Number.isFinite(width)&&width>0?width:960,h=Number.isFinite(height)&&height>0?height:540;
 if(w>=700){const scale=Math.min(w/960,h/540);return {width:960*scale,height:540*scale,viewX:0,viewWidth:960,scale};}
 const scale=h/540,viewWidth=Math.min(960,w/scale),viewX=Math.max(0,Math.min(960-viewWidth,focusX-viewWidth/2));
 return {width:viewWidth*scale,height:h,viewX,viewWidth,scale};
}
export function projectPixelPoint(point:Point,stage:PixelStageRect):Point{return{x:(point.x-stage.viewX)*stage.scale,y:point.y*stage.scale};}
export function unprojectPixelPoint(point:Point,stage:PixelStageRect):Point{return{x:point.x/stage.scale+stage.viewX,y:point.y/stage.scale};}
export function pixelDustAt(index:number,time:number,reduced=false):Point{return{x:(index*137.7+(reduced?0:time*3.1))%940+10,y:130+(index*43.1+(reduced?0:time*1.35))%365};}
export function pixelDepthOrder(entries:readonly{id:string;footY:number}[]):string[]{return [...entries].sort((a,b)=>a.footY-b.footY||a.id.localeCompare(b.id)).map(e=>e.id);}

export const PIXEL_TABLE_ART_WIDTH=168;
export function pixelDoorPrompt(room?:import('./coldroomMap').ColdroomRoomId):string {return room==='central_hall'?'[E] 返回大厅':room==='potato_box'?'[E] 进储物纸箱':room==='shelf_alcove'?'[E] 进货架暗角':room==='waiting_room'?'[E] 进候场小黑屋':room==='kitchen_door'?'[E] 去后厨门':'[E] 进门';}
export function pixelKitchenGlow(room:import('./coldroomMap').ColdroomRoomId,stage:0|1|2){return stage===2&&(room==='central_hall'||room==='kitchen_door')?{x:room==='central_hall'?700:480,y:260,radius:112}:null;}
