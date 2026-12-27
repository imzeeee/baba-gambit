import type {PcsDay} from '../narrative/judasLedger';
import {observedEvidence} from '../narrative/judasCase';
import {traceFor,TRACE_GROUPS,type TraceId} from '../narrative/judasRoster';
import type {SeasonState} from '../types/season';
import {PencilButton} from './PencilMark';

type Balance = PcsDay['standings'][number];
export type LedgerFilter='all'|'mirror'|TraceId;
const filters:LedgerFilter[]=['all','mirror',...Object.keys(TRACE_GROUPS) as TraceId[]];
interface LedgerProps{
  season:SeasonState;
  filter?:LedgerFilter;
  onFilter?:(id:LedgerFilter)=>void;
  onWitness?:(actorId:string)=>void;
  onMark?:(actorId:string)=>void;
}

function Tally({row,previous}:{row?:Balance;previous?:Balance}) {
  if (!row || !row.rank) return <td><span aria-label={row?'已出局':'未记录'}>{row?'出':'—'}</span></td>;
  const delta=previous?.rank ? row.pcs-previous.pcs : 0;
  const rank=row.tiedThrough>row.rank?'并':'第';
  return <td data-change={delta<0?'loss':delta>0?'gain':'even'}>
    <strong>{row.pcs}</strong><small>{rank}{row.rank}</small>
    {delta!==0&&<b>{delta>0?'+':''}{delta}</b>}
  </td>;
}

/** Public dawn snapshots only. The private transfers identify the role,
 * so even the margin notes are derived from successive balances. */
export function PcsLedger({season,filter='all',onFilter,onWitness,onMark}:LedgerProps) {
  const trace=observedEvidence(season).trace;
  const group=filter==='mirror'?trace:filter==='all'?undefined:filter;
  const days=(season.judas?.ledger??[]).filter(d=>d.day<=season.day).sort((a,b)=>a.day-b.day);
  const rows=season.players.map(p=>({id:p.id,name:p.name,human:p.isHuman,number:p.foodNumber??p.codename,
    balances:days.map(day=>day.standings.find(row=>row.id===p.id))}));
  const drops=rows.flatMap(({name,balances})=>balances.flatMap((b,i)=>{
    const prev=balances[i-1];
    if(!b?.rank || !prev?.rank || days[i-1]?.day!==days[i]!.day-1 || b.pcs>=prev.pcs)return [];
    return [`${days[i]!.day} 日 · ${name} 少了 ${prev.pcs-b.pcs} 枚`];
  }));
  return <section className="pcs-ledger" aria-label="每日 PCS 走势表" data-pcs-ledger>
    <h3>每日 PCS 走势表</h3>
    <p>每天开席前抄一遍。「并」是并列，「出」是已出局。点名字翻口供，铅笔记号由你定。</p>
    <nav className="pcs-filters" aria-label="按物证标亮同组">
      {filters.map(key=><button key={key} type="button" data-ledger-filter={key}
        aria-pressed={filter===key} disabled={key==='mirror'&&!trace} onClick={()=>onFilter?.(key)}>
        {key==='all'?'全部':key==='mirror'?'镜缝同组':TRACE_GROUPS[key].label}
      </button>)}
    </nav>
    <div data-pcs-rail className="pcs-rail" tabIndex={0} role="region" aria-label="按日横向翻看账本">
    <table style={{minWidth:130+days.length*54}}>
      <thead><tr><th scope="col">入库号</th>{days.map(d=><th scope="col" key={d.day}>{d.day} 日</th>)}</tr></thead>
      <tbody>{rows.map(({id,name,human,number,balances})=><tr key={id} data-pcs-actor={id}
        data-highlight={!!group&&traceFor(id)===group}>
        <th scope="row"><div className="pcs-label">
          {human?<span><small>NO.{number}</small> {name}</span>:<>
            <button type="button" data-ledger-witness={id} onClick={()=>onWitness?.(id)}
              aria-label={'翻看'+name+'的口供'}><small>NO.{number}</small>{name}</button>
            {onMark&&<PencilButton season={season} id={id} name={name} onMark={onMark}/>}
          </>}
        </div></th>
        {balances.map((balance,i)=><Tally key={days[i]!.day} row={balance} previous={days[i-1]?.day===days[i]!.day-1?balances[i-1]:undefined}/>)}
      </tr>)}</tbody>
    </table></div>
    <aside><b>红笔记账</b>{drops.length
      ? <ul>{drops.map(text=><li key={text}>{text}</li>)}</ul>
      : days.length>1?'这几页没见谁掉了数。':'等下一页，看看谁的钱袋瘪了。'}</aside>
  </section>;
}
