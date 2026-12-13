import {usePreferencesStore} from '../store/usePreferencesStore';
import {AI_SPEEDS,AI_SPEED_LABELS} from './types';
if(typeof document!=='undefined')void import('./tempo.css');
export default function AiSpeedControl({compact=false}:{compact?:boolean}){
 const speed=usePreferencesStore(s=>s.aiSpeed),setSpeed=usePreferencesStore(s=>s.setAiSpeed);
 return <div className={`ai-speed-control${compact?' compact':''}`} role="group" aria-label="牌局节奏" data-game-tooltip="settings.speed">{AI_SPEEDS.map(value=><button key={value} type="button" data-ai-speed={value} aria-pressed={speed===value} aria-label={`牌局节奏 ${AI_SPEED_LABELS[value]}`} onClick={()=>setSpeed(value)}>{AI_SPEED_LABELS[value]}</button>)}</div>;
}
