import {useEffect,useRef,useState} from 'react';
import {cinematicPhase,type CinematicEvent} from './visualState';
import type {ComicStoryState} from './comicState';
import type {PrologueProgress} from '../../v32/storyState';
import ManualIntro from './ManualIntro';
import {setAiTimeout,clearAiTimeout,type AiDelayHandle} from '../../tempo/timers';
export {IntroIllustration} from './IntroIllustration';

export type CinematicCue='paper'|'broadcast'|'collar'|'impact';
export interface CinematicOverlayProps {event:CinematicEvent;onComplete:(id:string)=>void;reducedMotion?:boolean;onCue?:(cue:CinematicCue)=>void;story?:ComicStoryState;onStoryChange?:(story:ComicStoryState)=>void;progress?:PrologueProgress;onProgressChange?:(progress:PrologueProgress)=>void}
export default function CinematicOverlay(props:CinematicOverlayProps){return props.event.kind==='INTRO'?<ManualIntro {...props}/>:<TimedBroadcast {...props}/>;}
/** Only short broadcasts and elimination stamps use a clock. The comic has none. */
function TimedBroadcast({event,onComplete,reducedMotion=false,onCue}:CinematicOverlayProps){
  const [clock,setClock]=useState({id:event.id,elapsed:0}),finished=useRef(new Set<string>()),cues=useRef(new Set<string>()),complete=useRef(onComplete),dialog=useRef<HTMLElement>(null);
  complete.current=onComplete;
  const elapsed=clock.id===event.id?clock.elapsed:0,frame=cinematicPhase(event,elapsed,reducedMotion);
  const finish=()=>{if(finished.current.has(event.id))return;finished.current.add(event.id);complete.current(event.id);};
  useEffect(()=>{let canceled=false,timer:AiDelayHandle|undefined,elapsed=0;setClock({id:event.id,elapsed:0});const steps=event.kind==='BROADCAST'?[reducedMotion?300:1000]:reducedMotion?[120,120,850]:[600,450,1700];const next=(index:number)=>{if(canceled||index>=steps.length)return;timer=setAiTimeout(()=>{if(canceled)return;elapsed+=steps[index]!;setClock({id:event.id,elapsed});next(index+1);},steps[index]!,event.kind==='ELIMINATION'?'elimination':'transition');};next(0);return()=>{canceled=true;clearAiTimeout(timer);};},[event.id]);
  useEffect(()=>{if(frame.phase==='complete')finish();},[frame.phase,event.id]);
  useEffect(()=>{const key=`${event.id}:${frame.phase}`;if(cues.current.has(key))return;cues.current.add(key);if(frame.phase==='broadcast')onCue?.('broadcast');else if(frame.phase==='collar')onCue?.('collar');else if(frame.phase==='stamp')onCue?.('impact');},[event.id,frame.phase,onCue]);
  useEffect(()=>{const old=document.activeElement instanceof HTMLElement?document.activeElement:null;dialog.current?.querySelector<HTMLButtonElement>('button')?.focus();const key=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.preventDefault();finish();}if(e.key==='Tab'){const items=dialog.current?.querySelectorAll<HTMLButtonElement>('button:not([disabled])');if(!items?.length)return;const first=items[0]!,last=items[items.length-1]!;if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}};document.addEventListener('keydown',key);return()=>{document.removeEventListener('keydown',key);if(old?.isConnected)old.focus();};},[event.id]);
  if(frame.phase==='complete')return null;
  return <div className={`presentation-cinematic ${reducedMotion?'presentation-reduced':''} presentation-${event.kind.toLowerCase()} presentation-phase-${frame.phase}`} data-cinematic-kind={event.kind} data-cinematic-id={event.id} data-cinematic-phase={frame.phase} data-reduced-motion={reducedMotion}>
    <section ref={dialog} className="presentation-cinematic-dialog" role="dialog" aria-modal="true" aria-label={event.kind==='BROADCAST'?'主办方监控广播':'淘汰清算广播'}>
      <button className="presentation-skip text-button" onClick={finish}>跳过演出</button>
      {event.kind==='BROADCAST'?<div className="presentation-broadcast-screen"><svg viewBox="0 0 120 80" className="presentation-crt-noise" aria-hidden="true"><filter id="presentation-crt-static"><feTurbulence type="fractalNoise" baseFrequency=".83" numOctaves="2" seed="23"/></filter><rect width="120" height="80" filter="url(#presentation-crt-static)" opacity=".35"/></svg><span>BLACKBOX / 监控广播</span><div className="presentation-broadcast-mark" aria-hidden="true">▣</div><h2>{event.title??'下一阶段已接通'}</h2><p>{event.detail??'请确认编号。阶段规则即将载入。'}</p><strong>{Math.max(1,Math.ceil(frame.remaining/1000)).toString().padStart(2,'0')}</strong><small>REC ● / {event.codename??'SYSTEM'}</small></div>
        :<div className="presentation-elimination-screen"><span className="presentation-collar-warning">ACCOUNT TERMINATION / 项圈信号确认</span>{frame.phase==='collar'&&<><div className="presentation-collar-ring" aria-hidden="true"/><p>编号 {event.codename??'??'} · 清算通道已锁定</p></>}{frame.phase==='black'&&<span className="presentation-deprivation" aria-label="清算黑屏"/>}{frame.phase==='stamp'&&<><div className="presentation-elimination-stamp" role="status">[ 编号 {event.codename??'??'} —— 淘汰 ]</div><h2>{event.name??'参赛账户'} / {event.title??'债务账户注销'}</h2><p>{event.detail??'参赛资格终止。剩余匹斯按既定规则移交。'}</p><small>记录已归档</small></>}</div>}
    </section>
  </div>;
}
