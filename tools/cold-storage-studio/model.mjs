import {buildProp} from './props.mjs'

export const rad = Math.PI / 180
export const sub = (a,b) => a.map((v,i)=>v-b[i])
export const add = (a,b) => a.map((v,i)=>v+b[i])
export const mul = (a,k) => a.map(v=>v*k)
export const unit = a => mul(a,1/(Math.hypot(...a)||1))
export const cross = ([a,b,c],[x,y,z]) => [b*z-c*y,c*x-a*z,a*y-b*x]
export const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
export function turn([x,y,z],a) {
  const c=Math.cos(a),s=Math.sin(a)
  return [x*c+z*s,y,z*c-x*s]
}
export function basis({eye,target}) {
  const front=unit(sub(target,eye))
  const right=unit(cross(front,Math.abs(front[1])>.99999?[0,0,-1]:[0,1,0]))
  return {front,right,up:cross(right,front)}
}

// One mesh per editable object. Faces remain polygons until rasterization or glTF export.
function geometry(mesh, center, yaw=0) {
  const point=v=>add(center,turn(v,yaw))
  function face(vertices,tone) {
    const n=cross(sub(vertices[1],vertices[0]),sub(vertices[2],vertices[0]))
    if(Math.hypot(...n)>1e-9) mesh.faces.push({vertices,n:unit(n),tone})
  }
  function pose(x,y,z,rx,ry,rz) {
    const ca=Math.cos(rx),sa=Math.sin(rx),cb=Math.cos(rz),sb=Math.sin(rz)
    return ([a,b,c])=>{
      const [u,v,w]=turn([a,ca*b-sa*c,sa*b+ca*c],ry)
      return point([x+cb*u-sb*v,y+sb*u+cb*v,z+w])
    }
  }
  function block(map,w,h,d,tone){
    const v=Array.from({length:8},(_,i)=>map([(i&1?.5:-.5)*w,(i&2?.5:-.5)*h,(i&4?.5:-.5)*d]))
    for(const ix of [[0,2,3,1],[4,5,7,6],[0,4,6,2],[1,3,7,5],[2,6,7,3],[0,1,5,4]])face(ix.map(i=>v[i]),tone)
  }
  return {
    box(x,y,z,w,h,d,tone,rx=0,ry=0,rz=0) {
      block(pose(x,y,z,rx,ry,rz),w,h,d,tone)
    },
    cyl(x,y,z,rt,rb,h,tone,count=16,rx=0,ry=0,rz=0) {
      const map=pose(x,y,z,rx,ry,rz)
      const ring=(r,y)=>Array.from({length:count},(_,i)=>map([r*Math.cos(i*2*Math.PI/count),y,r*Math.sin(i*2*Math.PI/count)]))
      const lo=ring(rb,-h/2),hi=ring(rt,h/2)
      for(let i=0;i<count;i++){
        const j=(i+1)%count
        face(rb===0?[lo[i],hi[i],hi[j]]:rt===0?[lo[i],hi[i],lo[j]]:[lo[i],hi[i],hi[j],lo[j]],tone)
      }
      if(rb)face(lo,tone)
      if(rt)face(hi.reverse(),tone)
    },
    beam(a,b,w,d,tone) {
      const axis=unit(sub(b,a)),mid=mul(add(a,b),.5)
      const side=unit(cross(axis,Math.abs(axis[2])>.99?[1,0,0]:[0,0,1]))
      const back=cross(side,axis)
      block(([x,y,z])=>point(add(mid,add(mul(side,x),add(mul(axis,y),mul(back,z))))),w,Math.hypot(...sub(a,b)),d,tone)
    }
  }
}

// Each shared centreline is segmented exactly once, even for a T joint.
export function walls(layout) {
  const lines=new Map(), spans=[]
  function append(axis,k,start,len,r) {
    const key=axis+k
    if(!lines.has(key))lines.set(key,{axis,k,ranges:[]})
    lines.get(key).ranges.push({start,end:start+len,r})
  }
  for(const r of layout.rooms){
    for(const z of [r.z,r.z+r.d])append('x',z,r.x,r.w,r)
    for(const x of [r.x,r.x+r.w])append('z',x,r.z,r.d,r)
  }
  for(const {axis,k,ranges} of lines.values()){
    const doors=layout.doors.filter(d=>d.axis===axis&&d[axis==='x'?'z':'x']===k)
    const cuts=[...new Set([...ranges.flatMap(r=>[r.start,r.end]),...doors.flatMap(d=>[d[axis]-d.width/2,d[axis]+d.width/2])])].sort((a,b)=>a-b)
    for(let i=1;i<cuts.length;i++){
      const a=cuts[i-1],b=cuts[i],m=(a+b)/2
      const rooms=ranges.filter(r=>r.start<m&&r.end>m).map(r=>r.r)
      if(!rooms.length)continue
      const door=doors.find(d=>Math.abs(d[axis]-m)<d.width/2)
      spans.push({axis,k,a,b,rooms:rooms.map(r=>r.id),base:door?.height??0,top:Math.max(...rooms.map(r=>r.height)),door})
    }
  }
  return spans
}

// A shutter translates vertically. Its clear opening is measured from the
// finished floor, not from the section plane. +Z is the dock side of D08.
function installShutter(g,d,thick,cut){
  const w=d.width,top=cut?Math.min(1.25,d.height):d.height
  const sill=.012, bottom=Math.max(sill,d.height*d.open)
  const frame=thick/2+.055
  g.box(0,sill/2,0,w,sill,thick+.38,'steel')
  for(const side of [-1,1]){
    const x=side*(w/2+.078)
    g.box(x,top/2,0,.156,top,2*frame,'dark')
    for(const f of [-1,1]){
      // Paired channel lips and anchoring bolts are visible from either side.
      g.box(side*(w/2+.025),top/2,f*(frame+.012),.05,top,.024,'steel')
      for(let y=.2;y+.03<top;y+=.54)
        g.cyl(side*(w/2+.103),y,f*(frame+.008),.023,.023,.02,'gold',8,Math.PI/2)
    }
  }
  if(!cut){
    // Outside roller housing, inset slot and end plates above the lintel.
    const z=-thick/2-.19
    g.box(0,top+.202,z,w+.32,.404,.38,'steel')
    g.box(0,top+.058,z-.194,w+.30,.052,.022,'ink')
    g.box(0,top+.389,z-.018,w+.43,.054,.46,'dark')
    for(const sign of [-1,1])
      g.box(sign*(w/2+.137),top+.183,z-.024,.073,.366,.435,'dark')
    g.box(0,top+.09,thick/2+.06,w+.30,.18,.12,'dark')
  }
  if(bottom>=top)return
  // Continuous backing prevents light leaks. Fixed-pitch ribs travel with the
  // bottom rail and disappear behind the housing as the shutter is lifted.
  const bar=Math.min(.14,top-bottom)
  g.box(0,bottom+bar/2,0,w,bar,.104,'ink')
  if(bar>.08)for(const f of [-1,1])
    g.box(0,bottom+bar/2,.055*f,w-.06,.041,.009,'gold')
  const base=bottom+bar
  if(base>=top)return
  g.box(0,(base+top)/2,0,w,top-base,.048,'dark')
  for(let y=base;y<top-.009;y+=.162){
    const h=Math.min(.149,top-y-.005)
    g.box(0,y+h/2,0,w,h,.067,'steel')
  }
}

function installDoor(model,d,thick,cut){
  const wide=d.width, height=cut?1.25:d.height, yaw=d.axis==='x'?0:-Math.PI/2
  const center=[d.x,0,d.z]
  const g=geometry(model,center,yaw)
  if(d.kind==='shutter')return installShutter(g,d,thick,cut)
  for(const sign of [-1,1]){
    g.box(sign*(wide/2+.07),height/2,0,.14,height,thick+.16,'dark')
    g.box(sign*(wide/2+.021),height/2,0,.04,height,thick+.21,'steel')
    for(let h=.22;h<height;h+=.48)g.cyl(sign*(wide/2+.088),h,0,.031,.031,thick+.2,'ink',8,Math.PI/2)
  }
  if(!cut)g.box(0,height+.085,0,wide+.28,.17,thick+.16,'dark')
  g.box(0,.014,0,wide,.028,thick+.36,'steel')
  for(const s of d.double?[-1,1]:[-1]){
    const w=wide/(d.double?2:1),h=height-.05
    const leaf=geometry(model,add(center,turn([s*wide/2,0,0],yaw)),yaw-s*d.open*rad)
    const x=-s*w/2
    leaf.box(x,h/2+.03,0,w-.02,h,.14,'steel')
    for(const f of [-1,1]){
      if(!cut){
        leaf.box(x,h*.705,.081*f,w*.72,h*.34,.06,'dark')
        leaf.box(x,h*.705,.107*f,w*.64,h*.293,.031,'glass')
      }
      for(const v of [-1,1]){
        leaf.box(x+v*w*.443,h/2+.04,.079*f,.046,h-.12,.035,'dark')
        leaf.box(x,(v===1?h-.07:.14),.079*f,w-.15,.046,.035,'dark')
      }
      for(const y of [.48,h*.52,h-.38]){
        leaf.box(-s*.133,y,.106*f,.36,.095,.083,'dark')
        leaf.cyl(-s*.052,y,.158*f,.049,.049,.195,'ink',10)
      }
      leaf.box(-s*(w-.21),h*.435,.13*f,.18,.21,.122,'dark')
      leaf.box(-s*(w-.36),h*.44,.21*f,.47,.06,.058,'ink')
      for(let t=.25;t<w-.1;t+=.22)for(const y of [.22,h-.14])leaf.cyl(-s*t,y,.083*f,.019,.019,.05,'ink',6,Math.PI/2)
    }
  }
}

export function buildScene(layout,cut=false){
  const meshes=[],lights=[]
  function make(id,rooms,kind) {
    const m={id,rooms,kind,faces:[]}
    meshes.push(m)
    return m
  }
  for(const r of layout.rooms){
    const cx=r.x+r.w/2,cz=r.z+r.d/2
    const g=geometry(make(r.id,[r.id],'floor'),[cx,0,cz])
    g.box(0,-.11,0,r.w,.22,r.d,'floor')
    if(!cut&&!r.roof&&r.weather==='rain'){
      const drizzle=geometry(make(r.id+'-rain',[r.id],'weather'),[r.x,0,r.z])
      for(let k=1;k<=104;k++){
        const x=(k*.754877666%1)*(r.w-.6)+.3,z=(k*.3913817%1)*(r.d-.6)+.3
        const h=(k*.56984029%1)*(r.height-.42)+.12
        drizzle.beam([x,h,z],[x+.068,h+.16+(k%3)*.042,z],.011,.011,'mist')
      }
    }
    if(!cut&&r.roof){
      const roof=geometry(make(r.id+'-roof',[r.id],'roof'),[cx,r.height,cz])
      roof.box(0,.08,0,r.w,.16,r.d,'plaster')
      for(let x=1;x<r.w;x+=2){
        roof.box(x-r.w/2,-.13,0,.14,.26,r.d,'dark')
        roof.box(x-r.w/2,-.245,0,.22,.04,r.d,'steel')
      }
      for(const sign of [-1,1])for(const v of [.67,1.05]){
        const z=sign*(r.d/2-v)
        roof.cyl(0,-.44,z,.082,.082,r.w,'steel',12,0,0,Math.PI/2)
        for(let x=.45;x<r.w;x+=1.9)roof.cyl(x-r.w/2,-.44,z,.108,.108,.1,'dark',12,0,0,Math.PI/2)
      }
    }
  }
  for(const [i,w] of walls(layout).entries()){
    const top=cut?1.25:w.top
    if(top<=w.base)continue
    const m=(w.a+w.b)/2,len=w.b-w.a
    const g=geometry(make('wall-'+i,w.rooms,'wall'),w.axis==='x'?[m,0,w.k]:[w.k,0,m],w.axis==='x'?0:-Math.PI/2)
    g.box(0,(top+w.base)/2,0,len,top-w.base,layout.wall,'brick')
    if(!w.base){
      g.box(0,.102,0,len,.204,layout.wall+.046,'dark')
      g.box(0,.224,0,len,.037,layout.wall+.056,'steel')
      if(len>2.6&&!cut){
        for(const side of [-1,1]){
          const x=side*(len*.5-.41)
          g.cyl(x,top*.68,side*(layout.wall/2+.043),.032,.032,top*.64,'steel',8)
          g.box(x,top*.36,side*(layout.wall/2+.07),.23,.36,.136,'steel')
          g.box(x,top*.36,side*(layout.wall/2+.159),.087,.14,.065,'ink')
        }
      }
    }
  }
  for(const d of layout.doors)installDoor(make(d.id,d.rooms,'door'),d,layout.wall,cut)
  for(const p of layout.props){
    if(cut&&p.y>2.4)continue
    const g=geometry(make(p.id,[p.room],'prop'),[p.x,p.y,p.z],p.rot*rad)
    buildProp(g,p)
    if(p.type==='pendant'||p.type==='beacon'){
      const roof=layout.rooms.find(r=>r.id===p.room).height
      if(roof>p.y+p.h)g.cyl(0,(roof-p.y+p.h)/2,0,.024,.024,roof-p.y-p.h+.03,'ink',8)
    }
  }
  for(const l of layout.lights){
    const p=layout.props.find(p=>p.id===l.parent)
    if(!p)continue
    lights.push({...l,pos:add([p.x,p.y,p.z],turn(l.offset,p.rot*rad)),room:p.room})
  }
  return {meshes,lights,ambient:layout.ambient,rooms:layout.rooms,doors:layout.doors,cut}
}
