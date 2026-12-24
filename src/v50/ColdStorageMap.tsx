import {useEffect,useState} from 'react';
import {hotspotStyle,parseFloorPlan,storyMarker,ZONE_NAMES,zoneCode,type FloorPlan,type ZoneId} from './mapData';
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
  {mode:'locator'}
);

export function ColdStorageMap(props:Props) {
  const [plan,setPlan]=useState<FloorPlan>(),[failed,setFailed]=useState(false),[attempt,setAttempt]=useState(0);
  const {mode,selected,onLoad}=props;
  useEffect(()=>{
    let stale=false;
    void loadMap().then(data=>{if(!stale){setPlan(data);onLoad?.(data);}},()=>{if(!stale)setFailed(true);});
    return ()=>{stale=true;};
  },[attempt,onLoad]);
  const label=mode==='locator'?'当前剧情区位 · '+zoneCode(selected)+' '+ZONE_NAMES[selected]:'B1 冷库总平面 · 选择区块';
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
      }):<StoryPin plan={plan} selected={selected}/>}
    </>}
  </div>;
}
function StoryPin({plan,selected}:{plan:FloorPlan;selected:ZoneId}) {
  const [x,y]=storyMarker(plan,selected);
  return <svg aria-hidden="true" viewBox="0 0 1200 740" className="b1-trace">
    <g className="b1-position" transform={`translate(${x} ${y})`} data-current={selected}>
      <circle className="b1-pulse" r="26" stroke="#C94A38" strokeWidth="5"/>
      <circle r="21" fill="#EBE0CA" stroke="#C94A38" strokeWidth="6"/>
      <circle r="12" fill="#C94A38"/>
    </g>
  </svg>;
}
