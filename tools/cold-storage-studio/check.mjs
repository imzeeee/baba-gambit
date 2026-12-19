// Run directly with Node 22. No browser, network, npm packages or game imports.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { crc32 } from 'node:zlib'
import { buildScene, walls, rad } from './model.mjs'
import { blueprint } from './blueprint.mjs'
import { mapPackage, toGlb } from './export.mjs'
import { validate } from './controls.mjs'
import { render } from './render.mjs'

const layout = JSON.parse(readFileSync(new URL('./layout.json', import.meta.url), 'utf8'))
const { rooms, doors, modules, props, cameras, lights } = layout
const scene = buildScene(layout)
const plan = blueprint(layout)
const compact = blueprint(layout,null,true)
const { svg, hotspots } = plan
const close = (a,b) => assert.ok(Math.abs(a-b) < 1e-6, `${a} ≠ ${b}`)
const get = (items,id) => items.find(o => o.id === id)
const sorted = list => [...list].sort()

test('Seven non-overlapping zones connect through single, correctly cut shared walls', () => {
  const spans = walls(layout)
  assert.equal(layout.unit, 'm')
  assert.equal(rooms.length, 7)
  assert.equal(spans.filter(s => s.door).length, doors.length)
  for (const r of rooms) {
    for (const s of rooms) if (r !== s)
      assert.ok(r.x+r.w<=s.x || s.x+s.w<=r.x || r.z+r.d<=s.z || s.z+s.d<=r.z, r.id+' / '+s.id)
    for (const [axis,k,start,len] of [['x',r.z,r.x,r.w], ['x',r.z+r.d,r.x,r.w],
      ['z',r.x,r.z,r.d], ['z',r.x+r.w,r.z,r.d]]) {
      let cursor = start
      for (const s of spans.filter(s=>s.axis===axis && s.k===k && s.rooms.includes(r.id)).sort((a,b)=>a.a-b.a)) {
        close(s.a,cursor)
        assert.ok(s.a<s.b)
        cursor=s.b
      }
      close(cursor,start+len)
    }
  }
  for (const d of doors) {
    const s = spans.find(s=>s.door===d)
    assert.deepEqual(sorted(s.rooms),sorted(d.rooms))
    assert.equal(s.rooms.length,d.kind==='shutter'?1:2)
    close(s.b-s.a,d.width)
    close((s.b+s.a)/2,d[d.axis])
    close(s.base,d.height)
    assert.ok(s.base>0 && s.base<s.top)
  }
  const reached=new Set([rooms[0].id])
  for (const id of reached)
    for (const d of doors) if(d.rooms.includes(id)) d.rooms.forEach(other=>reached.add(other))
  assert.deepEqual(reached,new Set(rooms.map(r=>r.id)))
})

// Separating axes for two oriented floor rectangles. Probe the full sweep, not
// just the ends. Extra clearance covers the motion between one-degree samples.
function box(x,z,w,d,a) {
  return {x,z,u:[Math.cos(a),-Math.sin(a)],v:[Math.sin(a),Math.cos(a)],w,d}
}
function overlaps(a,b) {
  return [a.u,a.v,b.u,b.v].every(([x,z])=>{
    const project = ([i,j])=>Math.abs(x*i+z*j)
    const span = r=>(r.w*project(r.u)+r.d*project(r.v))/2
    return Math.abs((a.x-b.x)*x+(a.z-b.z)*z) < span(a)+span(b)
  })
}
test('All hinged door leaves sweep through 90 degrees clear of the rotated furniture', () => {
  for (const d of doors.filter(d=>d.kind!=='shutter')) {
    const yaw=d.axis==='x'?0:-Math.PI/2, w=d.width/(d.double?2:1)
    const pad=w*Math.sin(rad/2)
    const obstacles=props.filter(p=>p.y<d.height && d.rooms.includes(p.room))
    for (const side of d.double?[-1,1]:[-1]) {
      const x=d.x+side*d.width/2*Math.cos(yaw), z=d.z-side*d.width/2*Math.sin(yaw)
      for (let degrees=0;degrees<=90;degrees++) {
        const a=yaw-side*degrees*rad
        const leaf=box(x-side*w/2*Math.cos(a),z+side*w/2*Math.sin(a),w+2*pad,.25+2*pad,a)
        for (const p of obstacles)
          assert.ok(!overlaps(leaf,box(p.x,p.z,p.w,p.d,p.rot*rad)), `${d.id} at ${degrees}° hits ${p.id}`)
      }
    }
  }
})

test('D08 cuts the dock east wall and lifts free of the truck lane, with both side tracks intact', () => {
  const dock=get(rooms,'Z07_dock'), truck=props.find(p=>p.type==='truck'), gate=get(doors,'D08')
  assert.equal(gate.kind,'shutter')
  assert.deepEqual(gate.rooms,[dock.id])
  assert.equal(gate.axis,'z')
  close(gate.x,dock.x+dock.w)
  close(gate.z,truck.z)
  close(gate.open,.55)
  const aperture=walls(layout).filter(s=>s.k===gate.x&&s.axis===gate.axis&&s.a<gate.z+gate.width/2&&s.b>gate.z-gate.width/2)
  assert.equal(aperture.length,1)
  assert.equal(aperture[0].door,gate)
  assert.ok(gate.width>truck.w && gate.height>truck.h)
  for(const lift of [0,.55,1]){
    const copy=structuredClone(layout)
    get(copy.doors,gate.id).open=lift
    const {meshes}=buildScene(copy)
    const mesh=get(meshes,gate.id)
    const points=mesh.faces.flatMap(f=>f.vertices)
    assert.ok(points.every(([x])=>x>truck.x+truck.d/2),'door hits the parked truck')
    for(const side of [-1,1])assert.ok(points.some(([,y,z])=>y>=gate.height && (z-gate.z)*side>=gate.width/2))
    // Restrict to faces spanning the truck width, ignoring the flush sill.
    const across=mesh.faces.filter(f=>{
      const zs=f.vertices.map(v=>v[2]-truck.z)
      return Math.min(...zs)<truck.w/2 && Math.max(...zs)>-truck.w/2 &&
        Math.max(...f.vertices.map(v=>v[1]))>.012001
    })
    const clearance=Math.min(...across.flatMap(f=>f.vertices.map(v=>v[1])))
    if(lift!==1){
      close(clearance,Math.max(.012,gate.height*lift))
      continue
    }
    assert.ok(clearance>=gate.height-1e-6)
    // Sweep the entire vehicle envelope east, including the height of the sill.
    for(const m of meshes)if(m.id!==truck.id)for(const {vertices} of m.faces){
      if(vertices.every(([x])=>x<=truck.x-truck.d/2) ||
        vertices.every(([,y])=>y<=.012001) || vertices.every(([,y])=>y>=truck.h+.012) ||
        vertices.every(([,,z])=>z<=truck.z-truck.w/2) || vertices.every(([,,z])=>z>=truck.z+truck.w/2))continue
      assert.fail(m.id+' intersects the truck lane')
    }
  }
})

test('Layout import rejects invalid shutter heights, inside-wall shutters and unbounded menu widths',()=>{
  assert.equal(validate(layout,modules),layout)
  for(const fields of [{open:1.1},{open:-.1},{x:29},{height:4.2},{rooms:['Z07_dock','Z06_tasting']}]){
    const copy=structuredClone(layout)
    Object.assign(get(copy.doors,'D08'),fields)
    assert.throws(()=>validate(copy,modules),/卷帘|门洞/)
  }
  const copy=structuredClone(layout)
  get(copy.cameras,'cam_cover_menu').menuSafe=1
  assert.throws(()=>validate(copy,modules),/菜单留白/)
})

test('All 24 prop types produce finite solid geometry, with independently removable roofs', () => {
  assert.equal(Object.keys(modules).length,24)
  assert.deepEqual(new Set(props.map(p=>p.type)),new Set(Object.keys(modules)))
  for (const list of [rooms,doors,props,cameras,lights,scene.meshes])
    assert.equal(new Set(list.map(o=>o.id)).size,list.length)
  for (const p of props) {
    const mesh=get(scene.meshes,p.id)
    assert.equal(mesh.kind,'prop')
    assert.deepEqual(mesh.rooms,[p.room])
    assert.ok(mesh.faces.length>=6)
    const r=get(rooms,p.room)
    assert.ok(p.x>=r.x && p.z>=r.z && p.x<=r.x+r.w && p.z<=r.z+r.d && p.y>=0 && p.y+p.h<=r.height,p.id)
  }
  for (const m of scene.meshes) for (const face of m.faces) {
    close(Math.hypot(...face.n),1)
    assert.ok(face.vertices.length>=3 && face.vertices.every(v=>v.length===3 && v.every(Number.isFinite)))
  }
  const copy=structuredClone(layout)
  const r=copy.rooms.find(r=>r.roof)
  r.roof=false
  const roofs = s=>s.meshes.filter(m=>m.kind==='roof').flatMap(m=>m.rooms)
  assert.deepEqual(roofs(buildScene(copy)),roofs(scene).filter(id=>id!==r.id))
})

test('Section view removes roofs and clips structural walls and doors at 1.25 m', () => {
  const section=buildScene(layout,true)
  assert.ok(!section.meshes.some(m=>m.kind==='roof'))
  for (const m of section.meshes) if (m.kind==='wall'||m.kind==='door')
    for (const f of m.faces) assert.ok(f.vertices.every(v=>v[1]<=1.250001),m.id)
})

test('The SVG, normalized hotspots and door graph share the same sheet coordinates', () => {
  const [,,width,height]=hotspots.viewBox
  const {scale,offsetX,offsetY}=hotspots.transform
  function verify([u,v],x,z) {
    assert.ok(u>=0 && u<=1 && v>=0 && v<=1)
    close(u*width,x*scale+offsetX)
    close(v*height,z*scale+offsetY)
  }
  assert.ok(svg.includes('viewBox="'+hotspots.viewBox.join(' ')+'"') && svg.endsWith('</svg>'))
  assert.doesNotMatch(svg,/<script|<image|\b(?:xlink:)?href=/i)
  assert.deepEqual(sorted([...svg.matchAll(/data-prop="([^"]+)"/g)].map(m=>m[1])),sorted(props.map(p=>p.id)))
  assert.equal(hotspots.rooms.length,rooms.length)
  assert.equal(hotspots.doors.length,doors.length)
  for (const r of rooms) {
    const h=get(hotspots.rooms,r.id), b=h.bbox
    const portals=doors.filter(d=>d.rooms.includes(r.id))
    assert.ok(svg.includes('data-room="'+r.id+'"') && svg.includes('>'+h.code+'</text>'))
    assert.deepEqual(sorted(h.neighbors),sorted(new Set(portals.flatMap(d=>d.rooms.filter(id=>id!==r.id)))))
    assert.deepEqual(sorted(h.doors),sorted(portals.map(d=>d.id)))
    verify(h.label,...r.label)
    assert.ok(h.label[0]>b.x && h.label[0]<b.x+b.width && h.label[1]>b.y && h.label[1]<b.y+b.height)
    verify([b.x,b.y],r.x,r.z)
    verify([b.x+b.width,b.y+b.height],r.x+r.w,r.z+r.d)
    assert.equal(h.polygon.length,4)
    h.polygon.forEach((p,i)=>verify(p,r.x+([1,2].includes(i)?r.w:0),r.z+(i>1?r.d:0)))
  }
  for (const d of doors) {
    const dh=get(hotspots.doors,d.id)
    verify(dh.center,d.x,d.z)
    assert.deepEqual(dh.rooms,d.rooms)
    for (const [i,s] of [-1,1].entries())
      verify(dh.span[i],d.x+(d.axis==='x'?s*d.width/2:0),d.z+(d.axis==='z'?s*d.width/2:0))
  }
})

test('Both variants share one coordinate system and mark D08 as an external shutter, never an eighth zone',()=>{
  assert.deepEqual(compact.hotspots,hotspots)
  assert.equal(compact.svg.match(/viewBox="[^"]+"/)[0],svg.match(/viewBox="[^"]+"/)[0])
  assert.equal(hotspots.compactImage,'cold-storage-blueprint-compact.svg')
  assert.equal(get(hotspots.doors,'D08').exterior,true)
  assert.deepEqual(get(hotspots.rooms,'Z07_dock').neighbors,['Z06_tasting'])
  for(const drawing of [svg,compact.svg]){
    const opening=drawing.split('data-door="D08"')[1].split('</g>')[0]
    assert.match(opening,/data-kind="shutter"/)
    assert.equal(opening.match(/stroke-dasharray="8 5"/g).length,2)
    assert.match(opening,/stroke="#D99B38"/)
    for(const [,path] of opening.matchAll(/<path d="([^"]+)"/g))assert.doesNotMatch(path,/[Aa]/)
  }
  assert.match(svg,/图示比例尺/)
  assert.match(svg,/单位 +mm/)
  assert.doesNotMatch(compact.svg,/图示比例尺|单位 +mm|图例|>N<\/text>/)
  assert.equal(compact.svg.match(/>Z-0[1-7]<\/text>/g).length,7)
  assert.deepEqual(sorted([...compact.svg.matchAll(/data-prop="([^"]+)"/g)].map(m=>m[1])),sorted(props.map(p=>p.id)))
  const wallWidth=sheet=>Number(sheet.match(/stroke-width="([\d.]+)" stroke-linecap="square"/)[1])
  assert.ok(wallWidth(compact.svg)>wallWidth(svg))
  const arcWidth=sheet=>Number(sheet.match(/A[\d.]+ [^"]+" stroke="#C94A38" stroke-width="([\d.]+)"/)[1])
  assert.ok(arcWidth(compact.svg)>arcWidth(svg))
  const copy=structuredClone(layout)
  copy.rooms[0].label[0]+=.25
  assert.throws(()=>mapPackage(plan,blueprint(copy,null,true)),/热区/)
})

test('ZIP central directory, local records, CRCs and all three extracted payloads agree', async () => {
  const zip=Buffer.from(await mapPackage(plan,compact).arrayBuffer())
  const end=zip.length-22
  assert.equal(zip.readUInt32LE(end),0x06054b50)
  assert.equal(zip.readUInt16LE(end+10),3)
  let offset=zip.readUInt32LE(end+16)
  assert.equal(offset+zip.readUInt32LE(end+12),end)
  const files={}
  for(let i=0;i<3;i++) {
    assert.equal(zip.readUInt32LE(offset),0x02014b50)
    const local=zip.readUInt32LE(offset+42), size=zip.readUInt32LE(offset+24), len=zip.readUInt16LE(offset+28)
    assert.equal(zip.readUInt32LE(local),0x04034b50)
    assert.equal(zip.readUInt16LE(local+8),0)
    assert.equal(zip.readUInt32LE(local+18),size)
    const name=zip.toString('utf8',offset+46,offset+46+len)
    assert.equal(zip.toString('utf8',local+30,local+30+len),name)
    const data=zip.subarray(local+30+len,local+30+len+size)
    assert.equal(crc32(data),zip.readUInt32LE(local+14))
    assert.equal(crc32(data),zip.readUInt32LE(offset+16))
    files[name]=data.toString()
    offset+=46+len
  }
  assert.equal(offset,end)
  assert.equal(files['cold-storage-blueprint.svg'],svg)
  assert.equal(files['cold-storage-blueprint-compact.svg'],compact.svg)
  assert.deepEqual(JSON.parse(files['map-hotspots.json']),hotspots)
})

test('Menu framing keeps the table, pendant, beacon, doors and rack to the right of the shaded 38%',()=>{
  const c=get(cameras,'cam_cover_menu')
  assert.equal(c.aspect,'16:9')
  assert.equal(c.menuSafe,.38)
  assert.deepEqual(get(cameras,'cam_cover').target,[18.75,1.58,12.22])
  const width=640,height=360
  for(const mode of ['ink','bayer']){
    let pixels
    const ctx={createImageData:()=>({data:new Uint8ClampedArray(width*height*4)}),putImageData:img=>{pixels=img.data}}
    const hit=render(scene,c,{getContext:()=>ctx},width,height,mode)
    const focal=new Set(['P011','P014','P015','D04','P010'])
    const seen=new Set()
    let luma=0,area=0
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
      const key=hit((x+.5)/width,(y+.5)/height)
      if(x/width<c.menuSafe){
        assert.ok(!focal.has(key))
        luma+=pixels[(y*width+x)*4]
        area++
      }
      if(focal.has(key)){
        assert.ok(x<width-1 && y>0 && y<height-1,key+' clipped')
        seen.add(key)
      }
    }
    assert.deepEqual(seen,focal)
    assert.ok(luma/area<32)
  }
})

test('GLB 2.0 has valid triangles, material bindings, pivots, lenses and punctual lights', async () => {
  const file=Buffer.from(await toGlb(scene,layout).arrayBuffer())
  assert.equal(file.toString('ascii',0,4),'glTF')
  assert.equal(file.readUInt32LE(4),2)
  assert.equal(file.readUInt32LE(8),file.length)
  assert.equal(file.toString('ascii',16,20),'JSON')
  const end=20+file.readUInt32LE(12), doc=JSON.parse(file.toString('utf8',20,end))
  assert.equal(doc.asset.version,'2.0')
  assert.equal(doc.scenes[doc.scene].nodes.length,doc.nodes.length)
  assert.equal(file.readUInt32LE(end+4),0x004e4942)
  assert.equal(file.readUInt32LE(end),file.length-end-8)
  assert.equal(doc.buffers[0].byteLength,file.length-end-8)
  assert.equal(doc.meshes.length,scene.meshes.length)
  for (const p of props) {
    const node=doc.nodes.find(n=>n.name===p.id+'_'+p.type)
    assert.deepEqual(node.translation,[p.x,p.y,p.z])
    assert.ok(doc.meshes[node.mesh])
  }
  for (const mesh of doc.meshes) for (const prim of mesh.primitives) {
    assert.ok(doc.materials[prim.material])
    const {POSITION,NORMAL}=prim.attributes
    assert.equal(doc.accessors[POSITION].count,doc.accessors[NORMAL].count)
    for(const i of [POSITION,NORMAL]){
      const a=doc.accessors[i], v=doc.bufferViews[a.bufferView]
      assert.ok(a.type==='VEC3' && a.componentType===5126 && a.count>0 && a.count%3===0)
      assert.ok(v.buffer===0 && v.byteOffset%4===0 && v.byteOffset+v.byteLength<=doc.buffers[0].byteLength)
      assert.equal(v.byteLength,a.count*12)
      const floats=new Float32Array(file.buffer,file.byteOffset+end+8+v.byteOffset,a.count*3)
      assert.ok(floats.every(Number.isFinite))
      for(let j=0;j<floats.length;j+=3){
        if (i===NORMAL) close(Math.hypot(floats[j],floats[j+1],floats[j+2]),1)
        else for(let k=0;k<3;k++) assert.ok(floats[j+k]>=a.min[k] && floats[j+k]<=a.max[k])
      }
    }
  }
  assert.equal(doc.cameras.length,cameras.length)
  const shutter=doc.nodes.find(n=>n.name==='D08')
  assert.deepEqual(shutter.extras.rooms,['Z07_dock'])
  assert.equal(shutter.extras.type,'shutter')
  close(shutter.extras.open,.55)
  assert.ok(doc.meshes[shutter.mesh].primitives.length>=3)
  assert.equal(doc.cameras.find(c=>c.name==='cam_cover_menu').extras.menuSafe,.38)
  for(const id of ['cam_cover','cam_cover_menu','cam_dock_east',...Array.from({length:10},(_,i)=>'cam_story_'+String(i+1).padStart(2,'0'))]) {
    const c=get(cameras,id), node=doc.nodes.find(n=>n.name===id), lens=doc.cameras[node.camera].perspective
    assert.deepEqual(node.matrix.slice(12,15),c.eye)
    const dir=c.target.map((x,i)=>x-c.eye[i])
    for(let j=0;j<3;j++) close(-node.matrix[8+j],dir[j]/Math.hypot(...dir))
    close(lens.yfov,c.fov*rad)
    close(lens.aspectRatio,c.aspect==='16:9'?16/9:2)
  }
  const bank=doc.extensions.KHR_lights_punctual.lights
  assert.equal(bank.length,lights.length)
  for(const l of lights) {
    const node=doc.nodes.find(n=>n.name===l.id), light=bank[node.extensions.KHR_lights_punctual.light]
    assert.deepEqual(node.translation,get(scene.lights,l.id).pos)
    assert.ok(light.type===l.kind && light.intensity>0 && light.range===l.range)
  }
})
