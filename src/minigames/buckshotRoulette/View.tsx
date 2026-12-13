import {setAiTimeout,clearAiTimeout} from '../../tempo/timers';
import GameTooltip from '../../components/GameTooltip';
import {createSeededRng} from '../../utils/rng';
import {useEffect,useRef,useState} from 'react';
import type {MinigamePluginProps} from '../../types/minigame';
import {acceptedRuntime} from '../../v2/pluginRuntime';
import {MatchRegion} from '../../v31/BattleDock';
import BehaviorLedger from '../../v3/BehaviorLedger';
import {playSfx} from '../../utils/sfx';
import {useRevealGate} from '../../v3/presentation/revealGate';
import {createBuckshot,getBuckshotPublicView,getBuckshotLedger,buildBuckshotObservation,chooseBuckshotAction,applyBuckshotAction,advanceBuckshot,canUseBuckshotItem,canPeekBuckshot,peekBuckshot,validateBuckshotRuntime,getBuckshotResult,ITEM_NAMES,type BuckshotState,type BuckshotItem,type BuckshotAction} from './engine';
// Browser-only stylesheet import keeps the same runtime importable by Node save/AI tests.
if(typeof document!=='undefined')void import('./styles.css');

export function BuckshotBoard({view}:{view:ReturnType<typeof getBuckshotPublicView>}){
 return <section className="br-board" aria-label="霰弹枪公开状态台"><div className="br-energy">{view.actors.map(p=><article key={p.id}><b>{p.name}</b><strong>{p.health} 电 · {p.wins} 胜</strong><div aria-label={`${p.name}剩余${p.health}格电量`}>{[0,1,2,3].map(i=><i className={i<p.health?'lit':''} key={i}/>)}</div></article>)}</div><div className="br-gun"><svg viewBox="0 0 560 105" role="img" aria-label="封闭枪膛，弹序不可见"><path d="M45 34H424V27H515V55H413L375 79H293L275 56H154L120 92H75L91 58H45Z"/><path className="br-metal" d="M145 34H418V53H145ZM293 60H348V71H293"/><rect className="br-shell-window" x="207" y="33" width="69" height="20"/><text x="241" y="48" textAnchor="middle">封膛</text></svg><div className="br-load-counts"><b className="live">实弹 {view.live}</b><b className="blank">空包 {view.blank}</b><span>余弹 {view.remaining} · 装填 {view.load}</span></div><small>{view.uncalibrated?'极性曾逆转：红蓝账面数量未校准':'红蓝数量按本次装填与公开退壳核对'}</small></div><div className="br-flags"><span data-game-tooltip="buckshotRoulette.SAW" tabIndex={0} className={view.saw?'active':''}>手锯 {view.saw?'已挂载：实弹×2':'未挂载'}</span><span data-game-tooltip="buckshotRoulette.CUFFS" tabIndex={0} className={view.cuffedId?'active':''}>手铐 {view.cuffedId?`${view.actors.find(p=>p.id===view.cuffedId)?.name}待跳过`:'未锁定'}</span></div><div className="br-spent" aria-label="本次装填已公开退壳">{view.spent.length?view.spent.map((r,i)=><span className={r.shell==='LIVE'?'live':'blank'} key={i}>{r.shell==='LIVE'?'实':'空'}{r.kind==='EJECT'?'退':'射'}</span>):<small>尚无公开退壳</small>}</div></section>;
}
export default function BuckshotView(props:MinigamePluginProps){
 const id=props.matchId??'practice-buckshot',gate=useRevealGate(),[saved]=useState(()=>acceptedRuntime(props.runtime,'buckshotRoulette',id,v=>validateBuckshotRuntime(v,props.players,id)));
 const [s,set]=useState<BuckshotState>(()=>saved?structuredClone(saved.state) as BuckshotState:createBuckshot({...props,matchId:id})),live=useRef(s),done=useRef(false),[notice,setNotice]=useState(''),[steal,setSteal]=useState<BuckshotItem>('MAGNIFIER');
 const human=s.players.find(p=>p.isHuman)!,npc=s.players.find(p=>!p.isHuman)!,view=getBuckshotPublicView(s,human.id),myTurn=s.status==='PLAYING'&&s.turn===human.id;
 const wallet=props.players.find(p=>p.id===human.id)?.pieces.length??0;
 const theftChoices:BuckshotItem[]=[...new Set(s.items[npc.id]!.filter(i=>i!=='ADRENALINE'))],stealItem=theftChoices.includes(steal)?steal:theftChoices[0];
 function itemUnavailable(item:BuckshotItem):string|undefined {
  if(!myTurn)return '仅限己方行动回合';
  if(item==='SAW'&&s.saw)return '手锯已挂载，击发或退壳后才可再挂载';
  if(item==='CUFFS'&&(s.cuffedId!==null||s.cuffLock[human.id]))return '当前交接已锁定，不能连续上铐';
  if(item==='CIGARETTE'&&s.hp[human.id]!>=4)return '电量已满4格，无需恢复';
  if(item==='PHONE'&&view.remaining<2)return '余弹不足两发，没有后续弹位可读';
  if(item==='ADRENALINE'){
   if(!stealItem)return '对手没有可窃取的非肾上腺素道具';
   if(!canUseBuckshotItem(s,human.id,item,stealItem))return '所选窃取道具尚不满足使用条件，请更换目标';
  }
  return canUseBuckshotItem(s,human.id,item,item==='ADRENALINE'?stealItem:undefined)?undefined:'桌面已无此道具，或当前装填已结束';
 }
 function peekUnavailable():string|undefined {
  if(!myTurn)return '仅限己方行动回合';
  if(s.modifier?.disablePieceBurn)return '本轮词条禁止烧匹斯';
  if(wallet<1)return '匹斯不足，需要1枚匹斯';
  if(s.peekKeys.includes(`${human.id}:${s.load}:${s.cursor}`))return '当前膛位已读取，击发或退壳后才可再次读取';
  return undefined;
 }
 const checkpoint=(next:BuckshotState)=>props.onRuntimeChange?.({pluginId:'buckshotRoulette',matchId:id,state:next,rngStep:next.randomStep,profileDelta:{}});
 function update(next:BuckshotState){const before=live.current,publish=()=>{if(live.current!==before)return;live.current=next;checkpoint(next);set(next);};if(next.history.at(-1)?.kind==='SHOT'&&next.history.length>before.history.length)gate.defer(`${id}:shot:${next.history.length}`,'实空与电量即将核销',publish);else publish();}
 function act(a:BuckshotAction){if(gate.pending())return;try{update(applyBuckshotAction(live.current,human.id,a));setNotice('');playSfx('card');}catch(e){setNotice(e instanceof Error?e.message:'当前动作不可用。');}}
 useEffect(()=>{checkpoint(live.current);},[]);
 useEffect(()=>{if(s.status!=='PLAYING'||s.turn!==npc.id)return;const timer=setAiTimeout(()=>{if(live.current!==s)return;const action=chooseBuckshotAction(buildBuckshotObservation(s,npc.id),createSeededRng(`${s.rngSeed}:buckshot-ai:${s.round}:${s.load}:${s.cursor}:${s.history.length}:${npc.id}`));update(applyBuckshotAction(s,npc.id,action));},430);return()=>clearAiTimeout(timer);},[s]);
 function peek(){if(wallet<1){setNotice('匹斯不足，枪膛仍封存。');return;}try{const next=peekBuckshot(live.current,human.id);if(!props.onBurnPiece(human.id,`BR_PEEK:${s.round}:${s.load}:${s.cursor}`)){setNotice('未成功支付，枪膛仍封存。');return;}update(next);playSfx('chip');}catch(e){setNotice(e instanceof Error?e.message:'本发不可再读。');}}
 return <section className="main-plugin br-game" data-testid="buckshot-game"><header className="br-heading"><div><small>BUCKSHOT / 电量清算</small><h1>恶魔轮盘 <span>第{s.round}/3局</span></h1></div><b>先取2胜</b></header><BuckshotBoard view={view}/>
 <section className="br-trays" aria-label="双方桌面道具"><div><header><b>你的道具</b><small>{s.items[human.id]!.length}/8</small></header><div className="br-items">{Array.from({length:8},(_,i)=>{const item=s.items[human.id]![i];return item?<GameTooltip key={i} tooltip={`buckshotRoulette.${item}`} unavailable={itemUnavailable(item)}><button key={i} data-testid={`buckshot-item-${i}`} disabled={!myTurn||!canUseBuckshotItem(s,human.id,item,item==='ADRENALINE'?stealItem:undefined)}  onClick={()=>act({kind:'USE',item,...(item==='ADRENALINE'&&stealItem?{steal:stealItem}:{})})}><span>{({MAGNIFIER:'⌕',SAW:'╱',CUFFS:'∞',BEER:'▥',CIGARETTE:'▰',INVERTER:'⇄',PHONE:'☎',ADRENALINE:'↑',MEDICINE:'✚'})[item]}</span><b>{ITEM_NAMES[item]}</b></button></GameTooltip>:<div className="br-item-empty" key={i}>·</div>;})}</div></div><div><header><b>{npc.name}的道具</b><small>{s.items[npc.id]!.length}/8</small></header><div className="br-enemy-items">{s.items[npc.id]!.map((item,i)=><span key={i} data-game-tooltip={`buckshotRoulette.${item}`} tabIndex={0}>{ITEM_NAMES[item]}</span>)}</div>{s.items[human.id]!.includes('ADRENALINE')&&<label>窃取并立即使用<GameTooltip tooltip={"buckshotRoulette.steal"} unavailable={(!myTurn||!theftChoices.length)?((!myTurn)?"仅限己方行动回合":"对手没有可窃取的非肾上腺素道具。"):undefined}><select aria-label="肾上腺素窃取道具" value={stealItem??''} disabled={!myTurn||!theftChoices.length} onChange={e=>setSteal(e.target.value as BuckshotItem)}>{theftChoices.length?theftChoices.map(item=><option value={item} key={item}>{ITEM_NAMES[item]}</option>):<option value="">无可窃取道具</option>}</select></GameTooltip></label>}</div></section>
 <section className="br-actions" aria-label="执枪核心操作">{s.status==='PLAYING'?<><p>{myTurn?'轮到你执枪':'对手正在核对装填记录…'}</p><div><GameTooltip tooltip={"buckshotRoulette.shootEnemy"} unavailable={(!myTurn)?((!myTurn)?"仅限己方行动回合":"当前步骤尚未完成，请核对本项的使用条件。"):undefined}><button data-testid="buckshot-shoot-enemy" className="br-primary" disabled={!myTurn} onClick={()=>act({kind:'FIRE',target:'OPPONENT'})}>朝对手开枪</button></GameTooltip><GameTooltip tooltip={"buckshotRoulette.shootSelf"} unavailable={(!myTurn)?((!myTurn)?"仅限己方行动回合":"当前步骤尚未完成，请核对本项的使用条件。"):undefined}><button data-testid="buckshot-shoot-self" disabled={!myTurn} onClick={()=>act({kind:'FIRE',target:'SELF'})}>朝自己开枪</button></GameTooltip><GameTooltip tooltip={"buckshotRoulette.burn"} unavailable={peekUnavailable()}><button data-testid="buckshot-peek" disabled={wallet<1||!canPeekBuckshot(s,human.id)} onClick={peek}>烧1匹斯 · 私看下一发</button></GameTooltip></div></>:s.status==='FINISHED'?<><p>{s.players.find(p=>p.id===s.winnerId)?.name}先取两胜，电量账簿已封盘。</p><button data-testid="buckshot-finish" className="br-primary" onClick={()=>{if(!done.current){done.current=true;props.onComplete(getBuckshotResult(live.current));}}}>确认淘汰结果</button></>:<><p>{s.history.at(-1)?.summary}</p><button data-testid="buckshot-next" data-round-continue="true" className="br-primary" onClick={()=>{if(gate.pending())return;try{update(advanceBuckshot(live.current));}catch(e){setNotice(String(e));}}}>{s.status==='ROUND_RESULT'?'开始下一局':'继续执枪'}</button></>}</section>
 <p className="br-notice" role="status">{notice||`封盘同电量优先编号：${view.priorityName}。`}</p>{view.ownReceipts.length>0&&<div className="br-private" data-testid="buckshot-private">仅你可读：{view.ownReceipts.map((r,i)=><span key={i}>后第{r.offset}发 {r.shell==='LIVE'?'实弹':'空包'}</span>)}</div>}
 <MatchRegion target="records"><BehaviorLedger frame={getBuckshotLedger(s,human.id)} humanId={human.id}/><p>每局电量4，先胜2局。香烟决胜局有效；手锯自射也变为2点伤害。逆转后公布计数仅为未校准账面数，不公开下一发或对手私密收据。</p>{s.history.slice(-10).map(h=><p key={h.event}>{h.event} · {h.summary}</p>)}</MatchRegion>
 </section>;
}
