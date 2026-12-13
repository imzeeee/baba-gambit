import {setAiTimeout,clearAiTimeout,type AiDelayHandle} from '../tempo/timers';
import {useEffect,useRef,useState} from 'react';
import type {Player} from '../types/game';
import type {PluginRuntimeSnapshot} from '../v2/pluginTypes';
import {acceptedRuntime} from '../v2/pluginRuntime';
import {playSfx} from '../utils/sfx';
export function useTableState<S extends {players:Player[]}>(props:{runtime?:PluginRuntimeSnapshot;matchId?:string;players:Player[];onRuntimeChange?:(v:PluginRuntimeSnapshot)=>void},id:string,create:()=>S,validate:(v:unknown)=>boolean,ai?:(v:S)=>S|null){
 const matchId=props.matchId??id+'-practice';
 const [initial]=useState(()=>acceptedRuntime(props.runtime,id,matchId,validate)),[state,set]=useState<S>(()=>initial?structuredClone(initial.state) as S:create()),live=useRef(state),done=useRef(false),[notice,setNotice]=useState('');
 const update=(n:S)=>{live.current=n;props.onRuntimeChange?.({pluginId:id,matchId,state:n,rngStep:0,profileDelta:{}});set(n);};
 const act=(fn:(v:S)=>S)=>{try{update(fn(live.current));setNotice('');playSfx('card');}catch(e){setNotice(e instanceof Error?e.message:'行动未执行。');}};
 useEffect(()=>{update(live.current);},[]);
 useEffect(()=>{if(!ai)return;let timer:AiDelayHandle;const step=()=>{if(live.current!==state)return;if(document.querySelector('[data-testid="round-recap-overlay"],.reveal-curtain')){timer=setAiTimeout(step,80);return;}try{const n=ai(state);if(n)update(n);}catch(e){setNotice(String(e));}};timer=setAiTimeout(step,110);return()=>clearAiTimeout(timer);},[state]);
 return {s:state,live,done,notice,setNotice,update,act,human:state.players.find(p=>p.isHuman)!};
}

