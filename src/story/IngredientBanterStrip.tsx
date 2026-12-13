import {useEffect,useId,useRef,useState} from 'react';
import FoodPortrait from './FoodPortrait';
import {getFoodPreset} from './foodRoster';
import type {IngredientBanterEntry} from './ingredientBanter';
import type {AiSpeed} from '../tempo/types';
import {createBanterDismissTimer} from './banterTiming';
if(typeof document!=='undefined')void import('./ingredientBanter.css');

/** Only public appearance signals are accepted; exact psychology and runtime hands are never read. */
export interface BanterPublicPlayer {id:string;emotion?:string;isAlive?:boolean;pieces?:readonly unknown[]}
export interface IngredientBanterProps {
 banter:IngredientBanterEntry;
 players?:readonly BanterPublicPlayer[];
 nominatedIds?:readonly string[]|null;
 winnerIds?:readonly string[];
 aiSpeed?:AiSpeed;
 reducedMotion?:boolean;
 preview?:boolean;
 onDismiss:()=>void;
 onShown?:()=>void;
}

/** An in-flow paper strip: it never captures focus, pauses play, or covers a game control. */
export default function IngredientBanterStrip({banter,players=[],nominatedIds,winnerIds=[],aiSpeed='1x',reducedMotion=false,preview=false,onDismiss,onShown}:IngredientBanterProps) {
 const titleId=useId(),[fading,setFading]=useState(false),dismiss=useRef(onDismiss),speed=useRef(aiSpeed),reduce=useRef(reducedMotion);
 const timer=useRef<ReturnType<typeof createBanterDismissTimer>>(),fadeTimer=useRef<ReturnType<typeof setTimeout>>(),closed=useRef(false);
 dismiss.current=onDismiss;speed.current=aiSpeed;reduce.current=reducedMotion;
 const shown=useRef(onShown);shown.current=onShown;
 useEffect(()=>{shown.current?.();},[banter.id]);
 useEffect(()=>{
  closed.current=false;setFading(false);
  timer.current=createBanterDismissTimer(()=>{
   if(closed.current)return;
   const systemReduced=typeof window!=='undefined'&&window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
   if(reduce.current||systemReduced){closed.current=true;dismiss.current();return;}
   setFading(true);
   fadeTimer.current=setTimeout(()=>{if(closed.current)return;closed.current=true;dismiss.current();},180);
  },speed.current);
  return()=>{closed.current=true;timer.current?.cancel();clearTimeout(fadeTimer.current);};
 },[banter.id]);
 useEffect(()=>{timer.current?.setSpeed(aiSpeed);},[aiSpeed]);
 const close=()=>{if(closed.current)return;closed.current=true;timer.current?.cancel();clearTimeout(fadeTimer.current);dismiss.current();};
 return <aside className={`ingredient-banter${fading?' is-fading':''}`} data-ingredient-banter={banter.id} data-banter-preview={preview||undefined} data-reduced-motion={reducedMotion} role="status" aria-live="polite" aria-atomic="true" aria-labelledby={titleId}>
  <header className="ingredient-banter-heading"><b id={titleId}>冷库冤家 · {preview?'校样预览':'桌边闲话'}</b><button type="button" className="ingredient-banter-dismiss" aria-label="收起冤家闲话" onClick={close}>收起 <span aria-hidden="true">×</span></button></header>
  <div className="ingredient-banter-pair">{banter.lines.map(line=>{
   const preset=getFoodPreset(line.speakerId),player=players.find(item=>item.id===line.speakerId);
   return <figure className="ingredient-banter-line" key={line.speakerId}>
    <div className="ingredient-banter-portrait"><FoodPortrait actorId={line.speakerId} emotion={player?.emotion} eliminated={player?.isAlive===false} chips={player?.pieces?.length} isNominated={nominatedIds?.includes(line.speakerId)} won={winnerIds.includes(line.speakerId)} /></div>
    <figcaption><b>NO.{preset?.number} · {preset?.name}</b><p>“{line.text}”</p></figcaption>
   </figure>;
  })}</div>
 </aside>;
}
