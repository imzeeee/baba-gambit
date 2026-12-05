import {FOOD_NPC_PRESETS} from './foodRoster';
import {useRef,type CSSProperties} from 'react';
import './foodPicker.css';

/** Choosing fewer seats deliberately leaves the remainder to the seeded roster draw. */
export default function FoodOpponentPicker({value,onChange,max}:{value:readonly string[];onChange:(ids:string[])=>void;max:number}){
 const folder=useRef<HTMLDetailsElement>(null);
 return <details className="food-opponent-picker" ref={folder}><summary>点选同桌食材 <small>{value.length}/{max} · 空席随机补齐</small></summary><div className="food-picker-sheet"><div className="food-opponent-grid">{FOOD_NPC_PRESETS.map(p=>{const selected=value.includes(p.id);return <button key={p.id} type="button" aria-pressed={selected} aria-label={`点将${p.name}`} disabled={!selected&&value.length>=max} onClick={()=>onChange(selected?value.filter(id=>id!==p.id):[...value,p.id])} style={{'--food-accent':p.accent} as CSSProperties}><small>NO.{p.number}</small><b>{p.name}</b><span>{p.archetype}</span></button>;})}</div><div className="food-picker-actions"><button type="button" className="text-button" onClick={()=>onChange([])}>清空点将，随机入席</button><button type="button" className="button" onClick={()=>{if(folder.current)folder.current.open=false;}}>确认点将</button></div></div></details>;
}
