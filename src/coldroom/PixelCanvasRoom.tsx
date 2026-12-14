import {useEffect,useRef,useState} from 'react';
import {getFoodPreset} from '../story/foodRoster';
import {parseFoodNumber} from '../story/FoodPortrait';
import {assetUrl,ROOM_ASSETS,SPRITE_ASSETS,TABLE_ASSET} from './pixelAssets';
import {pixelStageRect,projectPixelPoint,unprojectPixelPoint,pixelDustAt,pixelDepthOrder,PIXEL_TABLE_BASELINE,PIXEL_TABLE_ART_WIDTH,pixelDoorPrompt,pixelKitchenGlow} from './pixelRendering';
import type {Point,ColdroomRoomId} from './coldroomMap';
import type {BackgroundId} from '../v32/backgrounds';
export interface CanvasActor {id:string;name:string;position:Point;emotion?:string;banterId?:string}
export interface CanvasTarget {id:string;kind:'npc'|'secret'|'door'|'table'|'stickers'|'banter';point:Point;approach:Point;label:string;targetRoom?:ColdroomRoomId;discovered?:boolean}
export interface PixelCanvasProps {roomId:ColdroomRoomId;position:Point;actors:readonly CanvasActor[];targets:readonly CanvasTarget[];stage:0|1|2;potatoStage:0|1|2;qualityId?:BackgroundId;moving:boolean;facing:'left'|'right';nearId?:string;walkTarget?:Point|null;reducedMotion:boolean;transitioning:boolean;onFloor:(point:Point)=>void;onTarget:(target:CanvasTarget)=>void}
const imageCache=new Map<string,Promise<HTMLImageElement>>();
function loadImage(path:string):Promise<HTMLImageElement>{const url=assetUrl(path);if(!imageCache.has(url))imageCache.set(url,new Promise((resolve,reject)=>{const img=new Image();img.decoding='async';img.onload=()=>resolve(img);img.onerror=()=>{imageCache.delete(url);reject(new Error('无法加载场景资源 '+path));};img.src=url;}));return imageCache.get(url)!;}
const allAssets=()=>[...Object.values(ROOM_ASSETS),...Object.values(SPRITE_ASSETS),TABLE_ASSET];
const numeric=(id:string)=>String(id==='human'?9:parseFoodNumber(getFoodPreset(id)?.number)??9).padStart(2,'0') as keyof typeof SPRITE_ASSETS;
export default function PixelCanvasRoom(props:PixelCanvasProps){
 const host=useRef<HTMLDivElement>(null),canvas=useRef<HTMLCanvasElement>(null),images=useRef(new Map<string,HTMLImageElement>()),latest=useRef(props);latest.current=props;
 const [loaded,setLoaded]=useState(0),[errors,setErrors]=useState<string[]>([]),[rect,setRect]=useState(()=>pixelStageRect(1280,650,props.position.x)),view=useRef(rect),size=useRef({width:1280,height:650}),[hover,setHover]=useState<string|null>(null),hoverRef=useRef<string|null>(null);hoverRef.current=hover;
 useEffect(()=>{let valid=true;const assets=allAssets();for(const asset of assets)void loadImage(asset.path).then(img=>{images.current.set(asset.path,img);if(valid)setLoaded(n=>n+1);}).catch(e=>{if(valid)setErrors(x=>[...x,String(e)]);});return()=>{valid=false;};},[]);
 useEffect(()=>{const element=host.current;if(!element)return;const update=()=>{size.current={width:element.clientWidth,height:element.clientHeight};const r=pixelStageRect(size.current.width,size.current.height,latest.current.position.x);view.current=r;setRect(r);};const observer=new ResizeObserver(update);observer.observe(element);update();return()=>observer.disconnect();},[]);
 useEffect(()=>{let frame=0,last=0;const draw=(ms:number)=>{
  const current=latest.current,t=ms/1000,dt=Math.min(.05,last?(ms-last)/1000:1/60);last=ms;
  const desired=pixelStageRect(size.current.width,size.current.height,current.position.x),alpha=current.reducedMotion?1:1-Math.exp(-dt*12),r={...desired,viewX:view.current.viewX+(desired.viewX-view.current.viewX)*alpha};
  if(Math.abs(r.viewX-view.current.viewX)>.08||r.width!==view.current.width||r.height!==view.current.height){view.current=r;setRect(r);}else r.viewX=view.current.viewX;
  const el=canvas.current,ctx=el?.getContext('2d');if(!el||!ctx){frame=requestAnimationFrame(draw);return;}
  const dpr=Math.min(2,devicePixelRatio||1),cw=Math.max(1,Math.round(r.width*dpr)),ch=Math.max(1,Math.round(r.height*dpr));if(el.width!==cw||el.height!==ch){el.width=cw;el.height=ch;}
  ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';ctx.clearRect(0,0,el.width,el.height);ctx.setTransform(dpr*r.scale,0,0,dpr*r.scale,-r.viewX*dpr*r.scale,0);ctx.imageSmoothingEnabled=false;ctx.fillStyle='#1B1412';ctx.fillRect(r.viewX,0,r.viewWidth,540);
  const bg=images.current.get(ROOM_ASSETS[current.roomId].path);if(bg)ctx.drawImage(bg,0,0,960,540);
  // Ground-only cues never cover a face or reveal a private decision.
  if(current.walkTarget){ctx.strokeStyle='#C7A56D';ctx.lineWidth=1.4;ctx.globalAlpha=.45;ctx.beginPath();ctx.ellipse(current.walkTarget.x,current.walkTarget.y,10,5,0,0,Math.PI*2);ctx.stroke();ctx.globalAlpha=1;}
  for(const door of current.targets.filter(x=>x.kind==='door')){ctx.fillStyle='#C7A56D';ctx.globalAlpha=.2;ctx.fillRect(door.approach.x-14,door.approach.y-2,28,3);ctx.globalAlpha=1;}
  const actors:CanvasActor[]=[...current.actors,{id:'human',name:'NO.09',position:current.position}],items=actors.map(a=>({id:a.id,footY:a.position.y}));
  if(current.roomId==='central_hall')items.push({id:'main_table',footY:PIXEL_TABLE_BASELINE});
  const order=pixelDepthOrder(items);el.dataset.depthOrder=order.join(',');
  for(const id of order){
   if(id==='main_table'){const img=images.current.get(TABLE_ASSET.path);if(img){const width=PIXEL_TABLE_ART_WIDTH,height=width*TABLE_ASSET.height/TABLE_ASSET.width;ctx.drawImage(img,480-width*TABLE_ASSET.footX/TABLE_ASSET.width,PIXEL_TABLE_BASELINE-height*TABLE_ASSET.footY/TABLE_ASSET.height,width,height);}continue;}
   const actor=actors.find(a=>a.id===id)!,asset=SPRITE_ASSETS[numeric(id)],img=images.current.get(asset.path);if(!img)continue;
   const p=actor.position,height=id==='human'?83:78,width=height*asset.width/asset.height,bob=current.reducedMotion?0:id==='human'&&current.moving?Math.sin(t*16)*1.7:Math.sin(t*2.2+numeric(id).length)*.65;
   ctx.fillStyle='#1B1412';ctx.globalAlpha=.32;ctx.beginPath();ctx.ellipse(p.x,p.y+1,width*.38,5.5,0,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;
   const near=current.nearId===id||hoverRef.current===id;
   if(near){ctx.strokeStyle='#DBB777';ctx.lineWidth=1.5;ctx.beginPath();ctx.ellipse(p.x,p.y,Math.max(18,width*.47),7,0,0,Math.PI*2);ctx.stroke();}
   const partner=current.actors.find(a=>actor.banterId&&a.id!==id&&a.banterId===actor.banterId),left=id==='human'?current.facing==='left':Math.abs(p.x-current.position.x)<100&&Math.abs(p.y-current.position.y)<70?current.position.x<p.x:partner?partner.position.x<p.x:false;
   ctx.save();ctx.translate(Math.round(p.x),Math.round(p.y+bob));if(left)ctx.scale(-1,1);
   const footX=asset.footX/asset.width*width,footY=asset.footY/asset.height*height;
   if(id==='human'&&current.moving&&!current.reducedMotion)ctx.rotate(Math.sin(t*16)*.025);
   ctx.drawImage(img,-footX,-footY,width,height);ctx.restore();
   if(id==='human'){
    if(current.potatoStage>0){ctx.globalAlpha=current.potatoStage===1?.12:.17;ctx.fillStyle='#6DAA7B';ctx.beginPath();ctx.ellipse(p.x,p.y-height*.7,18,14,0,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;}
    if(current.potatoStage===2){ctx.fillStyle='#77B94C';ctx.fillRect(p.x-1,p.y-height-10,3,14);ctx.fillStyle='#9FC86C';ctx.fillRect(p.x-9,p.y-height-12,8,4);ctx.fillRect(p.x+2,p.y-height-9,8,4);}
    if(current.qualityId==='forensic_auditor'){ctx.fillStyle='#69503B';ctx.fillRect(p.x-width*.25,p.y-height*.3,3,3);ctx.fillRect(p.x-width*.15,p.y-height*.24,3,2);}
    if(current.qualityId==='debt_broker'){ctx.fillStyle='#AD4F3E';ctx.fillRect(p.x+width*.22,p.y-height*.35,9,6);ctx.fillStyle='#E8D8B6';ctx.fillRect(p.x+width*.25,p.y-height*.33,5,1);}
    if(current.qualityId==='insolvency_risk'){ctx.fillStyle='#CCB694';ctx.fillRect(p.x-width*.3,p.y-height*.36,10,4);ctx.fillStyle='#826D59';ctx.fillRect(p.x-width*.23,p.y-height*.39,2,8);}
   }
   if(actor.emotion==='sweat'||actor.emotion==='tilt'){ctx.fillStyle='#9DB9AD';ctx.fillRect(p.x+width*.32,p.y-height*.75,3,6);}
  }
  for(const target of current.targets){if(target.kind==='secret'&&!target.discovered){const visible=current.reducedMotion||Math.sin(t*1.6+target.point.x)>.25;if(visible){ctx.fillStyle='#FFE0A1';ctx.globalAlpha=.94;ctx.fillRect(target.point.x-4,target.point.y-1,9,2);ctx.fillRect(target.point.x-1,target.point.y-4,2,9);ctx.globalAlpha=.35;ctx.fillRect(target.point.x-3,target.point.y-3,6,6);ctx.globalAlpha=1;}}
   if(target.kind==='banter'){ctx.fillStyle='#37251F';ctx.fillRect(target.point.x-28,target.point.y-11,56,20);ctx.strokeStyle='#B99761';ctx.strokeRect(target.point.x-28,target.point.y-11,56,20);ctx.fillStyle='#E4C17C';ctx.font='10px "Microsoft YaHei", sans-serif';ctx.textAlign='center';ctx.fillText('ϟ 争执中',target.point.x,target.point.y+3);}
  }
  // Twenty fixed decorative motes; no game PRNG or save mutation.
  ctx.fillStyle='#D9BB79';for(let i=0;i<20;i++){const p=pixelDustAt(i,t,current.reducedMotion);ctx.globalAlpha=.11+(i%3)*.035;ctx.fillRect(Math.round(p.x),Math.round(p.y),i%4?1:2,1);}ctx.globalAlpha=1;
  if(current.stage>=1){ctx.fillStyle='#D5DDD0';ctx.globalAlpha=.03;ctx.fillRect(0,0,960,540);ctx.globalAlpha=1;}
  const light=pixelKitchenGlow(current.roomId,current.stage);if(light){const glow=ctx.createRadialGradient(light.x,light.y,0,light.x,light.y,light.radius);glow.addColorStop(0,'rgba(122,181,143,.12)');glow.addColorStop(1,'rgba(122,181,143,0)');ctx.fillStyle=glow;ctx.fillRect(light.x-light.radius,light.y-light.radius,light.radius*2,light.radius*2);}
  const vignette=ctx.createRadialGradient(480,310,180,480,310,600);vignette.addColorStop(0,'rgba(27,20,18,0)');vignette.addColorStop(1,current.stage===0?'rgba(27,20,18,.13)':'rgba(27,20,18,.26)');ctx.fillStyle=vignette;ctx.fillRect(0,0,960,540);
  const nearest=current.targets.find(x=>x.id===current.nearId);
  if(nearest){const text=nearest.kind==='npc'?'[E] 搭话':nearest.kind==='door'?pixelDoorPrompt(nearest.targetRoom):nearest.kind==='table'?'[E] 开赛':nearest.kind==='banter'?'[E] 偷听':'[E] 调查';ctx.font='11px "Microsoft YaHei", sans-serif';const width=Math.ceil(ctx.measureText(text).width)+18,x=Math.max(r.viewX+width/2+8,Math.min(r.viewX+r.viewWidth-width/2-8,nearest.point.x)),y=Math.min(520,Math.max(18,nearest.kind==='npc'?nearest.point.y-98:nearest.point.y-24));ctx.fillStyle='#2B1F1A';ctx.fillRect(x-width/2,y-11,width,20);ctx.strokeStyle='#C5A272';ctx.strokeRect(x-width/2,y-11,width,20);ctx.fillStyle='#F0DFBA';ctx.textAlign='center';ctx.fillText(text,x,y+3);el.dataset.interactionPrompt=text;}else delete el.dataset.interactionPrompt;
  frame=requestAnimationFrame(draw);
 };frame=requestAnimationFrame(draw);return()=>cancelAnimationFrame(frame);},[]);
 const visible=props.targets.filter(t=>{const p=projectPixelPoint(t.point,rect);return p.x>12&&p.x<rect.width-12&&p.y>10&&p.y<rect.height-10;});
 return <div ref={host} className="pixel-canvas-host" data-pixel-canvas-host><div className="pixel-room-stage" style={{width:rect.width,height:rect.height}} data-room-stage data-camera-x={rect.viewX.toFixed(2)} data-camera-width={rect.viewWidth.toFixed(2)}>
 <canvas ref={canvas} data-pixel-canvas data-room={props.roomId} data-assets-loaded={loaded} data-assets-total={allAssets().length} data-asset-errors={errors.length} aria-label="冷库像素实景" tabIndex={0} onPointerDown={e=>{if(e.button!==0)return;e.currentTarget.focus();const b=e.currentTarget.getBoundingClientRect();props.onFloor(unprojectPixelPoint({x:e.clientX-b.left,y:e.clientY-b.top},view.current));}}/>
 <div className="pixel-accessible-targets">{visible.map(target=>{const p=projectPixelPoint(target.point,rect),isActor=target.kind==='npc',width=(isActor?62:target.kind==='door'?86:42)*rect.scale,height=(isActor?90:target.kind==='door'?80:45)*rect.scale;return <button key={`${target.kind}:${target.id}`} type="button" className="pixel-hit-target" data-pixel-target={target.id} data-target-kind={target.kind} data-coldroom-npc={isActor?target.id:undefined} data-coldroom-secret={target.kind==='secret'?target.id:undefined} data-foot-x={target.point.x} data-foot-y={target.point.y} data-world-x={target.approach.x} data-world-y={target.approach.y} aria-label={target.label} style={{zIndex:target.kind==='npc'?3:target.kind==='banter'?4:target.kind==='secret'?2:1,left:p.x-width/2,top:p.y-(isActor?height:height/2),width,height}} onPointerEnter={()=>setHover(target.id)} onPointerLeave={()=>setHover(null)} onClick={()=>props.onTarget(target)}><span className="sr-only">{target.label}</span></button>;})}</div>
 {props.transitioning&&<div className="pixel-room-transition" aria-hidden="true"/>}
 {loaded<allAssets().length&&<span className="pixel-loading" role="status">正在点亮冷库灯…</span>}{errors.length>0&&<p className="pixel-loading-error" role="alert">图像暂未载入，请刷新重试。</p>}
 </div></div>;
}
