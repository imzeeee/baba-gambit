import {useEffect,useId,useState} from 'react';
import {TITLE_ART_OVERRIDES} from './menuData';

/** Cold-store perspective uses only drawn geometry; no downloaded image is required. */
export default function TitleArt(){
  const [failed,setFailed]=useState(false),source=TITLE_ART_OVERRIDES.cover,unique=useId().replaceAll(':','');
  useEffect(()=>setFailed(false),[source]);
  return <div className="v33-title-art" aria-hidden="true" data-title-art={source&&!failed?'cover':'drawn'}>
    {source&&!failed?<img src={source} alt="" onError={()=>setFailed(true)}/>:<svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" shapeRendering="crispEdges">
      <defs>
        <pattern id={`${unique}-grain`} width="7" height="7" patternUnits="userSpaceOnUse"><rect x="1" y="1" width="1" height="1" fill="#9aab9b" opacity=".18"/></pattern>
        <linearGradient id={`${unique}-room`} x2="0" y2="1"><stop stopColor="#0c1212"/><stop offset=".65" stopColor="#1c2827"/><stop offset="1" stopColor="#080e10"/></linearGradient>
        <linearGradient id={`${unique}-light`} x1=".5" x2=".5" y2="1"><stop stopColor="#e5e6b2" stopOpacity=".22"/><stop offset="1" stopColor="#afb99c" stopOpacity="0"/></linearGradient>
        <linearGradient id={`${unique}-metal`} x2="0" y2="1"><stop stopColor="#6b7871"/><stop offset=".07" stopColor="#a9b0a0"/><stop offset=".1" stopColor="#263934"/><stop offset="1" stopColor="#101c1d"/></linearGradient>
      </defs>
      <rect width="1440" height="900" fill={`url(#${unique}-room)`}/>
      <path d="M0 0 530 170h460L1440 0M0 900l530-340h460l450 340M530 170v390m460-390v390" fill="none" stroke="#56645b" strokeWidth="3"/>
      <path d="M0 230 530 300m-530 77 530 15m460-92 450-70m-450 162 450-15M90 0l440 170M1230 0 990 170" fill="none" stroke="#34453e" strokeWidth="2"/>
      <rect x="631" y="212" width="262" height="326" fill="#0c1516" stroke="#758379" strokeWidth="9"/>
      <rect x="648" y="229" width="228" height="309" fill="#162320" stroke="#34463b" strokeWidth="3"/>
      <path d="M761 229v309M648 418h228" fill="none" stroke="#51635a" strokeWidth="4"/>
      <rect x="816" y="396" width="21" height="34" fill="#b3b29c"/>
      <rect x="666" y="186" width="193" height="13" fill="#16221f"/>
      <path d="m678 189 18-26h146l18 26" fill="#88948b"/>
      <path d="M707 0v111m118-111v111" stroke="#07100f" strokeWidth="5"/>
      <path d="M615 110h304v17H615z" fill="#717b6a"/>
      <rect x="632" y="127" width="269" height="7" fill="#e1e4bc"/>
      <g className="v33-title-light"><path d="m637 136-202 512h670L896 136Z" fill={`url(#${unique}-light)`}/><path d="m646 137-101 472h464L886 137Z" fill="#d4d5ae" opacity=".025"/></g>
      <path d="M0 685h1440M0 791h1440M336 900l194-340m583 340L990 560m-394 340 66-340m218 340-14-340" fill="none" stroke="#34433c" strokeWidth="2"/>
      <path d="m595 430 345-4 363 267H348Z" fill={`url(#${unique}-metal)`}/>
      <path d="m595 430 345-4 363 267H348Z" fill={`url(#${unique}-grain)`}/>
      <path d="m348 693 1 20h957v-20M370 714l-20 147h31l30-147m813 0 37 147h32l-26-147" fill="#0b1718" stroke="#53665c" strokeWidth="4"/>
      <path d="M602 438 383 681h872L934 438" fill="none" stroke="#91a08f" strokeWidth="2" opacity=".6"/>
      <path d="M620 464h100m68 0h104m-318 41h130m112 0h133m-422 62h149m168 0h162" stroke="#0e1e1b" strokeWidth="2"/>
      {[{x:498,y:480,s:.58},{x:431,y:563,s:.8},{x:335,y:685,s:1.12},{x:1016,y:477,s:.58},{x:1116,y:562,s:.8},{x:1262,y:685,s:1.12},{x:766,y:421,s:.49}].map((chair,i)=><g key={i} transform={`translate(${chair.x} ${chair.y}) scale(${chair.s})`}>
        <path d="M-43-93h86v77h-86zM-47-16h94v21h-94zM-37 5v88m74-88v88" fill="#0d1919" stroke="#617268" strokeWidth="5"/>
        <path d="M-33-82h66v56h-66" fill="#182624"/>
        <path d="M-25-81v54m17-54v54m17-54v54m17-54v54" stroke="#263a31" strokeWidth="3"/>
      </g>)}
      <path d="M1097 124h205v128h-205z" fill="#070f10" stroke="#53655a" strokeWidth="7"/>
      <path d="M1109 137h181v99h-181z" fill="#1b3027"/>
      <path d="m1133 192 37-20 27 23 33-36 39 30" fill="none" stroke="#758d6b" strokeWidth="3"/>
      <rect x="1280" y="245" width="7" height="7" fill="#a35d49"/>
      <path d="M1049 0v93h193v26M1352 0v310l-50 34v170" fill="none" stroke="#101b18" strokeWidth="9"/>
      <g transform="rotate(-5 817 637)"><rect x="734" y="601" width="166" height="54" fill="#c3c2a8" stroke="#17271f" strokeWidth="3"/><text x="817" y="637" textAnchor="middle" fill="#283a2b" fontFamily="monospace" fontSize="28">NO.07</text></g>
      <path d="m752 591 23-3m92-2 18 4" stroke="#bbbea5" strokeWidth="2"/>
      <rect width="1440" height="900" fill={`url(#${unique}-grain)`}/>
    </svg>}
    <div className="v33-title-shadow"/>
  </div>;
}
