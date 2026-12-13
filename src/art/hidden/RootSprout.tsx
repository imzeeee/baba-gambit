import {HiddenPrint,HiddenActor,type HiddenArtProps} from './hiddenPrint';
import {INK,PAPER,STOCK,YELLOW,GREEN,TINT,RisoShape,RisoLine,RisoDot} from '../risoArt';

/** A healthy new shoot is drawn separately from the toxic pressure-stage portrait. */
export default function RootSprout({uid}:HiddenArtProps){return <HiddenPrint sceneId="ending_root_sprout" uid={uid}>
 <g data-riso-layer="background">
  <RisoShape d="M-5-4Q482 5 965-3L964 484L-5 484Z" fill={TINT(YELLOW,26)}/>
  <RisoShape d="M111 46Q490 31 857 46L864 407Q483 426 103 409Z" fill={TINT(YELLOW,45)}/>
  <RisoShape d="M143 72Q487 59 828 73L832 379Q480 396 138 378Z" fill={TINT(INK,25)}/>
  <RisoLine d="M269 73Q260 220 270 380M527 68Q538 229 529 385M748 71Q739 220 750 382M183 89C166 147 199 214 180 277Q170 329 186 368M209 82C196 142 221 198 209 244M306 88C329 163 298 201 318 276Q330 324 311 374M455 83C437 158 475 220 450 296M578 83C600 164 563 203 583 280Q599 331 582 371M690 89C671 161 703 199 684 251M779 93C763 166 794 233 780 293" stroke={TINT(INK,28)}/>
  <RisoShape d="M-4 1Q58 6 119 1L110 410L-4 451Z" fill={STOCK}/><RisoShape d="M856 0Q911 6 965-3L966 450L864 409Z" fill={STOCK}/>
  <RisoLine d="M23 14Q37 217 25 427M52 12Q67 220 55 417M81 14Q92 213 84 405M885 12Q878 209 894 413M917 11Q906 222 924 426M947 13Q934 215 956 433" stroke={TINT(INK,25)}/>
  <RisoShape d="M-4 411Q471 382 965 410L967 484Q472 478-4 484Z" fill={TINT(YELLOW,39)}/>
  <path d="M819 77Q828 169 828 245L511 425L259 417Z" fill={TINT(YELLOW,67)}/>
  <RisoLine d="M826 109Q738 203 654 267M827 144Q742 230 689 269" stroke={PAPER} width={3}/>
 </g>
 <g data-riso-layer="midground">
  <RisoShape d="M246 396C275 366 307 380 336 364C379 349 402 376 440 359C475 341 507 363 534 371C579 349 617 383 644 380C689 367 724 406 695 423Q483 460 256 428Z" fill={TINT(INK,50)}/>
  <path d="M256 403Q305 391 345 401M554 407Q621 388 677 408M286 416Q338 402 376 414M561 426Q603 416 645 422" fill="none" stroke={INK} strokeWidth="1.45"/>
  <RisoDot x={303} y={391} size={4} fill={STOCK}/><RisoDot x={572} y={384} size={3} fill={STOCK}/><RisoDot x={626} y={408} size={4} fill={STOCK}/><RisoDot x={332} y={426} size={2.5} fill={PAPER}/>
  <RisoShape d="M173 313Q202 305 231 312L232 364Q203 369 174 362Z" fill={STOCK}/><RisoLine d="M184 320Q185 341 182 355M199 318Q204 337 198 357M215 320Q220 342 214 355" stroke={TINT(INK,35)}/>
 </g>
 <g data-riso-layer="foreground">
  <HiddenActor number={9} x={343} y={235} scale={1.24} angle={-14} emotion="calm"/>
  <g data-healthy-sprout><RisoLine d="M454 287C451 260 472 241 465 204C460 179 481 165 480 140" stroke={GREEN} width={6}/>
   <RisoShape d="M468 226C440 228 412 202 419 182C445 177 473 197 468 226Z" fill={GREEN}/><RisoLine d="M427 192Q453 206 465 221" stroke={PAPER}/>
   <RisoShape d="M469 200C461 172 484 144 511 146C520 169 492 195 469 200Z" fill={GREEN}/><RisoLine d="M475 190Q488 169 501 157" stroke={PAPER}/>
   <RisoShape d="M480 151C464 138 467 118 485 109C502 121 496 140 480 151Z" fill={TINT(GREEN,79)}/>
  </g>
  <RisoLine d="M398 405Q417 420 445 414M562 371Q580 358 598 367M304 350Q291 338 277 345" stroke={TINT(INK,50)}/>
  <RisoDot x={715} y={224} fill={YELLOW}/><RisoDot x={684} y={268} fill={PAPER}/><RisoDot x={603} y={299} fill={PAPER}/>
 </g>
 </HiddenPrint>;}
