import {useEffect,useRef,useState} from 'react';
import type {MainMatchPluginProps} from '../../types/mainMatch';
import {acceptedRuntime} from '../../v2/pluginRuntime';
import {MatchRegion} from '../../v31/BattleDock';
import BehaviorLedger from '../../v3/BehaviorLedger';
import {playSfx} from '../../utils/sfx';
import {createSeededRng} from '../../utils/rng';
import {createZoo,submitZooBid,placeZooAnimal,advanceZooRound,buildZooObservation,chooseZooColumn,getZooPublicView,getZooLedger,getZooResult,validateZooRuntime,burnZooPeek,canPeekZoo,planZooAmbush,zooColumnHeight,ZOO_NAMES,type ZooState,type ZooGroup,type ZooAnimal} from './engine';
if(typeof document!=='undefined')void import('./style.css');
const glyph:Record<ZooAnimal,string>={SNAKE:'蛇',PARROT:'鹦',ELEPHANT:'象',LION:'狮',MONKEY:'猴'};
export function ZooBoard({view,column,onColumn}:{view:ReturnType<typeof getZooPublicView>;column?:number;onColumn?:(column:number)=>void}){
 const nextAnimal=view.winnerGroup?view.groups[view.winnerGroup][view.placements.length]:undefined,lit=new Set(view.ownLines.flatMap(l=>l.cells));
 return <div className="zoo-board"><svg viewBox="0 0 310 346" role="img" aria-label="动物园五乘五重力盘，按列落入最低空格">
 {[0,1,2,3,4].map(c=><g key={c}><text className="zoo-col-label" x={35+c*60} y="20" textAnchor="middle">{c+1}列</text><path d={`M${35+c*60} 26v12m-4-5 4 5 4-5`}/></g>)}
 {view.board.map((a,i)=>{const r=Math.floor(i/5),c=i%5,ghost=!a&&c===column&&r===4-zooColumnHeight(view.board,c)&&!!nextAnimal;return <g key={i} transform={`translate(${6+c*60} ${42+r*60})`} className={`${a?'zoo-cell-'+a:''} ${lit.has(i)?'zoo-line':''} ${ghost?'zoo-ghost':''}`}><rect width="56" height="56" rx="3"/><text x="28" y="38" textAnchor="middle">{a?glyph[a]:ghost?glyph[nextAnimal!]:''}</text></g>;})}
 </svg><div className="zoo-column-buttons">{[0,1,2,3,4].map(c=><button key={c} data-testid={`zoo-col-${c}`} disabled={!onColumn||zooColumnHeight(view.board,c)===5} aria-label={`第${c+1}列落子`} onPointerEnter={()=>{}} onFocus={()=>{}} onClick={()=>onColumn?.(c)}>{c+1} ↓</button>)}</div></div>;
}
export default function ZooView(props:MainMatchPluginProps){
 const [saved]=useState(()=>acceptedRuntime(props.runtime,'zoo',props.matchId,v=>validateZooRuntime(v,props.players,props.matchId)));
 const [s,set]=useState<ZooState>(()=>saved?structuredClone(saved.state) as ZooState:createZoo({...props,contracts:props.secretContracts}));
 const human=s.players.find(p=>p.isHuman)!,live=useRef(s),done=useRef(false),view=getZooPublicView(s,human.id),wallet=props.players.find(p=>p.id===human.id)?.pieces.length??0;
 const savedDraft=saved?.ui?.zooDraft as {group?:unknown;amount?:unknown;target?:unknown}|undefined;
 const [selected,setGroup]=useState<ZooGroup>(savedDraft?.group==='B'?'B':'A'),[amount,setAmount]=useState(Number.isInteger(savedDraft?.amount)?Math.max(0,Math.min(view.ownBudget,Number(savedDraft!.amount))):1),[target,setTarget]=useState(typeof savedDraft?.target==='string'?savedDraft.target:''),[column,setColumn]=useState(0),[notice,setNotice]=useState('');
 const draft=useRef({group:selected,amount,target}),targetId=view.actors.some(p=>p.id===target&&p.id!==human.id)?target:view.actors.find(p=>p.id!==human.id)!.id,ownTurn=view.status==='PLACING'&&view.placerId===human.id;
 const checkpoint=(next:ZooState)=>props.onRuntimeChange?.({pluginId:'zoo',matchId:props.matchId,state:next,rngStep:0,profileDelta:{},ui:{zooDraft:draft.current}});
 const update=(next:ZooState)=>{live.current=next;set(next);checkpoint(next);};
 const act=(fn:(state:ZooState)=>ZooState)=>{try{update(fn(live.current));setNotice('');playSfx('card');}catch(e){setNotice(e instanceof Error?e.message:'本次未落账。');playSfx('error');}};
 const changeDraft=(patch:Partial<typeof draft.current>)=>{draft.current={...draft.current,...patch};if(patch.group)setGroup(patch.group);if(patch.amount!==undefined)setAmount(patch.amount);if(patch.target!==undefined)setTarget(patch.target);checkpoint(live.current);};
 useEffect(()=>{checkpoint(live.current);},[]);
 useEffect(()=>{if(view.status!=='PLACING'||view.placerId===human.id)return;const id=view.placerId!;const timer=window.setTimeout(()=>{if(live.current!==s)return;act(old=>placeZooAnimal(old,id,chooseZooColumn(buildZooObservation(old,id),createSeededRng(`${s.rngSeed}:zoo-place:${s.round}:${s.placements.length}:${id}`))));},220);return()=>window.clearTimeout(timer);},[s]);
 const payable={...s,players:s.players.map(p=>p.id===human.id?{...p,pieces:props.players.find(a=>a.id===p.id)?.pieces??p.pieces}:p)};
 const peek=()=>{try{const next=burnZooPeek({...live.current,players:payable.players},human.id,targetId);if(!props.onBurnPiece(human.id,`ZOO_PEEK:${s.round}`)){setNotice('匹斯支付未完成，读取未生效。');return;}update(next);playSfx('chip');}catch(e){setNotice(e instanceof Error?e.message:'本次未读取。');}};
 const name=(id:string)=>view.actors.find(p=>p.id===id)?.name??id;
 return <section className="main-plugin zoo-game" data-testid="zoo-game"><header className="zoo-heading"><div><small>重力陈列 / 双组全支付</small><h1>动物园 <span>第{view.round}/5轮</span></h1></div><strong data-testid="zoo-own-budget">你的余额 {view.ownBudget} 点</strong></header>
 <section className="zoo-table"><div className="zoo-board-wrap" onPointerMove={e=>{const bounds=e.currentTarget.getBoundingClientRect();setColumn(Math.max(0,Math.min(4,Math.floor((e.clientX-bounds.left)/bounds.width*5))));}}><ZooBoard view={view} column={ownTurn?column:undefined} onColumn={ownTurn?c=>act(old=>placeZooAnimal(old,human.id,c)):undefined}/></div>
 <section className="zoo-decision"><div className="zoo-own-goal"><b>你的有序目标</b><strong>{view.ownSequence.map(a=>ZOO_NAMES[a]).join(' → ')}</strong><small>{ZOO_NAMES[view.ownCondition.more]}数量 &gt; {ZOO_NAMES[view.ownCondition.less]}：连线分×2</small><span>当前 {view.ownScore} 分 · 仅你可见</span></div>
 <div className="zoo-groups">{(['A','B'] as const).map(g=><button key={g} data-testid={`zoo-group-${g}`} aria-pressed={selected===g} disabled={view.status!=='BIDDING'} className={view.winnerGroup===g?'zoo-winning':''} onClick={()=>changeDraft({group:g})}><b>{g}组</b><span>{view.groups[g].map(a=>glyph[a]).join(' · ')}</span><small>{view.totals?`总价 ${view.totals[g]} · ${view.groupCounts![g]}席`:'总价封存'}</small></button>)}</div>
 {view.status==='BIDDING'?<div className="zoo-actions"><label>秘密暗标<input data-testid="zoo-bid-input" aria-label="动物园秘密出价" type="number" min="0" max={view.ownBudget} step="1" value={amount} onChange={e=>changeDraft({amount:Math.max(0,Math.min(view.ownBudget,Math.floor(Number(e.target.value)||0)))})}/></label><button className="zoo-primary" data-testid="zoo-submit" onClick={()=>act(old=>submitZooBid(old,human.id,{group:selected,amount:Math.min(amount,view.ownBudget)}))}>封存{selected}组 · {Math.min(amount,view.ownBudget)}点</button><small>无论胜负全额支付；空组不参胜。</small></div>:view.status==='PLACING'?<div className="zoo-actions"><b>{name(view.placerId!)}取得摆放权</b><p>{ownTurn?'点击棋盘下方列号落下':'正在落下'}第{view.placements.length+1}/4块：{ZOO_NAMES[view.groups[view.winnerGroup!][view.placements.length]!]}</p><small>顺序固定，落到该列最低空格；满列不可选。</small></div>:view.status==='ROUND_RESULT'?<div className="zoo-actions"><b>四块已全部落盘</b><button className="zoo-primary" data-testid="zoo-next" data-round-continue="true" onClick={()=>act(advanceZooRound)}>进入第{view.round+1}轮</button></div>:<div className="zoo-actions"><b>二十块落盘，终分已核验</b><button className="zoo-primary" data-testid="zoo-finish" onClick={()=>{if(!done.current){done.current=true;props.onComplete(getZooResult(live.current));}}}>确认最终清算</button></div>}
 <div className="zoo-seats" aria-label="公开目标首只与摆放记录">{view.actors.map(p=><span key={p.id}><b>{p.name}</b><small>首只 {glyph[p.first]} · {p.score===null?`摆${p.placed}块`:`终分${p.score}`}</small></span>)}</div>
 </section></section>
 {view.status==='BIDDING'&&<section className="zoo-tools"><label>窥组对象<select data-testid="zoo-peek-target" aria-label="动物园窥组对象" value={targetId} onChange={e=>changeDraft({target:e.target.value})}>{view.actors.filter(p=>p.id!==human.id).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label><button data-testid="zoo-peek" disabled={wallet<1||!canPeekZoo(payable,human.id,targetId)} onClick={peek}>烧1匹斯 · 只窥组别</button><button data-testid="zoo-plan" disabled={!!s.loopholes?.uses.some(u=>u.round===view.round)} onClick={()=>act(old=>planZooAmbush(old,human.id))}>登记冷门低价入场</button>{view.peek&&<b>{name(view.peek.targetId)}已选{view.peek.group}组 · 暗标仍封存</b>}</section>}
 <p className="zoo-notice" role="status">{notice||'非空低总价组胜出；组内最高标摆放。对手预算、完整目标与条件卡封存。'}</p>
 <MatchRegion target="records"><BehaviorLedger frame={getZooLedger(s,human.id)} humanId={human.id}/>{view.history.map(h=><p key={h.round}>第{h.round}轮：A总价{h.totals.A} / B总价{h.totals.B}；{name(h.placerId)}摆放4块。</p>)}</MatchRegion>
 </section>;
}
