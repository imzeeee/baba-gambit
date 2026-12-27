import type {PencilState} from '../narrative/judasCase';
import type {SeasonState} from '../types/season';

const labels={none:'未记',exclude:'排除',suspect:'怀疑',lock:'锁定'};
const strokes:Record<PencilState,string>={
  exclude:'M2 15Q8 13 21 10M5 16L16 13',
  suspect:'M18 4C7-1-3 14 5 20C13 26 24 16 21 8Q19 2 9 5M3 11Q3 8 7 5',
  lock:'M4 20Q5 15 10 3Q14 7 22 18Q10 20 2 20M12 4L18 13',
};
interface MarkProps {season:SeasonState;id:string}

/** The slip carried to the last night uses exactly the notebook strokes. */
export function PencilMark({season,id}:MarkProps){
  const mark=season.judas?.marks?.[id];
  if(!mark)return null;
  return <svg data-pencil-actor={id} data-pencil-mark={mark} role="img" aria-label={'我的记号 · '+labels[mark]}
    width="21" height="21" viewBox="0 0 24 24" fill="none" stroke={mark==='exclude'?'#675e54':'#C94A38'}
    strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
    <path d={strokes[mark]}/>
    <path d={strokes[mark]} transform="translate(.65 .75)" opacity=".45" strokeWidth="1.2"/>
  </svg>;
}

export function PencilButton({season,id,name,onMark}:MarkProps&{name:string;onMark:(actorId:string)=>void}){
  const mark=season.judas?.marks?.[id]??'none';
  return <button type="button" className="pencil-button" data-pencil={id} data-mark={mark}
    aria-label={name+' · 我的记号 · '+labels[mark]+'，点按换记号'} onClick={()=>onMark(id)}>
    {mark==='none'?<svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" fill="none"
      stroke="#161210" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5">
      <path d="M2 18L3 13 14 2Q15 1 17 3T18 6L7 17Z M3 13L7 17 M12 4L16 8 M5 15L14 6 M10 18H18"/>
    </svg>:<PencilMark season={season} id={id}/>}
    <span>{mark==='none'?'记号':labels[mark]}</span>
  </button>;
}
