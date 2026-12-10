import {BLUE,GREEN,INK,PAPER,POISON,RED,STOCK,TINT,YELLOW,RisoDot,RisoLine,RisoShape} from './risoArt';
import type {FoodNumber,PotatoStage} from '../story/FoodPortrait';
import type {FoodMood} from './foodMood';
const ONION=`color-mix(in srgb,${RED} 48%,${BLUE})`;
export const FOOD_CONTOURS:Record<FoodNumber,string>={
 1:'M34 57C30 43 45 31 63 32C82 28 105 30 122 43C136 53 139 78 132 98C133 116 116 129 93 131C70 136 39 126 29 111C21 96 29 74 34 57Z',
 2:'M37 48Q31 34 46 32Q54 19 68 29Q79 16 91 26Q109 19 116 35Q133 37 128 52Q145 62 133 76Q140 92 128 99Q131 117 114 120Q103 138 87 129Q70 142 59 129Q38 134 36 116Q19 108 28 92Q16 78 27 65Q21 53 37 48Z',
 3:'M67 39C69 28 64 25 68 17Q75 22 80 14Q86 22 90 17C89 29 98 40 110 50C141 77 135 115 111 127C94 140 57 135 39 124C13 101 30 70 51 53Q60 46 67 39Z',
 4:'M72 46C88 30 111 34 122 50C145 84 97 120 62 130Q36 142 21 132C54 115 57 94 60 73Q58 56 72 46Z',
 5:'M57 48C68 38 98 39 108 56C124 80 102 112 89 132Q82 148 76 145C81 129 60 117 50 96C37 75 42 59 57 48Z',
 6:'M56 48Q43 48 38 32C34 21 19 22 16 35Q10 48 26 59L45 73Q30 80 33 94C32 108 45 118 58 110L74 98Q80 116 93 123C108 131 125 122 120 107Q119 94 104 87L120 68Q131 55 118 45C109 39 102 46 93 54L80 65Q74 53 79 40C84 23 70 11 59 22Q46 31 56 48Z',
 7:'M79 24C60 21 36 58 30 87C21 118 45 139 78 139C112 142 135 124 130 95C126 65 103 26 79 24Z',
 8:'M30 73Q13 50 14 64L20 86Q9 111 22 104L36 95C68 118 121 119 145 87C127 53 76 48 38 73Q35 74 30 73Z',
 9:'M48 43C68 25 100 28 117 47C135 65 137 92 125 112C118 136 86 143 63 132C37 131 24 110 27 87C23 69 35 49 48 43Z',
 10:'M64 53C67 40 91 37 100 52Q114 76 103 105C100 122 86 138 76 136Q52 127 53 105C46 88 54 64 64 53Z',
 11:'M71 26Q82 15 94 28Q106 29 107 43Q121 47 114 61Q126 71 116 83Q125 97 113 108Q116 123 102 127Q92 147 79 140Q67 147 59 132Q43 129 45 115Q33 104 43 91Q32 78 41 65Q35 50 49 43Q51 29 63 32Q64 23 71 26Z',
 12:'M74 43Q66 27 72 16Q80 11 87 16Q91 32 86 43C113 46 130 68 128 95C136 119 114 137 82 137C50 140 28 126 30 100C25 76 42 50 63 47Q68 44 74 43Z',
 13:'M75 29Q81 16 89 29Q100 17 106 34Q123 24 122 44Q140 40 131 59Q149 65 136 79Q150 94 131 101Q141 119 120 119Q120 140 103 132Q94 149 81 138Q65 150 60 134Q40 142 41 123Q21 126 29 108Q10 99 25 85Q9 73 27 64Q17 47 37 46Q34 26 53 35Q61 19 75 29Z',
 14:'M29 54C44 48 87 37 107 39Q125 47 134 60C136 83 131 113 126 128Q86 143 50 141C36 137 24 123 24 111Q23 78 29 54Z',
 15:'M28 65C45 56 83 40 106 35Q115 40 117 53L138 110Q133 123 115 126L56 143Q31 135 25 120C22 102 24 77 28 65Z',
 16:'M77 31C109 27 139 47 144 76C150 102 127 129 99 138C66 151 33 133 21 110C4 82 17 54 43 40Q60 32 77 31Z',
 17:'M24 74Q26 53 48 46C65 25 91 28 111 40Q130 47 133 66L146 78Q148 84 137 92C130 116 106 137 80 135C57 140 34 124 27 105L14 92Q7 84 24 74Z',
};
const COLORS:Record<FoodNumber,string>={1:TINT(RED,67),2:TINT(INK,85),3:TINT(ONION,53),4:RED,5:PAPER,6:TINT(YELLOW,65),7:PAPER,8:TINT(BLUE,24),9:TINT(YELLOW,74),10:TINT(RED,78),11:TINT(GREEN,75),12:STOCK,13:TINT(GREEN,46),14:PAPER,15:TINT(YELLOW,45),16:TINT(YELLOW,26),17:YELLOW};
export function FoodBody({number,stage,mood}:{number:FoodNumber;stage:PotatoStage;mood:FoodMood}){
 return <g className="riso-food-body" data-riso-body={number}>
  {/* The grounding is a handful of pencil marks, never a floating blurred oval. */}
  <RisoLine d="M40 140Q51 136 61 139M54 145Q78 141 100 143M104 140Q119 137 129 141" stroke="var(--ink-line)"/>
  {number===5&&<g data-food-feature="two-leaves"><RisoShape d="M76 49C42 40 32 13 43 10C67 10 77 29 76 49Z" fill={GREEN}/><RisoShape d="M80 49C82 22 103 6 114 14C119 26 102 45 80 49Z" fill={GREEN}/><RisoLine d="M77 46Q61 25 44 14M81 45Q92 27 110 17"/></g>}
  {number===4&&<RisoShape d="M86 43C76 24 90 11 109 14Q113 23 101 23Q90 27 95 40Z" fill={GREEN}/>}
  {number===12&&<RisoShape d="M72 48Q66 30 73 16Q80 8 87 16Q92 34 85 48Z" fill={PAPER}/>}
  {number===10&&<g data-food-feature="raised-claws"><RisoShape d="M62 73C39 74 36 52 28 49Q10 53 9 36Q4 19 17 14L25 35Q31 23 32 13C49 18 51 34 43 43Q51 48 66 59Z" fill={RED}/><RisoShape d="M97 67Q115 56 118 42C106 35 108 15 121 10L125 31Q132 27 137 16C153 28 151 45 136 49C133 67 120 80 104 82Z" fill={RED}/><RisoLine d="M66 100Q47 108 37 116M63 113Q51 122 47 130M102 101Q120 106 130 116M98 116Q110 122 116 134M70 47Q65 28 54 20M87 45Q92 25 103 19"/></g>}
  <RisoShape d={FOOD_CONTOURS[number]} fill={COLORS[number]}/>
  {number===1&&<g data-food-feature="marbling"><RisoLine d="M39 53Q55 67 62 43M56 76Q77 65 86 37M35 92Q55 84 69 101Q89 108 109 85Q120 73 130 76M46 118Q58 100 67 102M91 127Q87 110 104 103M102 42Q107 58 122 55" stroke={PAPER} width={3.4}/><RisoLine d="M38 59Q40 67 35 74M116 112Q124 104 126 94" stroke={PAPER}/></g>}
  {number===2&&<g data-food-feature="truffle-ridges">{Array.from({length:18},(_,i)=>{const x=37+(i*31%88),y=38+(i*19%83);return <RisoLine key={i} d={`M${x} ${y}q4-5 9 0q4 4 0 8`} stroke={TINT(PAPER,30)} width={1.3}/>;})}</g>}
  {number===3&&<g data-food-feature="onion-layers"><RisoLine d="M71 38C47 61 38 95 59 123M81 31C63 60 57 101 77 132M88 37C114 61 126 99 101 128M91 49Q103 94 91 128" stroke={PAPER} width={2.1}/></g>}
  {number===4&&<><RisoLine d="M79 47Q62 62 69 82M52 115Q48 124 40 126" stroke={PAPER}/><g data-food-feature="anger-steam"><RisoLine d="M122 25Q132 18 126 10Q123 6 129 2M138 35Q148 28 143 19" stroke={RED}/></g></>}
  {number===5&&<RisoLine d="M56 63Q63 66 69 64M91 67Q99 68 105 65M55 88Q63 90 68 88M86 107Q93 108 96 104M79 130Q84 136 79 144" stroke={TINT(INK,43)}/>}
  {number===6&&<g data-food-feature="ginger-knots"><RisoLine d="M22 37Q25 45 33 46M45 49Q50 57 56 58M59 27Q65 34 65 43M39 94Q45 95 51 90M101 51Q106 60 114 60M100 103Q104 111 113 111" stroke={PAPER} width={3}/><RisoLine d="M31 53Q33 48 37 47M61 66Q62 71 59 76M82 99Q88 96 92 99"/></g>}
  {number===7&&<><RisoLine d="M61 37C45 48 34 69 35 87M45 120Q53 129 65 130" stroke={STOCK} width={4}/>{mood==='panic'&&<RisoLine className="food-egg-crack" d="M95 32Q91 41 86 47L94 53L85 61L91 66"/>}</>}
  {number===8&&<g data-food-feature="silver-spine"><RisoShape d="M44 73Q73 48 112 62Q131 67 140 84C116 71 80 70 50 86Z" fill={TINT(BLUE,65)} strokeWidth={1.45}/><RisoShape d="M64 61Q70 45 78 48Q83 55 91 59Z" fill={BLUE} strokeWidth={1.45}/><RisoLine d="M65 103Q77 111 93 112M49 85Q70 76 91 77M49 91Q66 84 88 86M105 69Q96 88 108 104" stroke={BLUE}/></g>}
  {number===9&&<><g data-food-feature="earth-speckles"><RisoDot x={45} y={63} size={2.7} fill={TINT(INK,75)}/><RisoDot x={109} y={103} size={3.3} fill={TINT(INK,75)}/><RisoDot x={63} y={119} size={2} fill={INK}/><RisoLine d="M100 47Q104 43 107 48M40 106Q43 111 47 109"/></g>{stage>0&&<g data-food-feature="green-overprint"><RisoShape d="M29 87Q40 75 47 87Q44 105 60 119Q45 125 36 115Q25 104 29 87Z" fill={TINT(GREEN,65)} strokeWidth={1.45}/><RisoShape d="M104 42Q117 43 124 63Q129 77 119 82Q108 70 107 59Z" fill={TINT(GREEN,70)} strokeWidth={1.45}/></g>}{stage>0&&<g className="potato-riso-sprout" data-food-feature={stage===2?'upright-sprout':'bud'}><RisoShape d={stage===2?'M77 37C78 24 73 10 80 7Q85 4 89 9C91 16 85 28 88 35Z':'M79 36Q75 24 82 21Q91 20 88 35Z'} fill={stage===2?POISON:GREEN} strokeWidth={1.45}/>{stage===2&&<><RisoShape d="M81 19C68 21 57 12 60 6C71 2 83 8 81 19Z" fill={GREEN} strokeWidth={1.45}/><RisoShape d="M87 17C90 3 105-1 111 7C112 15 99 23 87 17Z" fill={POISON} strokeWidth={1.45}/></>}</g>}</>}
  {number===10&&<RisoLine d="M58 69Q79 75 104 67M56 85Q79 92 106 83M58 104Q80 110 100 103M66 120Q79 125 92 119" stroke={PAPER} width={2.4}/>}
  {number===11&&<g data-food-feature="bitter-ridges"><RisoLine d="M70 29C51 60 51 107 73 134M87 29C110 58 109 109 88 137" stroke={TINT(YELLOW,65)} width={2.3}/>{Array.from({length:15},(_,i)=><RisoDot key={i} x={49+i%4*18} y={44+Math.floor(i/4)*24} size={2.8} fill={TINT(GREEN,92)}/>)}</g>}
  {number===12&&<><RisoLine d="M73 48C45 70 45 108 62 132M87 47C112 68 119 111 101 133M80 50C73 80 74 114 81 135" stroke={TINT(INK,42)}/><g data-food-feature="folded-arms"><RisoLine d="M43 104Q60 94 81 111Q100 96 119 104M47 105Q66 120 85 111Q104 116 114 107" width={2.4}/><RisoLine d="M18 61Q13 65 18 69Q22 73 17 78M141 65Q148 68 142 73" stroke={BLUE}/></g></>}
  {number===13&&<g data-food-feature="durian-spikes">{Array.from({length:18},(_,i)=>{const x=39+(i*29%84),y=42+(i*23%78);return <RisoShape key={i} d={`M${x} ${y+6}Q${x+3} ${y-5} ${x+6} ${y-5}Q${x+10} ${y+1} ${x+12} ${y+8}Q${x+6} ${y+5} ${x} ${y+6}Z`} fill={TINT(YELLOW,62)} strokeWidth={1.3}/>;})}<RisoShape d="M81 28Q77 14 87 9Q98 8 98 17L90 30Z" fill={STOCK} strokeWidth={1.45}/></g>}
  {number===14&&<><RisoLine d="M30 54Q45 68 56 77C76 72 110 66 132 60M56 77Q52 111 50 139M35 58Q73 44 105 45" stroke={TINT(BLUE,55)}/><RisoLine className="food-tofu-wobble" d="M15 70Q11 79 15 88M142 92Q149 101 143 110" stroke={BLUE}/><RisoDot x={118} y={113} fill={STOCK}/><RisoDot x={68} y={128} fill={STOCK}/></>}
  {number===15&&<g data-food-feature="blue-veins"><RisoLine d="M34 67Q46 76 40 89Q50 92 48 106L58 112M73 50Q67 69 83 75L74 96Q92 99 86 116M106 48Q99 65 110 76Q101 87 118 94M64 120Q73 122 72 132" stroke={BLUE} width={2.2}/><RisoLine d="M55 77Q58 80 59 87M91 48Q94 52 94 58M113 106Q118 109 119 115" stroke={GREEN}/></g>}
  {number===16&&<g data-food-feature="nine-holes">{[[78,78,10],[48,53,8],[78,45,8],[109,56,8],[120,84,8],[107,111,9],[76,121,9],[43,111,8],[33,80,8]].map(([x,y,r],i)=><RisoShape key={i} data-lotus-hole={i+1} d={`M${x!-r!} ${y!}C${x!-r!-2} ${y!-r!} ${x!+r!-2} ${y!-r!-3} ${x!+r!} ${y!-1}C${x!+r!+3} ${y!+r!} ${x!-r!+2} ${y!+r!+2} ${x!-r!} ${y!}Z`} fill={TINT(INK,71)} strokeWidth={1.3}/>)}<RisoLine d="M25 104Q34 126 62 133M114 39Q131 49 137 65" stroke={PAPER} width={2}/></g>}
  {number===17&&<><RisoShape d="M88 35C92 18 113 13 121 23Q112 42 95 41Z" fill={GREEN} strokeWidth={1.45}/><RisoLine d="M92 35Q103 28 115 26M34 72Q39 57 51 54M112 113Q105 125 90 128"/><g data-food-feature="lemon-pores">{Array.from({length:13},(_,i)=><RisoDot key={i} x={40+i*19%79} y={50+i*31%72} size={.9} fill={TINT(INK,60)}/>)}</g><RisoShape d="M138 112Q128 126 136 130Q145 132 145 124Q142 116 138 112Z" fill={TINT(YELLOW,45)} strokeWidth={1.3}/></>}
 </g>;
}

const eye=(x:number,y:number,fill:string,size=3)=> <RisoDot x={x} y={y} fill={fill} size={size}/>;
export function FoodFace({number,mood}:{number:FoodNumber;mood:FoodMood}){
 const x=number===8?111:number===14?86:80,y=number===8?84:number===4?73:number===6?77:number===10?79:number===14?94:86,dark=number===2||number===11,ink=dark?PAPER:INK;
 const droopy=number===11||number===17,schemer=[2,3,6,16].includes(number);
 return <g className={`food-expression food-expression-${mood}`} transform={`translate(${x} ${y})`} data-food-expression={mood}>
  {number===13&&<path d="M-28-18C-16-24 17-23 28-13Q34 5 23 27C6 34-17 30-29 15Q-34-3-28-18Z" fill={COLORS[13]} data-food-feature="durian-face-clearing"/>}
  {mood==='eliminated'?<g data-expression-feature="cross-eyes"><RisoLine d="M-18-4Q-13 0-8 5M-18 6Q-14 0-8-5M8-5Q13 0 18 5M8 5Q13 0 18-5" stroke={ink} width={2.3}/><RisoLine d="M-6 17Q1 13 7 17Q2 20-6 17Z" stroke={ink}/></g>:
   mood==='panic'?<g data-expression-feature="sweat-eyes"><RisoShape d="M-21 0C-22-12-5-13-5-1C-4 10-19 12-21 0Z" fill={PAPER} strokeWidth={1.45}/><RisoShape d="M6-1C7-13 23-11 22 1C24 11 5 12 6-1Z" fill={PAPER} strokeWidth={1.45}/>{eye(-12,1,INK,2.7)}{eye(15,1,INK,2.7)}<RisoLine d="M-23-15Q-14-21-5-15M7-15Q16-22 24-14M-9 19Q-4 12 0 18Q4 23 9 16" stroke={ink} width={1.7}/><RisoShape className="food-sweat" d="M31-17C31-17 23-7 25-3C29 6 39 1 36-6Q34-13 31-17Z" fill={TINT(BLUE,36)} strokeWidth={1.3}/></g>:
   mood==='smug'?<g data-expression-feature={number===14?'tofu-devil-grin':'raised-brow-grin'}><RisoLine d="M-23-13Q-14-20-5-13M8-13Q17-15 24-20M-21 0Q-13-8-6 0M7-1Q15-8 23-1" stroke={ink} width={2}/><RisoShape d="M-12 12Q0 20 15 9Q10 29-3 25Q-10 23-12 12Z" fill={PAPER} strokeWidth={1.45}/><RisoLine d="M-7 18Q3 20 11 15"/>{number===14&&<RisoLine d="M-23-11Q-30-20-28-24Q-19-22-16-14M18-14Q27-24 29-22Q30-16 25-11" stroke={ink}/>}<RisoLine d="M32-24Q31-18 26-17Q32-17 34-11Q35-18 40-19Q34-20 32-24Z" stroke={YELLOW} width={1.7}/></g>:
   number===8?<g data-expression-feature="dead-fish-eye"><RisoShape d="M-7-2C-12-19 15-21 18-4C21 13-5 15-7-2Z" fill={PAPER} strokeWidth={1.45}/>{eye(5,-1,INK,3.4)}<RisoLine d="M-3 17Q7 17 16 17"/></g>:
   schemer?<g data-expression-feature="calculating-eyes"><RisoLine d={number===3?'M-23-7Q-13-1-5-7M7-8Q17-2 25-9':'M-23-3Q-14-8-5-3M7-3Q17-9 25-4'} stroke={ink} width={1.8}/><RisoLine d="M-22-12Q-13-15-5-12M8-12Q18-14 24-13M-6 16Q1 20 9 13" stroke={ink}/></g>:
   <g data-expression-feature={droopy?'lowered-lids':number===4?'angry-brows':'bean-eyes'}>{eye(-13,0,ink,number===14?4.5:2.7)}{eye(14,-1,ink,number===14?4.3:2.6)}<RisoLine d={number===4?'M-23-15Q-17-12-6-7M7-7Q18-12 25-17':droopy?'M-24-7Q-12-4-5-5M7-5Q16-7 26-4':'M-22-12Q-14-17-7-12M7-12Q17-17 24-13'} stroke={ink} width={1.7}/><RisoLine d={number===13?'M-15 11Q0 32 18 9Q5 20-15 11Z':droopy?'M-7 17Q1 10 10 17':'M-7 15Q1 22 9 14'} stroke={ink} width={1.65}/></g>}
  {number===3&&mood!=='eliminated'&&mood!=='panic'&&<RisoShape data-food-feature="crocodile-tear" d="M-26 5Q-35 15-29 20Q-20 20-22 13Q-25 8-26 5Z" fill={TINT(BLUE,28)} strokeWidth={1.3}/>}
 </g>;
}
export function FoodAccessories({number}:{number:FoodNumber}){return <g className="food-accessories">
 {number===1&&<g data-food-feature="gold-fork"><RisoLine d="M132 99Q135 84 138 68M130 61Q128 72 138 72Q146 73 147 62M138 58Q136 67 137 71" stroke={YELLOW} width={2.5}/><RisoLine d="M128 103Q131 98 136 100" width={2}/></g>}
 {number===2&&<g data-food-feature="monocle"><RisoLine d="M54 80C47 70 65 64 72 73C80 86 61 96 54 80ZM71 81Q76 95 67 104Q63 110 67 118" stroke={YELLOW}/><RisoLine d="M54 75Q57 71 62 73" stroke={PAPER}/></g>}
 {number===6&&<g data-food-feature="reading-glasses"><RisoLine d="M49 78C47 65 66 63 70 75C75 90 51 94 49 78ZM83 75C84 62 105 66 104 78C103 92 81 89 83 75ZM70 75Q76 70 83 75M49 73Q43 69 40 73M104 73Q110 69 115 74" width={1.6}/></g>}
 </g>;}
