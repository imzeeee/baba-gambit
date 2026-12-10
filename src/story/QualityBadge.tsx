import {useId} from 'react';
import type {BackgroundId} from '../v32/backgrounds';
import {FoodGlyph,type PotatoStage,type FoodMood} from './FoodPortrait';
import {OriginMark,QUALITY_MARKS} from '../art/qualityMarks';
import {INK,PAPER,RED,STOCK,RisoLine,RisoShape} from '../art/risoArt';
export interface QualityBadgeProps{backgroundId:BackgroundId|undefined;compact?:boolean;className?:string;decorative?:boolean}
/** A small cut-paper origin ticket, independent of biological stage or resources. */
export default function QualityBadge({backgroundId,compact=false,className='',decorative=false}:QualityBadgeProps){
 const unique=useId().replaceAll(':','');if(!backgroundId)return null;const quality=QUALITY_MARKS[backgroundId];
 return <svg className={`quality-badge${compact?' quality-badge-compact':''} ${className}`.trim()} width={compact?22:36} height={compact?22:36} viewBox="0 0 48 48" role={decorative?undefined:'img'} aria-hidden={decorative||undefined} aria-labelledby={decorative?undefined:`${unique}-quality-title`} data-quality-badge={quality.mark} data-quality-background={backgroundId} shapeRendering="geometricPrecision">
  {!decorative&&<title id={`${unique}-quality-title`}>{quality.label}</title>}
  <g transform="rotate(-1.5 24 24)"><RisoShape d="M6 6Q22 2 41 6Q45 24 41 42Q22 46 6 41Q2 23 6 6Z" fill={PAPER} strokeWidth={1.6}/><RisoLine d="M8 10Q24 7 40 10" stroke={RED}/>
  {backgroundId==='forensic_auditor'?<g data-quality-mark="mud"><RisoShape d="M12 21Q16 13 23 18Q30 11 35 20Q42 29 32 34Q18 41 12 31Q8 26 12 21Z" fill={INK} strokeWidth={1.45}/><RisoLine d="M16 24Q21 18 27 22M24 31Q29 33 34 27" stroke={STOCK}/></g>:backgroundId==='debt_broker'?<g data-quality-mark="price"><RisoShape d="M15 15Q26 12 33 17L38 31Q31 39 21 35L12 23Z" fill={RED} strokeWidth={1.45}/><RisoLine d="M20 22Q24 23 29 21M23 29Q29 30 34 27" stroke={PAPER}/></g>:<g data-quality-mark="bruise"><RisoShape d="M11 23Q18 12 28 18Q34 19 37 29Q32 39 20 35Q12 34 11 23Z" fill={STOCK} strokeWidth={1.45}/><RisoLine d="M21 18Q17 27 21 35M28 18Q25 27 28 35M23 24Q25 22 26 25"/></g>}
  </g>
 </svg>;
}
export interface QualityPotatoPortraitProps{backgroundId:BackgroundId;className?:string;decorative?:boolean;stage?:PotatoStage;mood?:FoodMood}
/** Opening cards retain the base stage-zero glyph; the origin is a separate overlay. */
export function QualityPotatoPortrait({backgroundId,className='',decorative=false,stage=0,mood='idle'}:QualityPotatoPortraitProps){
 const unique=useId().replaceAll(':','');return <svg className={`food-portrait quality-potato-portrait ${className}`.trim()} viewBox="0 0 160 176" role={decorative?undefined:'img'} aria-hidden={decorative||undefined} aria-labelledby={decorative?undefined:`${unique}-quality-potato-title`} data-food-number="09" data-potato-stage={stage} data-quality-background={backgroundId} data-food-mood={mood} shapeRendering="geometricPrecision">
 {!decorative&&<title id={`${unique}-quality-potato-title`}>{`NO.09 · ${QUALITY_MARKS[backgroundId].label} · 入库原始品相`}</title>}
 <FoodGlyph number={9} stage={stage} mood={mood}/><OriginMark backgroundId={backgroundId}/>
 </svg>;
}
