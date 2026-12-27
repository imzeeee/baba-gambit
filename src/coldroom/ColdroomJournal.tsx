import type {SeasonState} from '../types/season';
import {clues,redNoteFor} from '../narrative/coldroomMystery';
import {useState} from 'react';
import {COLDROOM_SECRETS,SECRET_ROOM_NAMES,type SecretContext,type SecretId,type SecretRoomId} from './coldroomSecrets';
import {emptyColdroomSecrets,readColdroomSecrets,useSecretStore,type ColdroomSecretData} from './secretStore';
import SecretCard,{SecretIcon} from './SecretCard';
import {TraceFile} from '../narrative/TraceFile';
import {PcsLedger,type LedgerFilter} from './PcsLedger';
import {useSeasonStore} from '../store/useSeasonStore';
if(typeof document!=='undefined'){void import('./secrets.css');void import('./journal.css');}

export interface ColdroomJournalProps {archive?:boolean;season?:SeasonState;context?:SecretContext;preview?:boolean;data?:ColdroomSecretData}
export default function ColdroomJournal({season,archive,context={stage:0},preview=false,data}:ColdroomJournalProps) {
  return data||preview?<JournalView archive={archive} season={preview?undefined:season} context={context} preview={preview} data={readColdroomSecrets(data??emptyColdroomSecrets())}/>:<LiveJournal archive={archive} season={season} context={context}/>;
}
function LiveJournal({context,season,archive}:{archive?:boolean;season?:SeasonState;context:SecretContext}){const data=useSecretStore(s=>s.data),notice=useSecretStore(s=>s.notice);return <JournalView archive={archive} context={context} season={season} data={data} notice={notice}/>;}
export function coldroomSecretDate(time:number|undefined):string {if(typeof time!=='number'||!Number.isFinite(time)||time<0)return '已留存';try{const date=new Date(time);return Number.isNaN(date.getTime())?'已留存':date.toLocaleDateString('zh-CN');}catch{return '已留存';}}
function JournalView({season,archive,context,preview=false,data,notice}:{archive?:boolean;season?:SeasonState;context:SecretContext;preview?:boolean;data:ColdroomSecretData;notice?:string|null}) {
  const [tab,setTab]=useState<'notes'|'pcs'|'suspects'|'scraps'>('notes');
  const [ledgerFilter,setLedgerFilter]=useState<LedgerFilter>('all');
  const [witness,setWitness]=useState<string>();
  const epoch=useSeasonStore(s=>s.loadEpoch);
  const [annotated,setAnnotated]=useState(false);
  const activeCase=season?.judas?.judasId ? season : undefined;
  function mark(id:string){
    if(activeCase)useSeasonStore.getState().markOpponent(id,epoch,activeCase.sessionId);
  }
  const [room,setRoom]=useState<SecretRoomId|'all'>('all'),[selected,setSelected]=useState<SecretId|null>(null),known=new Set(archive?[...data.discoveredColdroomSecrets,...season?.mystery?.seen??[]]:season?.mystery?.seen??data.discoveredColdroomSecrets);
  const papers=clues.filter(secret=>room==='all'||secret.roomId===room).map(secret=>{
    const discovered=known.has(secret.id);
    const note=season&&discovered ? redNoteFor(season,secret.id) : '';
    return {secret,discovered,note,number:secret.number};
  }).filter(item=>!annotated||item.note).sort((a,b)=>Number(!!b.note)-Number(!!a.note));
  const entry=COLDROOM_SECRETS.find(secret=>secret.id===selected),replayStage=entry?Math.max(context.stage,entry.minStage) as SecretContext['stage']:context.stage;
  return <section className="coldroom-journal" data-coldroom-journal data-secret-preview={preview||undefined} aria-label="冷库见闻录">
    <header className="coldroom-journal-heading"><div><small>NO.09 / 捡来的纸页</small><h2>冷库见闻录</h2></div><b data-secret-count>{known.size} / 12</b></header>
    {activeCase&&<nav className="journal-chapters" aria-label="见闻录分页">
      {([['notes','见闻朱批'],['pcs','PCS 账本'],['suspects','口供剪贴'],['scraps','早晚手记']] as const).map(([id,title])=>
        <button key={id} type="button" data-journal-tab={id} aria-pressed={tab===id} onClick={()=>{setWitness(undefined);setTab(id);}}>{title}</button>)}
    </nav>}
    {(!activeCase||tab==='notes')&&<>
      <p className="coldroom-journal-intro">{archive?'历季留存 · 朱批只标记当前赛季已核实的线索。':season?.mystery?'朱批贴在旧页，回到 ! 标处复查。':'四处逛逛，把不起眼的小事夹进手账。已经留存的纸页，可以反复翻看。'}</p>
      <nav className="coldroom-journal-filters" aria-label="见闻房间筛选">
        <button type="button" aria-pressed={!annotated&&room==='all'} onClick={()=>{setRoom('all');setAnnotated(false);}}>全部</button>
        {season?.mystery&&<button type="button" data-red-only aria-pressed={annotated} onClick={()=>{setRoom('all');setAnnotated(!annotated);}}>只看朱批</button>}
        {(Object.keys(SECRET_ROOM_NAMES) as SecretRoomId[]).map(id=><button key={id} type="button" aria-pressed={room===id}
          onClick={()=>{setRoom(id);setAnnotated(false);}}>{id==='potato_box'?'NO.09 纸箱':id==='central_hall'?'中央大厅':id==='waiting_room'?'候场小黑屋':id==='kitchen_door'?'后厨玻璃门':'货架暗角'}</button>)}
      </nav>
    </>}
    {notice&&<p role="status" className="coldroom-journal-notice">{notice}</p>}
    <div className="coldroom-journal-scroll" key={tab+room+annotated}>
    {activeCase&&tab==='pcs'?<PcsLedger season={activeCase} filter={ledgerFilter} onFilter={setLedgerFilter}
      onMark={mark} onWitness={id=>{setWitness(id);setTab('suspects');}}/>:
    activeCase&&tab==='scraps'?<BeatJournal season={activeCase}/>:
    activeCase&&tab==='suspects'?<TraceFile season={activeCase} focusId={witness} onMark={mark}/>:
    !papers.length?<p className="trace-empty">还没填上第一笔。翻翻旧纸，找找漏掉的字。</p>:
    <div className="coldroom-journal-grid">{papers.map(({secret,discovered,note,number})=><button type="button" key={secret.id} className={`coldroom-journal-entry${discovered?' is-discovered':''}`} data-journal-secret={secret.id} data-discovered={discovered} disabled={!discovered} onClick={()=>setSelected(secret.id)}>
      <SecretIcon icon={secret.icon} locked={!discovered} size={50}/><small>{number} · {SECRET_ROOM_NAMES[secret.roomId]}</small><b>{discovered?secret.title:`待拾遗 · ${number}`}</b><span className={note?"mystery-note":undefined} data-mystery-note={note?secret.id:undefined}>{note|| (discovered?coldroomSecretDate(data.discoveredAt[secret.id]):secret.hint)}</span>
    </button>)}</div>}</div>
    {entry&&known.has(entry.id)&&<SecretCard annotation={season?redNoteFor(season,entry.id):undefined} secretId={entry.id} context={{...context,stage:replayStage}} preview={preview} recordDiscovery={false} onClose={()=>setSelected(null)}/>}
  </section>;
}

function BeatJournal({season}:{season:SeasonState}) {
  const history=season.beats?.history;
  if(!history?.length)return <p className="trace-empty">今晚回箱，留心听听门口的动静。</p>;
  return <div className="journal-scraps">{[...history].reverse().map(entry=>
    <article key={entry.id} data-journal-beat={entry.id}>
      <small>第 {entry.day} 日 · {entry.id.startsWith('E')?'清晨':'深夜'}</small>
      <h3>{entry.title}</h3>
      <p>{entry.body}</p>
      {entry.note&&<q>{entry.note}</q>}
      <b>{entry.label}</b>
      <p>{entry.reply}</p>
      {!!entry.changes.length&&<p>{entry.changes.join(' · ')}</p>}
      {!!entry.alibis.length&&<p>不在场 · {entry.alibis.map(id=>season.players.find(p=>p.id===id)?.name).join('、')}</p>}
      {entry.hint&&<aside>{entry.hint}</aside>}
    </article>
  )}</div>;
}
