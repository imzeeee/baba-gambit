export interface TooltipRect {left:number;top:number;right:number;bottom:number;width:number;height:number}
export function placeTooltip(anchor:TooltipRect,size:{width:number;height:number},viewport:{width:number;height:number},margin=8,gap=9){
  const width=Math.min(Math.max(0,size.width),Math.max(0,viewport.width-margin*2));
  const height=Math.min(Math.max(0,size.height),Math.max(0,viewport.height-margin*2));
  const clamp=(v:number,low:number,high:number)=>Math.max(Math.min(low,high),Math.min(v,Math.max(low,high)));
  let left=anchor.left+(anchor.width-width)/2,top=anchor.top-gap-height,side='top';
  if(top<margin){
    top=anchor.bottom+gap;side='bottom';
    if(top+height>viewport.height-margin){
      if(anchor.right+gap+width<=viewport.width-margin){left=anchor.right+gap;top=anchor.top+(anchor.height-height)/2;side='right';}
      else if(anchor.left-gap-width>=margin){left=anchor.left-gap-width;top=anchor.top+(anchor.height-height)/2;side='left';}
    }
  }
  return {left:clamp(left,margin,viewport.width-margin-width),top:clamp(top,margin,viewport.height-margin-height),width,height,side};
}
export interface TooltipAnchor {isConnected:boolean}
export interface TooltipClock {now:()=>number;set:(callback:()=>void,delay:number)=>unknown;clear:(id:unknown)=>void}
/** Timers are UI-only. No game state, random stream, or private observation enters this controller. */
export class TooltipController<T extends TooltipAnchor>{
  target:T|null=null;key:string|null=null;private timer:unknown=null;private generation=0;private warmUntil=0;
  constructor(private clock:TooltipClock,private show:(target:T,key:string,touch:boolean)=>void,private hide:()=>void,private valid:(target:T,key:string)=>boolean=()=>true){}
  request(target:T,key:string,kind:'mouse'|'focus'|'touch'){
    if(this.target===target&&this.key===key)return;
    const warm=this.key!==null||this.clock.now()<this.warmUntil;
    this.close('switch');const token=this.generation;
    const delay=kind==='touch'?350:kind==='focus'||warm?0:120;
    this.timer=this.clock.set(()=>{this.timer=null;if(token!==this.generation||!target.isConnected||!this.valid(target,key))return;this.target=target;this.key=key;this.show(target,key,kind==='touch');},delay);
  }
  close(reason:string){
    const had=this.key!==null;
    this.generation++;if(this.timer!==null)this.clock.clear(this.timer);this.timer=null;
    this.target=null;this.key=null;
    if(had&&['leave','switch'].includes(reason))this.warmUntil=this.clock.now()+220;
    else if(reason!=='switch')this.warmUntil=0;
    this.hide();
  }
  dispose(){this.close('unmount');}
}
