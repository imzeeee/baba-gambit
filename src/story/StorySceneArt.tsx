import {useEffect,useId,useState} from 'react';
import {parseFoodNumber,type PotatoStage} from './FoodPortrait';
import {getFoodPreset} from './foodRoster';
import StoryScenes from '../art/storyScenes';
if(typeof document!=='undefined')void import('../art/scenes.css');

export const STORY_ART_IDS = ['prologue_fall','prologue_coldroom','intermission_first_blood','intermission_mid_pressure','intermission_final_eve','ending_false_victory','ending_michelin','ending_solanine','ending_dealer','ending_eliminated'] as const;
export type StoryArtId = typeof STORY_ART_IDS[number];

export const STORY_ART_LABELS:Record<StoryArtId,string>={
  prologue_fall:'雨夜街面的破塑料袋，黄皮土豆正滑向冒着冷气的铁格栅',
  prologue_coldroom:'暖纸顶灯下贴上 NO.09 特价贴纸的土豆，身后有搅拌机和油锅',
  intermission_first_blood:'红灯亮起，油锅蒸汽掠过工作台，土豆缩在角落',
  intermission_mid_pressure:'过曝白灯下，土豆边缘泛绿，裂口中生出第一点嫩芽',
  intermission_final_eve:'长桌两端只剩两份食材，NO.09 的绿芽直立',
  ending_false_victory:'冷库门向暖光打开，戴白手套的机械臂夹起 NO.09',
  ending_michelin:'白桌布、银刀叉和瓷盘上的土豆，厨师高帽的影子压过餐桌',
  ending_solanine:'翠绿套印强化缺角土豆与直立绿芽，瓷盘后方的高帽厨师扼喉倒下',
  ending_dealer:'冷链货车停在半开的后门外，发芽土豆留在后厨阴影里',
  ending_eliminated:'传送带把失败食材送向沸腾油锅的黑色入口',
};

export interface StorySceneArtProps {
  sceneId: StoryArtId | string;
  potatoStage?:PotatoStage;
  opponentId?:string;
  opponentFoodNumber?:string|number;
  opponentName?:string;
  className?:string;
  decorative?:boolean;
}


/** Optional replacement paths; empty by default, failed images return to native print art. */
export const STORY_ART_OVERRIDES:Partial<Record<StoryArtId,string>>={};

export default function StorySceneArt({sceneId,potatoStage=0,opponentId,opponentFoodNumber,opponentName,className='',decorative=false}:StorySceneArtProps){
 const uid=useId().replaceAll(':',''),known=STORY_ART_IDS.includes(sceneId as StoryArtId)?sceneId as StoryArtId:'prologue_coldroom';
 const opponent=parseFoodNumber(opponentFoodNumber)??parseFoodNumber(getFoodPreset(opponentId??'fresh-lemon')?.number)??17;
 const source=STORY_ART_OVERRIDES[known],[failed,setFailed]=useState(false);useEffect(()=>setFailed(false),[source]);
 const label=STORY_ART_LABELS[known]+(known==='intermission_final_eve'&&opponentName?`，对桌为${opponentName}`:'');
 return <svg className={`story-scene-art riso-story-art scene-${known} ${className}`.trim()} viewBox="0 0 960 480" preserveAspectRatio="xMidYMid meet" role={decorative?undefined:'img'} aria-hidden={decorative||undefined} aria-labelledby={decorative?undefined:`${uid}-title`} data-story-art={known} data-riso-art="story" data-opponent-food={known==='intermission_final_eve'?String(opponent).padStart(2,'0'):undefined}>
  {!decorative&&<title id={`${uid}-title`}>{label}</title>}
  {source&&!failed?<image href={source} x="0" y="0" width="960" height="480" preserveAspectRatio="xMidYMid meet" onError={()=>setFailed(true)}/>:<StoryScenes sceneId={known} stage={potatoStage} opponent={opponent} opponentId={opponentId} uid={uid}/>}
 </svg>;
}
