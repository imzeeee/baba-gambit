import {useEffect,useRef,useState} from 'react';
import type {TableUtterance} from '../v3/psychology/tableDialogue';
import {setAiTimeout,clearAiTimeout,type AiDelayHandle} from '../tempo/timers';

export function useSeatSpeech(utterances:readonly TableUtterance[]=[],blocked=false){
  const [visible,setVisible]=useState<readonly TableUtterance[]>([]),seen=useRef(new Set(utterances.map(l=>l.id))),timer=useRef<AiDelayHandle>(),signature=utterances.map(l=>l.id).join('\u0000');
  useEffect(()=>{
    if(blocked)return;
    const fresh=utterances.filter(l=>!seen.current.has(l.id));for(const line of utterances)seen.current.add(line.id);
    if(!fresh.length)return;
    clearAiTimeout(timer.current);setVisible(fresh.slice(-2));timer.current=setAiTimeout(()=>setVisible([]),3600,'feedback');
  },[signature,blocked]);
  useEffect(()=>()=>clearAiTimeout(timer.current),[]);
  return {visible:blocked?[]:visible,dismiss:()=>setVisible([])};
}
export default function SeatSpeech({line,name,order}:{line:TableUtterance|undefined;name?:string;order?:number}){
  return line?<div className="table-speech-bubble" role="status" aria-live="polite" data-speaker={line.actorId} data-voice={name} data-order={order} data-table-event={line.event}><span aria-hidden="true">“</span>{line.line}</div>:null;
}
