import FoodPortrait from './FoodPortrait';
import {getFoodPreset} from './foodRoster';
import {createSeededRng} from '../utils/rng';
/** A public defeat receipt only; never reads cards, intentions or private resources. */
export default function FoodFarewell({loserId,eventId}:{loserId?:string;eventId:string}) {
  const food=getFoodPreset(loserId??'');if(!food)return null;
  const word=food.lastWords[Math.floor(createSeededRng(`${eventId}:${food.id}:farewell`)()*2)];
  return <aside className="coldroom-lastword" data-food-farewell={food.id}><FoodPortrait actorId={food.id} mood="eliminated" className="farewell-portrait"/><b>NO.{food.number} · {food.name} · 正在送往风味处理</b><p>“{word}”</p></aside>;
}
