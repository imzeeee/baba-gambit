import {walls} from './model.mjs'

const paths={
  plan:'M3 3h18v18H3zM3 11h8V3m0 8v4m0 3v3m4-10h6',
  cube:'M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5m-9 5v10',
  camera:'M3 6h4l2-3h6l2 3h4v14H3zM16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  box:'M3 5h18v14H3zM3 9h18m-11 4h4M6 5V3h12v2',
  layers:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  door:'M2 21h20M5 21V3h14v18M9 3v18m6-10v2',
  open:'M2 19V5h7l2 3h9v3M2 19l3-8h17l-3 8H2Z',
  save:'M4 3h13l4 4v14H3V3zM8 3v6h8V3M7 21v-8h10v8',
  download:'M12 2v13m-5-5 5 5 5-5M3 15v6h18v-6',
  mouse:'M5 9a7 7 0 1 1 14 0v6a7 7 0 1 1-14 0zM12 6v4',
  undo:'M9 4 3 10l6 6M3 10h10q8 0 8 9',
  redo:'M15 4l6 6-6 6m6-6H11q-8 0-8 9',
  fit:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6M8 12h8m-4-4v8',
  trash:'M3 6h18m-15 0 1 15h10l1-15M9 6V3h6v3m-5 4v7m4-7v7',
  minus:'M5 12h14',plus:'M5 12h14m-7-7v14'
}
export function icons(){
  for(const el of document.querySelectorAll('[data-icon]')){
    el.insertAdjacentHTML('afterbegin','<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[el.dataset.icon]+'"/></svg>')
  }
}
export function download(file,blob){
  const a=document.createElement('a')
  a.download=file
  a.href=URL.createObjectURL(blob)
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
export function validate(l,modules){
  const fail=m=>{throw Error(m)}
  const list=['rooms','doors','props','lights','cameras']
  if(l.version!==1||l.unit!=='m'||!list.every(k=>Array.isArray(l[k]))||!l.rooms.length||!l.cameras.length)fail('布局版本或分区数据不完整')
  if(!(l.wall>0&&l.wall<=1&&Number.isFinite(l.ambient)))fail('墙厚或环境光无效')
  const numbers=arr=>arr.every(v=>Number.isFinite(v)&&Math.abs(v)<10000)
  for(const k of list){
    const seen=new Set()
    for(const v of l[k]){
      if(!/^[a-zA-Z0-9_-]{1,64}$/.test(v.id)||seen.has(v.id))fail('编号重复或无效')
      seen.add(v.id)
    }
  }
  const rooms=new Set(l.rooms.map(r=>r.id))
  for(const r of l.rooms){
    if(!numbers([r.x,r.z,r.w,r.d,r.height,...r.label])||r.w<1||r.d<1||r.w>100||r.d>100||r.height<=0||r.label.length!==2)fail('分区尺寸无效')
  }
  for(const d of l.doors){
    const shutter=d.kind==='shutter'
    if(!numbers([d.x,d.z,d.width,d.height,d.open])||!Array.isArray(d.rooms)||d.rooms.length!==(shutter?1:2)||!d.rooms.every(id=>rooms.has(id))||!['x','z'].includes(d.axis)||d.width<=0||d.width>100||d.height<=0)fail('门洞无效')
    if(shutter&&(d.open<0||d.open>1))fail('卷帘门开度须在 0 到 1 之间')
  }
  // Require the entire shutter aperture to lie on one exterior wall. A
  // single room in the file alone does not guarantee a single-sided cut.
  const spans=walls(l)
  for(const d of l.doors.filter(d=>d.kind==='shutter')){
    const openings=spans.filter(s=>s.door===d)
    const s=openings[0]
    if(openings.length!==1||s.rooms.length!==1||s.rooms[0]!==d.rooms[0]||
       Math.abs(s.b-s.a-d.width)>1e-6||d.height+.416>s.top)fail('卷帘门须位于完整外墙并预留卷轴空间')
  }
  for(const type of Object.keys(l.modules)){
    const [name,...size]=l.modules[type]
    if(!Object.hasOwn(modules,type)||typeof name!=='string'||size.length!==3||!numbers(size)||size.some(v=>v<=0||v>100))fail('未知道具规格')
  }
  for(const p of l.props)if(!rooms.has(p.room)||!Object.hasOwn(l.modules,p.type)||!numbers([p.x,p.y,p.z,p.w,p.h,p.d,p.rot])||Math.min(p.w,p.h,p.d)<=0)fail('道具参数无效')
  for(const a of l.lights)if(!l.props.some(p=>p.id===a.parent)||!numbers([...a.offset,a.power,a.range,a.angle])||a.offset.length!==3||!['spot','point'].includes(a.kind))fail('灯光参数无效')
  for(const c of l.cameras){
    if(!rooms.has(c.room)||!numbers([...c.eye,...c.target,c.fov])||c.eye.length!==3||c.target.length!==3||c.eye.every((v,i)=>v===c.target[i])||c.fov<18||c.fov>105||!['2:1','16:9'].includes(c.aspect))fail('机位参数无效')
    if(c.menuSafe!==undefined&&(!Number.isFinite(c.menuSafe)||c.menuSafe<=0||c.menuSafe>.5))fail('菜单留白比例须大于 0 且不超过 0.5')
  }
  return l
}
