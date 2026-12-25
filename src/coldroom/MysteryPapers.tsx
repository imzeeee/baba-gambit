import {useId, useRef, type KeyboardEvent, type ReactNode} from 'react';

export interface MysteryPaperProps {
  kind: 'poster' | 'scale' | 'menu' | 'cardboard';
  wiped: boolean;
  canWipe: boolean;
  onWipe: () => void;
  flipped: boolean;
  onFlip: () => void;
  pcs: number;
  dish?: {name: string; number: string; shock?: string};
}

const ink = '#221b17', red = '#ae3020', chalk = '#f4e6c9';

// A little wrist drift. SVG dy is cumulative, so take differences of absolute
// offsets. The same note keeps its shape on re-open, including after a reload.
const rises = [0, -1.4, .6, -.9, 1.3, .4, -1.2, 1, -.2, -.8, .2, 1.4, -.4];
const turns = [-2.3, .8, 2.1, -.5, -1.8, 1.3, -.9, 2.4, -1, .5, -2];
function HandLine({pen, at, size, width, offset, children}: {
  pen: 'carbon'|'pencil'|'chalk'; at: string; size: number; width: number; offset: number; children: string;
}) {
  const letters = Array.from(children);
  const dy = letters.map((_,i) => {
    const n = offset + i;
    return (rises[n % rises.length] - (i ? rises[(n-1) % rises.length] : 0)).toFixed(1);
  });
  return <text data-hand={pen} transform={at} fontSize={size} textLength={width} lengthAdjust="spacingAndGlyphs"
    dy={dy.join(' ')} rotate={letters.map((_,i) => turns[(offset+i) % turns.length]).join(' ')}>{children}</text>;
}

// Use the paper tooth as an alpha mask only on the strokes, never on the stock.
function DryInk({medium, children}: {medium:'pencil'|'chalk'|'wax'; children:ReactNode}) {
  const id = useId();
  // Pencil and chalk need a solid core even at the smallest mobile scale.
  const {frequency, alpha} = {
    wax:    {frequency:'.22 .79', alpha:'3.3 0 0 0 -.52'},
    chalk:  {frequency:'.61 .49', alpha:'1.75 0 0 0 .16'},
    pencil: {frequency:'.83 .48', alpha:'1.35 0 0 0 .36'},
  }[medium];
  return <>
    <defs>
      <filter id={id} colorInterpolationFilters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency={frequency} numOctaves="2" seed="27"/>
        <feColorMatrix values={'0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  '+alpha}/>
        <feComposite in="SourceGraphic" operator="in"/>
      </filter>
    </defs>
    <g filter={`url(#${id})`}>{children}</g>
  </>;
}

/** One irregular cut per stock. The same cut casts the shadow and clips the print grain. */
function Sheet({cut, stock, angle, children}: {
  cut: string; stock: string; angle: string; children: ReactNode;
}) {
  const grain = useId();
  return <g transform={angle}>
    <defs>
      <pattern id={grain} width="71" height="53" patternUnits="userSpaceOnUse">
        <path stroke="#602e10" strokeWidth=".9" opacity=".26" d="M3 6l2 1m16 0l7 -1m8 12h1m19 -2l3 -1M8 26h3m13 9h1m23 10l-5 1m18 -10h2M1 50h6M41 2h3"/>
        <path stroke="#fff3cd" opacity=".45" d="M17 23h7M24 41h4M44 27l6 1M62 8h4M11 14h1M50 47h2M8 37h4"/>
        <path fill="#512b1a" opacity=".18" d="M17 16h2v1h-2zm21 21h1v2h-1zm20 -8h2v1h-2zM13 44h1v1h-1zM47 11h1v1h-1z"/>
      </pattern>
    </defs>
    <path d={cut} fill="#100c09" opacity=".6" transform="translate(4 8)"/>
    <path d={cut} stroke="#372315" strokeWidth="2" fill={stock}/>
    {children}
    <path d={cut} fill={`url(#${grain})`} pointerEvents="none"/>
  </g>;
}

function press(e: KeyboardEvent, action: () => void) {
  if (e.key !== ' ' && e.key !== 'Enter') return;
  e.stopPropagation();
  e.preventDefault();
  if (!e.repeat) action();
}

function Tape({at}: {at: string}) {
  return <g transform={at}>
    <path fill="#d6b66c" fillOpacity=".63" stroke="#f2d999" strokeOpacity=".52"
      d="M0 0L106 -1l-4 4 5 3 -4 3 3 5 -5 3 5 4 -3 4L0 26l3 -5 -4 -4 4 -4 -5 -3 4 -6z"/>
    <path d="M7 3l80 -2m-67 20l77 -1M27 6l15 9 19 -8m-37 0l6 6" stroke="#fff2d0" strokeWidth="1.5" opacity=".6" fill="none"/>
  </g>;
}

function Notice({wiped, canWipe, onWipe}: MysteryPaperProps) {
  const drag = useRef<{x:number; y:number}>();
  const wipe = () => { if (canWipe && !wiped) onWipe(); };
  return <Sheet stock="#e7cd97" angle="rotate(-1.6 210 224)"
    cut="M39 40Q173 45 378 35L376 143l3 6 -2 21 1 101 -5 103q-13 24 -52 33L48 411 40 332l5 -7 -5 -4 2 -148 -5 -7z">
    <path d="M42 43L48 213 44 350 55 398 125 407 48 411 40 332l5 -7 -5 -4 2 -148 -5 -7z" fill="#b58449" opacity=".55"/>
    <path d="M50 215L178 211 350 214l26 -4M212 48l-6 172 10 182" fill="none" stroke="#8f673d" opacity=".2" strokeWidth="2"/>
    <path d="M57 218L201 215 363 217M215 46l-5 165 9 190" fill="none" stroke="#ffedc5" opacity=".7" strokeWidth="2"/>
    <Tape at="translate(12 62) rotate(-22)"/>
    <Tape at="translate(302 13) rotate(23) scale(.84 1)"/>
    <g fill={ink} textAnchor="middle" className="case-print">
      <text x="210" y="104" fontSize="38" letterSpacing="7">入库须知</text>
      <path d="M63 119L354 116M64 124l291 -2" stroke={ink} strokeWidth="2"/>
      <text x="210" y="159" fontSize="21">擦净泥水，排队过秤。</text>
      <text x="210" y="191" fontSize="21">当日胜出者，凭号办理</text>
      <g fontSize="43">
        <text x="97" y="258">免</text>
        {wiped && <text x="158" y="258" fill={red} stroke={red} strokeWidth="1.5" transform="rotate(-6 158 235)">粗</text>}
        <text x="266" y="258" letterSpacing="4">烹登记</text>
        <path stroke="#734e2c" d="M79 278L342 277"/>
      </g>
    </g>
    {wiped ? <g fill="none" stroke="#916327" opacity=".5">
      <path d="M119 225l-7 11 6 -1m62 37l17 -8 -6 6m-62 -64l39 -7M153 272l24 -4" strokeWidth="3"/>
      <path d="M128 257l54 -8m-57 -21l58 -8m-42 48l49 -9m-66 -12l55 -10"/>
    </g> : <g data-wipe="" role="button" tabIndex={canWipe ? 0 : -1} aria-disabled={!canWipe}
        aria-label={canWipe ? '用餐巾纸擦掉油渍' : '油渍糊住了字，手边没有餐巾纸'}
        onKeyDown={e=>press(e,wipe)}
        onClick={e=>{e.stopPropagation();wipe();}}
        onPointerDown={e=>{
          if (!canWipe || !e.isPrimary || e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current={x:e.clientX, y:e.clientY};
        }}
        onPointerMove={e=>{
          const start=drag.current;
          if (!start || !e.isPrimary) return;
          const distance=Math.hypot(e.clientX-start.x,e.clientY-start.y);
          if (distance < 28) e.currentTarget.style.opacity=String(1-distance/56);
          else { drag.current=undefined; wipe(); }
        }}
        onLostPointerCapture={e=>{drag.current=undefined;e.currentTarget.style.removeProperty('opacity');}}>
      <rect x="110" y="193" width="95" height="86" fill="transparent"/>
      <path fill="#945f29" opacity=".46" d="M123 219q-11 -11 7 -14l28 3q20 -12 34 4l-3 17q17 6 -1 17 -4 27 -17 21l-19 5 -26 -13 -2 -20q-18 -4 -1 -20"/>
      <path fill="#bd904b" stroke="#916426" strokeWidth="1.4"
        d="M127 219q6 -13 21 -7l18 -5q23 0 18 17l6 16 -7 8q0 20 -20 15l-14 4q-19 -4 -17 -17 -20 -4 -5 -16l-3 -7z"/>
      <path fill="#f5df9f" d="M128 224l12 -8 17 1 13 -6 11 5 -2 15 7 9 -12 10 1 8 -12 -2 -15 6 -6 -14 -12 -4 4 -11z"/>
      <path d="M135 226l26 -5m-23 14l36 -9m-33 18l26 -6" stroke="#fff0c9" strokeWidth="4"/>
      <path fill="#916426" d="M121 250l4 2 -1 4 -6 -2zM188 206l3 -1 2 5 -5 1zM178 270h4v3h-4z"/>
    </g>}
    <DryInk medium="pencil">
      <g transform="rotate(-4 205 345)" fill="#503927" stroke="#503927" strokeWidth=".24">
        <HandLine pen="pencil" at="translate(71 331) rotate(-2.1) skewX(-6)" size={26} width={227} offset={5}>别信，前辈走那天，</HandLine>
        <g fill="#39261d" stroke="#39261d" strokeWidth=".55">
          <HandLine pen="pencil" at="translate(92 370) rotate(-3.8) skewX(-4)" size={28} width={228} offset={2}>门里飘的是炖汤味。</HandLine>
        </g>
        <path d="M232 371q42 -5 64 -7l-54 10M97 302q-6 -9 -4 -23l-8 11m8 -10l7 10" fill="none" stroke="#60412c" strokeWidth="2.1"/>
      </g>
    </DryInk>
    <path fill="#996c39" opacity=".52" d="M313 407l13 -45q32 3 48 9l-24 25z"/>
    <path fill="#ffedbd" stroke="#86643c" d="M317 407Q366 390 374 370q-14 9 -38 -1 -1 22 -19 38"/>
  </Sheet>;
}

function MarketMark() {
  return <DryInk medium="wax">
    <g data-hand="crayon" fill="none" stroke={red} strokeLinecap="round" strokeLinejoin="round" strokeWidth="4.3">
      <path d="M186 148C113 138 34 153 57 199S229 227 203 173C194 154 151 144 112 155"/>
      <path d="M201 170C153 122 34 158 63 207Q85 235 179 211" strokeWidth="2.4"/>
      <g role="img" aria-label="留晚市" transform="translate(66 239) rotate(-9) skewX(-8) scale(.93 .87)">
        <title>留晚市</title>
        <g transform="rotate(-5 18 23)">
          <path d="M14 1Q12 4 4 6L3 18 14 13M12 10L17 16M19 6Q25 5 35 4Q36 12 32 18L27 15" strokeWidth="3.7"/>
          <path d="M26 6Q26 13 18 19M6 24Q7 29 7 41M8 24Q23 21 33 22L31 40"/>
          <path d="M11 32L29 30M20 24L19 39M7 40Q21 38 32 39" strokeWidth="3.5"/>
          <path d="M13 1l3 -.6 -9 6M26 8l-3 9 -7 4" fill={red} stroke="none"/>
        </g>
        <g transform="translate(42 2) rotate(4 20 20)">
          <path d="M2 11L2 32M3 11L10 9 11 29 2 30M3 20L9 19M23 1Q21 6 15 12M21 6L32 5 24 15" strokeWidth="3.7"/>
          <path d="M16 16L17 24M17 16L36 14 35 23 18 24M26 16Q25 32 10 40" strokeWidth="3.85"/>
          <path d="M29 25C27 36 27 39 37 37Q44 36 43 30"/>
          <path d="M19 36L6 43 11 38M33 36L46 34 41 37" stroke="none" fill={red}/>
        </g>
        <g transform="translate(90 1) rotate(-4 20 20)">
          <path d="M16 1Q18 3 21 6" strokeWidth="5.6"/>
          <path d="M0 12Q22 9 40 9M7 21Q8 25 7 34M8 21L34 19Q36 28 34 34L28 31"/>
          <path d="M21 11Q20 25 19 43" strokeWidth="4.9"/>
          <path d="M28 8L46 9 37 11M16 40L19 47 22 38" fill={red} stroke="none"/>
        </g>
        <path d="M3 51Q58 48 135 51Q64 52 31 58" strokeWidth="3.1"/>
        <path d="M7 26l14 -4M46 30l.4 -11m13 8l13 -3M94 12l22 -2M74 51l20 -1" opacity=".55" stroke="#fae0be" strokeWidth=".95"/>
      </g>
      <path d="M82 155l39 -8M97 219l27 1M204 181l-1 9" stroke="#fae0be" opacity=".62" strokeWidth="1.1"/>
    </g>
  </DryInk>;
}

function ScaleTicket({pcs}: MysteryPaperProps) {
  // Unequal print bars, cut off at the fold on the curled lower edge.
  const bars = '321122123411143111312122122411113221143222211133214211211312422231311112341121132';
  let cursor=0;
  return <Sheet stock="#f9efd6" angle="rotate(3 188 215)"
    cut="M46 30l9 4 7 -4 9 4 9 -4 10 4 6 -5 9 4 9 -3 9 3 12 -2 11 3 5 -3 11 3 10 -5 12 4 14 -3 9 3 5 -4 17 4 11 -4 10 3 10 -2 9 4 11 -4 16 4 10 -4 15 3 14 -2q-11 171 6 318l-9 52 -285 5 1 -37q-14 -166 -4 -339z">
    <path d="M50 42Q42 227 56 390L73 392Q54 208 63 44M319 43l11 -3q-13 138 6 311l-14 12q-18 -175 -3 -320" fill="#b29568" opacity=".21"/>
    <g className="case-print" fill={ink}>
      <text x="76" y="88" fontSize="25" letterSpacing="2">鲜货过秤</text>
      <text x="74" y="121" fontSize="19">03 柜　黄皮土豆</text>
      <path d="M67 141H310M69 292H315" stroke={ink} strokeWidth="2" strokeDasharray="7 4"/>
      <text x="74" y="201" fontSize="41">NO.09</text>
      <text x="309" y="271" fontSize={pcs<100 ? 33 : 27} textAnchor="end">{pcs} PCS</text>
    </g>
    <g transform="translate(273 89) rotate(-15)">
      <path d="M-51 -46H45l8 9v72l-9 9h-87l-10 -9v-72z" fill={red} stroke={chalk} strokeWidth="4"/>
      <path d="M-40 -39H40l5 5v64l-7 8h-76l-7 -7v-65z" fill="none" stroke={chalk} strokeWidth="1.5"/>
      <text y="-5" textAnchor="middle" fontSize="29" fill={chalk} className="case-print">精品</text>
      <text y="28" textAnchor="middle" fontSize="29" fill={chalk} className="case-print">精选</text>
    </g>
    <MarketMark/>
    <g transform="translate(76 307) scale(1.48 .94)" fill={ink} shapeRendering="crispEdges">
      {Array.from(bars,(width,i)=>{
        const x=cursor; cursor+=Number(width);
        return i%2===0 && <rect key={i} x={x} width={width} height={i%5===0 ? 47 : 41}/>;
      })}
    </g>
    <text className="case-print" x="191" y="369" textAnchor="middle" fontSize="17" letterSpacing="4" fill={ink}>0 09250 00009 3</text>
    <path d="M49 371Q57 402 111 391T342 375L330 402 48 406Z" fill="#b3935d" opacity=".48"/>
    <path d="M49 387Q201 376 330 369q12 -1 13 -17 4 39 -12 53L51 416q8 -19 -2 -29" fill="#f4e1b9" stroke="#8c7150"/>
    <path d="M56 393l273 -17 8 -6" fill="none" stroke="#fff8df" strokeWidth="4"/>
  </Sheet>;
}

function CarbonCopy({dish}: MysteryPaperProps) {
  const bleed = useId();
  const number = dish?.number.replace(/^NO\.?\s*/i,'').padStart(2,'0');
  const blue = '#284969';
  const edge = 'M24 36l24 -4 189 3 60 -4 33 5 55 -3 45 3 -3 54 5 7 -3 3 3 86 -6 23 3 38 -3 22 5 23 -12 12 -8 -3 -3 7 -10 -1 -4 7 -17 2 -18 -8 -4 2 -29 -6 -17 4 -6 -2 -16 9 -24 -3 -16 13 -18 -4 -4 3 -22 -10 -27 3 -11 -6 -16 3 -10 -6 -14 12 -15 -6 -13 8 -14 -5 -13 9 -11 -4 -11 4 -14 -5 -5 2 -6 -122 2 -25 -4 -44 3 -7z';
  return <Sheet stock="#abc1c6" angle="rotate(-3 226 180)" cut={edge}>
    <defs>
      <filter id={bleed}>
        <feGaussianBlur stdDeviation=".64"/>
        <feOffset dx=".58" dy=".75"/>
        <feComponentTransfer><feFuncA type="linear" slope=".45"/></feComponentTransfer>
        <feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge>
      </filter>
    </defs>
    <path d="M25 43l14 -2 -7 106 11 113 -5 60 -11 -2 -3 -106 3 -29 -5 -51z" fill="#688897" opacity=".48"/>
    <path d="M225 35l-5 113 5 175 5 -2 -6 -173 9 -113M30 214l186 13 214 -5 -7 -5 -202 5Z" fill="#e1e0c9" opacity=".46"/>
    <path d="M222 36l-5 107 6 180M31 216l185 13 210 -6" stroke={blue} opacity=".21" fill="none" strokeWidth="2"/>
    <g fill={blue} opacity=".75" className="case-print">
      <text x="52" y="85" fontSize="22">晚 市</text>
      <text x="230" y="87" textAnchor="middle" letterSpacing="5" fontSize="34">点 菜 单</text>
      <text x="404" y="84" textAnchor="end" fontSize="18">厨 联</text>
      <path fill="none" stroke={blue} strokeWidth="2" d="M48 99H409M49 104H409M50 160H408M50 233H409M50 285H410"/>
      <text x="54" y="141" fontSize="20">桌号</text>
      <text x="245" y="141" fontSize="20">经手</text>
      <path fill="none" stroke={blue} strokeDasharray="3 4" d="M103 144H198M297 145H402"/>
    </g>
    <path d="M126 134q-7 -13 5 -20t11 10l-9 16m20 -23l-5 18 28 -7m-10 -19l-7 33M309 122l36 -7m-23 -4l-5 26 21 -7m-24 -4l27 -6 -24 23 10 -8q19 1 31 -13l-2 14q22 -25 21 -15l2 9 20 -8"
      stroke={blue} opacity=".71" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round"/>
    {dish && <g transform="rotate(-2 190 200)" filter={`url(#${bleed})`}>
      <g fill="#162f59" stroke="#162f59" strokeWidth=".36">
        <HandLine pen="carbon" at="translate(46 208) rotate(-2) skewX(-7)" size={35} width={73} offset={2}>{`NO.${number}`}</HandLine>
        <HandLine pen="carbon" at="translate(129 213) rotate(-1.7) skewX(-6)" size={39} width={Math.min(144,dish.name.length*36)} offset={6}>{dish.name}</HandLine>
        <HandLine pen="carbon" at="translate(284 210) rotate(-4) skewX(-9)" size={36} width={58} offset={9}>PCS</HandLine>
      </g>
      <path d="M354 200q10 3 16 17 9 -32 52 -69 -32 37 -48 79l-9 2q-6 -19 -16 -26Z" fill={red}/>
      <path d="M360 212l9 14q19 -44 54 -73" stroke={red} fill="none" strokeWidth="2.5"/>
      {dish.shock && <g fill="#a52419" stroke="#a52419" strokeWidth=".6">
        <HandLine pen="carbon" at="translate(63 276) rotate(-1.8) skewX(-9)" size={32} width={302} offset={1}>{dish.shock}</HandLine>
      </g>}
    </g>}
    <g fill="#8f5c1f" opacity=".36">
      <path d="M34 237q19 -9 23 6l-4 13 9 8 -3 19 -7 -3 -2 10 -15 -13 7 -12 -9 -6zM408 76l6 -16 15 17 -2 8 -12 4 -9 20 -9 -10 -8 2z"/>
      <path d="M84 261l9 -5 7 6 -3 8 -11 -1zM357 55l9 -2 1 9 -9 -2zM398 114l5 2 -3 8 -4 -3z"/>
    </g>
    <g fill="#f3e8cf" opacity=".75">
      <path d="M38 56l11 -5 22 -1 9 10 -16 6 -10 -5 -11 8 -5 -7zM76 48l5 -5 8 5 -7 5zM35 77l6 -6 4 3 -4 5zM357 296l-7 -8 9 -6 5 5 10 4 -8 8zM375 283l13 -8 -2 12 -10 4z"/>
      <path d="M81 64h4v3h-4zm10 -6h4v2h-4zm-39 13h3v4h-3zm16 -25h4v4h-4zM381 266h4v3h-4zm-9 12h3v4h-3zm-24 20h4v3h-4zm-13 -13h6v3h-6z"/>
    </g>
    <path d="M31 322l14 -4 11 4 10 -4 12 5 13 -8 14 5 19 -9 12 5 22 -8 16 5 23 -2 20 9 11 -1 17 4 15 -13 26 2 17 -8 27 -1 27 6 21 6 11 -2 6 -6 12 -2 10 -8 8 2 7 -5"
      fill="none" stroke="#d8dfcf" strokeWidth="4"/>
  </Sheet>;
}

function ChalkSketch() {
  return <DryInk medium="chalk">
    <g transform="rotate(-7 122 155)" strokeLinecap="round" strokeLinejoin="round" fill="none" stroke={chalk} strokeWidth="5">
      <path d="M37 158Q33 100 98 95Q165 82 182 143Q206 202 128 212C78 221 29 204 37 158"/>
      <path strokeWidth="2" opacity=".72" d="M32 164q2 -75 77 -74 67 -7 76 55M57 205q13 11 67 8M33 149l25 -46M39 161l32 -59m-28 66l10 -21m-7 24l8 -14M147 192l23 -44m-10 43l14 -30"/>
      <path d="M91 149l-3 9m42 -13l3 8m-31 17l14 -2m-46 -52l-4 4m84 60l-6 3M51 180l4 4m111 -54l-7 -4"/>
      <path stroke="#b7d56e" strokeWidth="6" d="M110 100l-1 -34q-4 -18 -31 -21 5 23 31 21M109 78q1 -33 33 -42 6 19 -26 32"/>
      <path d="M73 212l-6 15 -12 -3m78 -12l11 14 13 -4" strokeWidth="4"/>
    </g>
    <g transform="rotate(-4 255 141)" fill="none" stroke={chalk} strokeWidth="6" strokeLinejoin="round" strokeLinecap="round">
      <path d="M197 162l51 -22 23 14 37 -21m-18 -8l25 4 -14 24"/>
      <path d="M198 169l49 -24 23 16 38 -22" opacity=".72" strokeWidth="3"/>
    </g>
    <g transform="rotate(4 371 167)" fill="none" stroke={chalk} strokeWidth="4" strokeLinecap="round">
      <path d="M330 207l6 -103 82 2 -2 101m-94 3l103 -3M344 114l-3 86m65 -86l1 86M343 116l59 1m-59 10l59 2m-59 10l60 2m-60 10l60 3m-60 9l61 3"/>
      <path d="M356 195q-8 -6 -4 -16l5 3 6 -7 4 8q7 16 -11 12m19 -15l25 2 -8 -7m7 6l-9 8" strokeWidth="3"/>
      <g fill={chalk} strokeWidth=".86">
        <HandLine pen="chalk" at="translate(323 90) rotate(-4) skewX(-6)" size={31} width={97} offset={7}>东 D08</HandLine>
      </g>
    </g>
    <g fill={chalk} stroke={chalk} strokeWidth=".92" transform="rotate(-2 227 297)">
      <HandLine pen="chalk" at="translate(43 276) rotate(-.8) skewX(-3)" size={29} width={390} offset={3}>别洗泥！变绿发苦了他们嫌磕碜，</HandLine>
      <HandLine pen="chalk" at="translate(96 324) rotate(-2.5) skewX(-5)" size={35} width={236} offset={8}>会连筐倒门口！</HandLine>
      <path d="M60 284l60 -4m-47 8l35 -2M206 332l76 -6 -16 6" strokeWidth="3" strokeLinecap="round" fill="none"/>
    </g>
  </DryInk>;
}

function Cardboard({flipped, onFlip}: MysteryPaperProps) {
  const ridges = useId();
  const cut = 'M26 43l32 -3 24 5 88 -7 5 3 12 -2 11 1 3 -7 58 4 50 -3 39 2 14 6 7 -5 13 4 33 -6 20 4 11 9 -4 123 5 43 -4 27 3 61 -9 37 -6 7 -92 3 -20 6 -37 -4 -126 5 -27 -7 -23 6 -72 -11 -9 -60 2 -79 -5 -7 1 -82z';
  return <g data-flip="" role="button" tabIndex={0} aria-label={flipped ? '翻回纸板正面' : '翻看纸板背面'}
    onClick={e=>{e.stopPropagation();onFlip();}} onKeyDown={e=>press(e,onFlip)}>
    <defs>
      <pattern id={ridges} width="12" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(-2)">
        <path stroke="#2c1104" strokeWidth="3" d="M4 0v14"/>
        <path stroke="#ebc877" strokeWidth="2" d="M7 0v14"/>
      </pattern>
    </defs>
    <Sheet cut={cut} angle="rotate(1.8 230 190)" stock={flipped?'#775032':'#af7d4b'}>
      <path d={cut} fill={`url(#${ridges})`} opacity=".14"/>
      <path fill="#57321c" opacity=".36" d="M199 39l7 96 -5 128 10 93 13 -1 -9 -91 4 -123 -8 -107Z"/>
      <path d="M219 37l5 104 -6 123 9 90" stroke="#f2c28b" opacity=".5" strokeWidth="2" fill="none"/>
      <path fill="#c99455" d="M26 43l30 -3 22 3 -4 16 -11 -1 -14 21 -13 -4 -12 25zM440 276l5 9 -3 29 -11 32 -65 2 9 -13 20 -2 9 -18 24 -2z"/>
      <path d="M26 46l31 -3 18 3 -4 10 -12 1 -10 18 -14 -4 -10 16zM436 286l8 9 -4 19 -11 29 -57 3 6 -7 18 -3 9 -18 24 -3z" fill={`url(#${ridges})`} opacity=".58"/>
      {flipped ? <g key="chalk" className="case-turned"><ChalkSketch/></g> : <g key="mat" className="case-turned">
        <Tape at="translate(117 187) rotate(-4) scale(2.7 1.6)"/>
        <g transform="rotate(-7 240 164)" fill="#47291b" className="case-print" textAnchor="middle">
          <path d="M80 90h299v97H80zM86 96h287v85H86z" fillRule="evenodd"/>
          <text x="232" y="160" fontSize="55" letterSpacing="10">严禁沾潮</text>
          <path d="M82 217h290" stroke="#47291b" strokeWidth="4" strokeDasharray="17 6"/>
          <text x="239" y="257" fontSize="24" letterSpacing="4">薯类专用防潮垫</text>
        </g>
        <path fill="#442811" opacity=".77" d="M28 239l27 23 6 16 20 -2 9 21 54 14 -34 4 7 6 38 5 -32 10 35 20 -47 -2 -24 -5 -23 1 -29 -6 -8 -64zM48 218l11 6 -5 18 -11 -6zM103 288l12 7 -7 8 -9 -4zM373 58l62 -10 -4 36 -18 -9 -21 4z"/>
        <g transform="translate(304 272) rotate(5)" fill={ink}>
          <path d="M-1 0l98 -4 3 39 -103 8z" fill="#d5b579"/>
          <HandLine pen="pencil" at="translate(9 31) rotate(-4)" size={28} width={76} offset={4}>09 号</HandLine>
        </g>
      </g>}
    </Sheet>
  </g>;
}

const sheets = {
  poster: ['0 0 420 442', '贴墙的入库须知', Notice],
  scale: ['0 0 380 442', '留晚市的热敏秤码', ScaleTicket],
  menu: ['0 0 456 356', '蓝色复写纸点菜单', CarbonCopy],
  cardboard: ['0 0 466 384', '旧瓦楞纸板', Cardboard],
} as const;

export function MysteryPaper(props: MysteryPaperProps) {
  const [viewBox, label, Illustration] = sheets[props.kind];
  return <svg data-paper={props.kind} className="case-sheet" viewBox={viewBox} preserveAspectRatio="xMidYMid meet"
    role="group" aria-label={label} strokeLinejoin="round" onClick={e=>e.stopPropagation()}>
    <Illustration {...props}/>
  </svg>;
}
