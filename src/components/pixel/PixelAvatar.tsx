import {CONTESTANT_PRESETS,V2_CONTESTANT_PRESETS} from '../../data/npcs';
import FoodPortrait from '../../story/FoodPortrait';
import {FOOD_NPC_PRESETS,FOOD_PROTAGONIST} from '../../story/foodRoster';
import {usePotatoAppearance} from '../../story/appearance';
import type { EmotionState } from '../../types/game';
import {usePortraitCue} from '../../v3/psychology/context';

export interface PixelAvatarProps {
  seed: string;
  emotion: EmotionState;
  name?: string;
  speaking?: boolean;
  className?: string;
  /** Local artwork can replace the generated portrait without changing callers. */
  imageSrc?: string;
  accent?: string;
}

function hashSeed(seed: string): number {
  let hash = 2166136261;
  for (let index = 0; index < seed.length; index += 1) {
    hash = Math.imul(hash ^ seed.charCodeAt(index), 16777619);
  }
  return hash >>> 0;
}

const PALETTES = [
  { skin: '#d0a58d', shade: '#a3746d', hair: '#20202e', light: '#393546', coat: '#262c40' },
  { skin: '#d6b398', shade: '#a57a6e', hair: '#3c3137', light: '#65505a', coat: '#2b3540' },
  { skin: '#c59b85', shade: '#986f69', hair: '#201e2b', light: '#444355', coat: '#342e45' },
  { skin: '#e0bda6', shade: '#b58a83', hair: '#684e53', light: '#937079', coat: '#303645' },
] as const;

/** A self-contained 96 × 96 pixel portrait, with no remote assets or fonts. */
export function PixelAvatar({
  seed,
  emotion,
  name = '参赛者',
  speaking = false,
  className = '',
  imageSrc,
  accent = '#2ec4b6',
}: PixelAvatarProps) {
  const mind=usePortraitCue(seed,name);
  const appearance=usePotatoAppearance();
  const legacy=[...CONTESTANT_PRESETS,...V2_CONTESTANT_PRESETS].find(p=>p.avatarSeed===seed);
  const food=[FOOD_PROTAGONIST,...FOOD_NPC_PRESETS].find(p=>legacy?.id===p.id||seed===p.id||seed.startsWith(`${p.id}-`)||seed===`food-${p.id}`||name===p.name)||(seed==='human'||['你','陈砚','黄皮土豆'].includes(name)?FOOD_PROTAGONIST:undefined);
  const hash = hashSeed(seed);
  const palette = PALETTES[hash % PALETTES.length]!;
  const longHair = ((hash >>> 4) & 1) === 1;
  const glasses = ((hash >>> 6) & 1) === 1;
  const expressionNames: Record<EmotionState, string> = {
    calm: '冷静', smirk: '得意', sweat: '紧张', tilt: '上头',
  };
  const label = `${name}，${expressionNames[emotion]}`;
  const eyeColor = emotion === 'tilt' ? '#e63946' : '#181926';

  return (
    <div
      className={`pixel-avatar ${className}${mind?` mind-${mind.cue.intensity}${mind.rookie?' mind-rookie':''}`:''}`.trim()}
      data-emotion={emotion}
      data-speaking={speaking}
      data-mind-cue={mind?.cue.intensity}
      style={{ imageRendering: 'pixelated',borderColor:accent }}
    >
      {!imageSrc&&food?<FoodPortrait actorId={food.id} stage={food.id==='human'?appearance.stage:0} emotion={emotion} name={food.name} panic={mind?.cue.intensity==='critical'?90:emotion==='sweat'?70:0}/>:imageSrc ? (
        <img src={imageSrc} alt={label} width={96} height={96}
          style={{ display: 'block', width: '100%', height: '100%', objectFit: 'contain', imageRendering: 'pixelated' }} />
      ) : (
        <svg viewBox="0 0 96 96" role="img" aria-label={label} shapeRendering="crispEdges"
          style={{ display: 'block', width: '100%', height: '100%', imageRendering: 'pixelated' }}>
          <title>{label}</title>
          {/* Every shape lands on an integer pixel of the original 96 × 96 grid. */}
          <rect width="96" height="96" fill="#101522" />
          <path d="M0 14H96M0 38H96M0 62H96M0 86H96M16 0V96M48 0V96M80 0V96"
            fill="none" stroke="#1c2537" strokeWidth="1" />
          <path d="M8 8H24V9H9V24H8ZM72 8H88V24H87V9H72ZM8 72H9V87H24V88H8ZM87 72H88V88H72V87H87Z"
            fill={accent} opacity=".4" />
          <rect x="30" y="12" width="38" height="64" fill="#090e18" opacity=".7" />
          {/* Silhouette, ears, neck and shoulders. */}
          {longHair && <path d="M30 24H67V38H71V78H63V84H27V48H30Z" fill={palette.hair} />}
          <path d="M38 57H59V72H70V76H78V84H84V96H12V84H18V76H27V72H38Z" fill="#0b101c" />
          <path d="M40 55H57V72H62V80H35V72H40Z" fill={palette.shade} />
          <rect x="43" y="57" width="14" height="13" fill={palette.skin} />
          <path d="M29 36H35V49H29ZM63 36H69V49H63Z" fill={palette.shade} />
          <path d="M33 26H63V53H59V59H53V62H43V59H37V53H33Z" fill={palette.skin} />
          <path d="M33 30H36V49H39V54H43V58H53V61H43V59H37V53H33Z" fill={palette.shade} />
          <rect x="58" y="45" width="5" height="7" fill={palette.shade} opacity=".65" />
          {/* Angular hair, one of two seeded silhouettes. */}
          {longHair ? (
            <>
              <path d="M37 14H58V17H64V22H68V34H64V52H61V35H54V30H47V26H43V33H36V46H32V34H29V25H33V19H37Z" fill={palette.hair} />
              <path d="M38 18H55V21H61V25H49V22H38ZM32 28H35V42H32ZM64 28H67V50H64Z" fill={palette.light} />
            </>
          ) : (
            <>
              <path d="M31 23H35V17H44V14H59V18H65V23H68V36H63V32H53V29H43V32H34V39H31Z" fill={palette.hair} />
              <path d="M37 20H47V18H56V21H63V24H52V22H42V25H35V28H32V24H37Z" fill={palette.light} />
              <rect x="63" y="35" width="3" height="9" fill={palette.hair} />
            </>
          )}
          {/* The expression layer deliberately changes brows, eyes and mouth. */}
          {emotion === 'calm' && (
            <>
              <path d="M38 36H45V38H38ZM53 36H60V38H53Z" fill={palette.hair} />
              <path d="M39 40H45V42H39ZM53 40H59V42H53Z" fill={eyeColor} />
              <path d="M44 53H54V55H44Z" fill="#774f56" />
            </>
          )}
          {emotion === 'smirk' && (
            <>
              <path d="M38 35H45V37H38ZM53 37H60V39H53Z" fill={palette.hair} />
              <path d="M39 40H45V42H39ZM53 41H59V43H53Z" fill={eyeColor} />
              <path d="M43 53H51V51H55V54H51V56H43Z" fill="#774f56" />
            </>
          )}
          {emotion === 'sweat' && (
            <>
              <path d="M38 34H42V35H46V37H42V36H38ZM52 35H56V34H60V36H56V37H52Z" fill={palette.hair} />
              <path d="M40 40H44V44H40ZM54 40H58V44H54Z" fill={eyeColor} />
              <path d="M44 54H47V52H52V54H55V56H51V54H48V56H44Z" fill="#774f56" />
              <path d="M65 34H67V38H69V42H63V38H65Z" fill="#76d8e0" />
              <rect x="64" y="39" width="2" height="2" fill="#c3fbef" />
            </>
          )}
          {emotion === 'tilt' && (
            <>
              <path d="M37 34H41V36H46V39H42V37H37ZM52 37H56V35H61V37H57V39H52Z" fill={palette.hair} />
              <path d="M39 40H45V43H39ZM53 40H59V43H53Z" fill={eyeColor} />
              <path d="M43 52H55V56H43Z" fill="#724551" />
              <rect x="44" y="52" width="10" height="2" fill="#e5d1bd" />
              <path d="M73 25H75V28H78V30H75V33H73V30H70V28H73Z" fill="#e63946" />
              <path d="M35 46H41V48H35ZM57 46H63V48H57Z" fill="#c67976" opacity=".8" />
            </>
          )}
          {glasses && (
            <path d="M36 38H47V45H36ZM51 38H62V45H51ZM47 40H51M33 39H36M62 39H65"
              stroke="#596875" strokeWidth="1" fill="none" />
          )}
          {mind&&<g aria-hidden="true">
            {mind.cue.glance&&<g className="mind-glance"><rect x="40" y="40" width="2" height="2" fill="#c4d5c5"/><rect x="54" y="40" width="2" height="2" fill="#c4d5c5"/></g>}
            {mind.cue.sweat&&<g className="mind-sweat"><path d="M65 31h2v4h2v5h-6v-5h2z" fill="#80c7ce"/><rect x="64" y="36" width="2" height="2" fill="#d2f2df"/></g>}
          </g>}
          <path d="M48 42H50V48H53V50H48Z" fill={palette.shade} />
          {/* Collared coat and accent stripe. */}
          <path d="M35 70L43 77H54L62 70H68V75H76V82H81V96H15V82H20V76H28V72Z" fill={palette.coat} />
          <path d="M37 69H41V73H47V79H43V85L35 75ZM57 69H61V75L53 85V79H48V76H54V73H57Z" fill="#bdc4bf" />
          <path d="M45 78H52V82H50V96H46V83H45Z" fill={accent} />
          <path d="M28 76H32V96H28ZM65 76H69V96H65Z" fill="#455062" opacity=".6" />
          <rect x="59" y="85" width="10" height="2" fill={accent} opacity=".8" />
          <rect x="18" y="93" width="60" height="3" fill="#101522" opacity=".45" />
        </svg>
      )}
      {food&&mind?.cue.sweat&&<span className="food-mind-sweat" aria-hidden="true">◒</span>}
      {food&&mind?.cue.glance&&<span className="food-mind-glance" aria-hidden="true">↖</span>}
      {mind?.cue.tremble&&<span className="mind-portrait-border" aria-hidden="true"/>}
    </div>
  );
}

export default PixelAvatar;
