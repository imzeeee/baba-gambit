import {useEffect,useId,useRef,useState,type ReactNode} from 'react';
import {ENDING_COPY,IMAGE_OVERRIDES,type EndingKind,type IllustrationSlot} from './visualData';
import {advanceEnding,readComicStory,type ComicStoryState} from './comicState';
import EndingEpilogue,{type EndingFacts} from './EndingEpilogue';
import {playSfx} from '../../utils/sfx';

export interface EndingCGProps {kind:EndingKind;reducedMotion?:boolean;children?:ReactNode;story?:ComicStoryState;onStoryChange?:(story:ComicStoryState)=>void;facts?:EndingFacts;skipStory?:boolean;modern?:boolean}
/** Three lightweight transform layers; complete without a single external bitmap. */
export default function EndingCG({kind,reducedMotion=false,children,story,onStoryChange,facts,skipStory=false,modern=false}:EndingCGProps){
  const [comic,setComic]=useState(()=>readComicStory(story));
  useEffect(()=>setComic(readComicStory(story)),[story]);
  const read=skipStory||(comic.endings[kind]??0)>=3;
  const dialog=useRef<HTMLElement>(null);
  useEffect(()=>{if(read)return;const previous=document.activeElement instanceof HTMLElement?document.activeElement:null;dialog.current?.focus();const trap=(event:KeyboardEvent)=>{if(event.key!=='Tab')return;const nodes=dialog.current?.querySelectorAll<HTMLButtonElement>('.manual-ending-book button:not(:disabled)');if(!nodes?.length)return;const first=nodes[0]!,last=nodes[nodes.length-1]!;if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}};document.addEventListener('keydown',trap);return()=>{document.removeEventListener('keydown',trap);if(previous?.isConnected)previous.focus();};},[read]);
  const copy=ENDING_COPY[kind],slot:IllustrationSlot=kind==='TRUE'?'ending_true':kind==='MIRROR_DEFEAT'?'ending_mirror_defeat':'ending_normal';
  const source=IMAGE_OVERRIDES[slot],[failed,setFailed]=useState(false),pattern=useId().replaceAll(':',''),isTrue=kind==='TRUE',isRejected=kind==='MIRROR_DEFEAT';
  useEffect(()=>setFailed(false),[source]);
  return <section className={`presentation-ending presentation-ending-${kind.toLowerCase()}${reducedMotion?' presentation-reduced':''}`} ref={dialog} tabIndex={read?undefined:-1} role={read?undefined:'dialog'} aria-modal={read?undefined:true} data-ending-reading={!read} data-modern-book={modern} aria-label={`${copy.title}结局场景`} data-ending-cg={kind} data-reduced-motion={reducedMotion} onClick={event=>{if(read||event.target instanceof Element&&event.target.closest('button,input,select,a'))return;const next=advanceEnding(comic,kind);setComic(next);onStoryChange?.(next);playSfx('card');}} >
    <div className="presentation-ending-art" role="img" aria-label={isTrue?'破碎监控、断开的电缆与敞开的白色出口':isRejected?'红色终端封锁出口，镜像仍在观测':'债务清算单、参赛者剪影与仍在亮着的监控'}>
      <div className="presentation-ending-layer presentation-ending-background" data-layer="background">
        {source&&!failed?<img src={source} alt="" onError={()=>setFailed(true)}/>:<svg viewBox="0 0 960 600" preserveAspectRatio="xMidYMid slice" aria-hidden="true" shapeRendering="crispEdges"><defs><pattern id={pattern} width="8" height="8" patternUnits="userSpaceOnUse"><rect width="2" height="2" fill={isTrue?'#9cc8ab':'#6f8176'}/></pattern></defs><rect width="960" height="600" fill={isTrue?'#12251c':'#101815'}/><rect width="960" height="600" fill={`url(#${pattern})`} opacity=".2"/>
          <path d="M0 0L226 112h508L960 0M0 600l226-160h508l226 160M226 112v328m508-328v328" stroke={isTrue?'#628e70':'#445b4d'} strokeWidth="3" fill="none"/>
          <rect x="384" y="153" width="192" height="320" fill={isTrue?'#dcebd1':'#1d2c24'} stroke={isTrue?'#c5dfad':'#778b72'} strokeWidth="6"/>
          {isTrue?<><path d="M384 153l-62 35v319l62-34m192-320 62 35v319l-62-34" stroke="#c3d5b1" strokeWidth="4" fill="#213d2c"/><path d="M400 177h160v284H400Z" fill="#b4cfa1"/><path d="M413 195h134v257H413Z" fill="#e9eed4"/></>:<><rect x="400" y="172" width="160" height="284" fill={isRejected?'#372324':'#263b2d'}/><path d="M480 172v284M406 315h148" stroke="#788b74" strokeWidth="3"/><rect x="520" y="299" width="20" height="28" fill={isRejected?'#a23f3a':'#a9b796'}/></>}
          {[53,748].map((x,i)=><g key={x}><rect x={x} y={118+i*31} width="160" height="119" fill="#080e0b" stroke="#657d66" strokeWidth="6"/><rect x={x+11} y={130+i*31} width="138" height="94" fill={isTrue?'#172d20':'#263e2b'}/>{isTrue?<path d={`M${x+20} ${160+i*31}l41 17-20 17 74 19m-36-75-15 79`} stroke="#79a687" strokeWidth="4" fill="none"/>:<><path d={`M${x+24} ${152+i*31}h110m-110 14h78m-78 14h98m-98 14h65`} stroke="#9aaf83" strokeWidth="4"/><rect x={x+125} y={200+i*31} width="8" height="8" fill="#bf6550"/></>}</g>)}
          <path d="M88 0v75h145v26m514-101v91h-98v44" stroke="#08120c" strokeWidth="14" fill="none"/>
          {isTrue&&<path d="M361 0v77l-32 14 15 42m252-133v64l27 23-12 28M705 301v39l-26 13" stroke="#9baf8d" strokeWidth="5" fill="none"/>}
          <path d="M0 511h960v89H0Z" fill="#0c1710"/><path d="M0 545h960M160 511l-40 89m680-89 40 89M315 511l-16 89m346-89 16 89" stroke="#344c39" strokeWidth="3"/>
        </svg>}
      </div>
      <div className="presentation-ending-layer presentation-ending-midground" data-layer="midground"><svg viewBox="0 0 960 600" preserveAspectRatio="xMidYMid slice" aria-hidden="true" shapeRendering="crispEdges">
        <ellipse cx="479" cy="534" rx="87" ry="12" fill="#060c08" opacity=".65"/><path d="M455 308h46v55h-46zM445 363h66l23 95h-16l-9-53v127h-23l-8-80-7 80h-23V405l-10 53h-16z" fill={isTrue?'#163626':'#070e0a'} stroke={isTrue?'#84a586':'#4a614b'} strokeWidth="3"/>
        {!isTrue&&<><path d="M306 443h77v96h-77z" fill="#aebba2" transform="rotate(-8 344 491)"/><path d="M315 459h57m-57 14h48m-48 14h57" stroke="#4b6047" strokeWidth="4"/><text x="343" y="515" textAnchor="middle" fill="#374c34" fontFamily="monospace" fontSize="12">CLEARED</text></>}
        {isTrue&&<path d="M413 389h-59v-26h-36m219 27h49v-40h31" stroke="#719f7a" strokeWidth="3" fill="none"/>}
      </svg></div>
      <div className="presentation-ending-layer presentation-ending-foreground" data-layer="foreground" aria-hidden="true"><svg viewBox="0 0 960 600" preserveAspectRatio="xMidYMid slice" shapeRendering="crispEdges">{Array.from({length:16},(_,i)=>{
        const x=40+(i*131)%875,y=80+(i*79)%440;
        return isTrue?<g key={i} opacity={.25+(i%4)*.12}><text x={x} y={y} fill="#b2d4a1" fontFamily="monospace" fontSize={10+i%3*3}>{i%2?'01':'10'}</text><rect x={x+12} y={y+22} width="14" height="3" fill="#8dbb92"/></g>:<g key={i} transform={`rotate(${i%2?13:-17} ${x} ${y})`} opacity={.14+(i%3)*.09}><rect x={x} y={y} width={21+i%3*7} height="17" fill="#c1cbb0"/><path d={`M${x+4} ${y+5}h13m-13 5h10`} stroke="#456046" strokeWidth="2"/></g>;
      })}</svg></div>
    </div>
    <div className="presentation-ending-vignette" aria-hidden="true"/>
    <div className="presentation-ending-copy"><span>{copy.label}</span><h2>{copy.title}</h2><blockquote>“{copy.monologue}”</blockquote><p>{copy.detail}</p></div>
    <EndingEpilogue modern={modern} kind={kind} story={comic} onStoryChange={next=>{setComic(next);onStoryChange?.(next);}} facts={facts} skipStory={skipStory}/>
    {children&&<div className="presentation-ending-content" hidden={!read}>{children}</div>}
  </section>;
}
