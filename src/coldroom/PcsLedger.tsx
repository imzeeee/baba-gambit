import type {PcsDay} from '../narrative/judasLedger';
import type {SeasonState} from '../types/season';

type Balance = PcsDay['standings'][number];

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
export function PcsLedger({season}:{season:SeasonState}) {
  const days=(season.judas?.ledger??[]).filter(d=>d.day<=season.day).sort((a,b)=>a.day-b.day);
  const rows=season.players.map(p=>({id:p.id,name:p.name,number:p.foodNumber??p.codename,
    balances:days.map(day=>day.standings.find(row=>row.id===p.id))}));
  const drops=rows.flatMap(({name,balances})=>balances.flatMap((b,i)=>{
    const prev=balances[i-1];
    if(!b?.rank || !prev?.rank || days[i-1]?.day!==days[i]!.day-1 || b.pcs>=prev.pcs)return [];
    return [`${days[i]!.day} 日 · ${name} 少了 ${prev.pcs-b.pcs} 枚`];
  }));
  return <section className="pcs-ledger" aria-label="每日 PCS 走势表" data-pcs-ledger>
    <h3>每日 PCS 走势表</h3>
    <p>每天开席前抄一遍。上记枚数，下记名次。「并」是并列，「出」是已出局。</p>
    <div data-pcs-rail className="pcs-rail" tabIndex={0} role="region" aria-label="按日横向翻看账本">
    <table style={{minWidth:96+days.length*54}}>
      <thead><tr><th scope="col">入库号</th>{days.map(d=><th scope="col" key={d.day}>{d.day} 日</th>)}</tr></thead>
      <tbody>{rows.map(({id,name,number,balances})=><tr key={id} data-pcs-actor={id}>
        <th scope="row"><small>NO.{number}</small> {name}</th>
        {balances.map((balance,i)=><Tally key={days[i]!.day} row={balance} previous={days[i-1]?.day===days[i]!.day-1?balances[i-1]:undefined}/>)}
      </tr>)}</tbody>
    </table></div>
    <aside><b>红笔记账</b>{drops.length
      ? <ul>{drops.map(text=><li key={text}>{text}</li>)}</ul>
      : days.length>1?'这几页没见谁掉了数。':'等下一页，看看谁的钱袋瘪了。'}</aside>
  </section>;
}
