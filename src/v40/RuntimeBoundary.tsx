import {useEffect,useState,type ReactNode} from 'react';
import {ensureGameRuntime,isGameReady} from './registry';
/** Resolve before mounting: a loading render never initializes or rerolls a match. */
export default function RuntimeBoundary({gameId,children}:{gameId:string;children:ReactNode}){
 const [ready,setReady]=useState(()=>isGameReady(gameId)),[error,setError]=useState(''),[attempt,setAttempt]=useState(0);
 useEffect(()=>{let active=true;setReady(isGameReady(gameId));setError('');if(!isGameReady(gameId))void ensureGameRuntime(gameId).then(()=>{if(active)setReady(true);}).catch(()=>{if(active)setError('卷宗暂未送达。请重新调取。');});return()=>{active=false;};},[gameId,attempt]);
 return ready&&isGameReady(gameId)?children:<section className="game-loading" role="status" aria-live="polite"><div className="game-loading-grid" aria-hidden="true">▧ ▧ ▧</div><p>{error||'正在调取本局卷宗…'}</p>{error&&<button className="button" onClick={()=>setAttempt(n=>n+1)}>重新调取</button>}</section>;
}
