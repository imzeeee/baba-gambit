import { walls } from './model.mjs'

// Keep the drawing, click targets and exported coordinates on one piece of paper.
// +X is east, +Z is south. The bounds include the frame and dimension strings.
const W = 1200, H = 740
const ink = '#161210', paper = '#EBE0CA', ochre = '#D99B38', red = '#C94A38'
const esc = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const n = v => +v.toFixed(4)
const repeat = (count, fn) => Array.from({length:count}, (_,i)=>fn(i)).join('')
const rect = (x,y,w,h,fill='none',stroke=ink,line=1) =>
  `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${fill}" stroke="${stroke}" stroke-width="${line}"/>`
const circle = (x,y,r,fill='none',stroke=ink,line=1) =>
  `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${fill}" stroke="${stroke}" stroke-width="${line}"/>`
const path = (d,line=1,stroke=ink,extra='') =>
  `<path d="${d}" stroke="${stroke}" stroke-width="${line}" ${extra}/>`
const text = (x,y,value,size=13,anchor='middle',fill=ink,weight=500,extra='') =>
  `<text x="${n(x)}" y="${n(y)}" fill="${fill}" text-anchor="${anchor}" font-size="${size}" font-weight="${weight}" ${extra}>${esc(value)}</text>`
const move = (x,y,inner,rotation=0) =>
  `<g transform="translate(${n(x)} ${n(y)}) rotate(${rotation})">${inner}</g>`
const halo = `paint-order="stroke" stroke="${paper}" stroke-width="5"`
const dash = 'stroke-dasharray="3 2"'

// A small library of projection symbols. Width and depth are actual footprints,
// even when very thin or rotated; no artwork is embedded in the SVG.
function symbol(type,w,d) {
  const l = -w/2, t = -d/2, r=w/2, b=d/2, m=Math.min(w,d)
  const frame = (margin=0,fill=paper,line=1.5) =>
    rect(l+margin,t+margin,w-2*margin,d-2*margin,fill,ink,line)
  const inset = frame(0)+frame(m*.11,'none',.85)
  const bars = count=>repeat(count,i=>path(`M${l+w*(i+1)/(count+1)} ${t}v${d}`,.85))
  const cross = path(`M${l} ${t}L${r} ${b}M${l} ${b}L${r} ${t}`,.95)
  switch (type) {
    case 'crate': return frame(0,'url(#bp-timber)')+frame(m*.12,'none',.9)+cross
    case 'sack': return circle(0,0,m/2,paper)+circle(0,0,m*.15,ink)+
      path(`M0 0l${m*.32} ${-m*.18}M0 0l${-m*.29} ${-m*.26}M0 0v${m*.34}`)
    case 'barrel': return circle(0,0,m/2,paper,ink,1.6)+circle(0,0,m*.36)+circle(m*.19,0,m*.08,ink)
    case 'slicer': return inset+frame(m*.23,'url(#bp-hatch)')+path(`M${l} ${b}L${r} ${t}`,1.4)
    case 'cage': return frame(0,'url(#bp-hatch)')+frame(m*.12,'none',1)+cross
    case 'grate': return frame()+bars(12)+path(`M${l} 0h${w}`,2)
    case 'wine':
    case 'rack': return frame()+bars(2)+repeat(3,i=>{
      const x = l+i*w/3
      return type==='wine'
        ? circle(x+w/6,0,Math.min(w/9,d/3), 'url(#bp-hatch)')
        : rect(x+3,t+3,w/3-6,d-6,i%2?'url(#bp-timber)':'url(#bp-hatch)',ink,.8)
    }) + path(`M${l} ${b}h${w}`,2.8)
    case 'table':
    case 'duelTable': return inset+repeat(2,i=>
      move((i-.5)*w*.38,0,rect(-3,-4,6,8,paper,ink,.85)+rect(-1,-3,6,8,paper,ink,.85),i?14:-12))
    case 'chair': return frame()+rect(l,t,w,d*.25,ink)+frame(m*.19,'none',.85)
    case 'clothTable': return inset+repeat(4,i=>{
      const x=(i%2-.5)*w*.41, z=(i<2?-.5:.5)*d*.51
      return circle(x,z,d*.125,paper)+circle(x,z,d*.085)+path(`M${x+d*.18} ${z-d*.09}v${d*.18}`)
    })
    case 'fryer': return inset+repeat(2,i=>
      rect(l+w*(i*.37+.145),-d*.3,w*.34,d*.60,'url(#bp-hatch)')+
      path(`M${l+w*(i*.37+.315)} ${d*.2}v${d*.3}`,2))
    case 'stove': return frame()+repeat(2,i=>
      circle((i-.5)*w*.45,0,d*.37)+circle((i-.5)*w*.45,0,d*.26)+
      path(`M${(i-.5)*w*.45} ${t*.33}v${d*.33}`,.8))
    case 'juicer': return frame()+circle(0,0,m*.41)+circle(0,0,m*.24,'url(#bp-hatch)')+circle(0,0,m*.08,ink)
    case 'truck': return frame()+rect(l+3,t+3,w-6,d*.23,'url(#bp-hatch)')+
      rect(l+4,t+d*.32,w-8,d*.64,paper,ink,1.6)+path(`M${l} ${t+d*.28}h${w}M${l} ${b-4}h${w}`,2)+
      repeat(2,i=>move((i-.5)*w,0,rect(-2,t+d*.09,4,d*.135,ink)+rect(-2,b-d*.25,4,d*.145,ink)))+
      repeat(4,i=>path(`M${l+(i+1)*w/5} ${t+d*.38}v${d*.52}`,.65,ink,'opacity=".55"'))
    case 'conveyor': return frame()+bars(17)+frame(d*.11,'none',1.3)+
      rect(-w*.2,-d*.23,w*.4,d*.46,paper,'none')+path(`M${-w*.16} 0h${w*.32}l-5 -4m5 4l-5 4`,1.6,red)
    case 'chips': return circle(0,0,m*.5,ochre)
    case 'notice': return frame(0,ink)
    case 'pipe': return frame(0,'none',.85)+bars(3)
    case 'hood': return `<g stroke-dasharray="4 2">${frame(0,'none',1.2)+cross}</g>`
    case 'beacon': return circle(0,0,m*.48,red,ink,1)+circle(0,0,m*.2,paper,'none')
    case 'streetlight':
    case 'pendant': return path(`M${l} 0h${w}M0 ${t}v${d}`,.85,red)+
      `<circle r="${m*.46}" stroke="${red}" stroke-width="1.2" ${dash}/>`+
      circle(0,0,m*.2,ochre,ink,1)
    default: return inset
  }
}

function doorSymbol(door,scale,thickness,compact) {
  const w=door.width*scale, len=door.double?w/2:w, edge=thickness/2+2
  const opening=rect(-w/2,-edge,w,edge*2,paper,'none')
  const jambs=repeat(2,i=>rect((i-.5)*w-3,-edge-1,6,edge*2+2,ink,'none'))
  if(door.kind==='shutter'){
    // Parallel rolling tracks, flush sill and an outward load arrow (no swing).
    const tracks=repeat(2,i=>path(`M${-w/2} ${n((i*2-1)*edge)}h${w}`,compact?3.3:2,ink,'stroke-dasharray="8 5"'))
    const sill=path(`M${-w/2} 0h${w}`,compact?4:2.5,ochre)
    const arrow=path('M0 -15V-40M-9 -31L0 -40L9 -31',compact?5:2.5,red)
    return opening+tracks+sill+jambs+arrow+(compact?'':text(0,-49,door.id,14,'middle',ink,800))
  }
  // A local -Z swing corresponds to north for X openings and east for Z openings.
  const leaf=path(`M${len} 0A${len} ${len} 0 0 0 0 ${-len}`,compact?3.8:1.35,red,compact?'stroke-dasharray="7 3"':dash)+
    rect(-1.65,-len,3.3,len,paper,ink,compact?2.4:1.15)+circle(0,0,compact?3:2.4,red,ink,.85)
  return opening+
    path(`M${-w/2} ${edge}h${w}M${-w/2} ${-edge}h${w}`,.75)+
    move(-w/2,0,leaf)+(door.double?move(w/2,0,`<g transform="scale(-1 1)">${leaf}</g>`):'')+
    jambs
}

function dimensions(points,offset,vertical) {
  const marks=points.map(([p,start],i)=>{
    const next=points[i+1]
    return path(`M${p} -7v${7+start}M${p-4} 4l8 -8`,.9)+
      (next?text((p+next[0])/2,4,Math.round((next[0]-p)/offset*1000),13,'middle',ink,600,halo):'')
  }).join('')
  const axis=path(`M${points[0][0]-8} 0H${points.at(-1)[0]+8}`,.9)+marks
  return vertical ? move(69,0,axis,-90) : move(0,H-32,axis)
}

function furniture(prop,scale,selected,caption) {
  const w=n(prop.w*scale),d=n(prop.d*scale)
  const selectedFrame=selected?rect(-w/2-3,-d/2-3,w+6,d+6,'none',red,2.5):''
  return `<g data-prop="${esc(prop.id)}" cursor="pointer"><title>${esc(caption)} · ${esc(prop.id)}</title>`+
    rect(-w/2,-d/2,w,d,'transparent','none')+symbol(prop.type,w,d)+selectedFrame+'</g>'
}

function titleBlock(scale) {
  const interval=[.1,.2,.5,1,2,5,10,20,50,100].filter(m=>m*scale<=56).at(-1) ?? .05
  const step=scale*interval
  const scaleBar = repeat(5,i=>rect(i*step,0,step,7,i%2?paper:ink))+
    repeat(6,i=>text(i*step,24,n(i*interval)+(i===5?' m':''),12))+
    text(0,-13,'图示比例尺',13,'start',ink,700)
  const north = text(0,-42,'N',16,'middle',ink,800)+circle(0,0,28)+circle(0,0,23,'none',ink,.65)+
    path('M-36 0h72M0 -36v72',.9)+path('M0 -35L-11 19L0 10L11 19Z',1.25,ink,`fill="${paper}"`)+
    path('M0 -35L-11 19L0 10Z',1.25,ink,`fill="${red}"`)
  const title=rect(0,-27,62,32,red,'none')+text(31,-4,'B1',23,'middle',paper,800)+
    path('M70 -11H162',1.6)+text(0,43,'冷库总平面',26,'start',ink,800,'letter-spacing="2"')+
    text(0,67,'COLD STORAGE',13,'start',ink,700,'letter-spacing="3"')+
    text(0,95,'单位   mm    /    北向上',12,'start',ink,500)
  const legend=path('M0 -12H180M0 130H180',1.25)+
    text(0,11,'图例',14,'start',ink,800)+text(180,10,'LEGEND',12,'end',ink,700,'letter-spacing="2"')+
    path('M0 34h24',6)+text(35,39,'剖墙',13,'start')+
    move(110,34,symbol('crate',19,16))+text(134,39,'道具',13,'start')+
    path('M0 81V61',2)+path('M0 61A20 20 0 0 1 20 81',1.5,red,dash)+text(35,79,'门扇',13,'start')+
    move(110,74,symbol('pendant',24,24))+text(134,79,'灯位',13,'start')+
    path('M0 102H24M0 112H24',1.5,ink,'stroke-dasharray="5 3"')+path('M0 107H24',2,ochre)+
    text(35,112,'卷帘门',13,'start')+path('M98 107H120M114 101L120 107L114 113',2,red)+text(134,112,'装卸',13,'start')
  return move(103,105,title)+move(699,151,scaleBar)+move(1047,138,north)+move(900,552,legend)
}

function roomLabel(code,name,active,compact){
  if(compact) return path('M-51 -22H44L51 -15V22H-51Z',2,ink,`fill="${active?ochre:ink}"`)+
    text(0,14,code,42,'middle',active?ink:paper,800,'textLength="88" lengthAdjust="spacingAndGlyphs"')
  return rect(-27,-21,54,21,active?red:ink,'none')+text(0,-5,code,15,'middle',paper,800,'letter-spacing=".6"')+
    text(0,19,name,16,'middle',ink,700,halo)
}

export function blueprint(layout,selectedId=null,compact=false) {
  const {rooms,doors,props}=layout
  const ticks = (axis,size)=>[...new Set(rooms.flatMap(r=>[r[axis],r[axis]+r[size]]))].sort((a,b)=>a-b)
  const xs=ticks('x','w'),zs=ticks('z','d')
  const scale=Math.min((W-212)/(xs.at(-1)-xs[0]),(H-116)/(zs.at(-1)-zs[0]))
  const offsetX=(W-(xs.at(-1)+xs[0])*scale)/2,offsetY=(H-(zs.at(-1)+zs[0])*scale)/2
  const X=x=>x*scale+offsetX,Y=z=>z*scale+offsetY, uv=(x,z)=>[X(x)/W,Y(z)/H]
  const code=r=>r.id.split('_')[0].replace(/^Z/,'Z-')
  const hotspots={
    version:1, image:'cold-storage-blueprint.svg', compactImage:'cold-storage-blueprint-compact.svg', viewBox:[0,0,W,H],
    origin:'top-left', units:'normalized',transform:{scale,offsetX,offsetY},
    rooms:rooms.map(r=>{
      const {id,name,x,z,w,d,label}=r, portals=doors.filter(door=>door.rooms.includes(id))
      const polygon=[uv(x,z),uv(x+w,z),uv(x+w,z+d),uv(x,z+d)]
      return {id,name,code:code(r),polygon,bbox:{x:polygon[0][0],y:polygon[0][1],width:w*scale/W,height:d*scale/H},
        label:uv(...label),neighbors:[...new Set(portals.flatMap(door=>door.rooms.filter(rid=>rid!==id)))],
        doors:portals.map(door=>door.id)}
    }),
    doors:doors.map(d=>{
      const dx=d.axis==='x'?d.width/2:0,dz=d.axis==='z'?d.width/2:0
      return {id:d.id,rooms:[...d.rooms],center:uv(d.x,d.z),span:[uv(d.x-dx,d.z-dz),uv(d.x+dx,d.z+dz)],
        ...(d.kind==='shutter'?{name:d.name,kind:d.kind,exterior:d.rooms.length===1}:{})}
    })
  }

  const grid=scale,thickness=layout.wall*scale*(compact?1.7:1)
  const sheet = [`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" data-variant="${compact?'compact':'engineering'}" fill="none" font-family="Consolas, 'Microsoft YaHei', 'PingFang SC', sans-serif">
<title>冷库总平面 · B1 · ${compact?'游戏精简版':'工程完整版'}</title>
<defs>
  <pattern id="bp-grid" x="${offsetX}" y="${offsetY}" width="${grid}" height="${grid}" patternUnits="userSpaceOnUse">
    <path d="M0 ${grid}V0H${grid}" stroke="${ink}" stroke-opacity=".18" stroke-width="1.15"/>
  </pattern>
  <pattern id="bp-hatch" width="5" height="5" patternUnits="userSpaceOnUse">
    <path d="M-1 1L1 -1 M0 5L5 0 M4 6L6 4" stroke="${ink}" stroke-width=".8"/>
  </pattern>
  <pattern id="bp-timber" width="5" height="5" patternUnits="userSpaceOnUse">
    <path d="M2 0V5" stroke="${ochre}" stroke-width="2"/>
  </pattern>
</defs>`,rect(0,0,W,H,paper,'none')]
  const outline=rooms.map(r=>rect(X(r.x),Y(r.z),r.w*scale,r.d*scale,ink,'none')).join('')
  sheet.push(`<g opacity=".17" transform="translate(6 7)">${outline}</g>`)
  const focus=rooms.find(r=>r.id===selectedId)?.id||props.find(p=>p.id===selectedId)?.room||'Z02_screening'
  for(const r of rooms) {
    const {id,x,z,w,d}=r
    const floor=fill=>rect(X(x),Y(z),w*scale,d*scale,fill,'none')
    sheet.push(`<g data-room="${esc(id)}" cursor="pointer"><title>${code(r)} · ${esc(r.name)}</title>`,floor(paper),
      id===focus?`<g opacity=".1">${floor(ochre)}</g>`:'',
      compact?'':floor('url(#bp-grid)'),'</g>')
  }
  const spans=walls(layout).filter(s=>!s.door)
  const wallPaths=spans.map(s=>s.axis==='x'?`M${X(s.a)} ${Y(s.k)}H${X(s.b)}`:`M${X(s.k)} ${Y(s.a)}V${Y(s.b)}`).join('')
  sheet.push(path(wallPaths,thickness,ink,'stroke-linecap="square" pointer-events="none"'))
  // On the game sheet the entire room is a hit target, including the area
  // under a symbol. The editor opts props back into hit testing via CSS.
  if(compact)sheet.push('<g pointer-events="none">')
  for(const door of doors){
    sheet.push(`<g data-door="${esc(door.id)}" data-kind="${esc(door.kind??'swing')}">`,
      move(X(door.x),Y(door.z),doorSymbol(door,scale,thickness,compact),door.axis==='x'?0:90),'</g>')
  }
  // Labels must never intercept clicks on a relocated prop. A selected module is
  // drawn last so even small objects underneath hanging fixtures stay editable.
  const draw=p=>move(X(p.x),Y(p.z),furniture(p,scale,p.id===selectedId,layout.modules?.[p.type]?.[0]??p.type),-p.rot)
  for(const p of [...props].sort((a,b)=>a.y-b.y))if(p.id!==selectedId)sheet.push(draw(p))
  for(const r of rooms){
    const active=r.id===focus
    const [x,z]=r.label
    sheet.push(move(X(x),Y(z),'<g pointer-events="none">'+roomLabel(code(r),r.name,active,compact)+'</g>'))
  }
  const selected=props.find(p=>p.id===selectedId)
  if(selected)sheet.push(draw(selected))
  if(compact)sheet.push('</g>')
  if(!compact){
    const xt=xs.map(x=>[X(x),Y(Math.max(...rooms.filter(r=>x>=r.x&&x<=r.x+r.w).map(r=>r.z+r.d)))+11-(H-32)])
    const zt=zs.map(z=>[-Y(z),X(Math.min(...rooms.filter(r=>z>=r.z&&z<=r.z+r.d).map(r=>r.x)))-11-69]).reverse()
    sheet.push('<g pointer-events="none">',dimensions(xt,scale,false),dimensions(zt,scale,true),titleBlock(scale),
      rect(17,17,W-34,H-34,'none',ink,1.15))
    for(const x of [17,W-17])for(const y of [17,H-17])sheet.push(move(x,y,path('M-10 0H10M0 -10V10',1.45)))
    sheet.push('</g>')
  }
  sheet.push('</svg>')
  return {svg:sheet.join(''),hotspots}
}
