import {lazy,Suspense,useState} from 'react';
import FoodPortrait from '../story/FoodPortrait';
import PixelPortrait from '../coldroom/PixelPortrait';
import QualityIdentity from '../story/QualityIdentity';
import {FOOD_NPC_PRESETS,FOOD_PROTAGONIST} from '../story/foodRoster';
import {BACKGROUND_IDS,BACKGROUNDS,getBackgroundPresentation,type BackgroundId} from '../v32/backgrounds';
import type {StoryArtId} from '../story/StorySceneArt';
import type {FoodMood} from './foodMood';
import {TraceBadge,WitnessClips} from '../narrative/TraceFile';
import type {Testimony} from '../narrative/judasCase';

if(typeof document!=='undefined'){void import('./gallery.css');void import('../v48/art.css');}
const StorySceneArt=lazy(()=>import('../story/StorySceneArt'));
export const ART_MOODS=[['idle','常态'],['smug','得意'],['panic','恐慌'],['eliminated','淘汰']] as const;
export const ART_STAGES=[['0','沾泥常态'],['1','微绿高压'],['2','发芽毒化']] as const;
export const ART_SCENES:readonly (readonly [StoryArtId,string])[]=[
 ['prologue_fall','雨夜滚落'],['prologue_coldroom','冷库叫号'],
 ['intermission_first_blood','第一份回执'],['intermission_mid_pressure','顶灯下的绿意'],['intermission_final_eve','最后两席'],
 ['ending_false_victory','开门与手套'],['ending_michelin','餐桌来客'],['ending_solanine','盘中变数'],['ending_dealer','后厨冷链车'],['ending_eliminated','风味处理'],
];
const FOODS=[FOOD_PROTAGONIST,...FOOD_NPC_PRESETS];
type Stage=0|1|2;
export function MoodSwatches({value,onChange}:{value:FoodMood;onChange:(value:FoodMood)=>void}){
 return <div className="riso-mood-switch" role="group" aria-label="绘本微表情">{ART_MOODS.map(([id,label])=><button type="button" key={id} data-art-mood={id} aria-pressed={value===id} onClick={()=>onChange(id)}>{label}</button>)}</div>;
}
export function PotatoStudyControls({stage,quality,onStage,onQuality}:{stage:Stage;quality:BackgroundId;onStage:(value:Stage)=>void;onQuality:(value:BackgroundId)=>void}){
 return <div className="riso-potato-controls"><div role="group" aria-label="NO.09 三阶段进化" className="riso-stage-switch">{ART_STAGES.map(([id,label])=><button type="button" key={id} data-art-stage={id} aria-pressed={stage===Number(id)} onClick={()=>onStage(Number(id) as Stage)}>{label}</button>)}</div><label>品相贴纸<select data-art-quality value={quality} aria-label="NO.09 品相贴纸" onChange={event=>onQuality(event.target.value as BackgroundId)}>{BACKGROUND_IDS.map(id=><option key={id} value={id}>{BACKGROUNDS.find(background=>background.id===id)!.title}</option>)}</select></label></div>;
}

export function FoodStudyCard({food,appearances,eliminations,qualityValue,statements}:{food:{id:string;number:string;name:string;archetype:string;description?:string};appearances:number;eliminations:number;qualityValue?:unknown;statements?:readonly Testimony[]}){
 const [mood,setMood]=useState<FoodMood>('idle'),[stage,setStage]=useState<Stage>(0),[quality,setQuality]=useState<BackgroundId>(()=>getBackgroundPresentation(qualityValue)?.id??'forensic_auditor');
 return <article className="coldroom-food-card riso-food-study" data-food-record={food.id} data-art-food={food.id}>
   <PixelPortrait actorId={food.id} mood={mood} stage={stage} qualityId={food.id==='human'?quality:undefined}/>
   <TraceBadge id={food.id}/><small>NO.{food.number}</small><h3>{food.name}</h3>
   {food.id==='human'?<QualityIdentity value={qualityValue}/>:<p>{food.archetype}</p>}
   <MoodSwatches value={mood} onChange={setMood}/>
   {food.id==='human'&&<PotatoStudyControls stage={stage} quality={quality} onStage={setStage} onQuality={setQuality}/>}
   <p>{food.description??'一颗想回到泥土里的黄皮土豆。'}</p>
   <small>出场 {appearances} · 风味处理 {eliminations}</small><p className="riso-proof-caption">翻看表情校样，留存记录不变。</p>
   <WitnessClips id={food.id} statements={statements}/>
 </article>;
}

/** Art proof sheets are component-local. They never dispatch a game or write a save. */
export default function ArtGallery({onClose}:{onClose:()=>void}){
 const [foodId,setFoodId]=useState('human'),[mood,setMood]=useState<FoodMood>('idle'),[stage,setStage]=useState<Stage>(0),[quality,setQuality]=useState<BackgroundId>('forensic_auditor');
 const [scene,setScene]=useState<StoryArtId|null>(null),[opponentId,setOpponentId]=useState(FOOD_NPC_PRESETS[0]!.id);
 const food=FOODS.find(entry=>entry.id===foodId)??FOOD_PROTAGONIST,opponent=FOOD_NPC_PRESETS.find(entry=>entry.id===opponentId)??FOOD_NPC_PRESETS[0]!;
 return <section className="riso-art-gallery" data-art-gallery="debug" aria-label="表情与绘本鉴赏"><header><div><small>孔版校样 / NO.01–NO.17</small><h3>表情与绘本鉴赏</h3></div><button type="button" data-art-close onClick={onClose}>收起校样 ×</button></header>
  <p className="riso-proof-note">只翻看绘本校样，不改变这一局的表情、阶段、品相或留存记录。</p>
  <label className="riso-food-select">食材<select data-art-food value={foodId} aria-label="鉴赏食材" onChange={event=>{setFoodId(event.target.value);setScene(null);}}>{FOODS.map(entry=><option key={entry.id} value={entry.id}>NO.{entry.number} · {entry.name}</option>)}</select></label>
  <div className="riso-art-character" data-art-proof="portrait"><FoodPortrait actorId={food.id} mood={mood} stage={stage} qualityId={food.id==='human'?quality:undefined}/><span>NO.{food.number} · {food.name}</span></div>
  <MoodSwatches value={mood} onChange={setMood}/>{food.id==='human'&&<PotatoStudyControls stage={stage} quality={quality} onStage={setStage} onQuality={setQuality}/>}
  <h3>十幅绘本分镜</h3><div className="riso-scene-switch" role="group" aria-label="剧情绘本校样">{ART_SCENES.map(([id,title])=><button type="button" key={id} data-art-scene={id} aria-pressed={scene===id} onClick={()=>setScene(id)}>{title}</button>)}</div>
  {scene&&<div className="riso-scene-proof" data-art-proof="scene"><div className="riso-scene-proof-tools"><b>{ART_SCENES.find(([id])=>id===scene)![1]}</b><button type="button" data-art-scene-close onClick={()=>setScene(null)}>合上分镜</button></div>{scene==='intermission_final_eve'&&<label>最后存活对手<select data-art-opponent aria-label="分镜中的最后对手" value={opponentId} onChange={event=>setOpponentId(event.target.value)}>{FOOD_NPC_PRESETS.map(entry=><option key={entry.id} value={entry.id}>NO.{entry.number} · {entry.name}</option>)}</select></label>}<Suspense fallback={<p role="status" className="riso-art-loading">正在摊开这一页…</p>}><StorySceneArt sceneId={scene} potatoStage={stage} opponentId={opponent.id} opponentFoodNumber={opponent.number} opponentName={opponent.name}/></Suspense></div>}
 </section>;
}
