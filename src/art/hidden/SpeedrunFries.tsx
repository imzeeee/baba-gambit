import {HiddenPrint,HiddenChef,type HiddenArtProps} from './hiddenPrint';
import {PAPER,STOCK,RED,YELLOW,BLUE,TINT,RisoShape,RisoLine,RisoDot} from '../risoArt';

export default function SpeedrunFries({uid}:HiddenArtProps){return <HiddenPrint sceneId="ending_speedrun_fries" uid={uid}>
 <g data-riso-layer="background">
  <RisoShape d="M-5-4Q478 1 965-3L964 485Q480 478-5 484Z" fill={STOCK}/>
  <RisoShape d="M33 24Q473 16 924 27L931 452Q475 468 31 454Z" fill={TINT(YELLOW,20)}/>
  <RisoLine d="M45 38Q482 28 911 40L917 440Q482 453 46 440ZM56 53Q483 44 899 55M59 426Q476 438 904 425" stroke={TINT(RED,70)} width={2.4}/>
  <path d="M354 224L240 92L265 87ZM378 206L344 54L369 57ZM433 206L481 48L504 58ZM475 225L627 88L640 109ZM493 261L682 227L682 249ZM333 272L132 243L144 220Z" fill={TINT(YELLOW,58)}/>
  <HiddenChef x={677} y={71} scale={.76} mood="cry"/>
  <RisoShape d="M758 302Q780 276 780 255L773 232Q768 216 778 213Q792 214 796 235L807 253L830 248Q847 250 847 263L837 290Q829 302 801 304L779 321Z" fill={TINT(YELLOW,35)}/><RisoLine d="M796 263L830 261M799 276L834 272M797 288L826 284"/>
  <RisoLine d="M823 194L844 181M830 211L855 209M813 179L823 158" stroke={RED} width={3}/>
 </g>
 <g data-riso-layer="midground">
  <RisoShape d="M149 370Q376 346 608 368L620 408Q385 439 137 411Z" fill={TINT(BLUE,28)}/><RisoLine d="M161 382Q377 363 593 382M158 398Q386 418 597 398"/>
  <g data-golden-fries>
   <RisoShape d="M249 156Q261 149 273 155L291 311L267 317Z" fill={YELLOW}/>
   <RisoShape d="M282 129Q296 123 307 131L321 311L295 315Z" fill={YELLOW}/>
   <RisoShape d="M324 158Q338 152 350 159L359 311L333 316Z" fill={YELLOW}/>
   <RisoShape d="M366 124Q380 120 391 128L391 314L365 315Z" fill={YELLOW}/>
   <RisoShape d="M406 145Q420 138 432 146L421 314L394 315Z" fill={YELLOW}/>
   <RisoShape d="M449 132Q461 131 472 138L452 319L426 318Z" fill={YELLOW}/>
   <RisoShape d="M482 171Q497 165 506 175L481 321L456 317Z" fill={YELLOW}/>
   <RisoLine d="M258 164Q265 228 274 278M292 140Q303 215 305 267M337 172L346 267M378 139L378 268M419 156L409 266M458 144L444 276M491 183L473 281" stroke={PAPER} width={3}/>
   <RisoLine d="M274 186L279 220M304 179L307 211M390 178L389 217M430 189L427 226M468 191L463 219" stroke={TINT(RED,45)}/>
  </g>
  <RisoShape d="M238 270Q370 288 507 270L484 383Q376 409 262 385Z" fill={RED}/><RisoShape d="M255 285Q374 302 490 285L478 318Q373 337 263 319Z" fill={PAPER}/>
  <RisoLine d="M268 365Q375 384 475 364M278 374Q374 393 466 374" stroke={TINT(YELLOW,70)}/>
  <RisoShape d="M333 111L320 71L343 81L358 56L377 78L401 61L397 105Q367 117 333 111Z" fill={YELLOW}/><RisoLine d="M337 101Q364 106 391 98" stroke={RED}/><RisoDot x={349} y={94} fill={RED}/><RisoDot x={377} y={91} fill={BLUE}/>
 </g>
 <g data-riso-layer="foreground">
  <g transform="translate(692 376) rotate(-7)" data-fries-gold-stamp>
   <RisoShape d="M-189-38Q-5-50 190-39L194 39Q-5 51-191 39Z" fill={TINT(RED,9)}/>
   <RisoLine d="M-183-33Q-3-44 184-33L186 33Q-5 44-184 33ZM-177-27Q-4-37 177-27M-177 27Q0 37 178 27" stroke={RED} width={2.4}/>
   <text x="0" y="8" textAnchor="middle" fontFamily="var(--font-serif,serif)" fontSize="24" fontWeight="bold" fill={RED}>0 压力原味薯条金奖</text>
  </g>
  <RisoLine d="M104 103L111 120M100 114L117 109M566 85L574 102M563 97L580 92M192 326L200 341M188 337L205 332" stroke={RED} width={2.4}/>
  <RisoDot x={596} y={145} fill={BLUE}/><RisoDot x={175} y={191} fill={YELLOW}/><RisoDot x={549} y={299} fill={RED}/>
  <text x="377" y="352" textAnchor="middle" fontFamily="var(--font-mono,monospace)" fontSize="20" fontWeight="bold" fill={PAPER}>NO.09</text>
 </g>
 </HiddenPrint>;}
