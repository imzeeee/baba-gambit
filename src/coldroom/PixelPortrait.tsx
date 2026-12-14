import {getFoodPreset} from '../story/foodRoster';
import {parseFoodNumber,type FoodPortraitProps} from '../story/FoodPortrait';
import {SPRITE_ASSETS,assetUrl} from './pixelAssets';
/** Pixel portraits share only public appearance signals with the roam canvas. */
export default function PixelPortrait({actorId,foodNumber,foodId,stage=0,qualityId,mood,emotion,eliminated,className=''}:FoodPortraitProps){
 const number=parseFoodNumber(foodNumber??foodId)??parseFoodNumber(getFoodPreset(actorId??'human')?.number)??9;
 const key=String(number).padStart(2,'0') as keyof typeof SPRITE_ASSETS,asset=SPRITE_ASSETS[key];
 const state=eliminated?'eliminated':mood??(emotion==='sweat'||emotion==='tilt'?'panic':emotion==='smirk'?'smug':'idle');
 return <span className={`pixel-portrait food-portrait ${className}`} data-food-number={key} data-food-mood={state} data-potato-stage={number===9?stage:undefined} data-quality-id={number===9?qualityId:undefined}>
 <img src={assetUrl(asset.path)} alt={`NO.${key}`} draggable={false}/>
 {number===9&&stage>0&&<i className={`pixel-portrait-sprout stage-${stage}`} aria-label={stage===2?'新芽':'微绿'}/>}
 {state==='panic'&&<i className="pixel-portrait-sweat" aria-hidden="true"/>}{state==='smug'&&<i className="pixel-portrait-smug" aria-hidden="true"/>}
 {state==='eliminated'&&<b className="pixel-portrait-out">OUT</b>}
 {number===9&&qualityId&&<span className={`pixel-quality-mark quality-${qualityId}`} aria-label={qualityId==='debt_broker'?'特价红签':qualityId==='insolvency_risk'?'磕碰创可贴':'厚泥斑'}/>}
 </span>;
}
