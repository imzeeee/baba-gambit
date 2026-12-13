import type {ReactNode} from 'react';
import {FoodGlyph,type FoodNumber,type PotatoStage} from '../../story/FoodPortrait';
import {INK,PAPER,STOCK,YELLOW,BLUE,TINT,RisoShape,RisoLine,RisoHatch,RisoDot} from '../risoArt';

export interface HiddenArtProps {uid:string}
export function HiddenPrint({sceneId,uid,children}:{sceneId:string;uid:string;children:ReactNode}){return <g className="riso-story-scene" data-riso-scene={sceneId}>
 <defs><RisoHatch id={`${uid}-hidden-hatch`}/></defs>
 <path d="M-4-4Q475 0 965-4L965 485Q480 480-4 484Z" fill={PAPER}/>
 {children}
 <g data-riso-layer="print-finish" pointerEvents="none"><path d="M0 0L960 0L960 480L0 480Z" fill={`url(#${uid}-hidden-hatch)`} opacity=".23"/>
 <RisoLine d="M13 34Q12 21 30 20M927 19Q943 18 945 33M14 446Q12 460 29 461M928 461Q945 462 945 445M17 452L27 448M33 459L43 455M923 27L934 23M917 34L928 30" stroke={TINT(INK,35)}/></g>
 </g>;}
export function HiddenActor({number,x,y,scale=1,angle=0,stage=0,emotion='smirk',badge=true}:{number:FoodNumber;x:number;y:number;scale?:number;angle?:number;stage?:PotatoStage;emotion?:'calm'|'smirk'|'sweat'|'tilt'|'eliminated';badge?:boolean}){return <g transform={`translate(${x} ${y}) rotate(${angle} 80 88) scale(${scale})`} data-hidden-actor={number}><FoodGlyph number={number} stage={stage} emotion={emotion} badge={badge}/></g>;}
export function HiddenKitchen(){return <g data-riso-layer="background">
 <RisoShape d="M-4-3Q480 4 964-4L964 366Q491 350-4 369Z" fill={STOCK}/>
 <RisoLine d="M2 106Q470 96 961 108M3 237Q485 248 962 234M160 1Q149 168 162 356M384 1Q395 177 384 357M626 0Q615 184 629 356M855 0Q865 183 852 358" stroke={TINT(BLUE,40)}/>
 <RisoShape d="M-4 365Q479 347 964 365L966 484Q475 480-5 484Z" fill={TINT(YELLOW,17)}/>
 <RisoLine d="M1 431Q465 405 962 427M199 364Q171 419 134 480M488 359Q481 424 488 480M770 364Q815 425 851 480" stroke={TINT(INK,28)}/>
 <RisoShape d="M32 51Q119 43 207 52L213 276L33 282Z" fill={TINT(BLUE,22)}/><RisoLine d="M46 67Q119 59 194 68L195 260L47 265ZM54 133Q123 126 190 132M54 206Q122 199 190 205"/>
 <RisoShape d="M321 17Q474 12 627 18L623 40Q471 47 324 41Z" fill={PAPER}/><RisoLine d="M344 28Q478 22 605 28" stroke={YELLOW} width={4}/>
 </g>;}
/** Same paper puppet chef, with legible hand-cut gestures rather than filtered highlights. */
export function HiddenChef({x=680,y=60,scale=1,mood='disgust'}:{x?:number;y?:number;scale?:number;mood?:'disgust'|'cry'}){return <g transform={`translate(${x} ${y}) scale(${scale})`} data-hidden-chef={mood}>
 <RisoShape d="M39 111C12 103 10 78 29 65C10 43 39 21 59 33C68 3 105 8 118 30C144 11 173 31 168 54C195 57 195 87 173 100L167 134Q104 143 43 132Z" fill={PAPER}/>
 <RisoLine d="M47 100Q107 108 166 98M63 40Q54 60 68 70M121 37Q136 52 131 69" stroke={TINT(INK,40)}/>
 <RisoShape d="M49 132Q104 141 166 130L168 207Q156 250 110 252Q57 246 49 207Z" fill={TINT(YELLOW,35)}/>
 <RisoLine d={mood==='cry'?'M64 173Q80 157 93 174M126 173Q141 157 153 174M89 207Q113 232 140 204':'M64 168Q81 164 96 177M121 177Q136 162 151 168M89 224Q110 207 136 219'} width={3}/>
 <RisoLine d="M108 179Q97 195 109 199"/>
 <RisoShape d="M58 245Q106 266 160 244L199 284L215 376Q111 398 9 377L22 288Z" fill={PAPER}/><RisoLine d="M111 270Q101 314 111 378M33 304Q54 301 76 307M154 306Q176 299 193 303"/>
 <RisoDot x={121} y={291}/><RisoDot x={120} y={322}/><RisoDot x={121} y={352}/>
 {mood==='cry'&&<><RisoShape d="M78 177Q63 204 75 213Q89 210 78 177Z" fill={TINT(BLUE,65)} strokeWidth={1.45}/><RisoShape d="M142 178Q129 206 141 213Q156 207 142 178Z" fill={TINT(BLUE,65)} strokeWidth={1.45}/></>}
 </g>;}
export function HiddenPlate({x=450,y=332,width=235}:{x?:number;y?:number;width?:number}){return <g transform={`translate(${x} ${y}) scale(${width/235} 1)`}>
 <RisoShape d="M-233 4C-255-49 214-64 234-4C258 48-200 66-233 4Z" fill={PAPER}/><RisoLine d="M-200 3C-217-30 186-44 202-4C213 28-177 44-200 3Z" stroke={BLUE}/><RisoLine d="M-173 2Q-153-18-122-15M120 20Q154 22 176 10" stroke={TINT(BLUE,50)}/>
 </g>;}
