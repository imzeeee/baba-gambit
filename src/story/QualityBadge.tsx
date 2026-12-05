import {useId} from 'react';
import type {BackgroundId} from '../v32/backgrounds';
import {FoodGlyph} from './FoodPortrait';

const QUALITY_MARKS = {
  forensic_auditor: {label: '高山带泥薯 · 厚泥斑点', mark: 'mud'},
  debt_broker: {label: '菜场特价薯 · 特价红签', mark: 'price'},
  insolvency_risk: {label: '货架磕碰薯 · 磕碰暗痕', mark: 'bruise'},
} as const;

export interface QualityBadgeProps {
  backgroundId: BackgroundId | undefined;
  compact?: boolean;
  className?: string;
  decorative?: boolean;
}

/** An origin stamp, independent of the potato's story-driven stage. */
export default function QualityBadge({backgroundId,compact=false,className='',decorative=false}:QualityBadgeProps) {
  const unique=useId().replaceAll(':','');
  if(!backgroundId)return null;
  const quality=QUALITY_MARKS[backgroundId];
  return <svg className={`quality-badge${compact?' quality-badge-compact':''} ${className}`.trim()} width={compact?22:36} height={compact?22:36} viewBox="0 0 48 48" role={decorative?undefined:'img'} aria-hidden={decorative||undefined} aria-labelledby={decorative?undefined:`${unique}-quality-title`} data-quality-badge={quality.mark} data-quality-background={backgroundId} shapeRendering="geometricPrecision">
    {!decorative&&<title id={`${unique}-quality-title`}>{quality.label}</title>}
    <path d="M8 3h32l5 5v32l-5 5H8l-5-5V8Z" fill="#ded5ae" stroke="#435449" strokeWidth="2"/>
    <path d="M9 8h30v31H9Z" fill="#bcc3a0" stroke="#899776" strokeWidth="1"/>
    {backgroundId==='forensic_auditor'&&<g data-quality-mark="mud"><path d="m11 30 4-9 8-4 8 5 7 1 1 10-8 5-14-1Z" fill="#66543b" stroke="#443e2c" strokeWidth="2"/><path d="m17 25 6-3 5 4-1 5-9-1Zm14 4 4-1-1 5-4-1Z" fill="#9a7e4d"/><circle cx="14" cy="14" r="3" fill="#705a38"/><circle cx="33" cy="13" r="2" fill="#705a38"/><path d="m12 37 3 1m23-19 2 2" stroke="#51462f" strokeWidth="3"/></g>}
    {backgroundId==='debt_broker'&&<g data-quality-mark="price"><path d="m12 12 13-2 13 16-14 12L11 23Z" fill="#a43d32" stroke="#63302a" strokeWidth="2"/><circle cx="18" cy="17" r="2" fill="#e4d2aa"/><path d="m22 20 8 9m-9-3 5-5m0 11 6-5" stroke="#f8e3bd" strokeWidth="2"/><path d="M18 15Q13 5 8 9" fill="none" stroke="#8a7147" strokeWidth="2"/></g>}
    {backgroundId==='insolvency_risk'&&<g data-quality-mark="bruise"><path d="m13 17 8-5 12 5 5 11-8 9-12-2-8-9Z" fill="#7a7161" stroke="#5b594d" strokeWidth="2"/><path d="m18 18 8-2 7 8-3 7-11-1-4-6Z" fill="#4e514c"/><path d="m20 20 6-1 4 5m-15 8 7 3" fill="none" stroke="#9a9680" strokeWidth="2"/><path d="m34 12 4-3m1 8 4-1" stroke="#746956" strokeWidth="2"/></g>}
  </svg>;
}

/** Added marks never replace, recolor, or advance FoodGlyph's stage-zero art. */
function OriginMark({backgroundId}:{backgroundId:BackgroundId}) {
  return <g className="quality-potato-origin" data-quality-mark={QUALITY_MARKS[backgroundId].mark}>
    {backgroundId==='forensic_auditor'&&<><path d="m37 55 10-9 10 5 1 12-9 8-12-6Z" fill="#615137" stroke="#4c452f" strokeWidth="2"/><path d="m33 99 9-4 8 11-4 14-10-7Z" fill="#635137"/><path d="m101 109 11-5 8 8-5 12-13 2-7-9Z" fill="#695439" stroke="#4f462f" strokeWidth="2"/><path d="m44 55 5-3 5 6m50 57 7-4 2 6" fill="none" stroke="#927449" strokeWidth="3"/><circle cx="69" cy="49" r="3.5" fill="#665336"/><circle cx="91" cy="121" r="3" fill="#594b33"/><circle cx="116" cy="92" r="2.5" fill="#665336"/></>}
    {backgroundId==='debt_broker'&&<><path d="M106 39q12-10 18 2l-5 14" fill="none" stroke="#81714a" strokeWidth="2"/><g transform="rotate(14 123 63)"><path d="m112 43 16 1 17 22-23 18-17-22Z" fill="#9e382f" stroke="#60342d" strokeWidth="2"/><circle cx="117" cy="51" r="2.7" fill="#dcc9a0"/><path d="m117 61 15 13m-17-7 13-11m-7 17 14-12" stroke="#f3ddad" strokeWidth="2.5"/><path d="m112 76 6 6" stroke="#ce8770" strokeWidth="1.5"/></g></>}
    {backgroundId==='insolvency_risk'&&<><path d="m38 53 9-6 10 6 2 11-10 9-13-8Z" fill="#776e55" stroke="#5c5b49" strokeWidth="2"/><path d="m43 56 8-3 4 8-5 6-8-4Z" fill="#4e5146"/><path d="m103 109 13-6 9 9-8 16-14-1-5-9Z" fill="#726b55" stroke="#5a5849" strokeWidth="2"/><path d="m106 112 8-3 6 5-6 9-9-4Z" fill="#4d5046"/><path d="m41 51 6-3m59 61 7-2" stroke="#a19771" strokeWidth="2"/></>}
  </g>;
}

export interface QualityPotatoPortraitProps {
  backgroundId: BackgroundId;
  className?: string;
  decorative?: boolean;
}

/** The three opening choices all start as NO.09 in stage zero. */
export function QualityPotatoPortrait({backgroundId,className='',decorative=false}:QualityPotatoPortraitProps) {
  const unique=useId().replaceAll(':','');
  return <svg className={`food-portrait quality-potato-portrait ${className}`.trim()} viewBox="0 0 160 176" role={decorative?undefined:'img'} aria-hidden={decorative||undefined} aria-labelledby={decorative?undefined:`${unique}-quality-potato-title`} data-food-number="09" data-potato-stage={0} data-quality-background={backgroundId} shapeRendering="geometricPrecision">
    {!decorative&&<title id={`${unique}-quality-potato-title`}>{`NO.09 · ${QUALITY_MARKS[backgroundId].label} · 入库原始品相`}</title>}
    <FoodGlyph number={9} stage={0}/>
    <OriginMark backgroundId={backgroundId}/>
  </svg>;
}
