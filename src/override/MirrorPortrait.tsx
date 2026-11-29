import { useId } from 'react';
import type { EmotionState } from '../types/game';

/** A code-native 96px silhouette, deliberately distinct from the human contestants. */
export default function MirrorPortrait({ emotion, className = '' }: { emotion: EmotionState; className?: string }) {
  const titleId = useId();
  return <div className={`mirror-portrait mirror-${emotion} ${className}`}>
    <svg viewBox="0 0 96 96" role="img" aria-labelledby={titleId} shapeRendering="crispEdges">
      <title id={titleId}>镜像观测单元，{emotion === 'calm' ? '扫描' : emotion === 'smirk' ? '锁定' : emotion === 'sweat' ? '过载' : '失稳'}</title>
      <defs><pattern id={`${titleId}-grid`} width="8" height="8" patternUnits="userSpaceOnUse"><path d="M0 8V0H8" fill="none" stroke="#6f95a4" strokeWidth=".25" opacity=".25" /></pattern></defs>
      <rect width="96" height="96" fill="#080f17" />
      <rect width="96" height="96" fill={`url(#${titleId}-grid)`} />
      <path d="M3 20H17V18H33M67 18H83V20H93M4 78H17V80H31M66 80H83V78H92" fill="none" stroke="#315b67" />
      <g className="mirror-rgb-shift" fill="#b94078" opacity=".38"><path d="M32 18H60V22H68V54H64V62H60V66H70V70H78V78H82V96H14V78H18V70H26V66H36V62H32V54H28V26H32Z" /></g>
      <g className="mirror-body">
        <path d="M34 16H62V20H68V28H72V50H68V58H64V64H70V68H78V76H82V96H14V76H18V68H26V64H34V58H30V50H26V28H30V20H34Z" fill="#263a45" />
        <path d="M36 20H60V24H66V48H62V58H58V64H38V58H34V48H30V28H34V24H36Z" fill="#0b1720" />
        <path d="M34 64H38V68H58V64H62V70H74V78H78V96H18V78H22V70H34Z" fill="#13222d" />
        <path d="M36 64H40V70H56V64H60V74H56V78H40V74H36Z" fill="#425961" />
        <path d="M26 76H30V96H26M66 76H70V96H66" fill="#385461" />
        <path d="M39 32H43V36H39M53 32H57V36H53" fill="#9ee6db" className="mirror-eye" />
        {emotion === 'smirk' ? <path d="M39 31H44V32H39M53 31H58V32H53M43 49H51V47H55" fill="none" stroke="#7fe4cb" strokeWidth="1" />
          : emotion === 'sweat' ? <><path d="M38 32H44M52 32H58M44 49H52" stroke="#e6ac72" /><rect x="62" y="35" width="2" height="7" fill="#67d5ce" /></>
            : emotion === 'tilt' ? <><path d="M37 29H46V31H37M51 31H60V29H51M41 48H55" fill="none" stroke="#eb6e90" /><rect x="28" y="42" width="40" height="3" fill="#b84876" opacity=".4" /></>
              : <path d="M43 48H53" stroke="#578d9b" />}
        <rect x="44" y="79" width="8" height="8" fill="#72b9b2" />
        <rect x="46" y="81" width="4" height="4" fill="#14252a" />
      </g>
      <g className="mirror-signal-bars"><path d="M4 37H18M78 37H91M5 43H13M83 43H93M7 62H19M76 62H89" stroke="#65b6bc" opacity=".6" /><rect x="21" y="50" width="56" height="2" fill="#74c6c5" opacity=".15" /></g>
    </svg>
    <span className="mirror-portrait-scanlines" />
  </div>;
}
