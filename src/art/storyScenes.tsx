import {FoodGlyph,type FoodNumber,type PotatoStage} from '../story/FoodPortrait';
import type {StoryArtId} from '../story/StorySceneArt';
import {INK,PAPER,STOCK,RED,YELLOW,GREEN,BLUE,POISON,TINT,RisoShape,RisoLine,RisoDot,RisoSticker,RisoHatch} from './risoArt';

interface SceneProps {sceneId:StoryArtId;stage:PotatoStage;opponent:FoodNumber;opponentId?:string;uid:string}

/** The space is a crooked paper stage. Every prop is inked from a hand-shaped path. */
function Wall({blue=false}:{blue?:boolean}){return <g data-riso-layer="background">
 <RisoShape d="M-5-3Q467 2 966-4L963 351Q504 369-4 354Z" fill={blue?TINT(BLUE,13):STOCK}/>
 <RisoLine d="M12 79Q479 68 943 82M9 207Q462 221 949 203M151 9Q143 172 153 349M391 4Q401 160 394 352M638 6Q631 171 641 353M863 3Q871 168 861 350" stroke={TINT(INK,38)}/>
 <RisoShape d="M-3 352Q443 336 965 355L965 484Q506 478-5 485Z" fill={PAPER}/>
 <RisoLine d="M0 419Q480 391 963 416M163 360Q117 420 79 477M485 356Q491 424 503 478M811 357Q859 421 903 477" stroke={TINT(INK,30)}/>
 <RisoLine d="M42 117Q64 115 83 119M58 126Q75 123 92 127M667 267Q684 265 706 269M851 100Q881 96 907 102" stroke={TINT(INK,30)}/>
 </g>;}
function Lamp({x=480,y=21,width=190,red=false}:{x?:number;y?:number;width?:number;red?:boolean}){return <g transform={`translate(${x} ${y})`} className={red?'coldroom-warning-lamp':'coldroom-white-lamp'}>
 <RisoLine d="M-43-30Q-44-6-43 11M42-30Q44-4 42 11"/>
 <RisoShape d={`M${-width/2} 21Q${-width/2+25} 7 0 8Q${width/2-26} 6 ${width/2} 21Q${width/2+12} 32 ${width/2-2} 39Q-8 46 ${-width/2-3} 39Q${-width/2-17} 32 ${-width/2} 21Z`} fill={red?RED:BLUE}/>
 <RisoShape d={`M${-width/2+7} 37Q0 43 ${width/2-7} 36Q${width/2-14} 46 0 49Q${-width/2+19} 45 ${-width/2+7} 37Z`} fill={red?TINT(RED,55):YELLOW}/>
 <path d={`M${-width/2+11} 50Q-128 187-285 362Q-4 412 292 364Q130 181 ${width/2-9} 50Z`} fill={red?TINT(RED,13):TINT(YELLOW,13)} opacity=".6"/>
 <RisoLine d={`M${-width/2+18} 23Q0 14 ${width/2-16} 23`} stroke={PAPER}/>
 </g>;}
function Shelf({x=27,y=116,right=false}:{x?:number;y?:number;right?:boolean}){return <g transform={`translate(${x} ${y}) ${right?'scale(-1 1)':''}`}>
 <RisoShape d="M0 1Q92-3 181 1L178 172Q88 168 2 174Z" fill={TINT(BLUE,12)}/>
 <RisoLine d="M8 57Q89 54 172 58M8 118Q88 122 171 117M15 3Q13 83 17 169M166 3Q168 84 163 168" width={2.4}/>
 <RisoShape d="M26 13Q43 10 58 14L60 46Q42 50 23 46Z" fill={TINT(RED,20)}/><RisoShape d="M80 8Q108 11 118 9L116 45Q94 44 78 47Z" fill={TINT(YELLOW,35)}/>
 <RisoLine d="M31 20Q42 18 52 21M87 17Q99 20 110 17M34 34Q45 30 54 32M86 35Q99 37 108 34" stroke={TINT(INK,55)}/>
 <RisoShape d="M29 76Q74 72 112 77L111 106Q71 110 28 106Z" fill={PAPER}/><RisoLine d="M35 83Q70 81 106 84M37 90Q68 87 103 91M38 98Q68 96 104 98"/>
 <RisoLine d="M36 137Q64 132 88 137M38 144Q61 140 85 144M115 139Q139 133 151 139M119 149Q137 144 152 148" stroke={TINT(INK,38)}/>
 </g>;}
function Counter({y=347}:{y?:number}){return <g transform={`translate(0 ${y})`}>
 <RisoShape d="M126-9Q485-24 826-9L906 38Q477 65 60 39Z" fill={STOCK}/>
 <RisoShape d="M69 40Q483 58 900 41L894 62Q481 77 70 61Z" fill={TINT(BLUE,26)}/>
 <RisoLine d="M133 65Q133 110 117 143M827 66Q833 113 843 143" width={5}/>
 <RisoLine d="M137 1Q472-9 812 1M160 21Q482 34 824 18M220 38Q253 39 278 36M645 38Q683 39 705 35" stroke={TINT(INK,38)}/>
 <RisoLine d="M91 46L105 54M115 47L128 56M140 48L154 57M164 49L179 58M190 50L204 59"/>
 </g>;}
function Steam({x=0,y=0}:{x?:number;y?:number}){return <g transform={`translate(${x} ${y})`} className="coldroom-steam" opacity=".6">
 <RisoLine d="M-35 47C-71 20-8 2-34-25C-59-47-24-62-34-80M5 46C-27 23 32 2 9-24C-14-48 23-64 15-83M46 48C14 20 74 1 49-28C31-46 59-65 54-77" stroke={BLUE} width={2.4}/>
 </g>;}
function Pot({x=0,y=0}:{x?:number;y?:number}){return <g transform={`translate(${x} ${y})`}>
 <RisoShape d="M-68 12Q-11-2 73 11L62 86Q4 103-57 84Z" fill={BLUE}/>
 <RisoShape d="M-73 7C-72-11 71-14 79 8C87 27-73 28-73 7Z" fill={STOCK}/>
 <path d="M-57 10C-56-3 64-4 64 8C63 22-55 24-57 10Z" fill={YELLOW}/>
 <RisoLine d="M-71 37Q-110 17-103 47Q-98 64-65 57M73 36Q110 19 106 47Q103 62 70 57" width={3}/>
 {[[-38,7],[-11,11],[21,5],[44,12]].map(([bx,by],i)=><path key={i} d={`M${bx-4} ${by}Q${bx-6} ${by-6} ${bx} ${by-6}Q${bx+7} ${by-6} ${bx+5} ${by+1}Q${bx} ${by+6} ${bx-4} ${by}Z`} fill={PAPER}/>) }
 <RisoLine d="M-52 35Q-53 64-45 74M-40 43Q-42 60-34 73M43 35Q48 56 43 71" stroke={PAPER}/>
 <RisoShape d="M-75 98Q-3 90 83 97L83 112Q1 119-74 112Z" fill={RED}/><RisoLine d="M-63 116Q-62 132-65 137M67 117Q70 130 69 137" width={3}/>
 </g>;}
function Blender({x=0,y=0}:{x?:number;y?:number}){return <g transform={`translate(${x} ${y})`}>
 <RisoShape d="M-44-82Q-8-88 38-82L30 0Q-1 14-34 1Z" fill={TINT(BLUE,20)}/>
 <RisoShape d="M-50-92Q-1-101 46-92L43-80Q-4-85-47-80Z" fill={BLUE}/>
 <RisoShape d="M-39 11Q2 5 40 13L47 47Q0 57-46 46Z" fill={RED}/>
 <RisoLine d="M-28-69Q-25-39-28-17M-28-52L-17-52M-26-37L-17-36M-26-23L-16-23M-13-18Q-4-25 2-18L13-28M39-65Q74-74 71-42Q68-17 35-26"/>
 <RisoDot x={0} y={30} size={5} fill={PAPER}/><RisoLine d="M-26 40L-15 40M17 40L29 39" stroke={PAPER}/>
 </g>;}
function Plate(){return <g>
 <RisoShape d="M284 372C293 328 667 319 690 363C724 429 288 443 284 372Z" fill={PAPER}/>
 <RisoLine d="M305 371C323 338 654 338 668 367C682 412 310 416 305 371ZM326 372C345 347 630 346 646 371C648 402 331 405 326 372Z" stroke={BLUE}/>
 <RisoLine d="M308 400L324 405M328 406L341 410M348 411L361 415M368 416L383 418M393 418L409 420M417 420L433 422"/>
 </g>;}
function Chef({collapsed=false}:{collapsed?:boolean}){return <g data-riso-chef={collapsed?'collapsed':'standing'} transform={collapsed?'translate(786 302) rotate(69) scale(.86)':'translate(760 134)'}>
 <RisoShape d="M-62-15C-85-24-93-46-78-61C-67-71-51-65-44-65C-43-99-14-115 8-101C21-117 51-99 48-74C77-83 97-63 86-43C81-34 67-25 62-13Z" fill={PAPER}/>
 <RisoShape d="M-61-18Q3-10 62-19L58 2Q-3 10-60 0Z" fill={STOCK}/>
 <RisoShape d="M-40 5C-51 26-46 72-15 82C6 90 47 72 48 35Q45 15 35 6Z" fill={TINT(YELLOW,30)}/>
 <RisoLine d="M-33 20Q-20 8-7 20M8 20Q23 6 36 18M-31 28Q-20 37-10 27M11 27Q24 37 34 25M2 32Q-5 44 2 46" width={2.4}/>
 <path d="M-1 52C-21 32-39 66-54 48C-52 77-20 79-2 60C14 79 42 75 49 49C29 66 20 36-1 52Z" fill={INK}/>
 <RisoLine d="M-11 72Q1 77 15 70M-61-64Q-58-38-61-27M-16-90Q-24-59-16-31M23-94Q35-61 27-31M66-58Q66-40 55-25"/>
 <RisoShape d="M-44 87Q-8 76 38 87L62 207Q-3 225-65 209Z" fill={PAPER}/>
 <RisoShape d="M-23 88L-28 119Q4 132 28 116L18 85M-41 121Q-3 146 40 123L54 205Q3 220-56 205Z" fill={TINT(BLUE,30)}/>
 <RisoLine d="M-45 147Q2 158 42 145M-51 171Q2 181 47 167M-55 193Q-4 201 50 190" stroke={BLUE}/>
 <RisoLine d={collapsed?'M-42 95Q-82 73-42 58Q-23 54-16 58M33 99Q79 83 27 50Q17 49 11 57':'M-44 99Q-96 123-110 172M38 98Q83 120 99 165'} width={10}/>
 <RisoShape d={collapsed?'M-48 52Q-32 44-14 52L-15 67Q-35 65-46 71Z':'M-117 163Q-102 155-94 168L-85 188Q-98 201-118 187Z'} fill={PAPER}/>
 {!collapsed&&<RisoShape d="M90 159Q109 149 118 166L119 188Q97 199 87 182Z" fill={PAPER}/>}
 </g>;}
function Puddle({x=0,y=0}:{x?:number;y?:number}){return <g transform={`translate(${x} ${y})`}><path d="M-95 3C-133-26-21-35 13-18C89-44 132 3 91 16C30 45-13 25-54 30C-107 37-127 16-95 3Z" fill={TINT(BLUE,24)}/><RisoLine d="M-100 3Q-52-20-20-11M28 27Q85 34 112 7M-59 27Q-32 33-17 28" stroke={BLUE}/></g>;}
function Rain(){return <g opacity=".48">{Array.from({length:31},(_,i)=><RisoLine key={i} d={`M${26+i*31} ${18+i*59%310}Q${22+i*31} ${28+i*59%310} ${14+i*31} ${49+i*59%310}`} stroke={BLUE}/>)}</g>;}
function ColdDoor({open=false}:{open?:boolean}){return <g>
 <RisoShape d="M306 59Q485 45 661 58L670 390Q495 404 300 390Z" fill={open?TINT(YELLOW,62):TINT(BLUE,25)}/>
 {open?<><RisoShape d="M309 65Q347 75 376 88L371 370L307 388Z" fill={STOCK}/><RisoShape d="M659 65Q616 72 587 87L595 373L667 388Z" fill={STOCK}/><RisoLine d="M365 96Q361 216 366 357M599 98Q606 226 601 361"/></>:<><RisoLine d="M480 61Q471 213 480 390" width={3}/><RisoShape d="M491 219Q506 214 512 223L510 259Q501 264 491 255Z" fill={PAPER}/></>}
 <RisoLine d="M320 77Q480 66 650 77M319 375Q485 386 651 373M324 117Q340 111 356 116M611 116Q629 112 645 116M324 126Q343 121 357 125M612 125Q631 121 646 125"/>
 </g>;}
function Stamp({x,y,label='风味处理'}:{x:number;y:number;label?:string}){return <g transform={`translate(${x} ${y}) rotate(-1.5)`} data-riso-out-stamp>
 <path d="M-102-26Q-7-33 103-25L106 26Q6 35-104 27Z" fill={TINT(RED,12)} stroke={RED} strokeWidth="3" strokeDasharray="12 2 7 1"/>
 <path d="M-97-21Q-4-27 96-21M-98 22Q4 28 98 22" stroke={RED} fill="none" strokeWidth="1.45"/>
 <text x="0" y="10" fill={RED} fontFamily="var(--font-serif,serif)" fontWeight="bold" fontSize="28" textAnchor="middle">{label}</text>
 </g>;}
function HandShadow({uid}:{uid:string}){return <path d="M86 443C95 424 238 418 332 435C365 452 216 468 103 456Q83 453 86 443Z" fill={`url(#${uid}-hatch)`}/>;}

function Fall({uid}:{uid:string}){return <>
 <g data-riso-layer="background"><RisoShape d="M-4-3Q475 1 965-4L964 484Q495 479-4 483Z" fill={STOCK}/><RisoShape d="M-5 185Q495 147 965 169L966 482Q466 477-4 484Z" fill={TINT(BLUE,17)}/><RisoLine d="M-4 230Q493 199 960 220M-5 371Q430 338 965 358" stroke={TINT(BLUE,45)}/><RisoShape d="M59 28Q78 16 96 28L100 190L83 195L79 54Q58 56 45 46Z" fill={BLUE}/><path d="M58 50Q79 131 178 260Q87 295 15 260Q19 139 29 51Z" fill={TINT(YELLOW,35)}/></g>
 <g data-riso-layer="midground"><RisoShape d="M600 216Q727 184 910 199L932 367Q772 399 607 380Z" fill={TINT(BLUE,26)}/>{Array.from({length:10},(_,i)=><RisoLine key={i} d={`M${619+i*30} ${219-i*2}Q${621+i*30} 288 ${624+i*30} ${367-i%3*3}`} width={3}/>) }<RisoLine d="M615 242Q751 219 917 229M618 338Q769 323 925 331"/><Steam x={755} y={230}/><RisoShape d="M141 144C112 111 150 73 176 93L202 126Q249 102 278 124Q315 111 341 143L324 247Q302 261 278 245L258 269L219 252Q183 254 154 229Z" fill={PAPER}/><RisoLine d="M166 115Q188 146 211 139M280 137Q307 161 307 199M174 170Q211 191 238 182M217 211Q233 220 255 214M279 222Q284 239 279 246" stroke={TINT(INK,50)}/><path d="M277 221Q288 208 302 220L307 240Q286 250 277 240Z" fill={TINT(BLUE,17)} stroke={INK} strokeWidth="1.45"/></g>
 <g data-riso-layer="foreground"><Puddle x={399} y={413}/><g transform="translate(304 215) rotate(19 80 88) scale(1.18)"><FoodGlyph number={9} stage={0} emotion="sweat" badge={false}/></g><RisoLine d="M310 345Q285 345 270 338M296 368Q268 364 254 354M292 388Q271 385 258 377"/><HandShadow uid={uid}/><Rain/></g>
 </>;}
function Coldroom(){return <><Wall/><g data-riso-layer="midground"><Shelf/><Shelf x={931} right/><ColdDoor/><Blender x={179} y={299}/><Pot x={803} y={329}/><Steam x={805} y={284}/><Lamp width={210}/><RisoSticker number={9} x={430} y={104}/></g><g data-riso-layer="foreground"><Counter y={382}/><g transform="translate(350 156) scale(1.65)"><FoodGlyph number={9} stage={0} emotion="sweat"/></g><RisoLine d="M304 405Q280 391 252 398M650 401Q685 394 707 400" stroke={TINT(INK,35)}/></g></>;}
function FirstBlood({stage,uid}:{stage:PotatoStage;uid:string}){return <><Wall/><g data-riso-layer="midground"><Shelf x={31} y={101}/><Lamp x={262} width={120} red/><path d="M92 39C157-35 352 7 409 78L386 200Q263 238 126 185Z" fill={`url(#${uid}-warning)`}/><Pot x={723} y={297}/><Steam x={714} y={248}/><RisoShape d="M829 125Q841 100 858 113L876 244Q866 264 847 251Z" fill={BLUE}/><RisoLine d="M850 151Q864 205 858 232M851 124L857 136M843 264Q850 303 858 338" width={3}/><RisoShape d="M599 392Q763 378 921 388L932 413Q753 428 596 415Z" fill={STOCK}/></g><g data-riso-layer="foreground"><g transform="translate(128 244) rotate(-8 80 88) scale(1.2)"><FoodGlyph number={9} stage={stage} emotion="sweat"/><RisoShape d="M36 50Q44 26 75 34Q84 27 102 39Q117 32 128 52L119 67Q72 55 36 66Z" fill={TINT(INK,43)}/><RisoLine d="M47 43Q62 46 70 40M86 43Q99 49 112 42"/></g><HandShadow uid={uid}/><RisoLine d="M120 323Q110 330 114 342M324 312Q336 319 330 333M110 357Q99 365 109 377M338 349Q348 363 340 375"/><RisoShape d="M424 338Q448 322 467 341L458 350Q441 345 429 357Z" fill={TINT(INK,40)}/><RisoLine d="M411 349Q400 357 407 367M462 359Q480 358 481 368"/></g></>;}
function MidPressure({uid}:{uid:string}){return <><Wall/><g data-riso-layer="midground"><Shelf x={22} y={115}/><Shelf x={940} right/><Lamp x={480} width={280}/><path d="M359 74Q354 173 263 360Q485 397 710 357Q612 166 601 73Z" fill={PAPER}/><path d="M375 78Q385 187 308 348Q486 370 671 349Q588 176 589 77Z" fill={`url(#${uid}-hatch)`} opacity=".25"/><RisoSticker label="要避光" x={741} y={114} angle={1.5}/></g><g data-riso-layer="foreground"><Counter y={382}/><g transform="translate(326 88) scale(1.96)"><FoodGlyph number={9} stage={1} emotion="tilt"/></g><RisoLine d="M341 191Q311 168 301 141M605 182Q634 157 642 133M335 304Q302 316 287 343M620 300Q652 309 667 332" stroke={GREEN}/><RisoDot x={310} y={129} fill={GREEN}/><RisoDot x={650} y={125} fill={GREEN}/></g></>;}
function FinalEve({opponent,opponentId}:{opponent:FoodNumber;opponentId?:string}){return <><Wall/><g data-riso-layer="midground"><Shelf x={25} y={117}/><Shelf x={934} right/><Lamp width={240}/><RisoLine d="M479 96Q465 196 479 305M489 97Q498 201 487 309" stroke={TINT(INK,30)}/><RisoShape d="M428 252Q479 242 533 251L529 283Q480 291 430 281Z" fill={PAPER}/><RisoLine d="M445 261Q476 255 515 260M449 272Q480 267 510 272"/></g><g data-riso-layer="foreground"><Counter y={358}/><g transform="translate(177 139) scale(1.48)"><FoodGlyph number={9} stage={2} emotion="smirk"/></g><g transform="translate(549 140) scale(1.48)" data-final-opponent={opponentId??String(opponent)}><FoodGlyph number={opponent} emotion="sweat" panic={72}/></g><RisoLine d="M389 278Q415 266 435 279M525 277Q548 262 569 275M406 324L423 330M536 327L550 320" width={2.4}/><RisoSticker label="最后两席" x={440} y={399}/></g></>;}
function FalseVictory({stage}:{stage:PotatoStage}){return <><Wall/><g data-riso-layer="midground"><ColdDoor open/><path d="M378 89Q482 78 589 89L592 374Q482 391 372 372Z" fill={TINT(YELLOW,72)}/><path d="M372 375Q288 434 213 482L755 481Q664 426 592 373Z" fill={TINT(YELLOW,35)}/><RisoLine d="M426 93Q421 237 425 370M545 90Q556 243 549 372" stroke={PAPER} width={6}/><RisoShape d="M917-7Q934 86 888 140L806 198Q773 215 768 241L738 264L719 248Q720 217 744 192L843 118Q875 74 865-5Z" fill={BLUE}/><RisoLine d="M888 15Q906 85 869 122L785 189M882 124L897 129M791 185L805 195" stroke={PAPER}/><Lamp x={480} width={143}/></g><g data-riso-layer="foreground"><g transform="translate(348 183) scale(1.54)"><FoodGlyph number={9} stage={stage} emotion="sweat"/></g><RisoShape d="M756 231Q736 287 678 328L601 385Q584 386 575 369L628 315Q703 279 733 230Z" fill={BLUE}/><RisoLine d="M742 248Q718 291 665 328L590 377" stroke={PAPER}/><g transform="translate(-150 110)"><RisoShape d="M741 253Q727 245 711 252L664 278Q642 280 628 268Q613 265 610 279Q614 301 645 305Q661 319 681 308L709 295Q734 298 746 282Z" fill={PAPER}/><RisoLine d="M646 283Q668 287 681 275M666 299Q687 286 700 285M712 262L725 275"/></g><RisoSticker label="免烹？" x={722} y={378}/></g></>;}
function Feast({stage,poison=false,uid}:{stage:PotatoStage;poison?:boolean;uid:string}){return <><Wall blue/><g data-riso-layer="midground"><path d="M18 260Q485 238 946 258L965 482L-3 484Z" fill={PAPER}/><RisoLine d="M58 276Q131 306 158 479M262 266Q280 378 273 480M674 261Q656 366 666 479M894 267Q844 341 825 480" stroke={TINT(BLUE,30)}/><Chef collapsed={poison}/><Lamp x={463} width={230}/></g><g data-riso-layer="foreground"><Plate/>{poison&&<defs><clipPath id={`${uid}-cut`}><path d="M-20-20L180-20L180 59L119 62L105 79L115 97L180 103L180 190L-20 190Z"/></clipPath></defs>}<g transform={poison?'translate(347 187) scale(1.7)':'translate(354 186) scale(1.6)'}><g clipPath={poison?`url(#${uid}-cut)`:undefined}><FoodGlyph number={9} stage={poison?2:stage} emotion={poison?'smirk':'sweat'}/></g>{poison&&<><path data-riso-cut-surface d="M119 62Q128 70 129 89L115 97L105 79Z" fill={POISON} stroke={INK} strokeWidth="1.45"/><RisoLine d="M116 72L123 83M113 82L118 88" stroke={PAPER}/></>}</g>
 <RisoLine d="M196 304Q193 349 185 424M182 304Q182 338 193 339Q205 341 207 307M190 304L190 329M199 305L198 329M733 301Q715 358 711 426Q728 423 730 410L743 310Q745 293 733 301Z" stroke={BLUE} width={3}/><RisoLine d="M189 348Q186 392 184 415M738 309Q731 355 724 387" stroke={PAPER}/>
 {poison?<><path d="M311 257Q359 223 415 245L448 285Q371 284 328 322Z" fill={TINT(POISON,22)} opacity=".75"/><RisoLine d="M416 250C396 228 431 215 418 192M499 254C524 232 490 218 510 197M457 196C441 172 472 165 460 143" stroke={POISON} width={3} className="coldroom-poison-fume"/><RisoLine d="M827 203Q848 181 860 184M839 230Q874 218 885 229M804 181Q819 154 832 154" stroke={RED} width={2.4}/><RisoSticker label="避光保存" x={102} y={391}/></>:<><RisoSticker label="今日推荐" x={82} y={383}/><RisoLine d="M224 301Q252 281 276 287M642 299Q668 279 686 286M469 84L475 70M487 91L501 80" stroke={YELLOW} width={2.4}/></>}
 </g></>;}
function Dealer(){return <><g data-riso-layer="background"><RisoShape d="M-4-4L966-4L965 485L-4 485Z" fill={TINT(BLUE,34)}/><RisoShape d="M-4 0Q151 17 280 79L394 135L390 356L-3 484Z" fill={TINT(BLUE,46)}/><RisoShape d="M965 0Q816 17 691 80L576 136L580 357L963 484Z" fill={TINT(BLUE,46)}/><RisoLine d="M80 11Q75 179 82 451M243 64Q233 213 244 397M882 9Q889 190 880 454M736 63Q747 212 735 399M-4 153Q224 189 393 198M579 196Q752 185 966 150M-2 311Q216 300 391 299M579 301Q754 297 964 315" stroke={INK}/><RisoShape d="M385 111Q474 97 582 108L588 357Q484 372 384 357Z" fill={PAPER}/><RisoShape d="M402 127Q486 116 568 127L569 346Q484 354 400 345Z" fill={TINT(YELLOW,24)}/></g>
 <g data-riso-layer="midground"><RisoShape d="M408 134Q433 137 452 148L450 331Q428 339 405 343Z" fill={TINT(BLUE,24)}/><RisoLine d="M444 166Q438 245 443 306"/><RisoShape d="M467 222Q520 217 563 226L564 305Q515 313 465 304Z" fill={BLUE}/><RisoShape d="M474 231Q515 226 556 233L553 292Q513 300 475 291Z" fill={STOCK}/><path d="M487 292Q490 278 499 277Q506 280 507 291M519 292Q519 272 532 271Q543 271 545 293Z" fill={GREEN}/><RisoLine d="M488 280Q482 272 481 269M529 273Q525 261 516 263M533 272Q537 263 544 263" stroke={GREEN}/><RisoShape d="M465 303Q516 310 567 303L567 316Q516 322 464 316Z" fill={STOCK}/><RisoShape d="M467 300Q476 297 484 300L484 308L467 309Z" fill={YELLOW}/><RisoShape d="M547 301Q555 298 563 301L563 309L547 308Z" fill={YELLOW}/><RisoShape d="M477 317C471 310 462 318 469 326C476 333 484 323 477 317ZM557 317C550 312 544 320 549 326C555 333 565 324 557 317Z" fill={INK}/><RisoLine d="M391 356Q328 416 291 481M581 356Q637 418 681 481M466 322Q453 351 435 373M562 321Q577 352 599 378" stroke={TINT(YELLOW,55)} width={5}/><Lamp x={486} width={146} y={12}/></g>
 <g data-riso-layer="foreground"><g transform="translate(98 213) rotate(-4 80 88) scale(1.55)"><FoodGlyph number={9} stage={2} emotion="smirk"/></g><RisoShape d="M748 379Q817 365 889 379L903 430Q824 444 753 429Z" fill={STOCK}/><RisoLine d="M760 391Q822 383 883 392M760 401Q823 397 890 405"/><text x="822" y="422" fontFamily="var(--font-serif,serif)" textAnchor="middle" fontSize="26" fill={INK}>The End?</text></g></>;}
function Eliminated({stage}:{stage:PotatoStage}){return <><Wall/><g data-riso-layer="midground"><Lamp x={777} width={151} red/><RisoShape d="M570 179Q757 165 950 180L957 433Q762 446 564 431Z" fill={TINT(BLUE,27)}/><Pot x={770} y={285}/><Steam x={761} y={245}/><RisoLine d="M585 406Q754 419 935 403M602 420L616 429M626 421L641 430M653 422L669 432M681 423L697 433"/><RisoSticker label="热油当心" x={834} y={142}/></g>
 <g data-riso-layer="foreground"><RisoShape d="M-4 349Q236 329 590 354L584 421Q260 439-3 417Z" fill={BLUE}/><RisoShape d="M0 362Q260 345 582 367L577 400Q251 418 0 402Z" fill={STOCK}/>{Array.from({length:15},(_,i)=><RisoLine key={i} d={`M${8+i*38} 360Q${21+i*38} 382 ${32+i*38} 403`} stroke={BLUE} width={4}/>) }<RisoLine d="M63 423Q65 452 62 478M509 424Q510 457 519 478" width={5}/>
 <g transform="translate(267 192) rotate(15 80 88) scale(1.3)"><FoodGlyph number={9} stage={stage} emotion="eliminated"/></g><RisoShape d="M496 296Q512 286 523 300L536 348L520 352Z" fill={YELLOW}/><RisoShape d="M524 279Q540 277 544 293L546 344L530 344Z" fill={YELLOW}/><RisoShape d="M549 291Q565 287 570 304L566 349L551 345Z" fill={YELLOW}/><Stamp x={197} y={119}/><RisoLine d="M103 438L119 445M129 439L145 446M157 440L174 447" stroke={INK}/></g></>;}

export default function StoryScenes({sceneId,stage,opponent,opponentId,uid}:SceneProps){return <g className="riso-story-scene" data-riso-scene={sceneId}>
 <defs><RisoHatch id={`${uid}-hatch`}/><pattern id={`${uid}-warning`} width="17" height="17" patternUnits="userSpaceOnUse"><path d="M3 7C1 2 12 1 12 6C14 12 4 13 3 7Z" fill={RED} opacity=".17"/></pattern></defs>
 <path d="M-4-4Q475 0 965-4L965 485Q480 480-4 484Z" fill={PAPER}/>
 {sceneId==='prologue_fall'?<Fall uid={uid}/>:sceneId==='prologue_coldroom'?<Coldroom/>:sceneId==='intermission_first_blood'?<FirstBlood stage={stage} uid={uid}/>:sceneId==='intermission_mid_pressure'?<MidPressure uid={uid}/>:sceneId==='intermission_final_eve'?<FinalEve opponent={opponent} opponentId={opponentId}/>:sceneId==='ending_false_victory'?<FalseVictory stage={stage}/>:sceneId==='ending_michelin'?<Feast stage={stage} uid={uid}/>:sceneId==='ending_solanine'?<Feast stage={2} uid={uid} poison/>:sceneId==='ending_dealer'?<Dealer/>:<Eliminated stage={stage}/>}
 <g data-riso-layer="print-finish" pointerEvents="none"><RisoLine d="M13 34Q12 21 30 20M927 19Q943 18 945 33M14 446Q12 460 29 461M928 461Q945 462 945 445" stroke={TINT(INK,35)}/><RisoLine d="M17 452L27 448M33 459L43 455M923 27L934 23M917 34L928 30" stroke={TINT(INK,35)}/></g>
 </g>;}
