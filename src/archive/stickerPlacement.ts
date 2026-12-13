export interface StickerRect {left:number;top:number;right:number;bottom:number}
/** Search the top/bottom safe bands; if controls occupy both, wait instead of covering one. */
export function findStickerToastPosition(viewport:{width:number;height:number},size:{width:number;height:number},obstacles:readonly StickerRect[]):{left:number;top:number}|null {
  const {width,height}=viewport,w=Math.min(size.width,width-16),h=size.height;
  if(![width,height,w,h].every(Number.isFinite)||w<=0||h<=0||width<32||height<h+16)return null;
  const xs=[width-w-10,10,(width-w)/2],ys=[10,height-h-12];
  for(let offset=30;offset<Math.min(240,height/2);offset+=24)ys.push(10+offset,height-h-12-offset);
  for(const top of ys)for(const left of xs){
    if(left<8||top<8||left+w>width-8||top+h>height-8)continue;
    if(obstacles.every(r=>left+w+7<=r.left||left-7>=r.right||top+h+7<=r.top||top-7>=r.bottom))return {left,top};
  }
  return null;
}
