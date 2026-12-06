import GameTooltip from '../../components/GameTooltip';
import {useState}from 'react';
import type {MainMatchPluginProps}from '../../types/mainMatch';
import {useTableState}from '../../v40/useTableState';
import {createSeededRng}from '../../utils/rng';
import {createBalanceMancala,validateMancalaRuntime,getMancalaPublicView,buildMancalaObservation,chooseMancalaAction,placeMancala,autoPlaceMancala,sowMancala,mancalaMovePreview,burnMancalaPreview,canPreviewMancala,planMancalaTrap,getMancalaResult,mancalaColorName,type MancalaMovePreview}from './engine';
if(typeof document!=='undefined')void import('./style.css');
type PublicView=ReturnType<typeof getMancalaPublicView>;
const tones=['#e5ca73','#86accb','#bf8d75','#94b68c','#b79aca','#c38d9d','#9ac4bd','#ccad8b'];
const slotTones={RED:'#6d393c',BLUE:'#274b6a',GREEN:'#325d43',ANGEL:'#e6e1ca',DEMON:'#1b1a23'};
const pos=(i:number)=>({x:310+246*Math.cos(-Math.PI/2+i*Math.PI/7),y:202+135*Math.sin(-Math.PI/2+i*Math.PI/7)});
const signed=(v:number)=>(v>0?'+':'')+v;
export function MancalaBoard({view,selected,preview,onSelect,onHover}:{view:PublicView;selected?:number;preview?:MancalaMovePreview|null;onSelect?:(slot:number)=>void;onHover?:(slot:number|null)=>void}){
 const actor=(id:string)=>view.actors.find(p=>p.id===id)!;
 return <div className="mc-table"><svg className="mc-ring" viewBox="0 0 620 410" role="img" aria-label="十四格公开播棋盘，棋子顺序自上到下从左到右"><ellipse cx="310" cy="202" rx="246" ry="135" className="mc-track"/>
  {preview&&<path d={'M '+pos(preview.from).x+' '+pos(preview.from).y+' '+preview.path.map(i=>'L '+pos(i).x+' '+pos(i).y).join(' ')} className="mc-route"/>}
  {view.slots.map((color,i)=>{const {x,y}=pos(i),stack=view.board[i]!,end=preview?.to===i,legal=view.legal.includes(i),chosen=selected===i;return <g data-game-tooltip={color==='ANGEL'?'balanceMancala.angel':color==='DEMON'?'balanceMancala.devil':'balanceMancala.color'} key={i} data-testid={`mc-slot-${i}`} data-legal={legal} data-owner-last={stack.at(-1)??''} role={onSelect?'button':undefined} tabIndex={onSelect?0:undefined} aria-label={`${i+1}槽${mancalaColorName(color)}，${stack.length}子${legal?'，可选':''}`} onClick={()=>onSelect?.(i)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onSelect?.(i);}}} onMouseEnter={()=>onHover?.(i)} onMouseLeave={()=>onHover?.(null)} className={`mc-slot ${legal?'legal':''} ${chosen?'selected':''} ${end?'destination':''}`}>
    <rect x={x-33} y={y-30} width="66" height="60" rx="9" fill={slotTones[color]}/><text x={x} y={y-19} textAnchor="middle" className={color==='ANGEL'?'mc-dark-label':''}>{i+1} · {color==='ANGEL'?'天使':color==='DEMON'?'恶魔':mancalaColorName(color)}</text>
    {stack.map((id,j)=><g key={j}><circle cx={x-23+(j%6)*9.2} cy={y-10+Math.floor(j/6)*7} r="3.2" fill={tones[actor(id).seat-1]}/><title>{`第${j+1}枚：${actor(id).name}`}</title></g>)}<text x={x} y={y+26} textAnchor="middle" className={color==='ANGEL'?'mc-dark-label':''}>{stack.length} 子 {end?'◀':''}</text>
   </g>;})}
  <text className="mc-center-title" x="310" y="176" textAnchor="middle">2 × 最低色 − 最高色</text>
  <text x="310" y="200" textAnchor="middle">{preview?`末子：${actor(preview.ownerId).name}`:'全堆抓取 · 先入先撒'}</text>
  <text x="310" y="222" textAnchor="middle">{preview?`${preview.to+1}槽 ${mancalaColorName(preview.slotColor)} · ${mancalaColorName(preview.color)}色 +${preview.amount}`:'天使补低 · 恶魔抬高'}</text>
  <text x="310" y="244" textAnchor="middle">{preview&&view.previewActive?`你的极差分 ${signed(preview.delta[view.viewerId]!)}`:'槽内先入先出，顺时针编号'}</text>
 </svg><div className="mc-scores" aria-label="三色均衡与极差排名">{[...view.actors].sort((a,b)=>a.rank-b.rank).map(p=><article key={p.id} className={p.id===view.turn?'current':''}><b><i style={{background:tones[p.seat-1]}}/>{p.rank}. {p.name}<strong>{p.total} 分</strong></b><div>{p.scores.map((value,i)=><label key={i} className={`mc-color-${i}`}><span>{['红','蓝','绿'][i]} {value}</span><progress value={value} max={30}/></label>)}</div></article>)}</div></div>;
}
export default function MancalaView(props:MainMatchPluginProps){
 const t=useTableState(props,'balanceMancala',()=>createBalanceMancala({...props,contracts:props.secretContracts}),v=>validateMancalaRuntime(v,props.players,props.matchId),s=>{
  if(s.status==='FINISHED'||s.players.find(p=>p.id===s.turn)!.isHuman)return null;const a=chooseMancalaAction(buildMancalaObservation(s,s.turn),createSeededRng(`${s.rngSeed}:mancala:${s.round}:${s.placementCount}:${s.turn}`));return a.kind==='PLACE'?placeMancala(s,s.turn,a.slot):sowMancala(s,s.turn,a.slot);
 }),{s,human,act}=t,view=getMancalaPublicView(s,human.id),own=s.turn===human.id,[selected,setSelected]=useState<number|null>(null),[hover,setHover]=useState<number|null>(null),active=selected!==null&&view.legal.includes(selected)?selected:view.legal[0]??0,looking=hover!==null&&view.legal.includes(hover)?hover:active,
 preview=s.status==='PLAYING'&&view.legal.includes(looking)?mancalaMovePreview(s,looking):null,wallet=props.players.find(p=>p.id===human.id)?.pieces.length??0;
 const burn=()=>{try{const n=burnMancalaPreview(t.live.current,human.id);if(!props.onBurnPiece(human.id,`MANCALA_PREVIEW:${s.round}`))return;t.update(n);}catch(e){t.setNotice(String(e));}};
 return <section className="main-plugin mc-game" data-testid="mc-game"><header><h1>平衡播棋 <small>{s.status==='SETUP'?'开局布阵':`第 ${s.moveCount}/60 步`}</small></h1><b>{s.status==='FINISHED'?'极差终裁':`${s.players.find(p=>p.id===s.turn)!.name} ${s.status==='SETUP'?'布子':'播撒'}`}</b></header>
  <MancalaBoard view={view} selected={active} preview={preview} onSelect={setSelected} onHover={setHover}/>
  <section className="mc-controls">{s.status==='SETUP'?<><GameTooltip tooltip="balanceMancala.place" unavailable={(!own)?"仅限己方对应行动阶段。":undefined}><button data-testid="mc-place" disabled={!own} onClick={()=>act(n=>placeMancala(n,human.id,active))}>在{active+1}槽布一子 · 待布{view.remaining[human.id]}</button></GameTooltip><button data-game-tooltip="balanceMancala.place" data-testid="mc-auto" onClick={()=>act(autoPlaceMancala)}>自动推荐布阵</button></>:s.status==='PLAYING'?<><GameTooltip tooltip="balanceMancala.sow" unavailable={(!own)?"仅限己方对应行动阶段。":undefined}><button data-testid="mc-sow" disabled={!own} onClick={()=>act(n=>sowMancala(n,human.id,active))}>抓{active+1}槽 · 整堆播撒</button></GameTooltip><GameTooltip tooltip="balanceMancala.peek" unavailable={(props.players.find(p=>p.isHuman)?.pieces.length??0)<1?'匹斯不足，需要1枚匹斯。':s.modifier?.disablePieceBurn?'本局规则词条禁止烧匹斯。':(!own)?"仅限己方对应行动阶段。":(wallet<1)?"匹斯不足，需要1枚匹斯。":(!canPreviewMancala(s,human.id))?"当前窗口、查询对象或剩余次数不满足说明中的条件。":undefined}><button data-testid="mc-peek" disabled={!own||wallet<1||!canPreviewMancala(s,human.id)} onClick={burn}>烧1匹斯 · 全局极差沙盘</button></GameTooltip><GameTooltip tooltip="balanceMancala.plan" unavailable={(!own)?"仅限己方对应行动阶段。":(view.planned)?"本轮或本局的该项次数已用尽。":undefined}><button data-testid="mc-trap" disabled={!own||view.planned} onClick={()=>act(n=>planMancalaTrap(n,human.id))}>登记恶魔盘捧杀</button></GameTooltip></>:<button data-testid="mc-finish" onClick={()=>{if(!t.done.current){t.done.current=true;props.onComplete(getMancalaResult(t.live.current));}}}>确认极差清算</button>}
  <p role="status">{t.notice||'先入先出。最后一枚归谁，谁加落点总子数；单色到30或60步即终裁。'}</p>
  {view.previewActive&&<div className="mc-sandbox" data-testid="mc-private"><b>本回合沙盘 · 对照当前领跑者</b><div>{view.previews.map(p=><button data-game-tooltip="balanceMancala.preview" key={p.from} data-testid={`mc-preview-${p.from}`} onClick={()=>setSelected(p.from)}>{p.from+1}→{p.to+1}槽 · 你{signed(p.selfDelta)}／领先{signed(p.leaderDelta)}</button>)}</div></div>}
  </section>
 </section>;
}
