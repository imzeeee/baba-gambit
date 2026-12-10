import {CONTESTANT_PRESETS,V2_CONTESTANT_PRESETS} from '../../data/npcs';
import FoodPortrait from '../../story/FoodPortrait';
import type {FoodMood} from '../../art/foodMood';
import type {BackgroundId} from '../../v32/backgrounds';
import {FOOD_NPC_PRESETS,FOOD_PROTAGONIST} from '../../story/foodRoster';
import {usePotatoAppearance} from '../../story/appearance';
import type {EmotionState} from '../../types/game';
import {usePortraitCue} from '../../v3/psychology/context';
export interface PixelAvatarProps {seed:string;emotion:EmotionState;name?:string;speaking?:boolean;className?:string;imageSrc?:string;accent?:string;mood?:FoodMood;eliminated?:boolean;won?:boolean;chips?:number;isNominated?:boolean;qualityId?:BackgroundId}
function hashSeed(seed:string){let h=2166136261;for(let i=0;i<seed.length;i++)h=Math.imul(h^seed.charCodeAt(i),16777619);return h>>>0;}
/** Existing portrait call sites share the printed cast; no hidden engine value enters here. */
export function PixelAvatar({seed,emotion,name='参赛者',speaking=false,className='',imageSrc,accent='var(--riso-blue)',mood,eliminated,won,chips,isNominated,qualityId}:PixelAvatarProps){
 const mind=usePortraitCue(seed,name),appearance=usePotatoAppearance();
 const legacy=[...CONTESTANT_PRESETS,...V2_CONTESTANT_PRESETS].find(p=>p.avatarSeed===seed);
 const food=[FOOD_PROTAGONIST,...FOOD_NPC_PRESETS].find(p=>legacy?.id===p.id||seed===p.id||seed.startsWith(p.id+'-')||seed==='food-'+p.id||name===p.name)||(seed==='human'||['你','陈砚','黄皮土豆'].includes(name)?FOOD_PROTAGONIST:FOOD_NPC_PRESETS[hashSeed(seed)%FOOD_NPC_PRESETS.length]!);
 const names:Record<EmotionState,string>={calm:'冷静',smirk:'得意',sweat:'紧张',tilt:'上头'},label=name+'，'+names[emotion];
 return <div className={('pixel-avatar '+className+(mind?' mind-'+mind.cue.intensity+(mind.rookie?' mind-rookie':''):'')).trim()} data-emotion={emotion} data-speaking={speaking} data-mind-cue={mind?.cue.intensity} style={{borderColor:accent}} aria-label={label}>
 {imageSrc?<img src={imageSrc} alt={label} width={96} height={96} style={{display:'block',width:'100%',height:'100%',objectFit:'contain'}}/>:<FoodPortrait actorId={food.id} stage={food.id==='human'?appearance.stage:0} qualityId={qualityId??(food.id==='human'?appearance.qualityId:undefined)} mood={mood} eliminated={eliminated} won={won} chips={chips} isNominated={isNominated} emotion={emotion} name={food.name} panic={mind?.cue.intensity==='critical'?90:emotion==='sweat'?70:0}/>}
 {mind?.cue.sweat&&<span className="food-mind-sweat mind-sweat" aria-hidden="true">◒</span>}{mind?.cue.glance&&<span className="food-mind-glance mind-glance" aria-hidden="true">↖</span>}{mind?.cue.tremble&&<span className="mind-portrait-border" aria-hidden="true"/>}
 </div>;
}
export default PixelAvatar;
