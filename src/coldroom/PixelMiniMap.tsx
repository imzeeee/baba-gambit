import {useState, type RefObject} from 'react';
import {COLDROOM_ROOMS,type ColdroomRoomId} from './coldroomMap';
import {visibleColdroomSecrets,type SecretContext} from './coldroomSecrets';
import {useSecretStore} from './secretStore';
import type {CanvasActor} from './PixelCanvasRoom';
import {PIXEL_DOORS,TABLE_CLEARANCE} from './pixelRooms';
import {doorTransform,FLOOR_VIEW,floorContour} from './pixelPlan';

const names:Record<ColdroomRoomId,string> = {
  potato_box:'储物纸箱', central_hall:'中央大厅', shelf_alcove:'货架暗角',
  waiting_room:'死斗候场', kitchen_door:'后厨门前',
};
const plans = new Map(COLDROOM_ROOMS.map(({id}) => [
  id, floorContour(id).map(p=>`${p.x},${p.y}`).join(' '),
]));

function Floor({id,pin}:{id:ColdroomRoomId; pin?:RefObject<SVGGElement>}) {
  const table=TABLE_CLEARANCE;
  return <svg viewBox={FLOOR_VIEW} aria-hidden="true" data-map-floor={id}>
    <polygon points={plans.get(id)} className="pixel-plan-floor"/>
    {id==='central_hall' && <ellipse className="pixel-plan-table" cx={table.x} cy={table.y} rx={table.rx} ry={table.ry}/>}
    {PIXEL_DOORS[id].map(door=>
      <g key={door.id} data-map-door={door.id} data-to={door.target} transform={doorTransform(door)}>
        <path className="pixel-plan-exit" d="M-19 -16H7V-33L46 0 7 33V16H-19Z"/>
      </g>)}
    {pin && <g ref={pin} data-map-pin="" data-room={id} className="pixel-plan-pin">
      <circle r="24"/>
      <path d="M31 -23L67 0 31 23Z"/>
    </g>}
  </svg>;
}

interface Props {
  roomId:ColdroomRoomId;
  pin:RefObject<SVGGElement>;
  placements:readonly (CanvasActor & {roomId:ColdroomRoomId})[];
  context:SecretContext;
  seenClues?:readonly string[];
  seenBanterIds:readonly string[];
  onTravel:(room:ColdroomRoomId)=>void;
}

export default function PixelMiniMap({roomId,pin,placements,context,seenBanterIds,onTravel,seenClues}:Props) {
  const [open,setOpen]=useState(()=>typeof matchMedia==='function' && !matchMedia('(max-width: 700px)').matches);
  const known=useSecretStore(s=>s.data.discoveredColdroomSecrets);
  const secrets=visibleColdroomSecrets(context);

  function status(id:ColdroomRoomId) {
    const people=placements.filter(p=>p.roomId===id);
    const banter=people.some(p=>p.banterId && !seenBanterIds.includes(p.banterId));
    const unread=secrets.some(e=>e.roomId===id&&!(seenClues??known).includes(e.id));
    return <small>{people.length}席{banter
      ? <b className="pixel-mini-banter" aria-label="有争执">!</b>
      : unread && <b className="pixel-mini-secret" aria-label="有未发现见闻">◆</b>}</small>;
  }

  return <aside className="pixel-mini" data-pixel-minimap data-open={open} aria-label="五房实时定位">
    <button type="button" aria-expanded={open} onMouseDown={e=>e.preventDefault()} onClick={()=>setOpen(v=>!v)}
      aria-label={open?'收起冷库导览':'展开冷库导览'}>
      <span>{names[roomId]}</span>{status(roomId)}<strong aria-hidden="true">{open?'−':'+'}</strong>
    </button>
    <div className="pixel-plan-current" data-minimap-room={open?roomId:undefined} aria-current="location"
      aria-label={`NO.09 位于${names[roomId]}，出口通往${PIXEL_DOORS[roomId].map(d=>names[d.target]).join('、')}`}>
      <Floor id={roomId} pin={pin}/>
    </div>
    {open && <nav aria-label="点房间直达，不消耗 AP">
      {COLDROOM_ROOMS.filter(r=>r.id!==roomId).map(({id,name})=>
        <button key={id} type="button" data-minimap-room={id} aria-label={'直达'+name} onClick={()=>onTravel(id)}>
          <span>{names[id]}</span>{status(id)}
          <Floor id={id}/>
        </button>)}
      <small>点房间直达 · 不消耗 AP</small>
    </nav>}
  </aside>;
}
