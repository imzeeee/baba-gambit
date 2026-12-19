import {useEffect,useId,useState} from 'react';
import {hotspotStyle,onPlate,parseFloorPlan,tracePassage,ZONE_NAMES,zoneCode,type FloorPlan,type ZoneId} from './mapData';
if(typeof document!=='undefined')void import('./map.css');

const base=(import.meta.env?.BASE_URL??'./')+'art/map/';
let request:Promise<FloorPlan>|undefined;
function loadMap(){
  return request??=fetch(base+'map-hotspots.json').then(response=>{
    if(!response.ok)throw new Error('无法读取平面图');
    return response.json();
  }).then(parseFloorPlan).catch((err:unknown)=>{request=undefined;throw err;});
}
type Props = {selected:ZoneId;onLoad?:(plan:FloorPlan)=>void} & (
  {mode:'interactive';onSelect:(zone:ZoneId)=>void;sealed:boolean} |
  {mode:'locator';route:readonly ZoneId[]}
);

export function ColdStorageMap(props:Props) {
  const [plan,setPlan]=useState<FloorPlan>(),[failed,setFailed]=useState(false),[attempt,setAttempt]=useState(0);
  const {mode,selected,onLoad}=props;
  useEffect(()=>{
    let stale=false;
    void loadMap().then(data=>{if(!stale){setPlan(data);onLoad?.(data);}},()=>{if(!stale)setFailed(true);});
    return ()=>{stale=true;};
  },[attempt,onLoad]);
  const label=mode==='locator'?'NO.09 当前位置 · '+zoneCode(selected)+' '+ZONE_NAMES[selected]:'B1 冷库总平面 · 选择区块';
  return <div className="b1-map" role="group" aria-label={label} data-mode={mode}>
    {failed?<button className="b1-retry" onClick={()=>{setFailed(false);setAttempt(n=>n+1);}}>图纸未送达 · 重新调阅</button>:!plan?
      <span role="status">正在展开图纸…</span>:<>
      <picture>
        <source media="(width < 768px)" srcSet={base+plan.compactImage}/>
        <img width={1200} height={740} draggable={false} src={base+plan.image} alt={label} onError={()=>setFailed(true)}/>
      </picture>
      {props.mode==='interactive'?plan.rooms.map(r=>{
        const locked=r.id==='Z07_dock'&&props.sealed;
        return <button type="button" key={r.id} data-zone={r.id} aria-pressed={r.id===selected} tabIndex={r.id===selected?0:-1}
          aria-label={r.code+' '+r.name+(locked?' · 封存待检':'')} style={hotspotStyle(r)} onClick={()=>props.onSelect(r.id)}>
          {locked&&<span className="b1-seal">封存待检</span>}
        </button>;
      }):<Route plan={plan} selected={selected} route={props.route}/>}
    </>}
  </div>;
}
function Route({plan,selected,route}:{plan:FloorPlan;selected:ZoneId;route:readonly ZoneId[]}) {
  const mask=useId();
  // Even vertices are stops, odd vertices are thresholds. Keep door crossings exact
  // and stop just above the printed zone code on both plates.
  const path=tracePassage(plan,[...route,selected]).map(([x,y],i)=>[x,i%2===0?y-56:y]);
  const [x,y]=path.at(-1)!;
  const points=path.map(p=>p.join(',')).join(' ');
  return <svg aria-hidden="true" viewBox="0 0 1200 740" className="b1-trace">
    <defs><mask id={mask} maskUnits="userSpaceOnUse" x="0" y="0" width="1200" height="740">
      <rect width="1200" height="740" fill="white"/>
      {plan.rooms.map(room=>{
        const [cx,cy]=onPlate(room.label);
        return <rect key={room.id} x={cx-60} y={cy-25} width="120" height="50" fill="black"/>;
      })}
    </mask></defs>
    <g mask={`url(#${mask})`}>
      <polyline points={points} stroke="#EBE0CA" strokeWidth="12"/>
      <polyline className="b1-route" points={points} stroke="#C94A38" strokeWidth="7" strokeDasharray="12 10"/>
      <circle className="b1-pulse" cx={x} cy={y} r="26" stroke="#C94A38" strokeWidth="5"/>
    </g>
    <g className="b1-position" transform={`translate(${x} ${y})`} data-current={selected}>
      <circle r="21" fill="#EBE0CA" stroke="#C94A38" strokeWidth="6"/>
      <circle r="12" fill="#C94A38"/>
      <path d="M-60 -72H60V-33H10L0 -24L-10 -33H-60Z" fill="#161210" stroke="#EBE0CA" strokeWidth="3"/>
      <text x="0" y="-42" textAnchor="middle" fill="#EBE0CA" fontSize="32" fontFamily="monospace" fontWeight="bold">NO.09</text>
    </g>
  </svg>;
}
