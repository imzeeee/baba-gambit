import {lazy,Suspense,useEffect,useId,useState} from 'react';
import {parseFoodNumber,type PotatoStage} from './FoodPortrait';
import {getFoodPreset} from './foodRoster';
import StoryScenes from '../art/storyScenes';
import {pixelStorySource} from '../v48/artAssets';
import {SPRITE_ASSETS,assetUrl} from '../coldroom/pixelAssets';
import {storyImagePlacement,finalStorySeat} from '../v48/storyArtLayout';
if(typeof document!=='undefined')void import('../art/scenes.css');
if(typeof document!=='undefined')void import('../v48/art.css');

export const STORY_ART_IDS = ['prologue_fall','prologue_coldroom','intermission_first_blood','intermission_mid_pressure','intermission_final_eve','ending_false_victory','ending_michelin','ending_solanine','ending_dealer','ending_eliminated'] as const;
export const HIDDEN_STORY_ART_IDS=['ending_uprising_riot','ending_uprising_escape','ending_root_rejected','ending_root_sprout','ending_speedrun_fries'] as const;
export const ALL_STORY_ART_IDS=[...STORY_ART_IDS,...HIDDEN_STORY_ART_IDS] as const;
export type StoryArtId = typeof ALL_STORY_ART_IDS[number];
const HIDDEN_ART={
 ending_uprising_riot:lazy(()=>import('../art/hidden/UprisingRiot')),
 ending_uprising_escape:lazy(()=>import('../art/hidden/UprisingEscape')),
 ending_root_rejected:lazy(()=>import('../art/hidden/RootRejected')),
 ending_root_sprout:lazy(()=>import('../art/hidden/RootSprout')),
 ending_speedrun_fries:lazy(()=>import('../art/hidden/SpeedrunFries')),
} as const;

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
  ending_uprising_riot:'后厨推车翻倒，白萝卜挥勺、辣椒喷雾、大蒜熏眼、榴莲撞停榨汁机，食材伙伴一起反水',
  ending_uprising_escape:'夜色田野公路上的冷链货车敞开后门，NO.09 和白萝卜、嫩豆腐、老姜、朝天椒挤在温暖车尾',
  ending_root_rejected:'高帽主厨举放大镜嫌弃地检查盘中淡定的土豆，摆手将普通泥疙瘩退下工作台',
  ending_root_sprout:'木橱柜阴影里斜照进一束暖阳，NO.09 安靠潮湿泥土，舒展健康的翠绿新芽',
  ending_speedrun_fries:'复古美食奖状中戴小皇冠的金黄薯条，盖着零压力原味薯条金奖红章，主厨落泪竖拇指',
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
 const uid=useId().replaceAll(':',''),known=ALL_STORY_ART_IDS.includes(sceneId as StoryArtId)?sceneId as StoryArtId:'prologue_coldroom';
 const HiddenArt=known in HIDDEN_ART?HIDDEN_ART[known as keyof typeof HIDDEN_ART]:null;
 const opponent=parseFoodNumber(opponentFoodNumber)??parseFoodNumber(getFoodPreset(opponentId??'fresh-lemon')?.number)??17;
 const source=STORY_ART_OVERRIDES[known]??pixelStorySource(known),[failed,setFailed]=useState(false),[ready,setReady]=useState(false);useEffect(()=>{setFailed(false);setReady(false);},[source]);
 const placement=storyImagePlacement(STORY_ART_OVERRIDES[known]?'':known),humanSeat=finalStorySeat(SPRITE_ASSETS['09'],'human');
 const opponentAsset=SPRITE_ASSETS[String(opponent).padStart(2,'0') as keyof typeof SPRITE_ASSETS],opponentSeat=finalStorySeat(opponentAsset,'opponent');
 const label=STORY_ART_LABELS[known]+(known==='intermission_final_eve'&&opponentName?`，对桌为${opponentName}`:'');
 return <svg className={`story-scene-art riso-story-art scene-${known} ${className}`.trim()} viewBox="0 0 960 480" preserveAspectRatio="xMidYMid meet" role={decorative?undefined:'img'} aria-hidden={decorative||undefined} aria-labelledby={decorative?undefined:`${uid}-title`} data-story-art={known} data-riso-art="story" data-story-pixel-state={source?(failed?'failed':ready?'ready':'loading'):'native'} data-opponent-food={known==='intermission_final_eve'?String(opponent).padStart(2,'0'):undefined}>
  {!decorative&&<title id={`${uid}-title`}>{label}</title>}
  <g data-story-native-fallback visibility={source&&!failed?'hidden':undefined}>{HiddenArt?<Suspense fallback={<g data-riso-loading="hidden"><path d="M0 0L960 0L960 480L0 480Z" fill="var(--paper-card)"/></g>}><HiddenArt uid={uid}/></Suspense>:<StoryScenes sceneId={known} stage={potatoStage} opponent={opponent} opponentId={opponentId} uid={uid}/>}</g>
  {source&&!failed&&<g clipPath={`url(#${uid}-pixel-window)`} data-story-pixel-viewport>
   <defs><clipPath id={`${uid}-pixel-window`}><path d="M0 0H960V480H0Z"/></clipPath></defs>
   <path data-story-pixel-background d="M0 0H960V480H0Z" fill="#110e09"/>
   <image className="v48-story-pixel" data-story-pixel={known} data-pixel-ready={ready} data-story-crop={JSON.stringify(placement.crop)} href={source} x={placement.x} y={placement.y} width={placement.width} height={placement.height} preserveAspectRatio="none" onLoad={()=>setReady(true)} onError={()=>{setFailed(true);setReady(false);}}/>
   {ready&&known==='intermission_final_eve'&&<g data-pixel-final-opponent={String(opponent).padStart(2,'0')}>
    <path d="M25 452H143L153 456L143 461H25L15 456Z M817 452H935L945 456L935 461H817L807 456Z" fill="#110e09" opacity=".6"/>
    <image data-pixel-seat="human" data-foot-x={humanSeat.baselineX} data-foot-y={humanSeat.baselineY} href={assetUrl(SPRITE_ASSETS['09'].path)} x={humanSeat.x} y={humanSeat.y} width={humanSeat.width} height={humanSeat.height} preserveAspectRatio="none"/>
    {potatoStage>0&&<g data-pixel-potato-stage={potatoStage} transform={`translate(${humanSeat.x} ${humanSeat.y}) scale(${humanSeat.width/160} ${humanSeat.height/190})`}>
     <path d={potatoStage===2?'M79 7V-9H68V-18H60V-25H70V-20H82V-8H86V-21H97V-28H111V-20H103V-13H92V7Z':'M45 56H63V50H79V56H86V66H74V72H53V66H45Z'} fill="#759c46" opacity={potatoStage===2?1:.45} stroke={potatoStage===2?'#2b241e':'none'} strokeWidth="2"/>
    </g>}
    <image data-pixel-seat="opponent" data-foot-x={opponentSeat.baselineX} data-foot-y={opponentSeat.baselineY} href={assetUrl(opponentAsset.path)} x={opponentSeat.x} y={opponentSeat.y} width={opponentSeat.width} height={opponentSeat.height} preserveAspectRatio="none"/>
    <text x="84" y="475" textAnchor="middle" fontSize="10" fontFamily="var(--font-mono)" fill="#f5ede0">NO.09</text>
    <text x="876" y="475" textAnchor="middle" fontSize="10" fontFamily="var(--font-mono)" fill="#f5ede0">NO.{String(opponent).padStart(2,'0')} · {opponentName??'最后一席'}</text>
   </g>}
  </g>}
 </svg>;
}
