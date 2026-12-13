import {useId} from 'react';
import {STICKERS,getSticker,type StickerId} from './stickerBook';

const glyphs=[
  'M32 72V27Q32 23 37 24L65 27V73M25 74H74M43 37V60M56 47h2M24 31l-8 8m8 6-8 1',
  'M49 21Q38 31 26 30V47Q27 67 49 78Q73 65 74 46V30Q60 30 49 21ZM36 49l10 10 19-24',
  'M18 66l2-28 13 12 16-24 16 24 14-12-2 28ZM26 74H72M35 55v7m15-9v9m14-7v7',
  'M28 73V47Q24 23 48 22Q75 21 73 46V73L63 67 53 75 43 67 34 75ZM37 44v5m22-5v5M44 57q7 5 13-1',
  'M15 44l13-11 23 13 20-12 14 12-17 25-20-8-17 6ZM28 33l8-6 24 5 11 2M34 46l13 13 14-9m-25 6 10 9m16-14 7 6',
  'M35 17l15 12 16-12-4 26H38ZM49 40c-25-2-27 32-4 39 26 6 34-28 10-37M50 50l3 8 9 1-7 6 1 9-7-5-8 5 3-10-7-6 10-1Z',
  'M29 73q-9-29 15-35 31-7 31 20 0 25-30 22ZM50 42V27Q35 29 32 17q19-4 21 11M52 31q2-16 21-15-1 16-20 17M39 58l1 1m19-5 1 1',
  'M20 76V50q-13-2-12-15 15-1 17 15 1-20 17-20 1 18-15 21M47 79V38q-15-2-15-16 17-1 18 17 0-23 18-23 2 21-16 23M77 76V50q-15-4-15-18 16 1 17 19 1-19 17-17-2 17-16 19',
  'M67 21Q40 24 46 45q5 12 22 12-5 18-23 18-28-1-28-27 0-26 28-28M51 61q-11-8-17 0m-2 7q8 6 18 0M71 67l11 7m-15 1 8 8',
  'M25 44l7 35 39-1 7-34ZM31 46l-6-26 9-1 8 25m1 1-2-31 10 1 3 29m2 0 5-26 10 3-5 23M40 56l10 13 13-13',
  'M36 66q-12-21-1-32 13-15 27-2 10 9 2 23-4 7-12 11l-3 12-11 1M42 44q9-11 16-2 4 7-7 14M15 32H5m11 12-9 4m11 6-7 8M74 25h15v17H77l-8 8v-8',
  'M23 24l51 2-1 54-51-2ZM31 17v15m10-14v15m11-15v15m11-14v14M33 42h28M34 52h23M34 63h12M65 59l15-5 9 14-15 9-9-8-6 1Z',
  'M19 43q-7-19 8-21 18-3 18 20-1 19-17 18-15 0-9-17ZM53 36q-2-21 14-21 18 0 13 21-4 16-18 14-13-2-9-14ZM38 64q-3-19 13-20 20-1 18 22-2 18-19 16-15-3-12-18',
  'M19 37l19-19 34 36-20 20ZM31 36l6-6m7 17 7-6M35 76l14 5 28-48-14-6M51 83l15 1 17-53-15-5',
  'M18 27l23 5v51l-24-6ZM43 22l21-4v59l-21 6ZM66 29l16 7v43l-16-2ZM24 39l10 2m-9 9 9 1m16-15 8-2m-8 14 8-2m14-3 4 2',
  'M14 34l17-12 55 14-13 44-58-16 3-12q10-1 8-10ZM39 39v14m7-11-3 12m10-11-1 13m8-10-1 12M65 31l-3 8m7 27-2 8',
  'M27 22h45v17Q72 63 50 68 27 63 27 39ZM27 30H16v14q2 12 17 12M72 29h12v14q-2 12-17 12M49 68v12M34 82h31M36 37l11 10-10 10m16-20 11 10-11 10',
  'M23 77V58q0-10 12-10 13 1 12 13v16M58 77V33q0-15 14-15 15 1 14 17v42M12 78h78M28 25l9-9 14 10-10 10-8-3-6 7m6-7 24 24',
  'M24 77l31-33q-8-13 1-23 9-11 22-1 11 10 0 20-8 9-20 3L30 82ZM22 20l3 9 10 2-8 6v11l-7-7-10 2 5-10-4-8Z',
  'M28 18l45 1 9 20-62-1ZM48 39v27m12-27v27M36 70h37M19 51l-9 7m13 6-8 10M78 51l11 7m-17 7 10 10M48 49l-7 10 12-2-3 12 15-18-13 2 5-10',
  'M49 36Q35 16 22 32q-12 19 27 47 40-29 28-47-12-16-28 4ZM40 29l17 17-17 9 15 18M16 14l4 9m57-10-2 10M11 54l-8 4m84-5 8 5',
  'M29 26h43l-4 50H31ZM33 16h33v11H33M36 36h26M38 46h22M20 63q15-3 17 7-1 10-16 9-13-2-1-16ZM51 67q15-4 22 3 6 12-12 13-17 0-10-16',
  'M28 45q-13-2-13-14 0-14 15-13 4-13 19-10 11-1 16 11 17-2 18 12 1 15-16 15L65 64H32ZM32 55h34M29 74l15-8 11 21 16-9-8-18',
  'M13 66h75M22 64Q20 29 50 28 79 28 79 64M46 28v-8h8v8M17 75h65M33 19l-6-9m25 1V3m20 15 7-8M28 51q3-9 10-13m7 37v8m12-8v8',
] as const;
function zigzag(){const p:string[]=['M13 10'];for(let x=18;x<=82;x+=8)p.push(`L${x} 10l4 4 4-4`);p.push('L90 14');for(let y=18;y<=82;y+=8)p.push(`L90 ${y}l-4 4 4 4`);p.push('L86 90');for(let x=82;x>=18;x-=8)p.push(`L${x} 90l-4-4-4 4`);p.push('L10 86');for(let y=82;y>=18;y-=8)p.push(`L10 ${y}l4-4-4-4`);p.push('Z');return p.join(' ');}
const frames=[zigzag(),'M17 12Q9 11 11 22L10 78Q9 90 23 88L80 90Q91 91 89 78L91 20Q90 9 77 11Z','M13 17L87 13 90 82 15 88ZM14 30L88 26M15 72L89 67','M16 12H84V34q-11 0-11 11t11 11v31H16V56q11 0 11-11T16 34Z'];
export default function RisoStickerArt({id,locked=false,size=108}:{id:StickerId;locked?:boolean;size?:number}) {
  const uid=useId().replaceAll(':',''),index=Math.max(0,STICKERS.findIndex(s=>s.id===id)),frame=index%4,color=['#C84B31','#7E916A','#3E5C6E','#D3A64B'][Math.floor(index/6)]!;
  return <svg viewBox="0 0 100 100" width={size} height={size} role="img" aria-labelledby={`sticker-${uid}`} data-sticker-art={id} data-sticker-frame={['postage','rubber','market','ticket'][frame]} data-locked={locked} style={{maxWidth:'100%',height:'auto',overflow:'visible'}}>
    <title id={`sticker-${uid}`}>{locked?'尚未盖章的手账凹槽':`${getSticker(id)?.name} · 孔版贴纸`}</title>
    {locked?<><path d={frames[frame]} fill="none" stroke="#9C8A73" strokeWidth="1.5" strokeDasharray="3 4"/><path d="M40 44v-8q0-12 10-12t10 12v8M34 43h32v28H34ZM50 54v7" fill="none" stroke="#9C8A73" strokeWidth="2" strokeLinecap="round"/><path d="M27 79l46-2" stroke="#D4C7B0" strokeWidth="2"/></>:<>
      <path d={frames[frame]} transform="translate(1.6 1.2)" fill={color} opacity=".2"/>
      <path d={frames[frame]} fill="#FBF7EF" stroke="#2B241E" strokeWidth="1.4" strokeLinejoin="round"/>
      <path d={frames[frame]} transform="translate(-.7 .5)" fill="none" stroke={color} strokeWidth="2.2" strokeDasharray={frame===1?'2 2':undefined} opacity=".7"/>
      <circle cx="51" cy="50" r="30" fill={color} opacity=".12"/>
      <path d={glyphs[index]} transform="translate(1.2 -.7)" fill="none" stroke={color} strokeWidth="5.4" strokeLinecap="round" strokeLinejoin="round" opacity=".45"/>
      <path d={glyphs[index]} fill="none" stroke="#2B241E" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M19 84l5-3m2 4 5-3M72 19l5-3m-3 8 6-3" stroke={color} strokeWidth="1.2"/>
      {[0,1,2,3,4].map(n=><circle key={n} cx={19+n*2.3} cy={18+n%2*2} r=".6" fill="#2B241E" opacity=".3"/>)}
    </>}
  </svg>;
}
