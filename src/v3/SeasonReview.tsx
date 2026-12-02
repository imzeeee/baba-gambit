import {useState} from 'react';
import type {SeasonState} from '../types/season';
import type {PluginRuntimeSnapshot} from '../v2/pluginTypes';
import {listMainMetadata,listDeathMetadata} from '../minigames/catalog';
import RuntimeDashboard from './RuntimeDashboard';

/** Reopen the last saved public battlefield; no engine transitions or RNG are replayed. */
export default function SeasonReview({season,runtimes}:{season:SeasonState;runtimes:Record<string,PluginRuntimeSnapshot>}){
  const [open,setOpen]=useState(false);
  const titles=new Map([...listMainMetadata(),...listDeathMetadata()].map(g=>[g.id,g.name]));
  const records=Object.values(runtimes).filter(r=>r.matchId.startsWith(`${season.sessionId}-`)&&titles.has(r.pluginId));
  if(!records.length)return null;
  return <details className="v3-report" aria-label="赛季战场快照回看" onToggle={e=>setOpen(e.currentTarget.open)}><summary>展开本季战场快照（{records.length} 场）</summary>{open&&records.map((runtime,i)=><details className="v3-report" key={runtime.matchId}><summary>留存记录 {i+1} · {titles.get(runtime.pluginId)}</summary><RuntimeDashboard runtime={runtime} players={season.players} humanId={season.players.find(p=>p.isHuman)?.id}/></details>)}</details>;
}
