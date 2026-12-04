import {listLoopholeDefinitions} from '../../v40/reading';
import {useLoopholeRecordStore} from './records';

export default function LoopholeCollection(){
  const records=useLoopholeRecordStore();
  return <section className="intrigue-collection" aria-label="盲区破局记录"><span className="section-label">RULE BLIND SPOTS / 永久记录</span><h2>盲区破局记录 · {Object.keys(records.entries).length} / {listLoopholeDefinitions().length}</h2><p>发现条款只是起点。首次合法利用并取得实际收益后，记录才会点亮。</p>
    <div className="intrigue-record-grid">{listLoopholeDefinitions().map(definition=>{const entry=records.entries[definition.gameId];return <article key={definition.gameId} data-unlocked={!!entry}><b>{entry?`◈ ${definition.name}`:'□ 尚未留下破局记录'}</b>{entry?<><p>{definition.operation}</p><small>首次：第{entry.firstDay}天 · 已验证{entry.successes}场</small></>:<p>在比赛中找到条文字面之外的空间，并真实获益。</p>}</article>;})}</div>{records.notice&&<p role="status">{records.notice}</p>}
  </section>;
}
