import {useEffect,useRef,useState} from 'react';
import type {TableUtterance} from '../v3/psychology/tableDialogue';

export function useSeatSpeech(utterances:readonly TableUtterance[]=[]){
  const [visible,setVisible]=useState<readonly TableUtterance[]>([]),seen=useRef(new Set(utterances.map(l=>l.id))),timer=useRef<number>(),signature=utterances.map(l=>l.id).join('\u0000');
  useEffect(()=>{
    const fresh=utterances.filter(l=>!seen.current.has(l.id));for(const line of utterances)seen.current.add(line.id);
    if(!fresh.length)return;
    window.clearTimeout(timer.current);setVisible(fresh.slice(-2));timer.current=window.setTimeout(()=>setVisible([]),3600);
  },[signature]);
  useEffect(()=>()=>window.clearTimeout(timer.current),[]);
  return {visible,dismiss:()=>setVisible([])};
}
export default function SeatSpeech({line}:{line:TableUtterance|undefined}){
  return line?<div className="table-speech-bubble" role="status" aria-live="polite" data-speaker={line.actorId} data-table-event={line.event}><span aria-hidden="true">“</span>{line.line}</div>:null;
}
