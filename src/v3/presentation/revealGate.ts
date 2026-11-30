import {useEffect,useId} from 'react';
import {scheduleReveal,cancelRevealOwner,getRevealSnapshot} from './reveal';

/** Ownership makes timer cleanup safe across psych-runtime remounts, menu changes and new seasons. */
export function useRevealGate(){
  const owner=useId();
  useEffect(()=>()=>{cancelRevealOwner(owner);},[owner]);
  return {
    pending:()=>getRevealSnapshot()?.owner===owner,
    defer:(key:string,label:string,callback:()=>void)=>scheduleReveal(key,callback,{owner,label}),
  };
}
