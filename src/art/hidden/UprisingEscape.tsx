import {HiddenPrint,HiddenActor,type HiddenArtProps} from './hiddenPrint';
import {INK,PAPER,STOCK,RED,YELLOW,GREEN,BLUE,TINT,RisoShape,RisoLine,RisoDot,RisoSticker} from '../risoArt';

export default function UprisingEscape({uid}:HiddenArtProps){return <HiddenPrint sceneId="ending_uprising_escape" uid={uid}>
 <g data-riso-layer="background">
  <RisoShape d="M-4-3Q480 2 964-3L965 297Q480 277-4 301Z" fill={TINT(BLUE,66)}/>
  <path d="M123 60C84 51 63 83 80 111C92 133 127 135 146 114C111 127 92 92 123 60Z" fill={TINT(YELLOW,65)}/>
  <RisoLine d="M199 57L202 70M195 63L208 63M736 49L737 62M731 55L745 55M882 91L885 106M877 98L891 98" stroke={PAPER}/><RisoDot x={285} y={83} fill={PAPER}/><RisoDot x={60} y={165} fill={YELLOW}/><RisoDot x={921} y={40} fill={PAPER}/><RisoDot x={667} y={34} fill={PAPER}/>
  <RisoShape d="M-7 257C81 211 147 258 220 230C319 187 392 241 464 224C566 190 638 242 717 219C805 193 883 238 966 203L966 363L-7 365Z" fill={TINT(GREEN,51)}/>
  <RisoLine d="M-5 292Q121 248 246 288M-2 312Q111 274 206 302M804 260Q889 233 961 253M855 275Q915 254 964 267" stroke={TINT(YELLOW,45)}/>
  <RisoShape d="M-5 357Q466 318 964 348L965 484L-5 485Z" fill={TINT(BLUE,45)}/>
  <RisoLine d="M22 421Q89 415 148 417M-3 454Q120 440 226 442M21 388L105 382M760 466Q866 447 963 451M879 380L963 376" stroke={PAPER} width={4}/>
 </g>
 <g data-riso-layer="midground">
  <RisoShape d="M281 90Q542 74 795 89L808 372Q546 399 273 378Z" fill={STOCK}/><RisoShape d="M304 111Q535 99 775 110L784 356Q535 377 298 356Z" fill={TINT(YELLOW,31)}/>
  <RisoLine d="M322 125Q541 112 758 125M318 148Q536 135 760 146M314 174Q541 160 763 173M310 199Q542 185 765 195M307 224Q548 213 766 222" stroke={TINT(BLUE,30)}/>
  <RisoShape d="M284 95Q251 107 234 140L238 352Q265 369 297 377Z" fill={PAPER}/><RisoLine d="M250 145Q264 134 276 134M250 160Q262 150 276 150L280 347M254 332L275 343"/>
  <RisoShape d="M794 92Q826 103 844 137L839 355L808 376Z" fill={PAPER}/><RisoLine d="M803 132Q816 136 830 147L826 338M805 153Q817 157 831 169M810 345L826 335"/>
  <HiddenActor number={6} x={390} y={143} scale={.81} angle={-9}/><HiddenActor number={4} x={662} y={147} scale={.78} angle={8}/>
  <HiddenActor number={5} x={297} y={227} scale={.91} angle={-7}/><HiddenActor number={14} x={626} y={233} scale={.88} angle={8}/>
  <HiddenActor number={9} x={455} y={208} scale={1.08}/>
  <RisoLine d="M368 159C346 151 336 156 322 144M675 137Q700 125 724 132M532 192Q554 175 576 184" stroke={PAPER} width={3}/>
 </g>
 <g data-riso-layer="foreground">
  <RisoShape d="M268 376Q535 400 815 376L823 419Q543 444 263 421Z" fill={TINT(BLUE,67)}/><RisoLine d="M280 391Q543 413 806 390" stroke={PAPER}/>
  <RisoShape d="M279 389Q299 385 319 390L321 411Q299 415 279 410Z" fill={RED}/><RisoShape d="M764 389Q783 385 803 390L805 410Q785 415 765 411Z" fill={RED}/><RisoLine d="M284 399L314 399M770 399L799 399" stroke={YELLOW} width={3}/>
  <RisoShape d="M345 417C322 402 302 429 316 450C331 472 366 453 356 431Z" fill={INK}/><RisoShape d="M746 420C725 404 701 426 716 449C734 472 766 452 754 432Z" fill={INK}/>
  <RisoLine d="M322 439Q331 429 343 439M724 438Q735 426 746 438" stroke={STOCK} width={3}/>
  <RisoSticker label="冷链专车" x={504} y={395}/>
  <RisoLine d="M42 355Q68 331 91 335M88 349Q85 318 100 306M88 349Q117 329 132 339M855 341Q861 316 875 309M862 338Q890 322 905 330" stroke={GREEN} width={3}/>
 </g>
 </HiddenPrint>;}
