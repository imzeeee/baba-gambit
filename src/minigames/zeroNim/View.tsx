import {useEffect,useRef,useState} from 'react';
import type {MinigamePluginProps} from '../../types/minigame';
import type {PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import {acceptedRuntime} from '../../v2/pluginRuntime';
import {createTrackedRng} from '../../v2/random';
import {MatchRegion} from '../../v31/BattleDock';
import BehaviorLedger from '../../v3/BehaviorLedger';
import {useRevealGate} from '../../v3/presentation/revealGate';
import {playSfx} from '../../utils/sfx';
import {createZeroNim,applyZeroBet,playZeroCard,advanceZeroRound,zeroLimits,burnZeroPeek,canPeekZero,planZeroLock,buildZeroObservation,chooseZeroAction,getZeroPublicView,getZeroLedger,getZeroResult,validateZeroRuntime,type ZeroState,type ZeroBet} from './engine';
if(typeof document!=='undefined')void import('./zero.css');
function Card({value,color=0,hidden=false}:{value:number;color?:number;hidden?:boolean}){return <svg viewBox="0 0 58 72" className={`zero-card zero-color-${color}`} role="img" aria-label={hidden?'对方暗牌':`数字${value}`}><rect x="2" y="2" width="54" height="68" rx="3"/><path d="M8 12h8M42 60h8"/><text x="29" y="49" textAnchor="middle">{hidden?'?':value}</text></svg>;}
export function ZeroBoard({view}:{view:ReturnType<typeof getZeroPublicView>}){
 const name=(id:string)=>view.actors.find(a=>a.id===id)?.name??'';
 return <section className="zero-board" data-testid="zero-board" aria-label="零式尼姆压力牌桌">
  <div className="zero-seats">{view.actors.map(a=><div key={a.id} className={view.turn===a.id?'is-turn':''}><b>{a.name}</b><strong>{a.chips} 筹码</strong><span>余牌 {a.remaining}</span></div>)}</div>
  <div className={`zero-gauge ${view.total>=7?'is-danger':''} ${view.total>=10?'is-burst':''}`} data-testid="zero-pressure"><svg viewBox="0 0 320 105" role="img" aria-label={`公共总和${view.total}，9安全，10爆牌`}><text x="160" y="28" textAnchor="middle" className="zero-total">总和 {view.total}</text>{Array.from({length:10},(_,i)=><g key={i}><rect x={12+i*30} y="42" width="26" height="24" className={`${i<=view.total?'is-filled':''} ${i>=7?'danger':''}`}/><text x={25+i*30} y="85" textAnchor="middle">{i}</text></g>)}<text x="160" y="102" textAnchor="middle" className="zero-limit">{view.total>=10?'熔断 · 出牌者判负':'9仍安全 ｜ 10立即爆牌'}</text></svg><span className="zero-pot">底池 <b>{view.pot}</b> 筹码</span></div>
  <div className="zero-opponent"><span>对方暗牌 · 仅公开剩余张数</span><div>{Array.from({length:view.opponent.remaining},(_,i)=><Card key={i} value={0} hidden/>)}</div></div>
  <div className="zero-track" aria-label="本手公开出牌轨迹"><span>公开轨迹</span><div>{view.plays.length?view.plays.map((p,i)=><span key={i} title={`${name(p.actorId)}：${p.before}+${p.card.value}=${p.after}`} className={p.after>=10?'is-burst':''}><b>{name(p.actorId)}</b><strong>{p.card.value}</strong><small>→ {p.after}</small></span>):<small>尚未出牌 · 0也占用一次手牌</small>}</div></div>
  {view.peek&&<p className="zero-peek-receipt" data-testid="zero-peek-receipt">查零回执：探测当时对方剩余 <b>{view.peek.zeros}</b> 张0；其他点数未读取。</p>}
  {view.lockDeclared&&<p className="zero-lock-sign">控零声明已登记 · 须在9出0并净赢才计破局</p>}
 </section>;
}
export default function ZeroNimView(props:MinigamePluginProps){
 const matchId=props.matchId??'zero-practice',gate=useRevealGate(),[saved]=useState(()=>acceptedRuntime(props.runtime,'zeroNim',matchId,value=>validateZeroRuntime(value,props.players,matchId))),[rng]=useState(()=>createTrackedRng(props.rngSeed??1,saved?.rngStep??0));
 const [state,setState]=useState<ZeroState>(()=>saved?structuredClone(saved.state) as ZeroState:createZeroNim({players:props.players,contracts:props.contracts,day:props.day,matchId,rngSeed:props.rngSeed,difficulty:props.difficulty,modifier:props.modifier})),live=useRef(state),done=useRef(false),[raise,setRaise]=useState(1),[notice,setNotice]=useState('');
 const human=state.players.find(p=>p.isHuman)??state.players[0]!,npc=state.players.find(p=>p.id!==human.id)!,view=getZeroPublicView(state,human.id),limits=zeroLimits(state,human.id),wallet=props.players.find(p=>p.id===human.id)?.pieces.length??0,turn=state.turn===human.id,active=['BETTING','RESPONSE','PLAY'].includes(state.status);
 const checkpoint=(next:ZeroState)=>props.onRuntimeChange?.({pluginId:'zeroNim',matchId,state:next,rngStep:rng.getStep(),profileDelta:{}});
 function update(next:ZeroState){const before=live.current,publish=()=>{if(live.current!==before)return;live.current=next;setState(next);checkpoint(next);};if(next.history.length>before.history.length)gate.defer(`${matchId}:zero:${next.round}`,'总和与底池即将核对',publish);else publish();}
 function act(action:(s:ZeroState)=>ZeroState){if(gate.pending())return;try{update(action(live.current));setNotice('');playSfx('card');}catch(e){setNotice(e instanceof Error?e.message:String(e));}}
 useEffect(()=>{checkpoint(live.current);},[]);
 useEffect(()=>{if(!['BETTING','RESPONSE','PLAY'].includes(state.status)||state.turn!==npc.id)return;const timer=window.setTimeout(()=>{if(live.current!==state)return;const a=chooseZeroAction(buildZeroObservation(state,npc.id),rng.next);act(s=>a.kind==='PLAY'?playZeroCard(s,npc.id,a.index):applyZeroBet(s,npc.id,a));},300);return()=>window.clearTimeout(timer);},[state]);
 function peek(){if(wallet<1){setNotice('匹斯不足，未取得查零回执。');return;}try{const next=burnZeroPeek(live.current,human.id);if(!props.onBurnPiece(human.id,`ZERO_PEEK:${state.round}`)){setNotice('付款未完成，手牌继续封存。');return;}update(next);playSfx('chip');}catch(e){setNotice(e instanceof Error?e.message:String(e));}}
 const bet=(a:ZeroBet)=>act(s=>applyZeroBet(s,human.id,a));
 return <section className="main-plugin zero-game" data-testid="zero-game"><header className="zero-heading"><div><small>零号熔断桌</small><h1>零式尼姆 <span>第{state.round}/6手</span></h1></div><span>同筹终裁：{state.players.find(p=>p.id===state.tiePriorityId)?.name}</span></header><ZeroBoard view={view}/>
  <section className="zero-controls" aria-label="下注与出牌"><p role="status">{state.status==='ROUND_RESULT'?'本手底池已结清。':state.status==='FINISHED'?'六手清算完成。':!turn?'对方正在核算公开总和。':state.status==='PLAY'?'下注已匹配，请打出一张；不能撤回。':state.status==='RESPONSE'?`对方加注，须跟 ${limits.toCall} 筹码或弃牌。`:'先下注，再打牌；过牌直接进入选牌。'}</p>
   {active&&<><div className="zero-hand" aria-label="你的剩余手牌">{view.own.cards.map((card,index)=><button key={card.id} data-testid={`zero-play-${index}`} disabled={!turn||state.status!=='PLAY'} className={state.total+card.value>=10?'will-burst':''} onClick={()=>act(s=>playZeroCard(s,human.id,index))}><Card value={card.value} color={card.color}/><small>{state.total+card.value>=10?'出牌将爆表':card.value===0?'总和不变':`总和→${state.total+card.value}`}</small></button>)}</div>
   <div className="zero-bets"><button data-testid="zero-check" disabled={!turn||state.status!=='BETTING'} onClick={()=>bet({kind:'CHECK'})}>过牌 · 准备出牌</button><button data-testid="zero-call" disabled={!turn||state.status!=='RESPONSE'||limits.toCall<1} onClick={()=>bet({kind:'CALL'})}>跟注 {Math.max(0,limits.toCall)}</button><button data-testid="zero-fold" disabled={!turn||state.status==='PLAY'} onClick={()=>bet({kind:'FOLD'})}>弃牌止损</button><label>加注<input type="number" aria-label="零式尼姆加注" data-testid="zero-raise-input" min="1" max="3" value={raise} onChange={e=>setRaise(Number(e.target.value))}/></label><button data-testid="zero-raise" disabled={!turn||state.status==='PLAY'||state.raises>=2||!Number.isInteger(raise)||raise<1||raise>limits.maxRaise} onClick={()=>bet({kind:'RAISE',amount:raise})}>加注施压</button></div></>}
   {state.status==='ROUND_RESULT'&&<button className="zero-primary" data-testid="zero-next" data-round-continue="true" onClick={()=>act(advanceZeroRound)}>进入下一手</button>}
   {state.status==='FINISHED'&&<button className="zero-primary" data-testid="zero-finish" onClick={()=>{if(!done.current){done.current=true;props.onComplete(getZeroResult(live.current));}}}>确认淘汰结果 · {state.players.find(p=>p.id===state.winnerId)?.name}胜</button>}
  </section>
  {active&&<div className="zero-tools"><button data-testid="zero-peek" disabled={wallet<1||!canPeekZero(state,human.id)} onClick={peek}>烧1匹斯 · 查对方剩余0</button><button data-testid="zero-plan" disabled={!turn||!['BETTING','PLAY'].includes(state.status)||state.total!==9||!view.own.cards.some(c=>c.value===0)||!!state.loopholes?.uses.some(u=>u.round===state.round)} onClick={()=>act(s=>planZeroLock(s,human.id))}>控零锁九 · 递回压力</button></div>}
  <p className="zero-notice" role="status">{notice||'每次出牌前最多两次加注，须全额应价。爆到10即输，八牌安全平分。'}</p>
  <MatchRegion target="records"><BehaviorLedger frame={getZeroLedger(state,human.id)} humanId={human.id}/>{view.history.map(h=><p key={h.round}>第{h.round}手 · {h.foldedId?'弃牌，不亮余牌':h.burstId?`总和${h.total}爆表`:'八牌安全平分'} · 底池{h.pot}筹码。</p>)}</MatchRegion>
 </section>;
}
export function ZeroReplay({runtime,viewerId}:{runtime:PluginRuntimeSnapshot;viewerId:string}){return <ZeroBoard view={getZeroPublicView(runtime.state as ZeroState,viewerId)}/>;}
