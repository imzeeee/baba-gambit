// Optional integration check, run from the game repository on a QA workstation.
import {headlessClient,pause} from '../qa/headless-client.mjs'
import {fileURLToPath} from 'node:url'
import {copyFileSync,mkdirSync,readFileSync,existsSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {listen} from './server.mjs'
import {once} from 'node:events'
import {blueprint} from './blueprint.mjs'
import {mapPackage} from './export.mjs'
const layout=JSON.parse(readFileSync(new URL('./layout.json',import.meta.url)))
const full=blueprint(layout),compact=blueprint(layout,null,true)
const {hotspots}=full
const out=new URL('../../artifacts/cold-storage-studio/',import.meta.url)
const folder=new URL('downloads-'+Date.now()+'/',out)
mkdirSync(folder,{recursive:true})
const server=listen(0)
await once(server,'listening')
const base='http://127.0.0.1:'+server.address().port+'/'
const client=await headlessClient(out,9877)
const {send,ev,press,wait,viewport,errors}=client
const shots=[]
const screenshot=async name=>{
  await client.screenshot(name)
  shots.push(name)
}
const get=async name=>{
  const path=new URL(name,folder)
  for(let i=0;i<450&&!existsSync(path);i++)await pause(100)
  return readFileSync(path)
}
const choose=(id,value)=>ev("(()=>{const el=document.querySelector('#"+id+"');el.value='"+value+"';el.dispatchEvent(new Event('change'));return el.value})()")
const settle=()=>ev('new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))))')
const isQuick=process.argv.includes('--quick')
const verifyViewport=async(w,h)=>{
  await viewport(w,h)
  await settle()
  assert(await ev('document.documentElement.scrollWidth<=innerWidth && (innerWidth<740 || document.documentElement.scrollHeight<=innerHeight)'),w+' × '+h)
}
async function testRoomLabels(){
  const rect=await ev('document.querySelector("#drawing svg").getBoundingClientRect().toJSON()')
  for(const {label:[u,v],id} of hotspots.rooms){
    const point={x:rect.left+rect.width*u,y:rect.top+rect.height*v}
    for(const type of ['mousePressed','mouseReleased'])
      await send('Input.dispatchMouseEvent',{type,button:'left',clickCount:1,...point})
    await settle()
    assert.equal(await ev('document.querySelector("#room").value'),id)
  }
  await choose('room','Z02_screening')
}
async function exportPng(name,height=2160){
  await press('#download')
  const png=await get(name+'.png')
  assert.equal(png.readUInt32BE(16),3840)
  assert.equal(png.readUInt32BE(20),height)
  await wait('document.querySelector("#toast").hidden')
}
// Supply artwork-only PNG proofs as well as screenshots of the real editor.
async function proof(svg){
  const data=await ev(`(async()=>{
    const img=new Image()
    img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(${JSON.stringify(svg)})
    await img.decode()
    const canvas=document.createElement('canvas')
    canvas.width=img.naturalWidth*2
    canvas.height=img.naturalHeight*2
    canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height)
    return canvas.toDataURL().split(',')[1]
  })()`)
  return Buffer.from(data,'base64')
}
try{
  await send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:fileURLToPath(folder)})
  await viewport(1600,1000)
  await send('Page.navigate',{url:base})
  await wait('document.querySelector("#drawing svg")')
  await settle()
  await screenshot('blueprint')
  const viewBox=await ev('document.querySelector("#drawing svg").getAttribute("viewBox")')
  await press('#compact')
  await settle()
  assert.equal(await ev('document.querySelector("#drawing svg").dataset.variant'),'compact')
  assert.equal(await ev('document.querySelector("#drawing svg").getAttribute("viewBox")'),viewBox)
  await screenshot('blueprint-compact')
  if(!isQuick){
    await press('#download')
    const zip=await get('cold-storage-blueprint.zip')
    assert.ok(zip.equals(Buffer.from(await mapPackage(full,compact).arrayBuffer())), 'Downloaded ZIP differs from the default dual sheet package')
    for(const w of [320,390]){
      await verifyViewport(w,844)
      await testRoomLabels()
      await settle()
      await screenshot('compact-'+w)
    }
    await verifyViewport(1600,1000)
  }
  await press('#engineering')
  assert.equal(await ev('document.querySelector("#drawing svg").dataset.variant'),'engineering')
  await press('#perspective')
  await wait('document.querySelector("canvas").width>400')
  await settle()
  await screenshot('cam_cover')
  await choose('camera','cam_cover_menu')
  await settle()
  await screenshot('cam_cover_menu')
  if(!isQuick)await exportPng('cam_cover_menu-ink')
  await press('#bayer')
  await settle()
  await screenshot('cam_cover_menu-bayer')
  if(!isQuick)await exportPng('cam_cover_menu-bayer')
  await press('#ink')
  await choose('camera','cam_dock_east')
  await settle()
  assert.equal(await ev('document.querySelector("#door").value'),'D08')
  const lift=()=>ev('document.querySelector("#shutter").value')
  assert.equal(await lift(),'55')
  await screenshot('dock-east')
  await press('#openDoor')
  await settle()
  assert.equal(await lift(),'100')
  await screenshot('dock-east-open')
  await press('#openDoor')
  await settle()
  assert.equal(await lift(),'0')
  await screenshot('dock-east-closed')
  await choose('shutter','75')
  assert.equal(await lift(),'75')
  for(const target of ['0','100','55']){
    await press('#undo')
    assert.equal(await lift(),target)
  }
  await choose('camera','cam_cover')
  await settle()
  if(!isQuick){
    await press('#glb')
    const glb=await get('cold-storage.glb')
    assert.equal(glb.toString('ascii',0,4),'glTF')
    assert.equal(glb.readUInt32LE(8),glb.length)
    const doc=JSON.parse(glb.toString('utf8',20,20+glb.readUInt32LE(12)))
    assert.equal(doc.nodes.find(n=>n.name==='D08').extras.open,.55)
    assert.equal(doc.cameras.find(c=>c.name==='cam_cover_menu').extras.menuSafe,.38)
    await exportPng('cam_cover-ink')
    await press('#bayer')
    await press('#cine')
    await settle()
    await screenshot('bayer')
    await exportPng('cam_cover-bayer',1920)
    await press('#ink')
    for(let i=1;i<=10;i++){
      const id='cam_story_'+String(i).padStart(2,'0')
      assert.equal(await choose('camera',id),id)
      await settle()
      await screenshot(id)
    }
    await press('#cut')
    await settle()
    await screenshot('section')
    await press('#cut')
    await press('#roof')
    await settle()
    await screenshot('roof')
    await choose('camera','cam_cover')
    await press('#newCam')
    await press('dialog .primary')
    await wait('document.querySelector("#camera").value.startsWith("cam_custom")')
    await press('#plan')
    await settle()
    const count=await ev('document.querySelectorAll("[data-prop]").length')
    // Real pointer drag across the SVG. The selected glyph gets re-rendered
    // during capture, but the viewport must retain the pointer until release.
    const mouse=await ev(`(()=>{const b=document.querySelector('[data-prop="P011"]').getBoundingClientRect();return {x:b.x+b.width*.32,y:b.y+b.height*.39}})()`)
    await send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',buttons:1,clickCount:1,...mouse})
    await send('Input.dispatchMouseEvent',{type:'mouseMoved',button:'left',buttons:1,x:mouse.x-18,y:mouse.y+9})
    await send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,x:mouse.x-18,y:mouse.y+9})
    await settle()
    assert(await ev('document.querySelector("#prop").value==="P011" && +document.querySelector("#x").value<14.45'))
    await press('#undo')
    await choose('prop','P014')
    assert(await ev('document.querySelector("#power").value==="12"'))
    await choose('power','9')
    await press('#undo')
    assert(await ev('document.querySelector("#power").value==="12"'))
    await press('#openDoor')
    assert.equal(await ev('document.querySelector("#openDoor").textContent'),'关门')
    await press('#undo')
    await choose('module','crate')
    await press('#add')
    await settle()
    assert.equal(await ev('document.querySelectorAll("[data-prop]").length'),count+1)
    await choose('rot','45')
    await choose('x','12.7')
    await press('#save')
    const edited=JSON.parse(await get('layout.json'))
    assert.equal(edited.props.at(-1).rot,45);assert.equal(edited.props.at(-1).x,12.7)
    assert(edited.cameras.at(-1).id.startsWith('cam_custom'))
    await press('#remove')
    await press('#undo')
    await press('#redo')
    await settle()
    assert.equal(await ev('document.querySelectorAll("[data-prop]").length'),count)
    const {root}=await send('DOM.getDocument')
    const {nodeId}=await send('DOM.querySelector',{nodeId:root.nodeId,selector:'#file'})
    await send('DOM.setFileInputFiles',{nodeId,files:[fileURLToPath(new URL('layout.json',folder))]})
    await wait('document.querySelectorAll("[data-prop]").length==='+String(count+1))
    for(const [w,h] of [[1280,720],[1280,800],[1440,900],[390,844],[320,844]])await verifyViewport(w,h)
  }
  const sheets=isQuick?[]:[[hotspots.image,full.svg],[hotspots.compactImage,compact.svg]]
  for(const sheet of sheets)sheet.push(await proof(sheet[1]))
  assert.deepEqual(errors,[])
  const urls=await ev('performance.getEntriesByType("resource").map(r=>r.name)')
  assert(urls.every(u=>u.startsWith(base)))
  console.log('Local resources only · console errors: 0 · '+fileURLToPath(folder))
  if(!isQuick){
    const dest=new URL('exports/',out)
    mkdirSync(dest,{recursive:true})
    for(const name of ['cold-storage-blueprint.zip','cold-storage.glb','cam_cover_menu-ink.png','cam_cover_menu-bayer.png','cam_cover-ink.png','cam_cover-bayer.png'])
      copyFileSync(new URL(name,folder),new URL(name,dest))
    for(const [name,svg,png] of sheets){
      writeFileSync(new URL(name,dest),svg)
      writeFileSync(new URL(name.replace('.svg','.png'),dest),png)
    }
    writeFileSync(new URL('map-hotspots.json',dest),JSON.stringify(hotspots,null,2))
    writeFileSync(new URL('browser.json',out),JSON.stringify({base,urls,errors,downloads:fileURLToPath(folder),screenshots:shots},null,2))
  }
}finally{console.log(errors);client.close();server.closeAllConnections();server.close()}
