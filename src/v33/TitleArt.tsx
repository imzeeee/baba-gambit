import {useEffect,useId,useState} from 'react';
import {FoodGlyph} from '../story/FoodPortrait';
import {INK,PAPER,STOCK,YELLOW,BLUE,TINT,RisoShape,RisoLine,RisoHatch,RisoSticker} from '../art/risoArt';
import {TITLE_ART_OVERRIDES} from './menuData';
import {resolvePublicArtPath,TITLE_PIXEL_PATHS} from '../v48/artAssets';
import PixelPortrait from '../coldroom/PixelPortrait';
if(typeof document!=='undefined')void import('../v48/art.css');

/** A complete right-hand book plate. Its surrounding stock matches the SVG paper. */
export default function TitleArt(){
 const unique=useId().replaceAll(':',''),source=TITLE_ART_OVERRIDES.cover,pixelSource=resolvePublicArtPath(TITLE_PIXEL_PATHS),[failed,setFailed]=useState(false),[pixelFailed,setPixelFailed]=useState(false),[pixelReady,setPixelReady]=useState(false);
 useEffect(()=>{setFailed(false);setPixelFailed(false);setPixelReady(false);},[source,pixelSource]);
 if(source&&!failed)return <div className="v33-title-art" aria-hidden="true" data-title-art="cover"><img src={source} alt="" onError={()=>setFailed(true)}/></div>;
 return <div className="v33-title-art" aria-hidden="true" data-title-art={pixelReady?'pixel':'drawn'} data-pixel-ready={pixelReady} data-full-cover={pixelSource?.includes('/cover.')}>
  {pixelSource&&!pixelFailed&&<img className="v48-title-pixel" src={pixelSource} alt="" draggable={false} onLoad={()=>setPixelReady(true)} onError={()=>{setPixelFailed(true);setPixelReady(false);}}/>}
  <svg viewBox="0 0 800 680" preserveAspectRatio="xMidYMid meet" focusable="false">
  <defs><RisoHatch id={`${unique}-ground`}/></defs>
  <rect data-title-paper width="800" height="680" fill={STOCK}/>
  <g data-title-room="wall">
   <RisoLine d="M28 34Q390 28 770 36L771 402Q405 394 29 403Z" stroke="var(--ink-line)"/>
   <RisoLine d="M31 167Q390 159 769 166M30 283Q397 279 770 284M184 34Q188 213 183 400M622 34Q617 220 621 399" stroke="var(--ink-line)"/>
   <RisoLine data-title-pipes d="M706 37Q703 61 715 65L741 66Q751 67 749 82L745 278Q746 295 725 293" stroke={BLUE} width={6}/>
   <RisoLine d="M710 38Q709 59 718 60M744 95L740 275" stroke={PAPER} width={1.3}/>
   <RisoShape d="M61 194Q110 186 157 192L157 267Q110 274 61 268Z" fill={PAPER} strokeWidth={1.45}/>
   <RisoLine d="M73 207Q110 201 145 207M73 218Q108 214 145 219M73 231Q110 226 145 231M73 245Q111 240 145 245" stroke={BLUE}/>
  </g>
  <g className="coldroom-title-sweep" data-title-light>
   <path d="M333 106Q316 223 243 399Q403 435 566 397Q490 214 470 107Z" fill={YELLOW} fillOpacity=".12"/>
   <RisoLine d="M371 34Q371 53 369 67M431 34Q435 53 432 66" width={2.5}/>
   <RisoShape d="M326 84C324 61 476 58 480 84L478 101Q400 114 327 101Z" fill={BLUE}/>
   <RisoLine d="M340 82Q404 72 465 83M341 103Q400 110 463 103" stroke={PAPER}/>
  </g>
  <g data-title-door>
   <RisoShape d="M301 151Q402 143 502 152L505 403Q404 409 298 404Z" fill={PAPER}/>
   <RisoLine d="M315 163Q401 157 489 165L490 390Q402 397 313 389ZM402 162Q398 276 402 393" stroke={BLUE} width={1.6}/>
   <RisoLine d="M327 178Q348 174 371 177M327 186Q346 183 371 186M433 177Q452 173 476 177M433 186Q452 182 476 186" stroke="var(--ink-muted)"/>
   <RisoShape d="M414 282Q424 279 433 283L433 309Q424 313 415 309Z" fill={STOCK} strokeWidth={1.45}/>
   <text x="401" y="139" textAnchor="middle" fill={INK} fontSize="12" letterSpacing="3" fontFamily="var(--font-mono)">FOOD SELECT / 09</text>
  </g>
  <g data-title-ground="floor">
   <RisoShape d="M29 400Q398 391 771 401L770 645Q397 653 29 643Z" fill={TINT(YELLOW,10)} strokeWidth={1.4}/>
   <RisoLine d="M31 468Q400 454 769 469M31 551Q401 536 769 553M185 402Q148 521 91 644M618 402Q657 532 713 645M360 401Q350 536 336 648M441 401Q457 537 474 649" stroke="var(--ink-line)"/>
  </g>
  {/* Identical horizontal trays; no chairs or legs across the wall/floor joint. */}
  <g data-title-role="wagyu" transform="translate(80 210)">
   <RisoShape data-title-tray d="M-7 137Q80 131 164 137L169 180Q80 189-9 180Z" fill={STOCK} strokeWidth={1.45}/>
   <path d="M25 132Q80 126 136 134L139 144Q78 149 21 141Z" fill={`url(#${unique}-ground)`}/>
   <FoodGlyph number={1} badge={false}/>
   <g data-title-sticker><RisoSticker number={1} x={43} y={149}/></g>
  </g>
  <g data-title-role="onion" transform="translate(557 210)">
   <RisoShape data-title-tray d="M-7 137Q80 131 164 137L169 180Q80 189-9 180Z" fill={STOCK} strokeWidth={1.45}/>
   <path d="M25 132Q80 126 136 134L139 144Q78 149 21 141Z" fill={`url(#${unique}-ground)`}/>
   <FoodGlyph number={3} badge={false}/>
   <g data-title-sticker><RisoSticker number={3} x={43} y={149}/></g>
  </g>
  <g data-title-role="protagonist" transform="translate(242 300) scale(2)">
   <g data-title-ground="potato-shadow"><path d="M18 138C37 130 119 130 143 140Q145 149 80 151Q17 150 18 138Z" fill={`url(#${unique}-ground)`}/><RisoLine d="M24 140L32 135M34 145L48 135M50 146L65 134M68 148L83 134M87 148L101 134M107 147L120 135M124 144L134 138" stroke="var(--ink-muted)" width={1.3}/></g>
   <FoodGlyph number={9} stage={0} badge={false}/>
  </g>
  <g data-title-sticker="protagonist" transform="translate(355 609) scale(1.2)"><RisoSticker number={9} x={0} y={0}/></g>
  <RisoLine d="M43 49Q39 45 45 41M754 42Q761 44 756 51M44 627Q39 635 47 635M752 635Q759 637 758 628" stroke="var(--ink-muted)"/>
 </svg>{pixelReady&&<div className="v48-title-hero" data-title-pixel-hero><i aria-hidden="true"/><PixelPortrait actorId="human" mood="idle" stage={0}/></div>}</div>;
}
