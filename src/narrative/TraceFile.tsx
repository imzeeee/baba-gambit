import {useState,useEffect,useRef} from 'react';
import {PencilButton} from '../coldroom/PencilMark';
import PixelPortrait from '../coldroom/PixelPortrait';
import {FOOD_NPC_PRESETS} from '../story/foodRoster';
import type {SeasonState} from '../types/season';
import {observedEvidence,type Testimony} from './judasCase';
import {traceFor,TRACE_GROUPS,TRAP_PROMPTS,type TraceId} from './judasRoster';

if (typeof document !== 'undefined') void import('./traceFile.css');

export function TraceBadge({id}:{id:string}) {
  const group = traceFor(id);
  return group ? <span className="intake-trace" data-trace-group={group}>{TRACE_GROUPS[group].label}</span> : null;
}

/** Only signed, already heard replies can appear on the cards. No deduction or verdict. */
export function WitnessClips({id,statements}:{id:string;statements?:readonly Testimony[]}) {
  return <>{statements?.filter(t=>t.actorId===id).map(t =>
    <blockquote className="witness-clip" key={t.trap} data-testimony={t.trap}>
      <small>第 {t.day} 天 · 我说「{TRAP_PROMPTS[t.trap]}」</small>
      <q>{t.quote}</q>
      {t.mark==='?' && <b data-interview-mark="?" aria-label="可疑口供">?</b>}
    </blockquote>)}</>;
}

const groups = Object.keys(TRACE_GROUPS) as TraceId[];

export function TraceFile({season,allFoods=false,focusId,onMark}:{
  season?:SeasonState;allFoods?:boolean;focusId?:string;onMark?:(id:string)=>void;
}) {
  const [filter,setFilter] = useState<TraceId|'all'>('all');
  const focusRef=useRef<HTMLElement>(null);
  useEffect(()=>{focusRef.current?.focus({preventScroll:true});},[focusId]);
  const observed = season?.judas?.judasId ? observedEvidence(season) : undefined;
  const heard = new Set(observed?.statements.map(s=>s.actorId));
  const entries = FOOD_NPC_PRESETS.filter(food => allFoods || observed?.suspects.includes(food.id));
  // File new clippings on top. Never sort by private identity or a hidden AI trait.
  if (!allFoods) entries.sort((a,b)=>Number(heard.has(b.id))-Number(heard.has(a.id)));
  const visible = entries.filter(food=>filter==='all' || traceFor(food.id)===filter);
  // Put the requested slip on top, so the jump also works without motion.
  if(focusId)visible.sort((a,b)=>Number(b.id===focusId)-Number(a.id===focusId));
  return <section className="trace-file" aria-label="入库分类册">
    <nav className="trace-tabs" aria-label="按物证分类">
      <button type="button" data-trace-filter="all" aria-pressed={filter==='all'} onClick={()=>setFilter('all')}>全部</button>
      {groups.map(key=><button type="button" key={key} data-trace-filter={key} aria-pressed={filter===key}
        onClick={()=>setFilter(key)}>{TRACE_GROUPS[key].label}</button>)}
    </nav>
    {observed?.trace && <div className="trace-sample">镜缝残屑 · {TRACE_GROUPS[observed.trace].label}</div>}
    <div className="trace-file-list">
      {visible.map(food=>{
        const participant=season?.players.find(p=>p.id===food.id);
        const cleared=observed?.alibis.includes(food.id);
        const witness=season?.beats?.history.find(r=>r.alibis.includes(food.id));
        const wary=season?.beats?.flags.waryOf===food.id&&season.beats.history.find(r=>r.id==='N2-B');
        const focused=food.id===focusId;
        return <article key={food.id} className="trace-slip" data-journal-suspect={food.id} data-focused={focused}
          ref={focused?focusRef:undefined} tabIndex={focused?-1:undefined}>
          <header>
            <PixelPortrait actorId={food.id} decorative/>
            <div><small>NO.{food.number}{participant&&!participant.isAlive?' · 已出局':''}</small>
              <strong>{cleared?<s>{food.name}</s>:food.name}</strong></div>
            <TraceBadge id={food.id}/>
            {onMark&&participant&&season&&<PencilButton season={season} id={food.id} name={food.name} onMark={onMark}/>}
          </header>
          {allFoods && <p>{food.description}</p>}
          {cleared && <p className="trace-alibi">{witness?'第 '+witness.day+' 日 · '+witness.title+'，划去。':'餐巾纸上有人作证，划去。'}</p>}
          {wary&&<blockquote className="witness-clip"><small>第 {wary.day} 天 · 箱门口</small>
            <p>{wary.reply}</p><b aria-label="可疑神色">?</b></blockquote>}
          {observed?.suspects.includes(food.id) && !heard.has(food.id) && !cleared &&
            <p className="trace-blank">{participant?.isAlive?'还没记下口供。':'没来得及问。'}</p>}
          <WitnessClips id={food.id} statements={observed?.statements}/>
        </article>;
      })}
    </div>
    {!visible.length && <p className="trace-empty">本季没有这类食材入库。</p>}
  </section>;
}
