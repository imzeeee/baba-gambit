import {buildScene, basis, add, sub, mul, rad} from './model.mjs'
import {blueprint} from './blueprint.mjs'
import {render} from './render.mjs'
import {mapPackage,toGlb} from './export.mjs'
import {icons,download,validate} from './controls.mjs'

const $=id=>document.getElementById(id)
const clone=structuredClone, clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
const frame=$('frame'), viewport=$('viewport'), canvas=document.querySelector('canvas')
const controls=['x','z','y','rot']
const initial=await (await fetch('./layout.json')).json()
let layout=clone(initial),camera=clone(layout.cameras[0]),room=camera.room,selected=''
let mode='plan',compact=false,style='ink',zoom=1,pan=[0,0],drag,scene,pick,transform,notification,raf
const undo=[],redo=[]
const currentRoom=()=>layout.rooms.find(r=>r.id===room)
const prop=()=>layout.props.find(p=>p.id===selected)
const light=()=>layout.lights.find(l=>l.parent===selected)
const door=()=>layout.doors.find(d=>d.id===$('door').value)
const isPlan=()=>mode==='plan'
const pad=n=>String(n).padStart(2,'0')
const ratio=()=>camera.aspect==='2:1'?2:16/9
const roomTag=r=>r.id.slice(0,3).replace('Z','Z-')
const width=3840
const height=()=>Math.round(width/ratio())
icons()
function toast(text){
  clearTimeout(notification)
  $('toast').textContent=text
  $('toast').hidden=false
  notification=setTimeout(()=>$('toast').hidden=true,2600)
}
function snapshot(){return clone({layout,room,selected,camera})}
function remember(data=snapshot()){
  undo.push(data)
  if(undo.length>40)undo.shift()
  redo.length=0
}
function restore(source,dest){
  if(!source.length)return
  dest.push(snapshot())
  ;({layout,room,selected,camera}=source.pop())
  refresh()
}
function edit(fn){
  remember()
  fn()
  refresh()
}
function options(id,list,value){
  const el=$(id)
  el.replaceChildren(...list.map(([key,name])=>new Option(name,key)))
  if(list.some(([k])=>k===value))el.value=value
}
function pressed(id,value){$(id).setAttribute('aria-pressed',String(value))}
function updateFields(){
  const p=prop()
  $('transform').hidden=!p
  $('remove').disabled=!p
  if(p)for(const key of controls)$(key).value=p[key]
  const l=light()
  $('lightPanel').hidden=!l
  if(l){
    $('power').value=l.power
    $('lightValue').value=l.power
  }
}
function panel(portalId=$('door').value){
  const r=currentRoom(),props=layout.props.filter(p=>p.room===room)
  $('undo').disabled=!undo.length
  $('redo').disabled=!redo.length
  $('zoneCount').textContent=pad(layout.rooms.length)+' ZONES'
  $('propCount').textContent=pad(props.length)+' / '+pad(layout.props.length)
  $('roomList').replaceChildren(...layout.rooms.map(zone=>{
    const btn=document.createElement('button')
    const id=document.createElement('span'),n=document.createElement('small')
    id.className='room-code'
    id.textContent=roomTag(zone)
    n.textContent=pad(layout.props.filter(p=>p.room===zone.id).length)
    btn.append(id,zone.name,n)
    btn.setAttribute('aria-pressed',String(room===zone.id))
    btn.onclick=()=>changeRoom(zone.id)
    return btn
  }))
  options('room',layout.rooms.map(z=>[z.id,roomTag(z)+'  '+z.name]),room)
  $('roof').checked=r.roof
  $('cut').checked=!isPlan()&&camera.section
  options('camera',layout.cameras.map(c=>[c.id,c.id.replace('cam_','').replace('story_','S').replace('cover_menu','menu').toUpperCase()+'  /  '+c.name]),camera.id)
  options('prop',[['','点选图中道具'],...props.map(p=>[p.id,p.id+'  ·  '+layout.modules[p.type][0]])],selected)
  options('module',Object.entries(layout.modules).map(([type,[name]])=>[type,name]),$('module').value||'crate')
  const portals=layout.doors.filter(d=>d.rooms.includes(room))
  $('doorsPanel').hidden=!portals.length
  options('door',portals.map(d=>{
    const other=layout.rooms.find(z=>z.id!==room&&d.rooms.includes(z.id))
    return [d.id,d.id+'  ·  '+(d.name??other?.name??'室外')]
  }),portalId)
  const d=door(),shutter=d?.kind==='shutter'
  $('shutterRow').hidden=!shutter
  $('openDoor').textContent=shutter?(d.open===1?'关闭':'全开'):(d?.open?'关门':'开门')
  if(shutter){
    $('shutter').value=Math.round(d.open*100)
    updateClearance()
  }
  updateFields()
}
function changeRoom(id){
  room=id;selected=''
  if(!isPlan()&&!camera.section){
    const c=layout.cameras.find(c=>c.room===id&&!c.section)
    if(c)camera=clone(c)
  }
  refresh()
}
function choose(id){
  const p=layout.props.find(p=>p.id===id)
  selected=p?.id||''
  if(p)room=p.room
  panel()
  draw()
}
function layoutView(){
  const plan=isPlan()
  document.body.classList.toggle('camera',!plan)
  $('cameraPanel').hidden=plan
  $('planVariant').hidden=!plan
  pressed('engineering',!compact)
  pressed('compact',compact)
  $('drawing').hidden=!plan
  canvas.hidden=plan
  $('hud').hidden=plan
  $('hud').querySelector('strong').textContent=camera.name
  $('hud').querySelector('span').textContent=camera.id
  for(const [id,state] of Object.entries({plan,perspective:!plan,wide:camera.aspect==='16:9',cine:camera.aspect==='2:1',ink:style==='ink',bayer:style==='bayer'}))pressed(id,state)
  $('fov').value=camera.fov
  $('fovValue').value=camera.fov+'°'
  $('hint').textContent=plan?'拖动道具移动  ·  拖动画纸平移  ·  滚轮缩放':'拖动环视  ·  Shift 拖动平移  ·  滚轮调焦  ·  单击选物'
  const sheet=compact?'B1   /   '+pad(layout.rooms.length)+' HOTSPOTS':'B1   /   1 GRID = 1 m'
  $('readout').value=plan?sheet:camera.aspect+'   /   '+(style==='ink'?'INK OUTLINE':'BAYER 4×4')
  $('route').textContent=plan?'A':'B'
  $('routeTitle').textContent=plan?'地图蓝图包':'场景参考图'
  $('format').textContent=plan?'2 SVG + JSON':'PNG  '+width+' × '+height()
  $('download').lastChild.textContent=plan?'导出蓝图包':'导出 PNG'
  $('zoomLabel').value=plan?Math.round(zoom*100)+'%':camera.fov+'°'
  const aspect=plan?1200/740:ratio(),margin=viewport.clientWidth<600?26:56
  const w=Math.max(1,Math.min(viewport.clientWidth-margin,(viewport.clientHeight-(plan?margin:margin+36))*aspect))
  frame.style.width=w+'px'
  frame.style.height=w/aspect+'px'
  frame.style.transform=plan?'translate('+pan[0]+'px,'+pan[1]+'px) scale('+zoom+')':''
  return w
}
function draw(quick=false){
  cancelAnimationFrame(raf)
  raf=requestAnimationFrame(()=>{
    const w=layoutView()
    if(isPlan()){
      const bp=blueprint(layout,selected||room,compact)
      transform=bp.hotspots.transform
      $('drawing').innerHTML=bp.svg
    }else{
      scene??=buildScene(layout,camera.section)
      const rw=Math.round(Math.max(300,Math.min(quick?580:2200,w*(quick?.65:1.7))))
      pick=render(scene,camera,canvas,rw,Math.round(rw/ratio()),style,selected,quick)
    }
  })
}
function refresh(portalId){
  scene=null
  panel(portalId)
  draw()
}
function useCamera(c){
  mode='perspective'
  camera=clone(c)
  room=c.room;selected=''
  refresh(c.door)
}
$('plan').onclick=()=>{mode='plan';refresh()}
$('engineering').onclick=()=>{compact=false;draw()}
$('compact').onclick=()=>{compact=true;draw()}
$('perspective').onclick=()=>{
  if(isPlan()&&camera.room!==room){
    const c=layout.cameras.find(c=>c.room===room&&!c.section)
    if(c)camera=clone(c)
  }
  mode='perspective';refresh()
}
$('fit').onclick=()=>{
  if(isPlan()){pan=[0,0];zoom=1;draw()}
  else useCamera(layout.cameras.find(c=>c.id===camera.id))
}
$('camera').onchange=e=>useCamera(layout.cameras.find(c=>c.id===e.target.value))
$('newCam').onclick=()=>{
  $('cameraDialog').returnValue=''
  $('camName').value='自定义 '+pad(layout.cameras.filter(c=>c.id.startsWith('cam_custom')).length+1)
  $('cameraDialog').showModal()
  $('camName').select()
}
function newId(prefix,items){
  let n=1
  while(items.some(item=>item.id===prefix+String(n).padStart(3,'0')))n++
  return prefix+String(n).padStart(3,'0')
}
$('cameraDialog').onclose=()=>{
  if($('cameraDialog').returnValue!=='ok'||!$('camName').value.trim())return
  edit(()=>{
    camera={...camera,id:newId('cam_custom_',layout.cameras),name:$('camName').value.trim(),room}
    layout.cameras.push(clone(camera))
  })
  toast('机位已加入布局，导出布局可留存')
}
$('fov').oninput=e=>{camera.fov=+e.target.value;draw(true)}
$('fov').onchange=()=>draw()
$('power').oninput=e=>{$('lightValue').value=e.target.value}
$('power').onchange=e=>edit(()=>{light().power=+e.target.value})
for(const [id,aspect] of [['wide','16:9'],['cine','2:1']])$(id).onclick=()=>{camera.aspect=aspect;draw()}
for(const s of ['ink','bayer'])$(s).onclick=()=>{style=s;draw()}
$('room').onchange=e=>changeRoom(e.target.value)
$('roof').onchange=e=>edit(()=>{
  currentRoom().roof=e.target.checked
  if(isPlan()||camera.section){
    camera=clone(layout.cameras.find(c=>c.id==='cam_section')||camera)
    camera.section=false
    mode='perspective'
  }
})
$('cut').onchange=e=>{
  camera=clone(layout.cameras.find(c=>c.id==='cam_section')||camera)
  camera.section=e.target.checked
  mode='perspective';selected=''
  refresh()
}
$('door').onchange=()=>panel()
function updateClearance(){
  const lift=+$('shutter').value
  $('clearance').value=lift+'% · '+(door().height*lift/100).toFixed(2)+' m'
}
$('shutter').oninput=updateClearance
$('shutter').onchange=()=>edit(()=>{door().open=+$('shutter').value/100})
$('openDoor').onclick=()=>edit(()=>{
  const d=door()
  d.open=d.kind==='shutter'?(d.open===1?0:1):(d.open?0:88)
  if(isPlan())toast(d.id+(d.open?' 已开启':' 已关闭')+' · 透视取景查看门扇')
})
$('prop').onchange=e=>choose(e.target.value)
$('remove').onclick=()=>{if(prop())edit(()=>{
  layout.props=layout.props.filter(p=>p.id!==selected)
  layout.lights=layout.lights.filter(l=>l.parent!==selected)
  selected=''
})}
function constrain(p){
  const r=currentRoom(),a=p.rot*rad
  const edge=layout.wall/2, c=Math.abs(Math.cos(a)),s=Math.abs(Math.sin(a))
  const dx=Math.min(r.w/2,edge+(c*p.w+s*p.d)/2),dz=Math.min(r.d/2,edge+(s*p.w+c*p.d)/2)
  p.x=+clamp(p.x,r.x+dx,r.x+r.w-dx).toFixed(3)
  p.z=+clamp(p.z,r.z+dz,r.z+r.d-dz).toFixed(3)
  p.y=+clamp(p.y,0,r.height-p.h).toFixed(3)
  p.rot=((p.rot%360)+360)%360
}
for(const key of controls)$(key).onchange=e=>{
  const v=e.target.valueAsNumber
  if(!Number.isFinite(v)){updateFields();return}
  edit(()=>{const p=prop();p[key]=v;constrain(p)})
}
$('add').onclick=()=>edit(()=>{
  const r=currentRoom(),type=$('module').value,[,w,h,d]=layout.modules[type]
  const id=newId('P',layout.props)
  const y=({pendant:3.03,notice:1.5,beacon:2.68,pipe:3.55,hood:2.85})[type]||0
  const p={id,type,room,x:r.x+r.w/2,z:r.z+r.d/2,y,w,h,d,rot:0}
  const obstacles=layout.props.filter(q=>q.room===room&&q.y<y+h&&q.y+q.h>y)
  for(let k=0;k<160;k++){
    const a=k*2.4,radius=.5*Math.sqrt(k)
    p.x=r.x+r.w/2+radius*Math.cos(a)
    p.z=r.z+r.d/2+radius*Math.sin(a)
    constrain(p)
    if(Math.hypot(p.x-r.label[0],p.z-r.label[1])<1.6)continue
    if(!obstacles.some(q=>Math.abs(q.x-p.x)<(q.w+w)/2+.12&&Math.abs(q.z-p.z)<(q.d+d)/2+.12))break
  }
  selected=id
  layout.props.push(p)
  if(['pendant','beacon','streetlight'].includes(type)){
    const ref=initial.props.find(q=>q.type===type)
    const light=initial.lights.find(l=>l.parent===ref.id)
    layout.lights.push({...clone(light),id:newId('L',layout.lights),parent:id})
  }
})
$('undo').onclick=()=>restore(undo,redo)
$('redo').onclick=()=>restore(redo,undo)
document.addEventListener('keydown',e=>{
  if(e.target.matches('input,select')||$('cameraDialog').open)return
  if(e.ctrlKey||e.metaKey){
    const key=e.key.toLowerCase()
    if(['z','y','s'].includes(key)){
      e.preventDefault()
      $(key==='s'?'save':key==='y'||e.shiftKey?'redo':'undo').click()
    }
  }else if(e.key==='Delete')$('remove').click()
  else if(e.key==='Escape')choose('')
})
let qualityTimer
function magnify(direction){
  if(isPlan()){
    zoom=clamp(zoom*1.16**direction,.55,6)
    if(zoom<=1)pan=[0,0]
  }else camera.fov=clamp(camera.fov-direction*3,18,105)
  draw(true)
  clearTimeout(qualityTimer)
  if(!isPlan())qualityTimer=setTimeout(()=>draw(),150)
}
$('less').onclick=()=>magnify(-1)
$('more').onclick=()=>magnify(1)
viewport.onwheel=e=>{e.preventDefault();magnify(-Math.sign(e.deltaY))}
viewport.oncontextmenu=e=>e.preventDefault()
viewport.onpointerdown=e=>{
  if(drag)return
  const box=frame.getBoundingClientRect()
  const id=e.target.closest('[data-prop]')?.dataset.prop
  const zone=e.target.closest('[data-room]')?.dataset.room
  drag={x:e.clientX,y:e.clientY,box,id,zone,pan:[...pan],cam:clone(camera),shift:e.shiftKey||e.button!==0}
  viewport.setPointerCapture(e.pointerId)
  if(id&&!drag.shift){
    choose(id)
    drag.p=clone(prop());drag.before=snapshot()
  }
}
viewport.onpointermove=e=>{
  if(!drag)return
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y
  if(!drag.moved&&Math.hypot(dx,dy)<3)return
  drag.moved=true
  if(isPlan()){
    if(drag.p){
      const k=1200/drag.box.width/transform.scale,p=prop()
      p.x=drag.p.x+dx*k;p.z=drag.p.z+dy*k
      constrain(p);updateFields();scene=null
    }else pan=[drag.pan[0]+dx,drag.pan[1]+dy]
  }else{
    const c=drag.cam
    const offset=sub(c.target,c.eye),r=Math.hypot(...offset)
    if(drag.shift){
      const {up,right}=basis(c)
      const shift=mul(add(mul(up,dy),mul(right,-dx)),2*r*Math.tan(c.fov*rad/2)/drag.box.height)
      camera.eye=add(c.eye,shift);camera.target=add(c.target,shift)
    }else{
      const az=Math.atan2(offset[0],offset[2])-dx*.005
      const el=clamp(Math.asin(offset[1]/r)+dy*.005,-1.54,1.54)
      const v=mul([Math.sin(az)*Math.cos(el),Math.sin(el),Math.cos(az)*Math.cos(el)],r)
      if(c.id==='cam_section'||c.section)camera.eye=sub(c.target,v)
      else camera.target=add(c.eye,v)
    }
  }
  draw(true)
}
viewport.onpointerup=viewport.onpointercancel=viewport.onlostpointercapture=e=>{
  if(!drag)return
  const d=drag;drag=null
  if(d.moved&&d.before){remember(d.before);panel()}
  if(!d.moved&&e.type==='pointerup'){
    if(!isPlan()){
      const u=(d.x-d.box.left)/d.box.width,v=(d.y-d.box.top)/d.box.height
      if(u>=0&&u<1&&v>=0&&v<1)choose(pick?.(u,v))
    }else if(d.zone&&!d.id)changeRoom(d.zone)
    else if(!d.id)choose('')
  }
  draw()
}
$('load').onclick=()=>$('file').click()
$('file').onchange=async e=>{
  try{
    const file=e.target.files[0]
    if(!file)return
    const fresh=validate(JSON.parse(await file.text()),initial.modules)
    blueprint(fresh);buildScene(fresh)
    edit(()=>{
      layout=fresh;camera=clone(layout.cameras[0]);room=camera.room;selected=''
      mode='plan';pan=[0,0];zoom=1
    })
    toast('已载入 '+file.name)
  }catch(err){toast('无法打开布局 · '+err.message)}
  finally{e.target.value=''}
}
$('save').onclick=()=>download('layout.json',new Blob([JSON.stringify(layout,null,2)],{type:'application/json'}))
$('glb').onclick=()=>download('cold-storage.glb',toGlb(buildScene(layout),layout))
async function png(l,c,s,h){
  if(typeof OffscreenCanvas==='function'&&OffscreenCanvas.prototype.convertToBlob&&typeof Worker==='function'){
    const worker=new Worker(new URL('./png.mjs',import.meta.url),{type:'module'})
    try{
      return await new Promise((resolve,reject)=>{
        worker.onmessage=({data})=>data.error?reject(Error(data.error)):resolve(data.blob)
        worker.onerror=e=>reject(Error(e.message))
        worker.postMessage({layout:l,camera:c,style:s,width,height:h})
      })
    }finally{worker.terminate()}
  }
  const output=document.createElement('canvas')
  render(buildScene(l,c.section),c,output,width,h,s)
  return new Promise(resolve=>output.toBlob(resolve,'image/png'))
}
$('download').onclick=async()=>{
  if(isPlan()){
    download('cold-storage-blueprint.zip',mapPackage(blueprint(layout),blueprint(layout,null,true)))
    return
  }
  const c=clone(camera),s=style,targetHeight=height(),l=clone(layout)
  $('download').disabled=true
  toast('正在生成 '+width+' × '+targetHeight+' 参考图…')
  try{
    await new Promise(done=>setTimeout(done,40))
    const blob=await png(l,c,s,targetHeight)
    if(!blob)throw Error('请重试')
    download(c.id+'-'+s+'.png',blob)
    toast('已导出 '+width+' × '+targetHeight+' PNG')
  }catch(err){toast('导出失败 · '+err.message)}
  finally{$('download').disabled=false}
}
new ResizeObserver(()=>draw()).observe(viewport)
refresh()
