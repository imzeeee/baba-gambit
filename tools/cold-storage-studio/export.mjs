import {basis,rad} from './model.mjs'
const encoder=new TextEncoder()
const text=v=>encoder.encode(v)
const bytes=n=>new Uint8Array(n)
function header(size){
  const b=bytes(size),view=new DataView(b.buffer)
  return {b,u16:(i,x)=>view.setUint16(i,x,true),u32:(i,x)=>view.setUint32(i,x,true)}
}
function crc32(data){
  let r=-1
  for(const x of data){
    r^=x
    for(let j=0;j<8;j++)r=(r>>>1)^((r&1)?0xedb88320:0)
  }
  return (r^-1)>>>0
}
// One set of click targets must fit both sheets exactly, even after an edit.
export function mapPackage(full,compact){
  const hotspots=full?.hotspots
  const viewBox=`viewBox="${hotspots?.viewBox?.join(' ')}"`
  if(!hotspots || !full.svg?.includes('data-variant="engineering"') || !compact?.svg?.includes('data-variant="compact"') ||
     !full.svg.includes(viewBox) || !compact.svg.includes(viewBox) || JSON.stringify(hotspots)!==JSON.stringify(compact.hotspots)){
    throw new Error('请从同一布局生成工程完整版和游戏精简版，共用同一组热区坐标。')
  }
  const files=[
    [hotspots.image,full.svg],
    [hotspots.compactImage,compact.svg],
    ['map-hotspots.json',JSON.stringify(hotspots,null,2)]
  ]
  const chunks=[],directory=[]
  let offset=0,length=0
  for(const [path,value] of files){
    const name=text(path),payload=text(value),crc=crc32(payload)
    for(const central of [false,true]){
      const h=header(central?46:30),p=central?6:4
      h.u32(0,central?0x02014b50:0x04034b50)
      h.u16(4,20);h.u16(p,20);h.u16(p+8,33)
      h.u32(p+10,crc);h.u32(p+14,payload.length);h.u32(p+18,payload.length);h.u16(p+22,name.length)
      if(central){
        h.u32(42,offset)
        directory.push(h.b,name);length+=46+name.length
      }else chunks.push(h.b,name,payload)
    }
    offset+=30+name.length+payload.length
  }
  const end=header(22)
  end.u32(0,0x06054b50);end.u16(8,files.length);end.u16(10,files.length);end.u32(12,length);end.u32(16,offset)
  return new Blob([...chunks,...directory,end.b],{type:'application/zip'})
}

const colors={floor:'968776',brick:'847569',steel:'867e76',wood:'a77c47',gold:'d99b38',red:'c94a38',glass:'caba9c',ink:'161210',dark:'423a32',paper:'ebe0ca',light:'ffedbb',plaster:'cfc4ac',mist:'e8e2d8'}
function rgb(tone){
  return (colors[tone]||colors.steel).match(/../g).map(x=>(parseInt(x,16)/255)**2.2)
}

// glTF 2.0, +Y up, metres. Per-object pivots survive import in Blender.
export function toGlb(scene,layout){
  const mats=Object.keys(colors)
  const doc={asset:{version:'2.0',generator:'Cold Storage Studio'},scene:0,scenes:[{nodes:[]}],nodes:[],meshes:[],materials:mats.map(name=>({
    name,pbrMetallicRoughness:{baseColorFactor:[...rgb(name),1],metallicFactor:name==='steel'?.52:0,roughnessFactor:.78},
    ...(name==='light'?{emissiveFactor:rgb(name)}:{})
  })),cameras:[],accessors:[],bufferViews:[],buffers:[]}
  const node=entry=>doc.scenes[0].nodes.push(doc.nodes.push(entry)-1)
  const data=[]
  let size=0
  function attribute(values,position=false) {
    const array=new Float32Array(values)
    data.push(array)
    const bufferView=doc.bufferViews.push({buffer:0,byteOffset:size,byteLength:array.byteLength,target:34962})-1
    size+=array.byteLength
    const spec={bufferView,componentType:5126,count:array.length/3,type:'VEC3'}
    if(position){
      spec.min=[Infinity,Infinity,Infinity];spec.max=[-Infinity,-Infinity,-Infinity]
      for(let i=0;i<array.length;i++){
        spec.min[i%3]=Math.min(array[i],spec.min[i%3]);spec.max[i%3]=Math.max(array[i],spec.max[i%3])
      }
    }
    return doc.accessors.push(spec)-1
  }
  for(const m of scene.meshes){
    if(!m.faces.length)continue
    const p=layout.props.find(p=>p.id===m.id),pivot=p?[p.x,p.y,p.z]:[0,0,0]
    const groups=new Map()
    for(const {vertices,n,tone} of m.faces){
      if(!groups.has(tone))groups.set(tone,{positions:[],normals:[]})
      const group=groups.get(tone)
      for(let i=2;i<vertices.length;i++)for(const v of [vertices[0],vertices[i-1],vertices[i]]){
        group.positions.push(v[0]-pivot[0],v[1]-pivot[1],v[2]-pivot[2]);group.normals.push(...n)
      }
    }
    const primitives=Array.from(groups,([tone,g])=>({attributes:{POSITION:attribute(g.positions,true),NORMAL:attribute(g.normals)},material:mats.indexOf(tone)}))
    const name=p?m.id+'_'+p.type:m.id
    const extras={rooms:m.rooms,kind:m.kind}
    const gate=m.kind==='door'&&layout.doors.find(d=>d.id===m.id&&d.kind==='shutter')
    if(gate)Object.assign(extras,{type:gate.kind,open:gate.open,width:gate.width,height:gate.height})
    node({name,translation:pivot,mesh:doc.meshes.push({name,primitives})-1,extras})
  }
  for(const c of layout.cameras){
    const {right,up,front}=basis(c)
    const camera=doc.cameras.push({name:c.id,type:'perspective',
      ...(c.menuSafe!=null?{extras:{menuSafe:c.menuSafe}}:{}),
      perspective:{aspectRatio:c.aspect==='16:9'?16/9:2,yfov:c.fov*rad,znear:.06,zfar:250}})-1
    node({name:c.id,camera,matrix:[...right,0,...up,0,...front.map(v=>-v),0,...c.eye,1]})
  }
  if(scene.lights.length){
    doc.extensionsUsed=['KHR_lights_punctual']
    const lights=scene.lights.map((l,light)=>{
      node({name:l.id,translation:l.pos,rotation:[-Math.SQRT1_2,0,0,Math.SQRT1_2],extensions:{KHR_lights_punctual:{light}}})
      return {name:l.id,type:l.kind,intensity:l.power*28,color:rgb(l.color),range:l.range,
        ...(l.kind==='spot'?{spot:{outerConeAngle:l.angle*rad,innerConeAngle:l.angle*rad*.78}}:{})}
    })
    doc.extensions={KHR_lights_punctual:{lights}}
  }
  doc.buffers.push({byteLength:size})
  const json=text(JSON.stringify(doc)),pad=bytes((4-json.length%4)%4).fill(32)
  const h=header(20),bin=header(8)
  h.u32(0,0x46546c67);h.u32(4,2);h.u32(8,28+size+json.length+pad.length);h.u32(12,json.length+pad.length);h.u32(16,0x4e4f534a)
  bin.u32(0,size);bin.u32(4,0x004e4942)
  return new Blob([h.b,json,pad,bin.b,...data],{type:'model/gltf-binary'})
}
