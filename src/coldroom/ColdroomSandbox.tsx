import {useState} from 'react';
import ColdroomExploreView from './ColdroomExploreView';
import {COLDROOM_ROOMS,type ColdroomRoomId} from './coldroomMap';
import {COLDROOM_SECRETS,type SecretId} from './coldroomSecrets';
export default function ColdroomSandbox(){
 const [open,setOpen]=useState(false),[stage,setStage]=useState<0|1|2>(0),[room,setRoom]=useState<ColdroomRoomId>('potato_box'),[secret,setSecret]=useState<SecretId|null>(null),[serial,setSerial]=useState(0);
 return <section aria-label="v4.7 漫游与彩蛋沙盒"><h3>v4.7 漫游与彩蛋沙盒</h3><p>仅审阅临时位置、光压和纸页；不写真实存档或图鉴。</p><button data-debug-coldroom-open onClick={()=>setOpen(v=>!v)}>{open?'收起漫游沙盒':'展开漫游沙盒'}</button>{open&&<><div className="global-debug-grid">{([0,1,2] as const).map(n=><button key={n} data-debug-coldroom-stage={n} aria-pressed={stage===n} onClick={()=>{setStage(n);setSecret(null);}}>Stage {n}</button>)}{COLDROOM_ROOMS.map(r=><button key={r.id} data-debug-coldroom-room={r.id} onClick={()=>{setRoom(r.id);setSerial(n=>n+1);setSecret(null);}}>{r.name}</button>)}</div><div className="coldroom-sandbox"><ColdroomExploreView preview stageOverride={stage} teleport={room} previewSecret={secret} previewSerial={serial}/></div><div className="global-debug-grid">{COLDROOM_SECRETS.map(e=><button key={e.id} data-debug-coldroom-secret={e.id} onClick={()=>{setStage(e.minStage);setSecret(e.id);setSerial(n=>n+1);}}>预览 {e.title}</button>)}</div></>}</section>;
}
