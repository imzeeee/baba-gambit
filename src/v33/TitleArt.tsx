import {useEffect,useId,useState} from 'react';
import {FoodGlyph} from '../story/FoodPortrait';
import {TITLE_ART_OVERRIDES} from './menuData';

/** Native vector cover: no texture, image, font or network request is needed. */
export default function TitleArt(){
 const unique=useId().replaceAll(':',''),source=TITLE_ART_OVERRIDES.cover,[failed,setFailed]=useState(false);
 useEffect(()=>setFailed(false),[source]);
 if(source&&!failed)return <div className="v33-title-art" aria-hidden="true" data-title-art="cover"><img src={source} alt="" onError={()=>setFailed(true)}/><div className="v33-title-shadow"/></div>;
 return <div className="v33-title-art" aria-hidden="true" data-title-art="drawn"><svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid meet">
  <defs>
   <linearGradient id={`${unique}-room`} x2="0" y2="1"><stop stopColor="var(--paper-recess)"/><stop offset=".6" stopColor="var(--paper-recess)"/><stop offset="1" stopColor="var(--paper-recess)"/></linearGradient>
   <linearGradient id={`${unique}-metal`} x2=".3" y2="1"><stop stopColor="var(--paper-recess)"/><stop offset=".06" stopColor="var(--paper-recess)"/><stop offset=".65" stopColor="var(--paper-recess)"/><stop offset="1" stopColor="var(--paper-recess)"/></linearGradient>
   <linearGradient id={`${unique}-lamp`} x2="0" y2="1"><stop stopColor="var(--paper-recess)" stopOpacity=".17"/><stop offset="1" stopColor="var(--paper-recess)" stopOpacity="0"/></linearGradient>
   <linearGradient id={`${unique}-left`}><stop stopColor="var(--paper-recess)" stopOpacity=".95"/><stop offset=".4" stopColor="var(--paper-recess)" stopOpacity=".78"/><stop offset="1" stopColor="var(--paper-recess)" stopOpacity="0"/></linearGradient>
   <pattern id={`${unique}-grain`} width="13" height="11" patternUnits="userSpaceOnUse"><rect x="2" y="3" width="2" height="1" fill="var(--paper-recess)" opacity=".13"/><rect x="8" y="7" width="1" height="2" fill="var(--paper-recess)" opacity=".25"/></pattern>
  </defs>
  <rect width="1440" height="900" fill={`url(#${unique}-room)`}/>
  <path d="M0 0 640 165h410L1440 0M0 900l640-370h410l390 370M640 165v365m410-365v365" fill="none" stroke="var(--ink-muted)" strokeWidth="4"/>
  <path d="M0 208 640 293m-640 94 640 12m410-106 390-85m-390 191 390-12M382 0l258 165m610-165-200 165" fill="none" stroke="var(--ink-muted)" strokeWidth="3"/>
  <path d="M0 218 640 302m410 0 390-84M636 168v358m418-358v358" fill="none" stroke="var(--ink-muted)" strokeWidth="8"/>
  <path d="M688 216h310v315H688Z" fill="var(--paper-recess)" stroke="var(--ink-muted)" strokeWidth="9"/>
  <path d="M705 233h276v298H705Z" fill="var(--paper-recess)" stroke="var(--ink-muted)" strokeWidth="4"/>
  <path d="M844 233v298M705 418h276" fill="none" stroke="var(--ink-muted)" strokeWidth="4"/>
  <path d="M908 381h24v42h-24Z" fill="var(--paper-recess)"/><path d="M716 247h50m-50 9h50m-50 9h50m-50 9h50m156-27h50m-50 9h50m-50 9h50m-50 9h50" stroke="var(--ink-muted)" strokeWidth="5"/>
  <path d="M735 172h217v27H735Z" fill="var(--paper-recess)" stroke="var(--ink-muted)" strokeWidth="3"/><text x="843" y="191" textAnchor="middle" fill="var(--ink)" fontSize="15" letterSpacing="5" fontFamily="monospace">FOOD SELECT / 09</text>
  <path d="M820 0v112m174-112v112" stroke="var(--ink-muted)" strokeWidth="7"/>
  <path d="M715 110h374v25H715Z" fill="var(--paper-recess)" stroke="var(--ink-muted)" strokeWidth="3"/><path d="M733 135h338v10H733Z" fill="var(--paper-recess)"/>
  <g className="coldroom-title-sweep"><path d="m733 147-365 646h1072L1071 147Z" fill={`url(#${unique}-lamp)`}/><path d="m744 147-115 551h503L1061 147Z" fill="var(--paper-recess)" opacity=".022"/></g>
  <path d="M0 691h1440M0 805h1440M363 900l277-370m660 370-250-370M680 900l87-370m253 370-17-370" fill="none" stroke="var(--ink-muted)" strokeWidth="3"/>
  <path d="M659 435h382l366 292H265Z" fill={`url(#${unique}-metal)`} stroke="var(--ink-muted)" strokeWidth="5"/>
  <path d="m659 443 377 1 344 269H291Z" fill="none" stroke="var(--ink-muted)" strokeWidth="2" opacity=".65"/>
  <path d="M267 727v24h1142v-24m-1098 25-29 148h31l43-148m1104 0 25 148h34l-27-148" fill="var(--paper-recess)" stroke="var(--ink-muted)" strokeWidth="5"/>
  <path d="m636 491 104-1m159 4 140-1m-500 65 139-1m194-3 164 3m-530 70 112 1m224-1 172 1" stroke="var(--ink-muted)" strokeWidth="2"/>
  {[{x:571,y:484,s:.53},{x:470,y:574,s:.74},{x:345,y:716,s:1.05},{x:1110,y:482,s:.53},{x:1215,y:576,s:.74},{x:1393,y:716,s:1.05}].map((chair,i)=><g key={i} transform={`translate(${chair.x} ${chair.y}) scale(${chair.s})`}><path d="M-43-87h86v76h-86zM-48-11h96v18h-96Zm12 18v82m72-82v82" fill="var(--paper-recess)" stroke="var(--ink-muted)" strokeWidth="5"/><path d="M-34-76h68v52h-68Z" fill="var(--paper-recess)"/><path d="M-26-75v50m17-50v50m17-50v50m17-50v50" stroke="var(--ink-muted)" strokeWidth="3"/></g>)}
  <g transform="translate(1053 405) scale(.58)"><FoodGlyph number={1} emotion="smirk"/></g><g transform="translate(1151 475) scale(.72)"><FoodGlyph number={3} emotion="smirk"/></g><g transform="translate(536 412) scale(.58)"><FoodGlyph number={2}/></g>
  <g transform="translate(710 500) scale(1.3)"><FoodGlyph number={9} stage={0}/></g>
  <path d="M1126 86h224v156h-224Z" fill="var(--paper-recess)" stroke="var(--ink-muted)" strokeWidth="7"/><path d="M1138 98h200v123h-200Z" fill="var(--paper-recess)"/>
  <g transform="translate(1235 156) scale(.6)"><path d="M-55 40v-32q-25-30-6-47 17-14 32-4 2-25 29-25 28 0 31 25 27-13 39 9 10 19-18 44v30Z" fill="var(--paper-recess)"/><path d="M-55 20H52v17H-55Z" fill="var(--paper-recess)"/><path d="M-19 44h38v42l41 18H-61l42-18Z" fill="var(--paper-recess)"/></g>
  <circle cx="1333" cy="233" r="4" fill="var(--paper-recess)"/><path d="M1141 111h43m-43 7h28m82 89h65" stroke="var(--ink-muted)" strokeWidth="2"/>
  <path d="M1104 0v54h136v26m151-80v293l-36 36v170" fill="none" stroke="var(--ink-muted)" strokeWidth="13"/><path d="M1391 0v293l-36 36v170" fill="none" stroke="var(--ink-muted)" strokeWidth="4"/>
  <g className="coldroom-title-frost" fill="none" stroke="var(--ink-muted)" strokeWidth="2"><path d="m647 201 20 2-9 10 13 7m305 278-17-4 4-12-15-8M406 397l29 3-10 13 30 1m900-30-26 11 3 13-22 6"/><path d="m1218 339 9 14-14 9 21 6M598 270l17 3-9 9"/></g>
  <rect width="1440" height="900" fill={`url(#${unique}-grain)`}/><rect width="1440" height="900" fill={`url(#${unique}-left)`}/>
 </svg><div className="v33-title-shadow"/></div>;
}
