import {useId} from 'react';
import {getFoodPreset} from './foodRoster';
import type {BackgroundId} from '../v32/backgrounds';
import {FoodBody,FoodFace,FoodAccessories} from '../art/foodDesigns';
import {RisoLine,RisoSticker,INK,PAPER,RED} from '../art/risoArt';
import {OriginMark} from '../art/qualityMarks';
import {resolveFoodMood,type FoodMood,type FoodMoodInput} from '../art/foodMood';
export {resolveFoodMood,FOOD_MOODS} from '../art/foodMood';
export type {FoodMood,FoodMoodInput} from '../art/foodMood';
if(typeof document!=='undefined')void import('../art/portraits.css');

export type PotatoStage=0|1|2;
export type FoodNumber=1|2|3|4|5|6|7|8|9|10|11|12|13|14|15|16|17;
export const FOOD_PORTRAIT_LABELS=['霜降和牛','黑松露','紫皮洋葱','朝天椒','白萝卜','老姜','土鸡蛋','冰鲜秋刀鱼','黄皮土豆','澳洲龙虾','苦瓜','独头大蒜','金枕榴莲','嫩豆腐','蓝纹奶酪','九孔莲藕','鲜柠檬'] as const;
/** Persistent IDs and original aliases continue to select the same numbered food. */
export function parseFoodNumber(value:unknown):FoodNumber|undefined{
 if(typeof value==='number'&&Number.isInteger(value)&&value>=1&&value<=17)return value as FoodNumber;
 if(typeof value!=='string')return undefined;
 if(value==='human'||value==='potato'||value==='humanNO09')return 9;
 const match=/^(?:NO[.\s_-]*)?(\d{1,2})$/i.exec(value);if(match)return parseFoodNumber(Number(match[1]));
 const named=FOOD_PORTRAIT_LABELS.indexOf(value as typeof FOOD_PORTRAIT_LABELS[number]);return named<0?undefined:(named+1) as FoodNumber;
}
export interface FoodPortraitProps extends FoodMoodInput{
 actorId?:string;foodId?:string|number;foodNumber?:string|number;id?:string;stage?:PotatoStage;name?:string;title?:string;className?:string;decorative?:boolean;qualityId?:BackgroundId;backgroundId?:BackgroundId;
}
export interface FoodGlyphProps extends FoodMoodInput{number?:FoodNumber;stage?:PotatoStage;badge?:boolean;qualityId?:BackgroundId;backgroundId?:BackgroundId}
const moodLabel:Record<FoodMood,string>={idle:'常态',smug:'得意',panic:'恐慌',eliminated:'淘汰'};
function OutStamp(){return <g className="riso-elimination-stamp" transform="rotate(-1.8 80 119)" data-elimination-stamp="OUT"><path d="M29 106Q80 102 131 106Q133 117 130 131Q80 135 30 131Q27 119 29 106Z" fill={PAPER} fillOpacity=".9" stroke={RED} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"/><RisoLine d="M33 109Q80 106 127 109M33 128Q83 131 126 127" stroke={RED} width={1.3}/><text x="80" y="121" fontFamily="var(--font-sans,sans-serif)" fontSize="11" fontWeight="bold" letterSpacing="1" textAnchor="middle" fill={RED}>风味处理 · OUT</text></g>;}
/** Hand-drawn 160×176 food: artwork only, with no information or RNG access. */
export function FoodGlyph({number=9,stage=0,badge=true,qualityId,backgroundId,...signals}:FoodGlyphProps){
 const mood=resolveFoodMood(signals),quality=qualityId??backgroundId;
 return <g className={`food-glyph food-species-${number}${number===9?` potato-stage-${stage}`:''}`} data-game-tooltip={number===9?'hud.potatoStage':undefined} tabIndex={number===9?0:undefined} data-food-number={String(number).padStart(2,'0')} data-potato-stage={number===9?stage:undefined} data-food-mood={mood} data-emotion={signals.emotion??'calm'} data-riso-art="food" strokeLinecap="round" strokeLinejoin="round">
  <FoodBody number={number} stage={stage} mood={mood}/><FoodFace number={number} mood={mood}/><FoodAccessories number={number}/>
  {number===9&&quality&&<OriginMark backgroundId={quality}/>}
  {mood==='eliminated'&&<OutStamp/>}{badge&&<RisoSticker number={number}/>}
 </g>;
}
export default function FoodPortrait({actorId,foodId,foodNumber,id,stage=0,name,title,className='',decorative=false,qualityId,backgroundId,...signals}:FoodPortraitProps){
 const unique=useId().replaceAll(':',''),lookup=actorId??id??(typeof foodId==='string'?foodId:undefined),number=parseFoodNumber(foodNumber)??parseFoodNumber(foodId)??parseFoodNumber(getFoodPreset(lookup??'human')?.number)??parseFoodNumber(name)??9,mood=resolveFoodMood(signals);
 const label=title??`${name??FOOD_PORTRAIT_LABELS[number-1]}，入场编号 NO.${String(number).padStart(2,'0')}${number===9?`，${['带泥黄皮','表皮返青','青芽直立'][stage]}`:''}，${moodLabel[mood]}`;
 return <svg className={`food-portrait ${className}`.trim()} viewBox="0 0 160 176" role={decorative?undefined:'img'} aria-hidden={decorative||undefined} aria-labelledby={decorative?undefined:`${unique}-food-title`} shapeRendering="geometricPrecision" data-game-tooltip={number===9?'hud.potatoStage':undefined} tabIndex={number===9?0:undefined} data-food-number={String(number).padStart(2,'0')} data-potato-stage={number===9?stage:undefined} data-food-mood={mood} data-emotion={signals.emotion??'calm'} data-riso-art="portrait" fill={INK}>
  {!decorative&&<title id={`${unique}-food-title`}>{label}</title>}
  <FoodGlyph number={number} stage={stage} {...signals} qualityId={qualityId??backgroundId}/>
 </svg>;
}
