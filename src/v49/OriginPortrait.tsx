import {useState} from 'react';
import {originPixelSource} from '../v48/artAssets';
import {QualityPotatoPortrait} from '../story/QualityBadge';
import type {BackgroundId} from '../v32/backgrounds';
export default function OriginPortrait({backgroundId,className=''}:{backgroundId:BackgroundId;className?:string}){
 const source=originPixelSource(backgroundId),[failed,setFailed]=useState('');
 return <span className={`v49-origin-photo ${className}`} data-origin-photo={backgroundId}>
  {source&&failed!==source?<img key={source} src={source} alt="" draggable={false} onError={()=>setFailed(source)}/>:<QualityPotatoPortrait backgroundId={backgroundId} decorative/>}
  <i className="v49-photo-clip" data-origin-clip aria-hidden="true"/>
 </span>;
}
