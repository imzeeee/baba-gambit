// CPU hidden-surface renderer. No GPU, CDN, canvas readback or external textures required.
import {basis, rad, dot, sub} from './model.mjs'
const near=.06
const palette={
  paper:[1,.98],plaster:[.88,.66],steel:[.74,.53],wood:[.72,.55],dark:[.46,.31],
  ink:[.25,.13],red:[.48,.6],gold:[.82,.81],light:[1,1],glass:[.92,.83],
  floor:[.86,.55],brick:[.8,.46]
}
const ink=[22,18,16], cream=[235,224,202], gold=[217,155,56], red=[201,74,56]
const bayer=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5]
const fract=x=>x-Math.floor(x)
const clamp=x=>Math.min(1,Math.max(0,x))

function clip(input){
  let a=input.at(-1)
  const result=[]
  for(const b of input){
    if((a[2]>=near)!==(b[2]>=near)){
      const t=(near-a[2])/(b[2]-a[2])
      result.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1]),near])
    }
    if(b[2]>=near)result.push(b)
    a=b
  }
  return result
}

function triangle(a,b,c,id,width,height,depth,ids){
  const u=b[0]-a[0],v=b[1]-a[1],s=c[0]-a[0],t=c[1]-a[1],area=u*t-v*s
  if(Math.abs(area)<1e-6)return
  const x0=Math.max(0,Math.ceil(Math.min(a[0],b[0],c[0]))),x1=Math.min(width-1,Math.floor(Math.max(a[0],b[0],c[0])))
  const y0=Math.max(0,Math.ceil(Math.min(a[1],b[1],c[1]))),y1=Math.min(height-1,Math.floor(Math.max(a[1],b[1],c[1])))
  if(x0>x1||y0>y1)return
  const ix=t/area,jx=-v/area
  for(let y=y0;y<=y1;y++){
    let i=((x0-a[0])*t-(y-a[1])*s)/area,j=((y-a[1])*u-(x0-a[0])*v)/area
    for(let n=y*width+x0,end=y*width+x1;n<=end;n++,i+=ix,j+=jx){
      if(i<-.000001||j<-.000001||i+j>1.000001)continue
      const d=a[2]+i*(b[2]-a[2])+j*(c[2]-a[2])
      if(d>depth[n]){depth[n]=d;ids[n]=id}
    }
  }
}

// Closed steel doors are opaque. From an interior lens, omit rooms behind
// them. Roof-off, section and free exterior views still draw the entire model.
function interiorRooms(scene,[x,y,z]){
  if(scene.cut)return
  const start=scene.rooms.find(r=>x>r.x&&x<r.x+r.w&&z>r.z&&z<r.z+r.d&&y>0&&y<r.height)
  if(!start)return
  const visible=new Set([start.id])
  for(const id of visible){
    if(!scene.rooms.find(r=>r.id===id).roof)return
    for(const d of scene.doors)if(d.open&&d.rooms.includes(id))for(const next of d.rooms)visible.add(next)
  }
  return visible
}
export function render(scene,camera,canvas,width,height,style,selected=null,quick=false){
  const {front,right,up}=basis(camera),eye=camera.eye
  const f=height/(2*Math.tan(camera.fov*rad/2)),cx=(width-1)/2,cy=(height-1)/2
  const size=width*height,ids=new Uint32Array(size),depth=new Float32Array(size)
  const faces=[null]
  const visible=interiorRooms(scene,eye)
  for(const mesh of scene.meshes){
    if(visible&&!mesh.rooms.some(id=>visible.has(id)))continue
    const lights=scene.lights.filter(l=>mesh.rooms.includes(l.room))
    for(const face of mesh.faces){
      const vertices=face.vertices
      if(dot(face.n,sub(eye,vertices[0]))<=0)continue
      let p=vertices.map(v=>{const r=sub(v,eye);return [dot(r,right),dot(r,up),dot(r,front)]})
      if(p.some(v=>v[2]<near))p=clip(p)
      if(p.length<3)continue
      const project=p.map(([x,y,z])=>[cx+f*x/z,cy-f*y/z,1/z])
      const {n,tone}=face
      const shade=.78+.17*n[1]-.06*n[0]+.035*n[2]
      const base=palette[tone]||palette.steel
      const id=faces.push({n,tone,mesh:mesh.id,shade:base[style==='ink'?0:1]*shade,lights})-1
      for(let k=2;k<project.length;k++)triangle(project[0],project[k-1],project[k],id,width,height,depth,ids)
    }
  }
  canvas.width=width;canvas.height=height
  const ctx=canvas.getContext('2d',{alpha:false}),image=ctx.createImageData(width,height),data=image.data
  const step=Math.max(1,Math.round(width/1150)),b=Math.max(1,Math.round(width/880))
  const ao=Math.max(3,Math.round(width/160))
  const offsets=[step,-step,step*width,-step*width]
  const aoOffsets=[ao,-ao,ao*width,-ao*width,ao*width+ao,-ao*width-ao,ao*width-ao,-ao*width+ao]
  const rays=Array.from({length:width},(_,x)=>right.map((v,i)=>front[i]+(x-cx)*v/f))
  const isInk=style==='ink'
  // Fade the menu-side wall before quantization so the Bayer preview still
  // contains only four inks. A curved penumbra follows the overhead light.
  const safe=camera.menuSafe??0
  for(let y=0;y<height;y++){
    const sy=(cy-y)/f
    const shadow=safe-.054+.065*(y/height-.48)**2
    for(let x=0,i=y*width;x<width;x++,i++){
      const face=faces[ids[i]]
      let color=cream
      if(face){
        const {n,tone,lights}=face,marked=selected===face.mesh
        const dist=1/depth[i],dir=rays[x]
        const X=eye[0]+dist*(dir[0]+sy*up[0]),Y=eye[1]+dist*(dir[1]+sy*up[1]),Z=eye[2]+dist*(dir[2]+sy*up[2])
        let edge=false
        if(x>=step&&y>=step&&x<width-step&&y<height-step){
          for(let j=0;j<4;j++){
            const k=i+offsets[j],other=faces[ids[k]]
            if(other===face)continue
            if(!other||Math.abs(depth[k]-depth[i])>.025*depth[i]||dot(n,other.n)<.79||other.mesh!==face.mesh||other.tone!==tone){edge=true;break}
          }
        }
        let shade=face.shade*(.71+scene.ambient*.55),warm=0,warning=0
        if(!edge&&!quick){
          for(let j=0;j<lights.length;j++){
            const l=lights[j],dx=l.pos[0]-X,dy=l.pos[1]-Y,dz=l.pos[2]-Z
            const d2=dx*dx+dy*dy+dz*dz
            if(d2>l.range*l.range)continue
            let fall=clamp((n[0]*dx+n[1]*dy+n[2]*dz)/Math.sqrt(d2+.002))*(1-d2/(l.range*l.range))
            if(l.kind==='spot')fall*=clamp((dy/Math.sqrt(d2+.002)-Math.cos(l.angle*rad))*9)
            const gain=fall*l.power/(2.2+d2)
            if(l.color==='red')warning+=gain
            else warm+=gain
          }
          shade+=Math.min(.24,warm*.4+warning*.23)
          for(let j=0;j<8;j++){
            const k=i+aoOffsets[j]
            if(k<0||k>=size||Math.abs(k%width-x)>ao)continue
            const delta=depth[k]/depth[i]-1
            if(delta>.012&&delta<.34)shade-=.032*(1-delta*2)
          }
          const line=Math.min(.038,dist*.94/f*step)
          if(tone==='brick'&&Math.abs(n[1])<.1){
            const h=fract(Y/.32),v=fract((Math.abs(n[0])>.5?Z:X)/.75+.5*(Math.floor(Y/.32)%2))
            if(h<line/.32||v<line/.75)shade-=.22
          }
          if(tone==='floor'&&n[1]>.9){
            // Project mortar in both directions; at grazing angles a fixed
            // world-space width would shrink below a sample and break the seam.
            const slope=Math.max(.04,Math.abs(dir[1]+sy*up[1]))
            const spanX=Math.min(.1,line*(1+Math.abs(dir[0]+sy*up[0])/slope))
            const spanZ=Math.min(.1,line*(1+Math.abs(dir[2]+sy*up[2])/slope))
            if(fract(X)<spanX||fract(Z)<spanZ)shade-=.31
            else if((Math.floor(X)+Math.floor(Z))%2)shade-=.042
          }
          if(tone==='glass')shade+=.08*Math.sin((X+Z-Y)*10)
          if(tone==='light')shade=1
        }
        const t=safe?clamp((x/width-shadow)/.125):1
        const light=marked?1:t*t*(3-2*t)
        if(tone==='mist')color=cream
        else if(edge)color=marked?red:ink
        else if(isInk){
          const value=clamp(shade*1.07+.045)
          const a=marked?[242,169,88]:[254,250,238]
          const k=light*(value<.57&&(x+y*2)%(8*step)===0?value*.8:value)
          color=[22+(a[0]-22)*k,18+(a[1]-18)*k,16+(a[2]-16)*k]
        }else{
          const threshold=(bayer[(Math.floor(y/b)%4)*4+Math.floor(x/b)%4]+.5)/16
          const mix=(bayer[(Math.floor(x/b)%4)*4+Math.floor(y/b)%4]+.5)/16
          const tint=tone==='red'||warning>mix||marked?red:tone==='wood'||tone==='gold'||warm>mix?gold:cream
          const value=light*clamp(shade+(warm>.4?.12:0))
          color=value<threshold?ink:tint!==red&&value>.66&&threshold<(value-.66)*2.5?cream:tint
        }
      }
      const o=i*4
      data[o]=color[0];data[o+1]=color[1];data[o+2]=color[2];data[o+3]=255
    }
  }
  ctx.putImageData(image,0,0)
  return (u,v)=>faces[ids[Math.floor(v*height)*width+Math.floor(u*width)]]?.mesh
}
