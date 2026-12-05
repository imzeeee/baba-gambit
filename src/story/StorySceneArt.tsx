import {useId} from 'react';
import {FoodGlyph,parseFoodNumber,type PotatoStage} from './FoodPortrait';
import {getFoodPreset} from './foodRoster';

export const STORY_ART_IDS = ['prologue_fall','prologue_coldroom','intermission_first_blood','intermission_mid_pressure','intermission_final_eve','ending_false_victory','ending_michelin','ending_solanine','ending_dealer','ending_eliminated'] as const;
export type StoryArtId = typeof STORY_ART_IDS[number];

export const STORY_ART_LABELS:Record<StoryArtId,string>={
  prologue_fall:'雨夜街面的破塑料袋，黄皮土豆正滑向冒着冷气的铁格栅',
  prologue_coldroom:'冷库白灯下贴上 NO.09 条码的土豆，身后有搅拌机和油锅',
  intermission_first_blood:'红灯亮起，油锅蒸汽掠过工作台，土豆缩在角落',
  intermission_mid_pressure:'过曝白灯下，土豆边缘泛绿，裂口中生出第一点嫩芽',
  intermission_final_eve:'长桌两端只剩两份食材，NO.09 的绿芽直立',
  ending_false_victory:'冷库门向暖光打开，戴白手套的机械臂夹起 NO.09',
  ending_michelin:'白桌布、银刀叉和瓷盘上的土豆，厨师高帽的影子压过餐桌',
  ending_solanine:'红绿毒光笼住瓷盘，缺角土豆的绿芽直立，厨师倒在背景',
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

function Light({x=480,y=28,width=210,red=false}:{x?:number;y?:number;width?:number;red?:boolean}) {
  return <g className={red?'coldroom-warning-lamp':'coldroom-white-lamp'}>
    <path d={`M${x-width/2-13} ${y-13}h${width+26}v25H${x-width/2-13}Z`} fill="#0b171a" stroke="#849b9a" strokeWidth="3"/>
    <rect x={x-width/2} y={y-4} width={width} height="9" fill={red?'#f56c59':'#e8f7e8'}/>
    <path d={`M${x-width/2} ${y+8} ${x-width*1.5} 414h${width*3}L${x+width/2} ${y+8}Z`} fill={red?'#a14435':'#c8ece3'} opacity={red?'.09':'.07'}/>
    <path d={`M${x-47} 0v${y-13}m94 0V0`} stroke="#34474b" strokeWidth="5"/>
  </g>;
}

function PanelWall(){return <g>
  <path d="M0 0h960v359H0Z" fill="#24383c"/>
  <path d="M0 66h960M0 210h960M0 350h960M155 0v350M390 0v350M625 0v350M860 0v350" fill="none" stroke="#647e7d" strokeWidth="2"/>
  <path d="M0 70h960M0 214h960M159 0v350M394 0v350M629 0v350M864 0v350" fill="none" stroke="#101e24" strokeWidth="6"/>
  {Array.from({length:10},(_,i)=><g key={i} transform={`translate(${58+i*93} 91)`}><path d="M0 0h20m-15 6h25m-21 5h12" stroke="#9cbeb7" opacity=".2" strokeWidth="2"/></g>)}
  <path d="M0 359h960v121H0Z" fill="#14242b"/>
  <path d="M0 480 320 359m640 121L640 359M170 480l230-121m390 121L560 359M0 399h960m-960 49h960" stroke="#415b60" strokeWidth="2" fill="none"/>
  <path d="M0 9h960M0 17h960" stroke="#101e23" strokeWidth="7"/>
  <path d="M45 0v312h93v-88m764-224v287h-58V181" fill="none" stroke="#0c1b22" strokeWidth="14"/>
  <path d="M44 0v312h93m764-312v287h-58" fill="none" stroke="#536d70" strokeWidth="4"/>
</g>}

function Vent({x=779,y=106}:{x?:number;y?:number}){return <g transform={`translate(${x} ${y})`}>
  <rect x="-58" y="-56" width="116" height="112" rx="3" fill="#152a31" stroke="#708985" strokeWidth="5"/>
  <circle r="42" fill="#0b1d26" stroke="#466569" strokeWidth="3"/>
  <path d="M0 0c-12-39 22-43 24-19S8 11 0 0M0 0c37-21 52 8 31 21S-6 13 0 0M0 0c-1 42-34 40-34 15S-9-13 0 0" fill="#536d6c"/>
  <circle r="7" fill="#a5b3a5"/>
  <path d="M-48-43H48m-96 22H48m-96 22H48m-96 22H48m-96 22H48" stroke="#263d44" strokeWidth="3"/>
</g>}

function Stove({x=75,y=250,fryer=true}:{x?:number;y?:number;fryer?:boolean}){return <g transform={`translate(${x} ${y})`}>
  <path d="M0 57h180v93H0Z" fill="#102129" stroke="#6a827e" strokeWidth="4"/>
  <path d="M-9 48h198v17H-9Z" fill="#859a91" stroke="#243e44" strokeWidth="3"/>
  {fryer?<><path d="M13 26h151l-12 27H24Z" fill="#111a1e" stroke="#54695b" strokeWidth="5"/><path d="M23 33h131l-8 14H32Z" fill="#827637"/>{Array.from({length:9},(_,i)=><circle key={i} cx={32+i*14} cy={35+i%2*5} r="3" fill="#d4bc66"/>)}<path d="M129 24V-2h49" fill="none" stroke="#b6c1aa" strokeWidth="6"/><path d="M18 27 3 9m147 17 8-12" stroke="#3d4841" strokeWidth="4"/></>:<><path d="M44 40h86l-8-67H53Z" fill="#70919a" stroke="#0c1b22" strokeWidth="5"/><path d="M54 32h64l-7-49H62Z" fill="#8baca9" opacity=".45"/><path d="m65 19 12-5 12 10 16-15" fill="none" stroke="#24383d" strokeWidth="4"/><path d="M52-29h70v-10H52Z" fill="#192a2c"/><path d="M49 43h80v17H49Z" fill="#263d43"/> <rect x="82" y="46" width="13" height="6" fill="#bb5243"/></>}
  <path d="M16 94h146m-146 24h146M28 150v17m122-17v17" stroke="#435e61" strokeWidth="5"/>
  <circle cx="155" cy="77" r="5" fill="#ae4b39"/>
</g>}

function Steam({x=110,y=232}:{x?:number;y?:number}){return <g className="coldroom-steam" transform={`translate(${x} ${y})`} fill="none" stroke="#b2d4c9" strokeWidth="9" opacity=".17"><path d="M0 56C-30 23 27 16 3-17s-4-44 9-53m28 117c-34-23 24-33 6-58s-5-39 11-58m26 118C56 21 106 12 84-18"/></g>}

function Table({y=326}:{y?:number}){return <g>
  <path d={`m182 ${y} 535-13 174 87H68Z`} fill="#657f80" stroke="#0f242c" strokeWidth="6"/>
  <path d={`m182 ${y} 535-13 150 74H89Z`} fill="#8a9e95"/>
  <path d={`m182 ${y+8} 527-13M115 ${y+60}h700`} stroke="#d4e0c7" opacity=".5" strokeWidth="3"/>
  <path d={`M90 ${y+76}h780v16H90Zm38 16-17 82h25l22-82m635 0 21 82h25l-17-82`} fill="#142a32" stroke="#516e74" strokeWidth="3"/>
  <path d={`m240 ${y+39} 59-2m224 13 95-2m98-13 53-1`} stroke="#465d60" strokeWidth="2"/>
</g>}

function Plate({x=490,y=356}:{x?:number;y?:number}){return <g transform={`translate(${x} ${y})`}>
  <ellipse rx="168" ry="50" fill="#7e9184" opacity=".45" transform="translate(7 10)"/>
  <ellipse rx="168" ry="48" fill="#e1e2c7" stroke="#a5baa7" strokeWidth="3"/>
  <ellipse rx="143" ry="36" fill="none" stroke="#bdc9ab" strokeWidth="3"/>
  <ellipse rx="115" ry="27" fill="#cdd5b7"/>
  <path d="M-159 0c5-22 45-36 70-37m179 1c32 5 61 20 66 35" fill="none" stroke="#fff8de" strokeWidth="4"/>
</g>}

function Chef({collapsed=false}:{collapsed?:boolean}){return <g transform={collapsed?'translate(720 320) rotate(68) scale(.8)':'translate(750 116)'}>
  <path d="M-66 38v-69q-43-44-10-65 16-13 34-3 4-35 39-33 30-2 37 30 26-8 43 14 20 24-16 55v71Z" fill="#b2b8a1" stroke="#1a2b2e" strokeWidth="6"/>
  <path d="M-63 12H58v23H-63Z" fill="#ecedcf"/>
  <path d="M-31 45H31v65l43 26 25 130H-98l23-130 44-26Z" fill="#07161c"/>
  <path d="m-60 130 59 21 56-21 19 137H-76Z" fill="#87958a"/>
  <path d="M-38 51v26m78-25V77m-65 26h52" stroke="#687e75" strokeWidth="4"/>
  <path d="M-8 150v107M24 170v77" stroke="#333f3c" strokeWidth="3"/>
  <path d="M-3 185h5m-5 25h5m-5 25h5" stroke="#d7dcc4" strokeWidth="5"/>
</g>}

export default function StorySceneArt({sceneId,potatoStage=0,opponentId,opponentFoodNumber,opponentName,className='',decorative=false}:StorySceneArtProps){
  const uid=useId().replaceAll(':',''),known=STORY_ART_IDS.includes(sceneId as StoryArtId)?sceneId as StoryArtId:'prologue_coldroom';
  const opponent=parseFoodNumber(opponentFoodNumber)??parseFoodNumber(getFoodPreset(opponentId??'fresh-lemon')?.number)??17;
  const label=STORY_ART_LABELS[known]+(known==='intermission_final_eve'&&opponentName?`，对桌为${opponentName}`:'');
  return <svg className={`story-scene-art scene-${known} ${className}`.trim()} viewBox="0 0 960 480" role={decorative?undefined:'img'} aria-hidden={decorative||undefined} aria-labelledby={decorative?undefined:`${uid}-title`} data-story-art={known} data-opponent-food={known==='intermission_final_eve'?String(opponent).padStart(2,'0'):undefined}>
    {!decorative&&<title id={`${uid}-title`}>{label}</title>}
    <defs>
      <pattern id={`${uid}-grain`} width="13" height="11" patternUnits="userSpaceOnUse"><rect x="1" y="1" width="1" height="2" fill="#b8c9b0" opacity=".18"/><rect x="8" y="7" width="3" height="1" fill="#030c13" opacity=".3"/></pattern>
      <linearGradient id={`${uid}-dark`} x2="0" y2="1"><stop stopColor="#06141c"/><stop offset=".5" stopColor="#273b40"/><stop offset="1" stopColor="#0b1c25"/></linearGradient>
      <radialGradient id={`${uid}-lamp`}><stop stopColor="#e0ffec" stopOpacity=".25"/><stop offset="1" stopColor="#d0f7e8" stopOpacity="0"/></radialGradient>
      <linearGradient id={`${uid}-warm`} x2="0" y2="1"><stop stopColor="#f3dfa1"/><stop offset="1" stopColor="#87743a"/></linearGradient>
      <linearGradient id={`${uid}-poison`}><stop stopColor="#b23931" stopOpacity=".2"/><stop offset=".6" stopColor="#61b657" stopOpacity=".25"/><stop offset="1" stopColor="#173d34" stopOpacity="0"/></linearGradient>
    </defs>
    <rect width="960" height="480" fill={`url(#${uid}-dark)`}/>
    {known==='prologue_fall'?<>
      <path d="M0 0h960v350H0Z" fill="#0b1820"/><path d="m0 183 960-79v295L0 480Z" fill="#28383a"/>
      <path d="m0 285 960-81m-960 44 960-80m-960 219 960-81" stroke="#6c8687" strokeWidth="2" opacity=".35"/>
      <path d="m570 198 326-23 37 188-343 27Z" fill="#07141c" stroke="#829894" strokeWidth="8"/>
      {Array.from({length:10},(_,i)=><path key={i} d={`m${588+i*32} ${197-i*2.4} 20 175`} stroke="#536e74" strokeWidth="9"/>)}
      <path d="M580 200 899 179m-310 202 334-27" stroke="#aec2b7" strokeWidth="3"/>
      <path d="m44 120 47 2 13-38 43-7 30 24 97-14 56 54-17 113-73 22-31-38-57-8-54-24Z" fill="#aec6be" opacity=".36" stroke="#b9d3c7" strokeWidth="2"/>
      <path d="m97 124 38-20 25 11m31-20 35 37 45-27m-161 61 83 48 87-34m-113 15-23 28" fill="none" stroke="#d8e4cb" opacity=".3" strokeWidth="3"/>
      <g transform="translate(312 247) rotate(24 80 85) scale(1.15)"><FoodGlyph number={9} stage={0} emotion="sweat" badge={false}/></g>
      <path d="m271 335 23 1m-48 20 43 4m-21 17 31 5" stroke="#9db4a4" strokeWidth="3"/>
      <g className="coldroom-steam"><path d="M693 314c-42-42 48-73 9-116s-16-69 10-85m59 186c-26-42 33-54 6-89s-4-63 20-78m58 174c-32-23 32-53 4-78" fill="none" stroke="#c4e9db" strokeWidth="24" opacity=".12"/></g>
      {Array.from({length:43},(_,i)=><path key={i} d={`M${i*25-40} ${i*31%370}l-18 48`} stroke="#9ab7be" strokeWidth="2" opacity=".35"/>)}
      <path d="M33 427 197 411m431 32 261-20M290 194l156-11" stroke="#9bb8b1" strokeWidth="3" opacity=".4"/>
    </>:known==='ending_false_victory'?<>
      <PanelWall/><path d="M263 19h428v414H263Z" fill="#13262d" stroke="#97aaa1" strokeWidth="12"/>
      <path d="M278 31h397v392H278Z" fill={`url(#${uid}-warm)`}/>
      <path d="m279 32 98 38v323l-98 29Z" fill="#42616a" stroke="#b2beb0" strokeWidth="5"/><path d="m675 31-99 39v323l99 30Z" fill="#48656a" stroke="#b2beb0" strokeWidth="5"/>
      <path d="M296 114h54m-54 8h54m-54 8h54m-54 8h54m252-24h54m-54 8h54m-54 8h54m-54 8h54" stroke="#1b323b" strokeWidth="4"/>
      <path d="m378 423-101 57h405l-106-57" fill="#c3b774" opacity=".5"/>
      <path d="M871 0v143l-92 43-61 106" fill="none" stroke="#132a32" strokeWidth="39"/><path d="M871 0v143l-92 43-61 106" fill="none" stroke="#718a84" strokeWidth="23"/><circle cx="870" cy="141" r="25" fill="#4f7476" stroke="#b2c6b6" strokeWidth="5"/><circle cx="779" cy="186" r="22" fill="#233f48" stroke="#9ab4ae" strokeWidth="5"/>
      <g transform="translate(345 202) scale(1.48)"><FoodGlyph number={9} stage={potatoStage}/></g>
      <path d="m722 277-28-21-33 9-27 24-27 3-5 16 31 11 31-17 24 12 20-11 11-3Z" fill="#e7ead5" stroke="#738d88" strokeWidth="4"/>
      <path d="m653 286 20 1 14 12m-41-3 23 2m-11 7 13 4" stroke="#99b1a7" strokeWidth="3"/>
      <path d="M299 448h363" stroke="#ebefc5" strokeWidth="3"/><Light x={479} width={150}/>
    </>:known==='ending_michelin'||known==='ending_solanine'?<>
      <path d="M0 0h960v480H0Z" fill={known==='ending_solanine'?'#152a29':'#152329'}/>
      <path d="M15 0v250m56-250v250m817-250v250m56-250v250" stroke="#6b7766" strokeWidth="3"/>
      <path d="M0 270 960 246v234H0Z" fill="#b6bfa5"/><path d="m0 314 960-17v183H0Z" fill="#d7dbc0"/>
      <path d="m110 301 6 179m742-195-26 195m-626-177 7 177m466-182-9 182" stroke="#93a78f" strokeWidth="3"/>
      <Chef collapsed={known==='ending_solanine'}/><Plate/>
      <g transform="translate(369 190) scale(1.4)"><FoodGlyph number={9} stage={known==='ending_solanine'?2:potatoStage} emotion={known==='ending_solanine'?'smirk':'sweat'}/></g>
      {known==='ending_solanine'&&<><path d="m435 303 22-16 16 7-5 24-23 4Z" fill="#274830"/><path d="m440 303 17-10 10 4-5 16-16 3Z" fill="#73a34b"/><rect width="960" height="480" fill={`url(#${uid}-poison)`}/><path className="coldroom-poison-fume" d="M394 297c-27-47 49-44 14-96m177 94c38-41-36-59-6-100m-89 34c-24-35 33-47 3-91" fill="none" stroke="#80ae55" strokeWidth="12" opacity=".3"/></>}
      <path d="M213 318v100m-14-104v31q15 21 28 0v-31m-21 0v31m14-31v31M768 316l-11 103 11 4 6-106q-1-21-6-1" fill="none" stroke="#687d79" strokeWidth="6"/>
      <path d="M210 318v95m558-95-8 95" stroke="#e9eed4" strokeWidth="2"/><path d="M420 46h170" stroke="#d3ddbf" strokeWidth="4"/>
      <Light x={487} width={215}/>
    </>:known==='ending_dealer'?<>
      <path d="M0 0h960v480H0Z" fill="#07161e"/>
      <path d="M0 0h264l134 88v238L0 480Zm960 0H736L602 88v238l358 154Z" fill="#233c41" stroke="#6b8581" strokeWidth="3"/>
      <path d="M264 0v391m-118-391v435m590-435v391m128-391v435M0 137l398 42m204 0 358-42M0 297l398-14m204 0 358 14" stroke="#415c61" strokeWidth="3"/>
      <path d="M389 79h232v302H389Z" fill="#7f9c94" stroke="#a7c5b7" strokeWidth="6"/><path d="M403 92h203v275H403Z" fill="#142831"/>
      <path d="m405 93 69 18v242l-69 12Z" fill="#536b67" opacity=".8" stroke="#91ada4" strokeWidth="3"/>
      <path d="m413 104 48 14v214l-48 17Z" fill="#799e9a" opacity=".2"/>
      <path d="M476 209h125v114H476Z" fill="#bcc3aa" stroke="#263e43" strokeWidth="5"/><path d="M484 221h109v85H484Z" fill="#16292d"/>
      <path d="m486 221 31 8v77l-31-1m105-84-28 9v76l28-1" fill="#728a7e" stroke="#c0cfb6" strokeWidth="3"/>
      <path d="M476 323h128v15H476Z" fill="#31484c"/><rect x="484" y="316" width="15" height="9" fill="#f65b47"/><rect x="581" y="316" width="15" height="9" fill="#f65b47"/><circle cx="496" cy="341" r="12" fill="#020c10"/><circle cx="583" cy="341" r="12" fill="#020c10"/>
      <path d="m389 381-94 99h403l-77-99" fill="#36574f"/><path d="m492 338-20 75m117-75 40 75" stroke="#d64e3e" strokeWidth="17" opacity=".12"/>
      <path d="M22 100v226h164v-49H99V100M846 48v232h114" fill="none" stroke="#091d26" strokeWidth="30"/><path d="M24 100v226h162m660-278v232h114" fill="none" stroke="#506d6e" strokeWidth="7"/>
      <g transform="translate(85 208) scale(1.6)"><FoodGlyph number={9} stage={2} emotion="smirk"/></g>
      <path d="m313 480 96-61 19 61" fill="#000b12" opacity=".7"/><Light x={504} y={35} width={132}/>
    </>:known==='ending_eliminated'?<>
      <PanelWall/><Light x={670} width={150} red/>
      <path d="M425 173h535v257H425Z" fill="#08161b" stroke="#536c6b" strokeWidth="8"/>
      <path d="m458 189 442 1-28 208H444Z" fill="#111b20"/>
      <path d="M487 325h365l-9 64H472Z" fill="#776c2f"/>
      {Array.from({length:22},(_,i)=><circle key={i} cx={482+i*17} cy={344+(i%3)*12} r={4+i%3} fill="#d2b451" opacity=".7"/>)}
      <path d="M13 319h541v82H13Z" fill="#345258" stroke="#8b9b83" strokeWidth="5"/>
      {Array.from({length:15},(_,i)=><path key={i} d={`m${i*37} 321 30 77`} stroke="#0a1c24" strokeWidth="12"/>)}
      <g transform="translate(302 172) rotate(17 80 88) scale(1.15)"><FoodGlyph number={9} stage={potatoStage} emotion="sweat"/></g>
      <path d="M115 401v79m289-79v79" stroke="#152d36" strokeWidth="18"/>
      <Steam x={608} y={279}/><Steam x={753} y={229}/>
      <g transform="translate(765 110)"><path d="m0-38 45 79H-45Z" fill="#caad48" stroke="#1e2a27" strokeWidth="4"/><path d="M0-14v25m0 8v7" stroke="#1f302c" strokeWidth="6"/></g>
      <path d="M441 427h468" stroke="#a86438" strokeWidth="5"/>
    </>:<>
      <PanelWall/><Vent/>
      {known==='prologue_coldroom'&&<><Stove fryer={false} x={72} y={235}/><Stove x={724} y={259}/><Steam x={773} y={239}/><Table y={338}/><Light/><g transform="translate(365 154) scale(1.52)"><FoodGlyph number={9} stage={0} emotion="sweat"/></g><path d="M313 373h-75m417-2h70" stroke="#435c5b" strokeWidth="3"/><path d="M286 99h82v27h-82Z" fill="#d3ddc2"/><text x="327" y="118" textAnchor="middle" fill="#243837" fontFamily="monospace" fontSize="17">09 / 17</text></>}
      {known==='intermission_first_blood'&&<><Light x={268} width={132} red/><Stove x={512} y={246}/><Steam x={544} y={220}/><path d="M40 294h355v18H40m19 0v129m310-129v129" fill="none" stroke="#647e7c" strokeWidth="8"/><path d="m48 296 327-8" stroke="#b4c4af" strokeWidth="3"/><path d="M764 227h135v159H764Z" fill="#152e35" stroke="#516f70" strokeWidth="4"/><path d="M776 238h111v121H776Z" fill="#101f29"/><path d="M796 392h86" stroke="#435e60" strokeWidth="8"/><g transform="translate(130 280) rotate(-8 80 80) scale(1.05)"><FoodGlyph number={9} stage={potatoStage} emotion="sweat"/></g><path d="m62 424 18-7 15 5 17-7 22 8" fill="none" stroke="#615f3b" strokeWidth="5"/><path d="M0 0h960v480H0Z" fill="#9c392b" opacity=".06"/></>}
      {known==='intermission_mid_pressure'&&<><Light x={481} width={305}/><ellipse cx="478" cy="246" rx="276" ry="239" fill={`url(#${uid}-lamp)`}/><Table y={338}/><g transform="translate(323 93) scale(1.95)"><FoodGlyph number={9} stage={1} emotion="tilt"/></g><path d="M282 214h-44v94h44m395-96h44v94h-44" stroke="#d4e8cf" strokeWidth="3" fill="none"/><path d="M242 201v-20m-12 10h24m461 119v20m-12-10h24" stroke="#99b7aa" strokeWidth="2"/><path d="m593 154 75-42h47" fill="none" stroke="#a6c3b0" strokeWidth="2"/><rect x="680" y="93" width="84" height="21" fill="#7a984d" opacity=".8"/></>}
      {known==='intermission_final_eve'&&<><Light x={482} width={240}/><path d="M80 94h140v174H80m660-174h140v174H740" fill="#142b32" stroke="#536e70" strokeWidth="4"/><Table y={327}/><g transform="translate(160 157) scale(1.33)"><FoodGlyph number={9} stage={2} emotion="smirk"/></g><g transform="translate(583 156) scale(1.33)" data-final-opponent={opponentId??String(opponent)}><FoodGlyph number={opponent} emotion="calm"/></g><path d="M442 329h75v21h-75Z" fill="#d3d9bd" stroke="#304748" strokeWidth="2"/><path d="M449 336h60m-60 5h60" stroke="#526c5a" strokeWidth="2"/><path d="M474 139v145m8-145v145" stroke="#c5e6d7" strokeWidth="1" opacity=".12"/><path d="m375 389 58-16m112 0 61 16" stroke="#5b7270" strokeWidth="3"/></>}
    </>}
    <rect width="960" height="480" fill={`url(#${uid}-grain)`} pointerEvents="none"/>
    <path d="M0 0h960v480H0Z" fill="none" stroke="#07151c" strokeWidth="12" pointerEvents="none"/>
    <path d="M16 16h25m-25 0v25m903-25h25v25M16 439v25h25m878 0h25v-25" fill="none" stroke="#9cbdb3" strokeWidth="2" opacity=".45" pointerEvents="none"/>
  </svg>;
}
