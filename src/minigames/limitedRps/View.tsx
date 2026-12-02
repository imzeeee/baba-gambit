import {MatchRegion} from '../../v31/BattleDock';
import {useRevealGate} from '../../v3/presentation/revealGate';
import {modifierInitialResource} from '../../m6/modifiers';
import {useEffect,useRef,useState} from 'react';
import type {MinigamePluginProps} from '../../types/minigame';
import {acceptedRuntime} from '../../v2/pluginRuntime';
import {createTrackedRng} from '../../v2/random';
import PixelAvatar from '../../components/pixel/PixelAvatar';
import {getContestantPresentation} from '../../data/npcs';
import {playSfx} from '../../utils/sfx';
import {RpsDashboard} from '../../v3/DeathPanels';
import {buildRpsDashboard,buildRpsLedgerFrame} from '../../v3/deathAdapters';
import BehaviorLedger from '../../v3/BehaviorLedger';
import {createLimitedRps,validateLimitedRpsRuntime,buildRpsObservation,chooseRpsCard,chooseRpsBet,sealRpsCard,applyRpsBet,advanceRpsRound,rpsBetLimits,canLockRpsSuit,lockRpsSuit,resolveRpsTiebreak,getRpsResult,RPS_SUITS,RPS_LABELS,type RpsSuit,type LimitedRpsState} from './engine';

export default function LimitedRpsView(props:MinigamePluginProps){
  const gate=useRevealGate();const id=props.matchId??'practice-rps';const [saved]=useState(()=>acceptedRuntime(props.runtime,'limitedRps',id,v=>validateLimitedRpsRuntime(v,props.players,id)));
  const [rng]=useState(()=>createTrackedRng(props.rngSeed??1,saved?.rngStep??0));
  const [s,set]=useState<LimitedRpsState>(()=>saved?structuredClone(saved.state) as LimitedRpsState:createLimitedRps({...props,matchId:id}));
  const live=useRef(s),done=useRef(false);const [suit,setSuit]=useState<RpsSuit>('ROCK'),[ban,setBan]=useState<RpsSuit>('ROCK'),[raise,setRaise]=useState(1),[notice,setNotice]=useState('');
  const human=s.players.find(p=>p.isHuman)!,npc=s.players.find(p=>!p.isHuman)!,turn=s.status==='BETTING'&&s.turn===human.id,limit=rpsBetLimits(s,human.id);
  const checkpoint=(next:LimitedRpsState)=>props.onRuntimeChange?.({pluginId:'limitedRps',matchId:id,state:next,rngStep:rng.getStep(),profileDelta:{}});
  function update(next:LimitedRpsState){const before=live.current;const publish=()=>{if(live.current!==before)return;live.current=next;checkpoint(next);set(next);};if(next.history.length>before.history.length||next.status==='FINISHED'&&before.status!=='FINISHED')gate.defer(`${id}:rps:${next.round}:${next.history.length}:${next.status}`,'暗扣花色与底池即将揭晓',publish);else publish();}
  function act(fn:(st:LimitedRpsState)=>LimitedRpsState){if(gate.pending())return;try{update(fn(live.current));setNotice('');if(!gate.pending())playSfx('card');}catch(e){setNotice(e instanceof Error?e.message:'操作无效。');}}
  useEffect(()=>{checkpoint(live.current);},[]);
  useEffect(()=>{if(s.status!=='BETTING'||s.turn===human.id)return;const timer=window.setTimeout(()=>{if(live.current!==s)return;act(st=>applyRpsBet(st,npc.id,chooseRpsBet(buildRpsObservation(st,npc.id),rng.next)));},600);return()=>window.clearTimeout(timer);},[s]);
  useEffect(()=>{if(s.status==='FINISHED'&&!done.current){done.current=true;props.onComplete(getRpsResult(s));}},[s,props.onComplete]);
  function seal(){act(st=>{let next=sealRpsCard(st,human.id,suit);next=sealRpsCard(next,npc.id,chooseRpsCard(buildRpsObservation(next,npc.id),rng.next));return next;});}
  function lock(){try{const next=lockRpsSuit(live.current,human.id,ban);if(!props.onBurnPiece(human.id,`RPS_LOCK:${s.round}`)){setNotice('支付未成功，未封锁花色。');return;}update(next);setNotice(`已烧1匹斯，本轮对手禁止使用${RPS_LABELS[ban]}。`);playSfx('chip');}catch(e){setNotice(e instanceof Error?e.message:'未支付。');}}
  return <section className="main-plugin m3-death"><MatchRegion target="records"><div className="main-header"><div><span className="section-label">DEATH MATCH / LIMITED RPS</span><h1>限定卡片猜拳</h1></div><span>第 {s.round} / 9 轮</span></div></MatchRegion>
    <MatchRegion target="records"><p className="main-help">各有石头／剪刀／布各3张与{modifierInitialResource(20,props.modifier)}临时筹码。每轮先暗扣一张再押注，底注1，加注1–5且双方均可匹配，每轮最多4次。弃牌也消耗并公开该轮两张牌；平局退还各自下注。九轮或一方筹码归零后比较筹码，同分公开无放回抽牌加赛。</p></MatchRegion>
    <MatchRegion target="records"><div className="m3-duel-faces">{s.players.map(p=><article key={p.id}><PixelAvatar seed={p.avatarSeed} name={p.name} emotion={p.emotion} accent={getContestantPresentation(p.id).accent}/><h2>{p.name}</h2><span>筹码 {s.chips[p.id]} · ◇{p.pieces.length} · 剩余总牌数 {9-s.history.length-(s.status==='BETTING'?1:0)}</span>{s.locks[p.id]&&<small>本轮禁止：{RPS_LABELS[s.locks[p.id]!]}</small>}</article>)}</div></MatchRegion>
    <RpsDashboard data={buildRpsDashboard(s)}/><BehaviorLedger frame={buildRpsLedgerFrame(s)}/>
    {s.status==='SELECT'&&<section className="main-decision"><h2>先封锁，再暗扣</h2><MatchRegion target="records"><p className="main-help">你的剩余牌池：{RPS_SUITS.map(c=>`${RPS_LABELS[c]} ${s.hands[human.id]!.filter(x=>x===c).length}`).join(' / ')}。双方本轮的暗扣牌都须等到揭晓，才能见到牌面。</p></MatchRegion><div className="main-actions"><select aria-label="禁止对手花色" value={ban} onChange={e=>setBan(e.target.value as RpsSuit)}>{RPS_SUITS.map(c=><option value={c} key={c}>{RPS_LABELS[c]}</option>)}</select><button className="button burn-button" disabled={props.modifier?.disablePieceBurn || !canLockRpsSuit(s,human.id,ban)} onClick={lock}>烧1匹斯 · 本轮禁用花色</button></div><MatchRegion target="records"><p className="main-help">每轮一次；对手仅剩该花色或该花色已耗尽时不可支付。现有匹斯：{human.pieces.length}。</p></MatchRegion><div className="main-actions">{RPS_SUITS.map(c=><button key={c} className={`button ${suit===c?'primary':''}`} aria-pressed={suit===c} disabled={!s.hands[human.id]!.includes(c)||s.locks[human.id]===c} onClick={()=>setSuit(c)}>{RPS_LABELS[c]} · {s.hands[human.id]!.filter(x=>x===c).length}</button>)}<button className="button primary" disabled={!s.hands[human.id]!.includes(suit)||s.locks[human.id]===suit} onClick={seal}>暗扣牌，进入押注</button></div></section>}
    {s.status==='BETTING'&&<section className="main-decision"><div className="m3-pot">公共底池 <b>{s.pot}</b> · 本轮加注 {s.raises}/4</div><h2>{turn?'轮到你押注':'对手正在计算公开牌池…'}</h2><p>需要跟注 {limit.toCall}。双方只知道自己的暗扣牌和公开历史。</p><div className="main-actions"><button className="button" disabled={!turn||limit.toCall>0} onClick={()=>act(st=>applyRpsBet(st,human.id,{kind:'CHECK'}))}>过牌</button><button className="button" disabled={!turn||limit.toCall<=0} onClick={()=>act(st=>applyRpsBet(st,human.id,{kind:'CALL'}))}>跟注 {limit.toCall}</button><button className="button" disabled={!turn} onClick={()=>act(st=>applyRpsBet(st,human.id,{kind:'FOLD'}))}>弃牌止损</button><label>加注<input aria-label="猜拳加注筹码" type="number" min={1} max={Math.max(1,limit.maxRaise)} value={raise} onChange={e=>setRaise(Number(e.target.value))}/></label><button className="button primary" disabled={!turn||s.raises>=4||!Number.isInteger(raise)||raise<1||raise>limit.maxRaise} onClick={()=>act(st=>applyRpsBet(st,human.id,{kind:'RAISE',amount:raise}))}>加注并施压</button></div></section>}
    {s.status==='ROUND_RESULT'&&<section className="main-round-result"><h2>同步翻牌，底池已结算</h2><p>{s.history.at(-1)?.foldedId?'弃牌者止损，双方所选牌仍计入公开牌池。':s.history.at(-1)?.winnerId?'胜者收取全部底池。':'平局，退还各自下注。'}</p><button className="button primary" data-round-continue onClick={()=>act(advanceRpsRound)}>进入下一轮猜拳</button></section>}
    {s.status==='TIEBREAK'&&<button className="button primary" onClick={()=>act(st=>resolveRpsTiebreak(st,rng.next))}>终场筹码相同，公开抽牌加赛</button>}
    <MatchRegion target="records"><details className="main-round-result"><summary>双方已打出历史牌面 · 精简战报</summary>{s.history.length===0?<p>尚无公开牌面。</p>:s.history.map(h=><p key={h.round}>R{h.round} · {s.players.map(p=>`${p.name}：${RPS_LABELS[h.cards[p.id]!]}`).join(' / ')} · {h.foldedId?'弃牌':h.winnerId?'胜者收池':'平局退注'}</p>)}</details></MatchRegion>{notice&&<p className="main-notice" role="status">{notice}</p>}
  </section>;
}
