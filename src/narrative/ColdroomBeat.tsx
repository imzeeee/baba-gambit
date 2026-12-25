import {useEffect, useId, useRef} from 'react';
import type {SeasonState} from '../types/season';
import {assetUrl, ROOM_ASSETS, SPRITE_ASSETS} from '../coldroom/pixelAssets';
import type {BeatCard} from './coldroomBeats';

if(typeof document!=='undefined'){
  void import('../coldroom/mysteryPapers.css');
  void import('./coldroomBeat.css');
}

interface BeatProps {
  season:SeasonState;
  card:BeatCard;
  choose:(index:number)=>void;
  resolved?:number;
  close:()=>void;
}

/** Old ink on a napkin, two pieces of a deal, or chalk on the skin of a potato. */
function Scrap({id,note}:{id:string;note:string}) {
  const peel=id==='N3-B', tear=id==='E11';
  const texture=useId();
  return <svg className="beat-scrap" viewBox="0 0 380 118" aria-label={note} role="img" strokeLinecap="round" strokeLinejoin="round">
    <defs>
      <filter id={texture} colorInterpolationFilters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency=".47 .52" numOctaves="2" seed="29"/>
        <feColorMatrix values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1.7 0 0 0 .18"/>
        <feComposite in="SourceGraphic" operator="in"/>
      </filter>
    </defs>
    {peel?<g>
      <path fill="#9d602a" d="M12 52Q49 26 124 29L316 15Q355 12 366 45L345 70Q250 76 209 89L78 98Q4 112 12 52"/>
      <path fill="#623416" stroke="#482510" strokeWidth="2" d="M12 52Q39 34 89 39C148 45 222 17 316 24Q374 28 367 55L353 73Q316 77 308 72L294 80Q196 78 152 99L56 104Q12 107 12 52Z"/>
      <path d="M12 51Q4 99 45 102Q14 68 57 41Q26 43 12 51M330 23Q353 44 333 76Q361 80 370 51Q374 27 330 23" fill="#bf8739" stroke="#643516" strokeWidth="2"/>
      <path d="M27 61l-4 9m4 10l1 5m315 -48l8 -2m-4 22l-4 4m11 -11h2M74 95l5 -2m27 -3l8 2m168 -58l9 1M192 84l8 -3" stroke="#381a09" strokeWidth="3"/>
      <path d="M15 54L25 53M123 93L153 90M350 69q16 -8 12 -31" stroke="#edc074" strokeWidth="2" fill="none"/>
    </g>:tear?<g>
      <path d="M23 24L177 13 189 21 177 32 187 41 178 50 184 59 173 68 190 81 177 95 184 106 21 103Z" fill="#743516" opacity=".36" transform="translate(3 4)"/>
      <path d="M23 24L177 13 189 21 177 32 187 41 178 50 184 59 173 68 190 81 177 95 184 106 21 103Z" fill="#e7b978" stroke="#8a5b31"/>
      <path d="M198 14L356 9 361 90 192 100 186 90 199 78 184 65 196 56 191 47 198 39 190 30 201 20Z" fill="#743516" opacity=".4" transform="translate(3 4)"/>
      <path d="M198 14L356 9 361 90 192 100 186 90 199 78 184 65 196 56 191 47 198 39 190 30 201 20Z" fill="#e9bf86" stroke="#8a5b31"/>
      <path d="M191 100l-4 -10 13 -12 -15 -13 12 -9 -5 -9 7 -8 -8 -9 11 -10 -4 -6" stroke="#fff1c4" strokeWidth="2" fill="none"/>
      <path d="M34 41l134 -9m39 -6l132 -8M29 90l138 2m39 -7l114 -8" stroke="#9b6336" fill="none" strokeWidth="1.8" strokeDasharray="4 3"/>
      <g stroke="#a02d20" opacity=".73" fill="none">
        <path d="M337 83q-10 0 -6 -11m9 15c-23 4 -9 -32 2 -19s-11 13 -6 5m3 -13c-16 -1 -20 31 -9 32m15 -31q19 11 -2 27m2 -24q9 8 -4 17" strokeWidth="2.5"/>
      </g>
    </g>:<g>
      <path d="M12 21L182 24 352 8 367 86 197 101 17 104Z" fill="#693927" opacity=".26" transform="translate(3 4)"/>
      <path d="M12 21L182 24 352 8 367 86 197 101 17 104Z" fill="#fbebc7" stroke="#b98c59"/>
      <path d="M13 31L178 34 353 18M18 94L194 91 363 76" fill="none" stroke="#c8a270" strokeWidth="5" strokeDasharray="1 5"/>
      <path d="M182 24L190 102 196 101 187 23M24 86L181 93 364 69 182 87" fill="#7c4418" opacity=".18"/>
      <path d="M28 38Q37 25 51 39L46 51 34 54M48 31l7 -5 7 6 -7 6M295 90l7 -16 13 -3 12 6 3 11" fill="#b9803d" opacity=".32"/>
      <path d="M245 79l79 -12 -53 14" stroke="#a92b1a" strokeWidth="3" fill="none"/>
    </g>}
    <text data-beat-note="" data-hand={peel?'chalk':'carbon'} fill={peel?'#f6e6c0':'#382620'} stroke="currentColor"
      strokeWidth={peel?'.9':'.4'} fontSize={peel?27:36} textLength={tear?264:peel?277:315}
      transform={peel?'translate(51 86) rotate(-4.5) skewX(-5)':tear?'translate(49 80) rotate(-4.3) skewX(-7)':'translate(32 81) rotate(-3.4) skewX(-6)'}
      rotate="-2 1 2 -1 1 -2 0 2 -1 2 -2 1" dy="0 -1 2 -1 -1 2 0 -2 2 -2 1 1"
      lengthAdjust="spacingAndGlyphs" filter={`url(#${texture})`}>{note}</text>
  </svg>;
}

function MorningRoll({season:s}:{season:SeasonState}) {
  const loss=s.mystery?.losses?.find(row=>row.day===s.day-1);
  const name=s.players.find(p=>p.id===loss?.id&&!p.isAlive)?.name;
  const living=s.players.filter(p=>p.isAlive).sort((a,b)=>b.pieces.length-a.pieces.length);
  return <aside className="beat-roll">
    <div className="beat-roll-head">
      <svg aria-hidden="true" viewBox="0 0 68 51" fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.8" stroke="currentColor">
        <path d="M18 31l7 16 9 -3 -6 -15M19 17L7 20 9 33 21 31 43 34 37 4 19 17Z"/>
        <path d="M20 17l2 14M49 11l6 -6M51 19l11 -3M53 26l8 2"/>
        <path fill="currentColor" d="M26 19L35 12 39 29 29 27Z"/>
      </svg>
      <span>昨夜划名</span><b>{name??'—'}</b>
    </div>
    <div className="beat-list-cap">今早点数 <span>PCS</span></div>
    <ol>
      {living.map(p=><li key={p.id} data-self={p.isHuman}>
        <span>{1+living.filter(a=>a.pieces.length>p.pieces.length).length}</span>
        <span>{p.name}</span><b>{p.pieces.length}</b>
      </li>)}
    </ol>
  </aside>;
}

function NightCrate(){
  return <aside className="beat-night">
    <svg viewBox="0 0 220 215" aria-hidden="true" strokeLinejoin="round">
      <path d="M11 182Q107 162 206 184L157 211 42 211Z" fill="#161210"/>
      <path d="M40 174L32 94 69 63 168 65 201 90 191 164Z" fill="#623817" stroke="#161210" strokeWidth="4"/>
      <path d="M33 96L16 44 60 25 70 64M168 67L177 29 212 53 198 92" stroke="#161210" strokeWidth="4" fill="#bd853f"/>
      <image href={assetUrl(SPRITE_ASSETS['09'].path)} x="57" y="16" width="109" height="135"/>
      <g stroke="#161210" strokeWidth="4">
        <path d="M32 98L149 110 202 91 195 174 146 201 45 183Z" fill="#b67d38"/>
        <path d="M146 199L149 111 201 92 195 173Z" fill="#83532a"/>
        <path d="M33 97L147 109 131 134 15 118ZM147 109L201 90 214 115 163 135Z" fill="#d99b38"/>
      </g>
      <path d="M63 125L66 143M135 156L129 132M158 144L154 180M174 135L171 163M184 126L180 159" stroke="#502913" strokeWidth="3" opacity=".6"/>
      <path d="M65 136L118 141 120 182 69 173Z" fill="#ebe0ca" stroke="#623817" strokeWidth="2"/>
      <text fill="#9b2919" transform="translate(73 165) rotate(6)" fontSize="26">09</text>
      <path d="M43 18L56 35M12 15L31 26M70 7L72 20" stroke="#ebe0ca" strokeWidth="5" strokeLinecap="round"/>
    </svg>
    <span>NO.09 · 储物纸箱</span>
  </aside>;
}

export default function ColdroomBeat({season,card,choose,resolved,close}:BeatProps) {
  const heading=useId();
  const panel=useRef<HTMLElement>(null);
  const morning=card.id.startsWith('E');
  const chosen=resolved===undefined?undefined:card.choices[resolved];
  const wallet=season.players.find(p=>p.isHuman)?.pieces.length??0;
  useEffect(()=>{
    const previous=document.activeElement;
    panel.current?.focus({preventScroll:true});
    return ()=>{if(previous instanceof HTMLElement&&previous.isConnected)previous.focus({preventScroll:true});};
  },[card.id,resolved]);
  return <section className="crate-beat" data-beat={card.id} data-daybreak={morning} ref={panel} tabIndex={-1}
    role="dialog" aria-modal="true" aria-labelledby={heading}
    style={{backgroundImage:`url("${assetUrl(ROOM_ASSETS[morning?'central_hall':'potato_box'].path)}")`}}
    onKeyDown={e=>{
      if(e.altKey||e.ctrlKey||e.metaKey)return;
      e.stopPropagation();
      if(e.key==='Tab'){
        const actions=Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('button:enabled'));
        const idx=actions.findIndex(b=>b===document.activeElement);
        if(actions.length)actions[(idx+(e.shiftKey?(idx<0?0:actions.length)-1:1)+actions.length)%actions.length]!.focus();
        e.preventDefault();
      }else if(e.repeat&&(e.key===' '||e.key==='Enter'))e.preventDefault();
      else if(chosen&&(e.key==='Escape'||e.target===panel.current&&(e.key==='Enter'||e.key===' '))){
        e.preventDefault();close();
      }
    }}>
    <div className="beat-desk">
      {morning?<MorningRoll season={season}/>:<NightCrate/>}
      <article>
        <div className="beat-edition">
          <span>第 {season.day} 日　{morning?'清晨':'深夜'}</span>
          <span>NO.09　{wallet} PCS</span>
        </div>
        <h2 id={heading}>{card.title}</h2>
        <p>{card.body}</p>
        {card.note&&<Scrap id={card.id} note={card.note}/>}
        {chosen?<div aria-live="polite">
          <p data-beat-reply="">{chosen.reply}</p>
          <button data-beat-close="" onClick={close}>收好</button>
        </div>:<div className="beat-choices">
          {card.choices.map(({label,disabled},i)=>
            <button key={label} type="button" data-beat-choice={i} disabled={!!disabled} onClick={()=>choose(i)}>
              <span>{label}</span>{disabled&&<small>{disabled}</small>}
            </button>)}
        </div>}
      </article>
    </div>
  </section>;
}
