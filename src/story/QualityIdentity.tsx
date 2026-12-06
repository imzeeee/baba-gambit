import {getBackgroundPresentation} from '../v32/backgrounds';
import QualityBadge from './QualityBadge';

/** Read-only presentation: historic IDs are interpreted, never activated or rewritten. */
export default function QualityIdentity({value,compact=false}:{value?:unknown;compact?:boolean}) {
  const quality=getBackgroundPresentation(value);
  const tooltip=quality?`${quality.title}｜${quality.summary} 正面能力：${quality.positive.join('；')}。负面效果：${quality.negative.join('；')}。${quality.specialty}：${quality.specialtyText}`:'未选出身品相；本场没有额外品相能力。';
  return <span className={`quality-identity${compact?' quality-compact':''}`} data-quality-id={quality?.id??'plain'} data-game-tooltip={`quality.${quality?.id??'plain'}`} tabIndex={0} aria-description={tooltip} aria-label={`入库品相：${quality?.title??'普通黄皮薯'}`}><QualityBadge backgroundId={quality?.id} compact decorative/><span>{quality?.title??'普通黄皮薯'}</span></span>;
}
