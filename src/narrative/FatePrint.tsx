import {useId} from 'react';
import {assetUrl, SPRITE_ASSETS} from '../coldroom/pixelAssets';
import {getFoodPreset} from '../story/foodRoster';
import type {FateReceipt} from './finale';

const ink='#161210', gold='#D99B38', paper='#EBE0CA', red='#C94A38';
export type Plate = 'supper'|'wipe'|'swap'|'grease'|'scales'|'ditch'|'ticket'|'flower';
const captions:Record<Plate,string>={
  supper:'掀开的银盖，餐盘上系着金丝蝴蝶结的九号',
  wipe:'海报下角多了道擦痕', swap:'破袋里探出的小土豆，揭了一半的九号条码',
  grease:'勺子抹过墙角的入库须知', scales:'台秤亮起红灯，沾了泥的土豆冒出芽',
  ditch:'东侧卷帘门下，翻进雨地的退货筐', ticket:'磨砂门前，一手牌撒在了地上',
  flower:'泥坑边，一朵白花从水泥缝里探出头',
};

/** Coordinates are at the feet. Scale the sprite and the stage props separately. */
function Cast({id='human',x,y,height,buds=false,muddy=false,shadow=false}:{
  id?:string;x:number;y:number;height:number;buds?:boolean;muddy?:boolean;shadow?:boolean
}){
  const n=id==='human'?'09':getFoodPreset(id)?.number;
  if (!n) return null;
  const asset=SPRITE_ASSETS[n as keyof typeof SPRITE_ASSETS];
  const scale=height/asset.footY;
  return <g transform={`translate(${x} ${y})`} data-cast={id}>
    <path d="M-95 -2q82 -18 183 -5Q132 9 15 11Q-94 13 -95 -2" transform={`scale(${height/240})`} fill={ink} opacity=".68"/>
    <image href={assetUrl(asset.path)} x={-asset.footX*scale} y={-height} width={asset.width*scale}
      height={asset.height*scale} preserveAspectRatio="none" style={{imageRendering:'pixelated'}} opacity={shadow?.53:1}/>
    {buds&&<g transform={`translate(0 ${-height+6}) scale(${height/200}) rotate(-12)`} stroke={ink} strokeWidth="4">
      <path d="M-4 1Q5 -34 -21 -41Q-39 -49 -37 -29Q-31 -18 -10 -24L-10 7Q-2 9 2 6L5 -32Q35 -28 41 -53Q33 -61 10 -54Q0 -49 -3 -29" fill="#81943c"/>
      <path d="M4 -32l21 -15M-10 -24l-16 -8" strokeWidth="2.5" fill="none"/>
    </g>}
    {muddy&&<g fill={ink} transform={`scale(${height/200})`} opacity=".8">
      <path d="M-57 -65l8 5 8 -4 1 4 11 5 -3 11 -14 1 -2 5 -18 -7zM50 -38l-9 -7 -4 10 2 5 12 1zM-25 -39l-9 6 5 9 9 -4zM-43 -30l-7 2 2 6 8 -1z"/>
    </g>}
  </g>;
}

function Ticket({number,x,y}:{number:string;x:number;y:number}){
  return <g transform={`translate(${x} ${y}) rotate(-8)`}>
    <path d="M0 4L163 1 177 70 2 76Z" stroke={ink} fill={paper} strokeWidth="4"/>
    <path d="M11 12L153 10" stroke={red} strokeWidth="5"/>
    <text fill={ink} x="12" y="50" fontSize="35">NO.{number}</text>
    <path d="M13 61H141" stroke={ink} strokeWidth="10" strokeDasharray="2 4 6 3 3 4 1 5 5 2"/>
    <path d="M149 72Q149 53 174 42Q177 65 191 75Z" fill={gold} stroke={ink} strokeWidth="3"/>
  </g>;
}

function Supper({hatch}:{hatch:string}){
  return <>
    <path d="M296 -5l-235 289 809 -8L608 -9Z" fill={gold} opacity=".24"/>
    <path d="M342 0L133 293H813L567 0" fill={hatch}/>
    <path d="M0 0V247Q154 156 239 0M960 0V253Q793 159 713 0" fill={red}/>
    <path d="M27 0Q39 142 1 213M124 0Q90 104 53 146M937 0Q931 116 957 198M827 0Q870 117 907 144" stroke={ink} strokeWidth="20" opacity=".6"/>
    <path d="M0 240L960 225V422H0Z" fill={gold}/>
    <path d="M0 305L151 246 673 228 960 345V420H0Z" fill={paper}/>
    <path d="M0 373L299 252M41 420L313 274M729 266L951 420M697 277L875 422" stroke={red} strokeWidth="8"/>
    {/* High-stemmed glass and a lifted cloche. */}
    <g stroke={paper} strokeWidth="5" fill={ink}>
      <path d="M122 250L123 158Q53 157 79 48L168 48Q187 157 123 158M85 256Q121 244 164 256"/>
      <path d="M79 99Q115 115 166 98Q156 148 123 146Q84 143 79 99" stroke="none" fill={red}/>
      <path d="M91 65l-2 26"/>
    </g>
    <g transform="translate(721 77) rotate(32)" stroke={ink} strokeWidth="5">
      <path fill={gold} d="M100 3Q76 -36 114 -41Q158 -43 121 2Z"/>
      <path fill={paper} d="M-6 208Q-2 7 111 0Q224 1 234 209L249 216 250 231 -20 231 -19 216Z"/>
      <path fill={gold} d="M120 9Q196 48 190 206H228Q217 25 120 9Z"/>
      <path fill="none" d="M-10 210H234M12 192Q15 85 66 35M58 89L41 145"/>
    </g>
    <g stroke={ink} strokeWidth="5">
      <path d="M136 317Q185 393 464 391Q746 388 788 318Z" fill={ink}/>
      <path d="M130 310C146 191 796 201 796 304C785 399 129 417 130 310Z" fill={paper}/>
      <path d="M172 309C179 220 752 206 752 304C746 384 166 387 172 309Z" fill="none" stroke={red}/>
      <path d="M231 308C273 228 686 233 700 305C684 354 250 373 231 308Z" fill={gold} opacity=".63"/>
    </g>
    <Cast x={466} y={322} height={284}/>
    <g transform="translate(460 215) rotate(-6)" fill={gold} stroke={ink} strokeWidth="6">
      <path d="M0 9L-35 91 -18 79 -1 95 9 21 38 91 46 75 71 87 25 2Z"/>
      <path d="M-6 -4Q-109 -94 -79 33Q-75 67 -2 20M14 1Q96 -83 95 -31Q113 79 23 18Z"/>
      <path d="M-12 -12Q10 -19 26 -13L22 29 -9 25Z"/>
      <path d="M-66 -23L-29 0M-42 18l20 -7M44 10l25 5M44 1l43 -27" stroke={paper}/>
    </g>
    <path d="M286 77l6 17 15 4 -15 6 -5 21 -5 -20 -14 -6 14 -6M639 140l9 -24 5 23 14 4 -15 5 -7 24 -5 -24 -16 -6" fill={paper}/>
  </>;
}

function Notice({grease,leader,hatch}:{grease:boolean;leader?:string;hatch:string}){
  return <>
    <path d="M0 24H960V372L0 425Z" fill={gold} opacity=".3"/>
    <path fill={hatch} d="M0 0H960V420H0Z"/>
    <path d="M0 106H960M0 221H960M0 334H960M145 0V106M49 106V221M139 221V334M769 0V106M866 106V221M765 221V334M850 334V420" stroke={ink} strokeWidth="7"/>
    <g transform="translate(122 35) rotate(-4 210 140)">
      <path fill={ink} d="M11 26L446 9 452 380 12 360Z"/>
      <path d="M5 10L437 6 442 312Q428 355 386 355L9 338Z" fill={paper} stroke={ink} strokeWidth="5"/>
      <path d="M386 355Q411 336 392 309Q403 319 442 312Z" fill={gold} stroke={ink} strokeWidth="3"/>
      <path d="M-33 31L84 -6M333 -7L462 23" stroke={gold} strokeWidth="31" opacity=".73"/>
      <path d="M346 6L449 20M-22 32L76 1" stroke={paper} opacity=".75" strokeWidth="2"/>
      <text x="86" y="80" fontSize="44" letterSpacing="20" fill={ink}>入库须知</text>
      <path d="M42 106H396M42 116H396M43 222H397M43 258H302M43 282H347M43 307H183" stroke={ink} strokeWidth="5"/>
      <text x="59" y="193" fontSize="59" letterSpacing="5" fill={ink}>免粗烹登记</text>
      <path d="M111 140Q134 116 157 137L182 132 191 179Q190 219 141 206L116 199Z" fill={paper}/>
      <path d="M116 151Q159 116 196 158L185 199 138 209 107 183Z" fill={gold} opacity=".53"/>
      <path d="M117 156l42 -13m-31 24l53 -9m-39 25l45 -9m-37 24l29 -7" stroke={paper} strokeWidth="7"/>
      {!grease&&<path d="M336 232c-26 -23 23 -50 17 -10m-12 8c-17 -26 15 -36 7 -8m16 -42c-19 35 17 42 19 25" fill="none" stroke={red} strokeWidth="5" opacity=".55"/>}
    </g>
    {grease?<g>
      <Cast x={762} y={426} height={302}/>
      <path d="M707 324L308 200Q243 147 216 197Q204 250 291 231L699 357Z" fill={paper} stroke={ink} strokeWidth="5"/>
      <path d="M523 275L659 313M238 194Q272 177 292 216" stroke={gold} strokeWidth="7" fill="none"/>
      <path d="M701 300q32 -7 19 17 30 -6 12 17 21 14 -12 29l-48 -9 13 -55Z" fill={gold} stroke={ink} strokeWidth="5"/>
    </g>:<g>
      {leader&&<Cast id={leader} x={731} y={401} height={322}/>}
      <g transform="rotate(-13 557 302)" stroke={ink} strokeWidth="5">
        <path d={leader?'M650 295L487 276 486 334 641 354Z':'M969 232L540 279 555 371 973 403Z'} fill={leader?gold:paper}/>
        <path d="M453 216Q503 206 565 259L532 387 499 358 473 392 451 372 414 382 417 312Z" fill={paper}/>
        <path d="M453 216L437 328 516 380 467 300Z" fill={gold}/>
        <path d="M603 320Q567 353 528 335L499 282Q490 263 505 261Q472 237 496 230Q459 197 483 193Q492 187 530 225Q525 188 553 197L592 264Z" fill={leader?gold:paper}/>
        <path d="M495 229l37 33M502 261l22 26M603 236l29 111 44 -7 -24 -117Z" fill={red}/>
      </g>
    </g>}
  </>;
}

function Swap({rain}:{rain:string}){
  return <>
    <path d="M281 0H918L932 420H162Z" fill={gold} opacity=".26"/>
    <path d="M315 0H884V363H310Z" fill={rain}/>
    <path d="M0 351L960 304V420H0Z" fill={gold} opacity=".65"/>
    <path d="M830 0L755 113 706 59 767 -22M624 0L558 54Q385 217 454 346L651 379 896 363 854 191 809 108 927 0Z" fill={paper} stroke={ink} strokeWidth="7"/>
    <path fill={ink} d="M457 217L531 97 548 157 626 91 613 152 748 149 776 190 827 168 837 312 449 307Z"/>
    <g fill={gold} stroke={ink} strokeWidth="5">
      <path d="M553 244Q474 162 541 137Q529 79 592 121Q626 41 630 134Q725 155 652 249Z"/>
      <path d="M691 253Q691 119 729 141L716 89 756 130Q842 131 805 253Z" fill={red}/>
      <path d="M436 237L516 207 563 247 638 173 672 236 871 225 913 339 474 380Z" fill={paper}/>
    </g>
    <path d="M565 172v13M598 159v18M736 177v13M769 174v19" stroke={ink} strokeWidth="10"/>
    <path d="M445 281l51 48 10 -45 62 61M833 274l-11 56 43 -26" stroke={gold} fill="none" strokeWidth="8"/>
    <Cast x={221} y={387} height={333}/>
    <Cast x={594} y={397} height={215}/>
    <path d="M495 167l-19 -31m34 9l-4 -35m134 53l18 -29m15 45l29 -16M482 253l-16 20 16 24M698 229l17 25 -13 27" fill="none" stroke={paper} strokeWidth="7"/>
    <Ticket number="09" x={460} y={319}/>
    <path d="M304 278L447 290Q514 241 525 274L488 309 536 303Q557 310 534 327Q567 334 530 349L471 369 437 354 321 349Z" fill={gold} stroke={ink} strokeWidth="6"/>
  </>;
}

function Stamp({x,y,text}:{x:number;y:number;text:string}){
  return <g transform={`translate(${x} ${y}) rotate(-12)`}>
    <path fill={paper} stroke={red} strokeWidth="9" d="M0 0L216 1 215 97 1 96Z"/>
    <path fill="none" stroke={red} strokeWidth="3" d="M10 9H207V87H10Z"/>
    <text fontSize="58" x="109" y="67" textAnchor="middle" fill={red}>{text}</text>
  </g>;
}

function Scales({hatch}:{hatch:string}){
  return <>
    <path d="M162 0H434L677 420H0Z" fill={paper} opacity=".26"/>
    <path fill={hatch} d="M596 0H960V322H596Z"/>
    <path fill={gold} d="M0 340L960 281V422H0Z"/>
    <path fill={ink} d="M0 368L960 343V420H0Z"/>
    <g stroke={ink} strokeWidth="7">
      <path d="M282 273L573 286 653 373 623 409 253 390 227 364Z" fill={red}/>
      <path d="M270 327L578 344 586 390 242 377Z" fill={ink}/>
      <path d="M534 94L687 57 720 124 624 168 620 353 590 360 580 185 538 181Z" fill={gold}/>
      <path d="M562 104L678 78 683 132 572 156Z" fill={red}/>
      <path d="M49 234L539 299 482 339 104 278Z" fill={paper}/>
    </g>
    <g transform="rotate(8 300 274)"><Cast x={307} y={272} height={203} muddy buds/></g>
    <path d="M576 124L666 103M321 360L330 361M361 362L370 363M402 362L411 363" stroke={paper} strokeWidth="12"/>
    <path d="M564 54l-25 -33M626 31V4M687 27l27 -17M722 57l45 -13" stroke={red} strokeWidth="9"/>
    <Stamp x={697} y={199} text="报　废"/>
  </>;
}

function Doorway({hatch}:{hatch:string}){
  return <>
    <path fill={paper} d="M217 0H844V349H206Z"/>
    <path fill={gold} d="M0 417L235 291 689 250 954 390 960 420H0Z" opacity=".6"/>
    <path fill={ink} d="M208 0L375 57 371 300 193 373ZM840 0L707 68 703 301 851 374Z"/>
    <path fill={gold} d="M225 22L353 71 351 281 213 341ZM826 22L728 79 724 277 833 338Z"/>
    <path fill={hatch} d="M225 22L353 71 351 281 213 341ZM826 22L728 79 724 277 833 338Z"/>
    <path d="M323 161V224M746 158V217" stroke={ink} strokeWidth="17"/>
  </>;
}

function Scatter(){
  return <g stroke={ink} strokeWidth="4">
    {[[-30,195,-18],[45,111,24],[123,188,17],[470,304,22],[619,289,-45],[737,349,-32]].map(([x,y,a])=>
      <g key={x} transform={`translate(${x} ${y}) rotate(${a})`}>
        <path fill={paper} d="M0 0H61V87H0Z"/>
        <path fill={red} stroke="none" d="M31 19L47 44 31 69 15 44Z"/>
      </g>)}
  </g>;
}

function Check({r,leader,hatch}:{r:FateReceipt;leader?:string;hatch:string}){
  return <>
    <Doorway hatch={hatch}/>
    <g transform="translate(95 2)"><Scatter/></g>
    {leader&&<>
      <Cast id={leader} x={506} y={358} height={285}/>
      <Ticket number={getFoodPreset(leader)!.number} x={389} y={283}/>
      <path d="M484 48l-21 -28M517 43l5 -35M551 51l27 -30" stroke={red} strokeWidth="8"/>
      <path d="M623 198q-48 -2 -23 -44Z" stroke={ink} strokeWidth="4" fill={paper}/>
    </>}
    <g transform="translate(610 248) rotate(-7)">
      <path d="M-8 -12H266L253 142 223 136 210 141 192 136 180 142 5 134Z" fill={paper} stroke={ink} strokeWidth="5"/>
      <text x="65" y="117" fill={ink} fontSize="31">{r.topPcs} PCS</text>
      <Stamp x={22} y={12} text="留晚市"/>
    </g>
  </>;
}

function Shutter({leader,empty,rain}:{leader?:string;empty:boolean;rain:string}){
  return <>
    <path fill={gold} d="M0 0H742V245H0Z"/>
    <path fill={ink} opacity=".74" d="M0 6H742V234H0Z"/>
    <path fill={paper} opacity=".52" d="M594 107L751 124 732 286 532 239Z"/>
    {leader&&<Cast id={leader} x={628} y={229} height={156} shadow/>}
    {empty&&<g stroke={ink} strokeWidth="12" fill="none">
      <path d="M585 215L598 112 672 118 669 217M589 166L680 170M597 124L665 127M599 139L666 143"/>
    </g>}
    <g fill={ink} stroke={gold} strokeWidth="4">
      <path d="M-5 -30H742V97L-4 129Z"/>
      <path d="M0 25L742 -5M0 58L742 28M0 92L742 61M0 119L742 87"/>
      <path d="M699 -8H783V240H702Z"/>
    </g>
    <path fill={gold} d="M723 70H879V163H723Z"/>
    <text fill={ink} fontSize="57" x="742" y="138">D08</text>
    <path fill={rain} d="M0 0H960V420H0Z"/>
    <path fill={ink} d="M0 248L960 195V420H0Z"/>
    <path fill={gold} opacity=".63" d="M0 306L237 268 146 256 540 239 357 275 850 228 767 283 960 267V420H0Z"/>
    <path fill={ink} d="M0 380Q50 296 482 296Q987 285 950 334L810 344Q837 371 733 386L900 394 251 411Z"/>
    <path d="M33 403l154 -11M43 291l138 -18m489 19l59 -13m-52 85l169 -13M867 320l73 -10" stroke={paper} strokeWidth="4" opacity=".8"/>
  </>;
}

function Basket({allies}:{allies:string[]}){
  const crowded=allies.length===2;
  return <g transform="rotate(-4 347 272)">
    <path fill={ink} stroke={gold} strokeWidth="6" d="M99 234L42 92 151 64 163 188 455 165 548 63 687 119 595 242Z"/>
    {allies.map((id,index)=><Cast key={id} x={index?529:196} y={284} height={165} muddy id={id}/>)}
    <Cast x={crowded?363:397} y={299} height={208} muddy buds/>
    <path d="M85 217L467 256 642 211 615 333 456 381 119 344Z" fill={gold} stroke={ink} strokeWidth="7"/>
    <path d="M468 259L627 222 604 323 455 373Z" fill={ink} opacity=".55"/>
    <path d="M131 263L431 295M142 307L426 342M498 288L603 258M494 335L592 306" stroke={ink} strokeDasharray="38 12" strokeWidth="15"/>
    <Ticket x={167} y={270} number="09"/>
    <path d="M351 270l60 7 12 27 -23 22 -24 -5 -11 -22 -19 -2ZM586 244l-15 29 20 5 22 -26 38 -11 26 -26 -40 -10 -14 17Z" fill={ink}/>
    <path d="M108 335q-37 -54 -81 -20l40 23 -23 11 105 4M571 345q30 -36 79 -39l-29 24 50 6 -31 11" fill={ink}/>
    <path d="M669 276l29 -24m-6 39l49 -11M58 276l-32 -25m44 12l-11 -28" stroke={paper} strokeWidth="6"/>
  </g>;
}

function Flower({rain,allies}:{rain:string;allies:string[]}){
  return <>
    <path d="M0 0H960V420H0Z" fill={rain}/>
    <path d="M0 391L452 315 667 171 885 0H957L879 321 679 382Z" fill={gold} opacity=".24"/>
    {allies.map((id,index)=><Cast id={id} key={id} height={102} x={index?414:109} y={299} muddy/>)}
    <g transform="translate(251 318) rotate(9)">
      <Cast x={0} y={0} height={213} muddy buds/>
      <path d="M-37 -135q9 -13 18 0M18 -135q10 -14 18 -1" stroke={ink} strokeWidth="7" fill="none"/>
      <path d="M-13 -127Q0 -122 15 -127Q9 -83 -13 -127" fill={ink} stroke={ink} strokeWidth="5"/>
    </g>
    <path d="M0 376L133 331 96 315 221 316 267 300 384 331 442 319 397 368 62 401Z" fill={gold} opacity=".5"/>
    <path d="M145 307L218 313 267 301 357 324M113 350l53 -6M219 356l88 -9M0 392l124 -13" stroke={paper} strokeWidth="5" fill="none"/>
    <path d="M424 295L682 294 724 271 967 264V420H401Z" fill={gold}/>
    <path d="M393 366L698 347 765 362 963 328V420H386M646 356l58 -56 -49 1 47 -28 -35 27 51 -2 -16 26 51 -2 -67 17Z" fill={ink}/>
    <path d="M451 314l103 -5m267 10l95 -9M809 280l69 -7" stroke={paper} strokeWidth="5"/>
    <g className="fate-flower">
      <path d="M673 301Q698 178 640 89M671 228Q630 160 523 185M672 255Q734 150 824 150" stroke={gold} strokeWidth="10" fill="none"/>
      <path d="M655 211Q560 102 472 202Q550 253 655 211M704 214Q742 106 886 136Q810 252 704 214M678 262Q561 186 539 265Q626 291 678 262" fill={gold} stroke={ink} strokeWidth="5"/>
      <path d="M643 204Q561 181 497 197M728 197L849 147M655 256L581 252" stroke={ink} fill="none" strokeWidth="4"/>
      <path d="M640 129Q495 156 552 90Q510 17 606 58Q667 -28 681 59Q797 42 703 115Q721 207 640 129Z" fill={paper} stroke={ink} strokeWidth="6"/>
      <path d="M591 89L635 84 669 66 662 90 696 98 654 109 650 139 626 111 588 122 610 100Z" fill={gold}/>
      <path d="M629 105l8 -12 11 7m-11 4l16 -2" stroke={red} strokeWidth="9"/>
      <path d="M511 126q8 -26 14 -23q6 32 -14 23M431 147q-26 -10 1 -31q13 25 -1 31" fill={paper}/>
    </g>
  </>;
}

export function FatePrint({receipt:r,plate}:{receipt:FateReceipt;plate:Plate}){
  const id=useId().replaceAll(':',''), inkDots=`url(#${id}-dots)`, rain=`url(#${id}-rain)`;
  const leader=r.emptySeat?undefined:r.judasId;
  return <svg viewBox="0 0 960 420" role="img" aria-label={captions[plate]} data-fate-print={plate}
    fill="none" strokeLinecap="round" strokeLinejoin="round">
    <defs>
      <pattern id={id+'-dots'} width="9" height="9" patternUnits="userSpaceOnUse">
        <path d="M1 2l1 1M6 6l1 1" stroke={ink} strokeWidth="2.5" opacity=".6"/>
      </pattern>
      <pattern id={id+'-rain'} width="173" height="121" patternUnits="userSpaceOnUse">
        <path d="M9 17L0 38M98 39L67 102M151 11l-18 38M52 8L26 59M124 84l-8 16M172 109l-5 9" stroke={paper} opacity=".58" strokeWidth="2.7"/>
      </pattern>
    </defs>
    <path fill={ink} d="M0 0H960V420H0Z"/>
    {plate==='supper'&&<Supper hatch={inkDots}/>}
    {(plate==='wipe'||plate==='grease')&&<Notice grease={plate==='grease'} leader={leader} hatch={inkDots}/>}
    {plate==='swap'&&<Swap rain={rain}/>}
    {plate==='scales'&&<Scales hatch={inkDots}/>}
    {plate==='ticket'&&<Check r={r} leader={leader} hatch={inkDots}/>}
    {plate==='ditch'&&<>
      <Shutter leader={r.ending==='C'?leader:undefined} empty={r.emptySeat} rain={rain}/>
      <Basket allies={r.allies}/>
    </>}
    {plate==='flower'&&<Flower rain={rain} allies={r.allies}/>}
    <path d="M0 0H960V420H0Z" fill={inkDots} opacity=".24"/>
  </svg>;
}
