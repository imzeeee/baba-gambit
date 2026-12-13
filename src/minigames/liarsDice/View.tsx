import {setAiTimeout,clearAiTimeout} from '../../tempo/timers';
import GameTooltip from '../../components/GameTooltip';
import {MatchRegion} from '../../v31/BattleDock';
import {useRevealGate} from '../../v3/presentation/revealGate';
import {useEffect,useRef,useState} from 'react';
import type {MinigamePluginProps} from '../../types/minigame';
import {acceptedRuntime} from '../../v2/pluginRuntime';
import {createTrackedRng} from '../../v2/random';
import PixelAvatar from '../../components/pixel/PixelAvatar';
import {getContestantPresentation} from '../../data/npcs';
import {playSfx} from '../../utils/sfx';
import {DiceDashboard} from '../../v3/DeathPanels';
import {buildDiceDashboard,buildDiceLedgerFrame} from '../../v3/deathAdapters';
import BehaviorLedger from '../../v3/BehaviorLedger';
import {createLiarsDice,validateLiarsDiceRuntime,buildDiceObservation,chooseDiceAction,applyDiceDecision,submitDiceBid,challengeDice,advanceDiceRound,canPeekDice,peekDice,getDiceResult,legalDiceBid,diceBidProbability,type LiarsDiceState} from './engine';

export default function LiarsDiceView(props:MinigamePluginProps){
  const gate=useRevealGate();const id=props.matchId??'practice-dice';const [saved]=useState(()=>acceptedRuntime(props.runtime,'liarsDice',id,v=>validateLiarsDiceRuntime(v,props.players,id)));
  const [rng]=useState(()=>createTrackedRng(props.rngSeed??1,saved?.rngStep??0));const [s,set]=useState<LiarsDiceState>(()=>saved?structuredClone(saved.state) as LiarsDiceState:createLiarsDice({...props,matchId:id},rng.next));
  const live=useRef(s),done=useRef(false);const [quantity,setQuantity]=useState(1),[face,setFace]=useState(1),[notice,setNotice]=useState('');
  const human=s.players.find(p=>p.isHuman)!,npc=s.players.find(p=>!p.isHuman)!,humanTurn=s.status==='BIDDING'&&s.turn===human.id,total=Object.values(s.counts).reduce((a,b)=>a+b,0),last=s.history.at(-1);
  const checkpoint=(next:LiarsDiceState)=>props.onRuntimeChange?.({pluginId:'liarsDice',matchId:id,state:next,rngStep:rng.getStep(),profileDelta:{}});
  function update(next:LiarsDiceState){const before=live.current;const publish=()=>{if(live.current!==before)return;live.current=next;checkpoint(next);set(next);};if(next.history.length>before.history.length||next.status==='FINISHED'&&before.status!=='FINISHED')gate.defer(`${id}:dice:${next.round}:${next.history.length}:${next.status}`,'骰盅封存，等待开盅裁决',publish);else publish();}
  function act(fn:(st:LiarsDiceState)=>LiarsDiceState){if(gate.pending())return;try{update(fn(live.current));setNotice('');if(!gate.pending())playSfx('card');}catch(e){setNotice(e instanceof Error?e.message:'操作无效。');}}
  useEffect(()=>{checkpoint(live.current);},[]);
  useEffect(()=>{if(s.status!=='BIDDING'||s.turn===human.id)return;const timer=setAiTimeout(()=>{if(live.current!==s)return;act(st=>applyDiceDecision(st,npc.id,chooseDiceAction(buildDiceObservation(st,npc.id),rng.next)));},600);return()=>clearAiTimeout(timer);},[s]);
  useEffect(()=>{if(s.status==='FINISHED'&&!done.current){done.current=true;props.onComplete(getDiceResult(s));}},[s,props.onComplete]);
  function peek(){try{const trial=createTrackedRng(props.rngSeed??1,rng.getStep()),next=peekDice(live.current,human.id,trial.next);if(!props.onBurnPiece(human.id,`DICE_PEEK:${s.round}`)){setNotice('未支付成功，未透露骰子。');return;}rng.next();update(next);setNotice('已烧1匹斯。只向你透露一颗骰子，本盅不可再次支付。');playSfx('chip');}catch(e){setNotice(e instanceof Error?e.message:'未支付。');}}
  const minimum=()=>{for(let q=1;q<=total;q++)for(let f=1;f<=6;f++)if(legalDiceBid({quantity:q,face:f},s.bid,total)){setQuantity(q);setFace(f);return;}};
  const bidLegal=legalDiceBid({quantity,face},s.bid,total);
  return <section className="main-plugin m3-death"><MatchRegion target="records"><div className="main-header"><div><span className="section-label">DEATH MATCH / LIAR'S DICE</span><h1>吹牛骰盅</h1></div><span>第 {s.round} 盅 · 纯点数</span></div></MatchRegion>
    <MatchRegion target="records"><p className="main-help">双方各5颗私密骰子，每盅重新摇骰。1点不是万能，只数叫价的真实点数。加价须提高数量，或同数量提高点数；不能超过全场骰数。质疑时全部开盅：叫价属实则质疑者掉1骰，否则叫价者掉1骰。输家下盅先叫，先归零者败，最多9次质疑收束。</p></MatchRegion>
    <div className="m3-duel-faces">{s.players.map(p=><article key={p.id}><PixelAvatar seed={p.avatarSeed} name={p.name} emotion={p.emotion} accent={getContestantPresentation(p.id).accent}/><h2>{p.name}</h2><span>剩余骰子 {s.counts[p.id]} · ◇{p.pieces.length}</span></article>)}</div>
    <DiceDashboard data={buildDiceDashboard(s)}/><BehaviorLedger frame={buildDiceLedgerFrame(s)}/>
    {s.status==='BIDDING'&&<section className="main-decision"><div className="m3-pot">{s.bid?<>{s.players.find(p=>p.id===s.bid!.actorId)!.name}叫价：至少 <b>{s.bid.quantity}</b> 个 <b>{s.bid.face}</b> 点</>:'尚无叫价，先手必须先报一个有效价格。'}</div><h2>{humanTurn?'轮到你叫价或质疑':'对手正在估算二项概率…'}</h2><div className="main-actions"><label>数量<input data-game-tooltip={"liarsDice.bid"} aria-label="骰盅叫价数量" type="number" min={1} max={total} value={quantity} onChange={e=>setQuantity(Number(e.target.value))}/></label><label>点数<select data-game-tooltip={"liarsDice.bid"} aria-label="骰盅叫价点数" value={face} onChange={e=>setFace(Number(e.target.value))}>{[1,2,3,4,5,6].map(n=><option key={n} value={n}>{n}点</option>)}</select></label><GameTooltip tooltip={"liarsDice.bid"} unavailable={(!humanTurn)?((!humanTurn)?"仅限己方行动回合":"下一口必须高于上一口，数量与点数需在允许范围内。"):undefined}><button className="button" disabled={!humanTurn} onClick={minimum}>填入最低合法叫价</button></GameTooltip><GameTooltip tooltip={"liarsDice.bid"} unavailable={(!humanTurn||!bidLegal)?((!humanTurn)?"仅限己方行动回合":"下一口必须高于上一口，数量与点数需在允许范围内。"):undefined}><button className="button primary" disabled={!humanTurn||!bidLegal} onClick={()=>act(st=>submitDiceBid(st,human.id,quantity,face))}>提高叫价</button></GameTooltip><GameTooltip tooltip={"liarsDice.challenge"} unavailable={(!humanTurn||!s.bid)?((!humanTurn)?"仅限己方行动回合":"尚无上一口叫价可以质疑。"):undefined}><button className="button" disabled={!humanTurn||!s.bid} onClick={()=>act(st=>challengeDice(st,human.id))}>开盅质疑</button></GameTooltip><GameTooltip tooltip={"liarsDice.burn"} unavailable={(props.modifier?.disablePieceBurn || !canPeekDice(s,human.id))?((props.modifier?.disablePieceBurn)?"本轮词条禁止烧匹斯":"每轮限看一颗未读骰子，需持有匹斯且存在未读目标。"):undefined}><button className="button burn-button" disabled={props.modifier?.disablePieceBurn || !canPeekDice(s,human.id)} onClick={peek}>烧1匹斯 · 偷看对手一颗骰子</button></GameTooltip></div>{humanTurn&&!bidLegal&&<MatchRegion target="records"><p className="main-help">该叫价未严格提高，或超过现有骰子总数。</p></MatchRegion>}<MatchRegion target="records"><p className="main-help">每盅限偷看一次，已看过不重复扣费；现有匹斯 {human.pieces.length}。</p></MatchRegion>{props.difficulty==='rookie'&&s.bid&&<MatchRegion target="records"><p className="main-help">菜鸟提示：仅据你已知信息，该叫价属实的基础概率约 {Math.round(diceBidProbability(buildDiceObservation(s,human.id),s.bid)*100)}%。对手并不能看你的骰面。</p></MatchRegion>}</section>}
    {(s.peeks[human.id]?.length??0)>0&&<p className="main-notice">仅你可读：对手第 {s.peeks[human.id]![0]!.index+1} 颗骰子为 {s.peeks[human.id]![0]!.value} 点。本盅已用特权。</p>}
    {s.status==='ROUND_RESULT'&&last&&<section className="main-round-result"><h2>开盅完成</h2><p>叫价 {last.bid.quantity} 个 {last.bid.face} 点，实际 {last.matches} 个。{s.players.find(p=>p.id===last.loserId)!.name}失去1骰，下盅先手。</p><button className="button primary" data-round-continue onClick={()=>act(st=>advanceDiceRound(st,rng.next))}>重摇骰子，进入下一盅</button></section>}
    <MatchRegion target="records"><details className="main-round-result"><summary>公开叫价与开盅历史 · 精简战报</summary>{s.status==='BIDDING'&&s.calls.map((call,i)=><p key={`call-${i}`}>{s.players.find(p=>p.id===call.actorId)!.name}：{call.quantity}个{call.face}点</p>)}{s.history.map(h=><p key={h.round}>第{h.round}盅 · {h.calls.map(c=>`${s.players.find(p=>p.id===c.actorId)!.name}${c.quantity}×${c.face}`).join(' → ')} · {s.players.map(p=>`${p.name}[${h.dice[p.id]!.join(',')}]`).join(' / ')} · 实际{h.matches}个，{s.players.find(p=>p.id===h.loserId)!.name}掉1骰</p>)}</details></MatchRegion>{notice&&<p role="status" className="main-notice">{notice}</p>}
  </section>;
}
