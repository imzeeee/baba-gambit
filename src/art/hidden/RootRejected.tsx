import {HiddenPrint,HiddenKitchen,HiddenChef,HiddenActor,HiddenPlate,type HiddenArtProps} from './hiddenPrint';
import {INK,PAPER,STOCK,RED,YELLOW,BLUE,TINT,RisoShape,RisoLine,RisoSticker} from '../risoArt';

export default function RootRejected({uid}:HiddenArtProps){return <HiddenPrint sceneId="ending_root_rejected" uid={uid}>
 <HiddenKitchen/>
 <g data-riso-layer="midground">
  <HiddenChef x={615} y={9} scale={1.03}/>
  <RisoShape d="M563 219Q525 187 511 210L488 250Q479 265 466 257Q449 247 442 264Q450 289 475 292L505 280Q535 279 552 256L585 269L603 242Z" fill={PAPER}/>
  <RisoLine d="M491 266Q505 263 511 245M525 220Q536 227 548 232M557 231L565 245"/>
  <RisoShape d="M674 271Q641 284 622 308L572 301L561 322Q604 343 637 325L703 302Z" fill={PAPER}/><RisoLine d="M579 313L608 318M615 311L628 320"/>
  <RisoShape d="M8 332Q448 300 949 330L962 361Q460 389-4 360Z" fill={TINT(BLUE,26)}/><RisoShape d="M9 361Q459 385 961 360L964 394Q451 417-3 388Z" fill={TINT(BLUE,50)}/>
  <RisoLine d="M744 399Q752 440 746 479M895 395Q887 440 899 480" width={6}/>
  <HiddenPlate x={390} y={335} width={193}/>
 </g>
 <g data-riso-layer="foreground">
  <HiddenActor number={9} x={270} y={188} scale={1.05} emotion="calm"/>
  <g transform="translate(473 197) rotate(19)"><RisoShape d="M-47-16C-51-69 35-81 54-33C79 19-21 44-44-3Z" fill={TINT(BLUE,18)}/><RisoLine d="M-33-18C-35-53 27-62 40-27C55 5-17 21-31-7Z" stroke={BLUE} width={3}/><RisoShape d="M23 22Q31 16 38 21L77 74Q76 86 65 86Z" fill={TINT(YELLOW,55)}/><RisoLine d="M-24-29Q-15-47 2-46" stroke={PAPER} width={4}/></g>
  <RisoLine d="M200 248Q176 252 161 244M205 269Q180 281 162 275M203 293Q185 313 170 315M687 172L676 158M695 167L692 149" stroke={TINT(INK,70)}/>
  <RisoShape d="M87 366Q146 364 202 374L179 426Q134 421 80 413Z" fill={STOCK}/><RisoLine d="M92 380Q130 378 171 387M92 391Q120 389 155 397" stroke={TINT(INK,40)}/>
  <RisoSticker label="退货" x={100} y={126}/><RisoLine d="M95 166Q132 177 171 165" stroke={RED} width={3}/>
  <RisoLine d="M215 419Q253 407 290 416M224 429Q259 419 282 426M502 418Q536 410 559 417" stroke={TINT(BLUE,45)}/>
 </g>
 </HiddenPrint>;}
