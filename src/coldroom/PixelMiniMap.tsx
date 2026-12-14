import {useState} from 'react';
import {COLDROOM_ROOMS,type ColdroomRoomId} from './coldroomMap';
import {visibleColdroomSecrets,type SecretContext} from './coldroomSecrets';
import {useSecretStore} from './secretStore';
import type {CanvasActor} from './PixelCanvasRoom';
export default function PixelMiniMap({roomId,placements,context,seenBanterIds,onTravel}:{roomId:ColdroomRoomId;placements:readonly(CanvasActor&{roomId:ColdroomRoomId})[];context:SecretContext;seenBanterIds:readonly string[];onTravel:(room:ColdroomRoomId)=>void}){
 const [open,setOpen]=useState(()=>typeof matchMedia==='function'&&!matchMedia('(max-width:700px)').matches),known=useSecretStore(s=>s.data.discoveredColdroomSecrets),secrets=visibleColdroomSecrets(context);
 return <aside className="pixel-mini" data-pixel-minimap data-open={open}><button type="button" aria-expanded={open} onClick={()=>setOpen(v=>!v)} aria-label={open?'收起冷库导览':'展开冷库导览'}>导览图 {open?'−':'+'}</button>{open&&<nav aria-label="冷库五房间导览">{COLDROOM_ROOMS.map(room=>{const people=placements.filter(p=>p.roomId===room.id),hasBanter=people.some(p=>p.banterId&&!seenBanterIds.includes(p.banterId)),unread=secrets.some(e=>e.roomId===room.id&&!known.includes(e.id));return <button key={room.id} type="button" data-minimap-room={room.id} aria-current={roomId===room.id?'location':undefined} onClick={()=>onTravel(room.id)}><i className={roomId===room.id?'pixel-mini-player':''}/><span>{room.name.replace(' / 茶水间','').replace('NO.09 的','')}</span><small>{people.length}席</small>{hasBanter?<b aria-label="有争执" className="pixel-mini-banter">!</b>:unread?<b aria-label="有未发现见闻" className="pixel-mini-secret">·</b>:<b/>}</button>;})}<small>点房间直达 · 不消耗 AP</small></nav>}</aside>;
}
