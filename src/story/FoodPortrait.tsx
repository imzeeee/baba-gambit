import {useId} from 'react';
import {getFoodPreset} from './foodRoster';

export type PotatoStage = 0 | 1 | 2;
export type FoodNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17;

export const FOOD_PORTRAIT_LABELS = ['霜降和牛','黑松露','紫皮洋葱','朝天椒','白萝卜','老姜','土鸡蛋','冰鲜秋刀鱼','黄皮土豆','澳洲龙虾','苦瓜','独头大蒜','金枕榴莲','嫩豆腐','蓝纹奶酪','九孔莲藕','鲜柠檬'] as const;

/** IDs are also accepted as numbers so new seats never depend on a portrait seed. */
export function parseFoodNumber(value: unknown): FoodNumber | undefined {
  if (typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 17) return value as FoodNumber;
  if (typeof value !== 'string') return undefined;
  if (value === 'human' || value === 'potato' || value === 'humanNO09') return 9;
  const match = /^(?:NO[.\s_-]*)?(\d{1,2})$/i.exec(value);
  if (match) return parseFoodNumber(Number(match[1]));
  const named = FOOD_PORTRAIT_LABELS.indexOf(value as typeof FOOD_PORTRAIT_LABELS[number]);
  return named < 0 ? undefined : (named + 1) as FoodNumber;
}

export interface FoodPortraitProps {
  actorId?: string;
  foodId?: string | number;
  foodNumber?: string | number;
  id?: string;
  stage?: PotatoStage;
  emotion?: string;
  panic?: number;
  name?: string;
  title?: string;
  className?: string;
  decorative?: boolean;
}

interface FoodGlyphProps {number?: FoodNumber;stage?: PotatoStage;emotion?: string;panic?: number;badge?: boolean;}

function Face({x=80,y=84,emotion='calm',dark=false,panic=0}:{x?:number;y?:number;emotion?:string;dark?:boolean;panic?:number}) {
  const ink=dark?'#e8e9c6':'#171c18',tense=emotion==='tilt'||emotion==='sweat'||panic>65;
  return <g className={`food-expression food-expression-${emotion}`} transform={`translate(${x} ${y})`}>
    <path d={emotion==='tilt'?'M-21-8l13 5m16 0 13-5':tense?'M-21-7l12-4m17 0 13 4':'M-21-8h12m17 0h13'} fill="none" stroke={ink} strokeWidth="3"/>
    {tense?<><rect x="-17" y="-2" width="5" height="8" fill={ink}/><rect x="12" y="-2" width="5" height="8" fill={ink}/></>:<><path d="M-19 0h12m14 0h12" stroke={ink} strokeWidth="4"/><rect x="-16" y="-2" width="2" height="2" fill={dark?'#29342b':'#eff1d5'}/></>}
    <path d={emotion==='smirk'?'M-6 16h9l6-4':tense?'M-7 17v-3H7v3':'M-6 16H6'} fill="none" stroke={ink} strokeWidth="2.5"/>
    {tense&&<path className="food-sweat" d="M29-14l-4 9v5h7v-5z" fill="#91cad0" stroke="#d8f3ed" strokeWidth="1"/>}
  </g>;
}

function Barcode({number}:{number:FoodNumber}) {
  return <g className="food-barcode" transform="translate(42 133) rotate(-3 38 17)">
    <path d="M-2-2H79V36H-2Z" fill="#0a1517" opacity=".55" transform="translate(2 3)"/>
    <path d="M0 0h76v33H0Z" fill="#f4f2da" stroke="#7c8b7d" strokeWidth="1"/>
    <path d="M4 3h9v3H4Zm59 0h9v3h-9Z" fill="#bec3b0"/>
    <text x="38" y="16" textAnchor="middle" fontFamily="monospace" fontSize="15" fontWeight="bold" fill="#16211f">NO.{String(number).padStart(2,'0')}</text>
    {Array.from({length:27},(_,i)=><rect key={i} x={5+i*2.5} y="21" width={i%4===0?2:1} height={i%3===0?9:7} fill="#202820"/>)}
  </g>;
}

/** A vector glyph in 160×176 coordinates, usable inside another SVG without nested IDs. */
export function FoodGlyph({number=9,stage=0,emotion='calm',panic=0,badge=true}:FoodGlyphProps) {
  return <g className={`food-glyph food-species-${number}${number===9?` potato-stage-${stage}`:''}`} data-game-tooltip={number===9?'hud.potatoStage':undefined} tabIndex={number===9?0:undefined} data-food-number={String(number).padStart(2,'0')} data-potato-stage={number===9?stage:undefined}>
    <ellipse cx="80" cy="139" rx="57" ry="12" fill="#030b0d" opacity=".47"/>
    {number===1&&<><path d="M37 45 59 32h49l23 23 6 44-15 29-37 10-42-10-17-29V66Z" fill="#431e24" stroke="#13201e" strokeWidth="4"/><path d="m42 48 20-9h39l22 22 4 35-14 24-30 8-33-8-14-25V65Z" fill="#a7464b"/><path d="m43 52 20 9 8-17m-5 19 16 14 20-33M41 86l20-7 21 18 40-28m-70 49 20-21 13 22 24-12m-14-17 11 16" fill="none" stroke="#eed0b2" strokeWidth="5"/><path d="M35 83 52 67m55 54 13-22m-66 22-7-20" stroke="#f0d7bf" strokeWidth="2"/><Face y={83} emotion={emotion} panic={panic}/></>}
    {number===2&&<><path d="m44 35 18-8 16 4 19-6 22 14 2 15 14 12-5 23 3 13-18 24-23 3-15 10-19-8-23-1-11-21 2-18-9-19 14-17Z" fill="#252d29" stroke="#0a1517" strokeWidth="5"/>{Array.from({length:25},(_,i)=>{const x=36+(i*29%91),y=41+(i*23%75);return <path key={i} d={`m${x} ${y} 7-4 5 5-3 6-8-1z`} fill={i%3===0?'#737960':'#444d40'} stroke="#19221f" strokeWidth="2"/>})}<Face y={85} emotion={emotion} panic={panic} dark/></>}
    {number===3&&<><path d="M67 36 65 19l13 8 6-14 7 22 25 21 18 35-9 29-28 16H61l-28-19-7-30 17-31Z" fill="#6e365f" stroke="#182320" strokeWidth="4"/><path d="M76 31c-17 27-32 38-29 67s24 35 33 37m4-104c22 26 35 45 29 69s-20 29-29 35M74 41c-11 35-13 70 3 90m11-89c13 36 13 68-1 89" fill="none" stroke="#bc7194" strokeWidth="6"/><path d="M53 68c-10 17-10 29-4 38m54-44c11 20 13 34 7 48" fill="none" stroke="#dfadbd" strokeWidth="3"/><Face y={86} emotion={emotion} panic={panic}/></>}
    {number===4&&<><path d="M104 40q-9-22 8-29l10 7q-21 4-15 22" fill="#4e7c47" stroke="#183128" strokeWidth="3"/><path d="M82 37q41-9 46 23 7 49-80 75l-26-3 31-21Q74 91 69 64Z" fill="#b93230" stroke="#212321" strokeWidth="4"/><path d="M87 45q26-7 27 15l-6 24-16 15q19-30-5-54" fill="#f06443"/><path d="m78 38 8 16 10-13 13 12 5-17" fill="#567441" stroke="#253d2d" strokeWidth="2"/><Face x={94} y={77} emotion={emotion} panic={panic}/><path d="m34 129 10-4m6-4 8-3" stroke="#ee6a3e" strokeWidth="3"/></>}
    {number===5&&<><path d="M74 47 39 27l-8-18 22 10 14 23-8-37 12 4 9 35L92 9l16-7-2 18-19 27 30-21 18-2-14 16-31 16" fill="#457349" stroke="#193a2b" strokeWidth="3"/><path d="M63 43h34l17 18-1 31-23 43-13 11-1-24-23-33-5-24Z" fill="#e0ddbb" stroke="#283630" strokeWidth="4"/><path d="M62 57h35m-40 18h16m17 17h13m-36 12h15m1 21 7-14" fill="none" stroke="#aaa98d" strokeWidth="2"/><path d="M60 56v27l19 39" fill="none" stroke="#f8f3d5" strokeWidth="6"/><Face x={81} y={75} emotion={emotion} panic={panic}/></>}
    {number===6&&<><path d="m53 51-8-21-17-3-12 13 9 21 24 11-13 19 4 23 21 4 19-17 15 20 20 5 16-12-2-20-20-12 13-19-5-19-19-6-14 20-12-8 4-21-15-16-19 8 1 26Z" fill="#b78c52" stroke="#293229" strokeWidth="4"/><path d="m29 34-6 9 8 12m24 1 12 9m16-45-8 10 1 15m-29 60 4-11 12-10m45-34 6 8-8 13m7 41-14-13" fill="none" stroke="#e1be7b" strokeWidth="6"/><path d="m36 58 8-9m23 22-6 9m35-17 7 9m-13 29 9-4" stroke="#7b663e" strokeWidth="2"/><Face x={77} y={76} emotion={emotion} panic={panic}/></>}
    {number===7&&<><path d="M80 24c-19 0-48 46-48 75 0 27 20 41 48 41s48-14 48-41c0-29-29-75-48-75Z" fill="#dcd7b7" stroke="#26342e" strokeWidth="4"/><path d="M59 41c-18 21-28 58-15 77l17 13c-12-29-15-53-2-90" fill="#b4b495"/><path d="M76 29c-11 4-18 14-19 22" fill="none" stroke="#f7f0d6" strokeWidth="6"/>{panic>60&&<path d="m95 34-5 14 8 8-13 10m-41 42 12-7 7 8-4 15m50-41-9 9 3 12" fill="none" stroke="#766e5c" strokeWidth="2"/>}<Face x={81} y={84} emotion={emotion} panic={panic}/></>}
    {number===8&&<><path d="m17 73 15-20 13 14c35-24 77-15 98 18-25 34-68 38-99 13l-13 14-14-19 12-10Z" fill="#a9bbb6" stroke="#1c2b2b" strokeWidth="4"/><path d="m40 77 22-17 36 1 26 13-28-4-27 6-22 10Z" fill="#3d6870"/><path d="m46 92 34 12 34-8-16 13-31-3Z" fill="#e0e0c9"/><path d="m72 61 9-15 16 14M70 110l20 12 5-15" fill="#5d7f7f" stroke="#213b3b" strokeWidth="2"/><path d="M108 70q-15 14-1 31M55 79l38-5m-35 13 36-5" fill="none" stroke="#718e89" strokeWidth="2"/><circle cx="122" cy="82" r="6" fill="#e3e5d0"/><rect x="121" y="78" width="4" height="6" fill="#101e20"/><path d="m132 91 7-2" stroke="#213332" strokeWidth="2"/></>}
    {number===9&&<><path d="m46 41 24-11 29 2 23 21 9 38-8 29-25 18-33-2-24-12-15-27 4-33Z" fill={stage===2?'#aab45f':stage===1?'#b9b16a':'#bca45e'} stroke="#293226" strokeWidth="4"/><path d="m39 61 10-13 21-9 27 1-31 8-17 26-5 30 12 23-16-9-10-23Z" fill={stage===2?'#747e42':'#887345'}/><path d="m97 35 17 15 9 27-8-10-7-13-12-7Z" fill="#e1c775"/><path d="m50 67 5-3m45 46 8-4m-42 18 5-3m41-37 4-4m-58-30 4-3" stroke="#6a6542" strokeWidth="3"/>{stage>0&&<><path d="m32 95 10-14 3 29 13 16-17-7ZM107 44l11 14 7 24-12-9-5-13Z" fill="#6e914c" opacity=".85"/><path d={stage===2?'M82 36 79 5l7-4 5 10-4 24':'M82 35l-2-17 6-4 5 7-3 13'} fill="#8eb160" stroke="#3a6138" strokeWidth="3"/><path d={stage===2?'m82 15-17-8-9 7 7 10 20 2m3-16 17-9 10 7-7 13-20 4':'m83 23-9-6-9 4 8 9h12'} fill="#729c4c" stroke="#3e6438" strokeWidth="2"/></>}<Face x={80} y={82} emotion={stage===2&&emotion==='calm'?'smirk':emotion} panic={panic}/>{stage===0&&<><path d="m42 109 12 7 9-6 10 5m32-61 10 4-1 10m-25 51 5 7 14-5" fill="none" stroke="#615337" strokeWidth="5"/><rect x="56" y="44" width="7" height="3" fill="#5f5439"/></>}</>}
    {number===10&&<><path d="M64 48 81 41l18 9 8 48-12 30-16 13-16-14-12-28Z" fill="#b34632" stroke="#25302a" strokeWidth="4"/><path d="m58 65 43 1m-45 16h47m-44 17h40m-34 15h29m-23 13h16" fill="none" stroke="#ef9b5e" strokeWidth="4"/><path d="M61 71 36 57l-9 15-13-13-5-24 10-13 9 21 7-24 12 12-2 23 21 7m32 11 25-15 10 14 13-13 4-23-10-14-8 21-7-23-12 12 2 23-22 9" fill="#c65837" stroke="#24302a" strokeWidth="3"/><path d="m65 99-27 10m27 3-24 16m56-29 27 10m-29 3 24 16M71 44 55 16m32 29 17-30" fill="none" stroke="#bb6944" strokeWidth="3"/><Face x={80} y={64} emotion={emotion} panic={panic}/></>}
    {number===11&&<><path d="M80 19 98 28l18 33-2 43-20 33-15 10-18-14-17-33 1-42 16-30Z" fill="#456b40" stroke="#20362b" strokeWidth="4"/><path d="M77 25C57 61 58 104 79 138m8-111c22 36 22 76 1 111" fill="none" stroke="#83954e" strokeWidth="6"/>{Array.from({length:20},(_,i)=><rect key={i} x={51+i%4*15} y={43+Math.floor(i/4)*17} width="7" height="9" rx="2" fill={i%2?'#90a356':'#2a4c34'}/>)}<Face x={81} y={80} emotion={emotion} panic={panic} dark/></>}
    {number===12&&<><path d="m76 43-3-29 11-7 7 8-3 27 25 11 18 28-2 30-22 23H55l-24-24-1-28 20-28Z" fill="#d3d4bd" stroke="#293831" strokeWidth="4"/><path d="M78 45C48 62 43 96 61 131m26-85c27 19 31 53 11 85M80 48c-6 34-5 58 1 86" fill="none" stroke="#959f90" strokeWidth="3"/><path d="m69 135-10 10m20-9-1 13m12-13 10 9" stroke="#a9a385" strokeWidth="3"/><path d="M42 74q5-14 20-20" fill="none" stroke="#f3eed5" strokeWidth="5"/><Face x={81} y={85} emotion={emotion} panic={panic}/></>}
    {number===13&&<><path d="M78 28 92 22l10 14 16-2 3 18 17 9-6 19 9 16-17 14-3 19-19 1-15 14-17-10-19 3-9-18-18-7 5-20-9-15 14-16 1-18 20-6 11-17Z" fill="#7e8c3e" stroke="#293529" strokeWidth="4"/>{Array.from({length:22},(_,i)=>{const x=39+(i*31%79),y=45+(i*19%77);return <path key={i} d={`m${x} ${y} 5-10 8 14Z`} fill={i%2?'#b6b656':'#a0a84e'} stroke="#5d7439" strokeWidth="1"/>})}<path d="M84 25 87 10l9-4 5 8-9 15" fill="#786d40" stroke="#26392a" strokeWidth="3"/><Face x={81} y={82} emotion={emotion} panic={panic}/></>}
    {number===14&&<><path d="m28 54 76-16 29 24-7 64-76 14-25-24Z" fill="#cbd3bd" stroke="#243b34" strokeWidth="4"/><path d="m28 54 27 22 78-14-29-24Z" fill="#f2efd3"/><path d="m55 76 78-14-7 64-76 14Z" fill="#e4e7cc"/><path d="m55 76-5 64-25-24 3-62Z" fill="#99b5a8"/><path d="M38 58 103 45m-45 39 65-13" fill="none" stroke="#fff9df" strokeWidth="3"/><path d="m43 103 3 8m65-17 4-7m-45 43 7-2" stroke="#c0cbb0" strokeWidth="3"/><Face x={89} y={91} emotion={emotion} panic={panic}/><path className="food-tofu-wobble" d="M16 68v38m128-30-2 33" stroke="#bcd3bc" strokeWidth="2" strokeDasharray="5 6"/></>}
    {number===15&&<><path d="m25 65 81-28 30 74-82 29-29-19Z" fill="#c8b569" stroke="#2b3b30" strokeWidth="4"/><path d="m25 65 81-28 7 20-59 83-29-19Z" fill="#e3d698"/><path d="m54 140 82-29-23-54Z" fill="#c7bf7f"/><path d="m34 68 9 13-5 17 14 12m24-52-7 22 14 9-9 17 13 15m12-68 10 17-4 14 14 5m-57 31 7-9m35-8 9-4" fill="none" stroke="#54776f" strokeWidth="4"/><path d="m47 77 6-4m41-22 5 4m-5 48 6 7" stroke="#2e5b5a" strokeWidth="3"/><Face x={88} y={85} emotion={emotion} panic={panic}/></>}
    {number===16&&<><path d="M82 33c37 0 62 22 62 52s-30 55-66 55-61-23-61-52S47 33 82 33Z" fill="#a18b61" stroke="#263b32" strokeWidth="4"/><ellipse cx="77" cy="81" rx="57" ry="47" fill="#ddd0a3" stroke="#c6b78b" strokeWidth="5"/>{[[77,81,10],[53,53,8],[82,48,8],[108,59,8],[116,84,9],[102,107,8],[72,114,8],[45,103,8],[39,77,8]].map(([cx,cy,r],i)=><ellipse key={i} cx={cx} cy={cy} rx={r} ry={r!*.8} fill="#334439" stroke="#b1a077" strokeWidth="3"/>)}<path d="m64 72 7 2m16-6 8-2M69 91h12" stroke="#293b30" strokeWidth="3"/><path d="m111 127 9-5m-97-8 8 5m95-62 7 7" stroke="#7c7554" strokeWidth="2"/></>}
    {number===17&&<><path d="m25 71 9-18 21-17 35-8 30 14 15 22 11 12-10 11-10 24-24 20-33 4-31-16-13-22-12-10Z" fill="#d8bc3d" stroke="#2b3b2a" strokeWidth="4"/><path d="m35 68 16-20 32-11 24 5-32 6-23 20-8 30 12 21-18-9-9-25Z" fill="#f1d75e"/><path d="m120 69 9 18-10 23-22 15-24 3 23-9 16-20Z" fill="#a69138"/>{Array.from({length:15},(_,i)=><rect key={i} x={40+i*29%78} y={49+i*19%67} width="2" height="2" fill="#a38f32"/>)}<path d="M94 29q16-20 30-10-9 21-29 17" fill="#628449" stroke="#355b36" strokeWidth="3"/><Face x={80} y={81} emotion={emotion} panic={panic}/></>}
    {badge&&<Barcode number={number}/>}
  </g>;
}

export default function FoodPortrait({actorId,foodId,foodNumber,id,stage=0,emotion='calm',panic=0,name,title,className='',decorative=false}:FoodPortraitProps) {
  const unique=useId().replaceAll(':','');
  const lookup=actorId??id??(typeof foodId==='string'?foodId:undefined);
  const number=parseFoodNumber(foodNumber)??parseFoodNumber(foodId)??parseFoodNumber(getFoodPreset(lookup??'human')?.number)??parseFoodNumber(name)??9;
  const label=title??`${name??FOOD_PORTRAIT_LABELS[number-1]}，入场编号 NO.${String(number).padStart(2,'0')}${number===9?`，${['带泥黄皮','表皮返青','青芽直立'][stage]}`:''}`;
  return <svg className={`food-portrait ${className}`.trim()} viewBox="0 0 160 176" role={decorative?undefined:'img'} aria-hidden={decorative||undefined} aria-labelledby={decorative?undefined:`${unique}-food-title`} shapeRendering="geometricPrecision" data-game-tooltip={number===9?'hud.potatoStage':undefined} tabIndex={number===9?0:undefined} data-food-number={String(number).padStart(2,'0')} data-potato-stage={number===9?stage:undefined}>
    {!decorative&&<title id={`${unique}-food-title`}>{label}</title>}
    <FoodGlyph number={number} stage={stage} emotion={emotion} panic={panic}/>
  </svg>;
}
