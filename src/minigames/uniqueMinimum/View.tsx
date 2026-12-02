import {useEffect,useRef,useState} from 'react';
import type {MainMatchPluginProps} from '../../types/mainMatch';
import {MatchRegion} from '../../v31/BattleDock';
import {acceptedRuntime} from '../../v2/pluginRuntime';
import {createTrackedRng} from '../../v2/random';
import {playSfx} from '../../utils/sfx';
import BehaviorLedger from '../../v3/BehaviorLedger';
import TacticalSignals from '../../m2/TacticalSignals';
import {canSendSignal,signalAllies,sendMatchSignal,restoreSignalUi} from '../../m2/matchTactics';
import type {TableSignalKind} from '../../m2/types';
import {createUniqueMinimum,UNIQUE_CARDS,uniqueAvailable,lockUniqueOffer,lockUniqueChoice,resolveUniqueRound,advanceUniqueRound,canPeekUnique,burnUniquePeek,buildUniquePublicView,getUniqueLedger,getUniqueResult,validateUniqueRuntime,planUniqueEscort,type UniqueState} from './engine';

export function UniqueBoard({data}:{data:ReturnType<typeof buildUniquePublicView>}){
  return <section className="um-board" aria-label="唯一最小数公共撞号热力矩阵"><header><h2>公共亮牌矩阵</h2><span>{data.status==='OFFER'?'全员封存后同时亮牌':'描边为候选；结算后红叉为撞号，绿框为胜牌'}</span></header>
    <div className="um-matrix" role="table" aria-label="1至8号公开候选与结算"><div role="row" className="um-row um-columns"><b role="columnheader">席位</b>{UNIQUE_CARDS.map(n=><b role="columnheader" key={n}>{n}</b>)}</div>{data.actors.map(p=><div role="row" className="um-row" key={p.id}><b role="rowheader" title={`${p.name} · ${p.score}分`}>{p.name}<small>{p.score}分</small></b>{UNIQUE_CARDS.map(n=>{const shown=data.candidates[p.id]?.includes(n),played=data.revealed[p.id]===n,collision=played&&data.collided.includes(n),won=played&&data.winnerId===p.id;return <span role="cell" key={n} className={`um-cell ${shown?'shown':''} ${played?'played':''} ${collision?'collision':''} ${won?'winner':''}`} aria-label={`${p.name} ${n}号${collision?'撞号作废':won?'本轮胜出':played?'已打出':shown?'公开候选':'未亮出'}`}>{collision?'×':won?'✓':shown?n:'·'}</span>;})}</div>)}</div>
    <div className="um-round-wall" aria-label="十轮胜场记录">{Array.from({length:10},(_,i)=>{const h=data.history.find(h=>h.round===i+1),winner=data.actors.find(p=>p.id===h?.winnerId);return <span key={i} className={data.round===i+1?'current':''}><small>R{i+1}</small><b>{h?winner?.codename??'流局':'—'}</b></span>;})}</div>
  </section>;
}
export default function UniqueMinimumView(props:MainMatchPluginProps){
  const [saved]=useState(()=>acceptedRuntime(props.runtime,'uniqueMinimum',props.matchId,v=>validateUniqueRuntime(v,props.players,props.matchId)));
  const [rng]=useState(()=>createTrackedRng(props.rngSeed??1,saved?.rngStep??0));
  const [s,set]=useState<UniqueState>(()=>saved?structuredClone(saved.state) as UniqueState:createUniqueMinimum({...props,contracts:props.secretContracts}));
  const live=useRef(s),done=useRef(false),[pair,setPair]=useState<number[]>(()=>Array.isArray(saved?.ui?.uniquePair)?(saved.ui.uniquePair as number[]).filter(n=>uniqueAvailable(s,'human').includes(n)).slice(0,2):[]),pairRef=useRef(pair);
  const [ui,setUi]=useState(()=>restoreSignalUi(saved?.ui?.tableSignals)),signals=useRef(ui),[notice,setNotice]=useState(''),[target,setTarget]=useState(''),[ally,setAlly]=useState('');
  const human=s.players.find(p=>p.isHuman)!,data=buildUniquePublicView(s,human.id),npcs=s.players.filter(p=>!p.isHuman),peekTarget=npcs.some(p=>p.id===target)?target:npcs[0]!.id;
  const allies=npcs.filter(p=>(s.relationships[p.id]?.[human.id]?.trust??-100)>=35&&s.offers[p.id]?.includes(1)&&!(s.peeks[human.id]?.round===s.round&&s.peeks[human.id]?.targetId===p.id)),allyId=allies.some(p=>p.id===ally)?ally:allies[0]?.id??'';
  function checkpoint(next:UniqueState){props.onRuntimeChange?.({pluginId:'uniqueMinimum',matchId:props.matchId,state:next,rngStep:rng.getStep(),profileDelta:{},ui:{uniquePair:[...pairRef.current],tableSignals:signals.current}});}
  function update(next:UniqueState){live.current=next;checkpoint(next);set(next);}
  function act(fn:(old:UniqueState)=>UniqueState){try{update(fn(live.current));setNotice('');playSfx('card');}catch(e){setNotice(e instanceof Error?e.message:'当前无法执行。');}}
  function choose(n:number){const next=pairRef.current.includes(n)?pairRef.current.filter(x=>x!==n):[...pairRef.current.slice(-1),n];pairRef.current=next;setPair(next);checkpoint(live.current);playSfx('click');}
  function signal(id:string,kind:TableSignalKind){try{const result=sendMatchSignal(live.current,signals.current,id,kind,rng.next);signals.current=result.ui;setUi(result.ui);update({...live.current,players:result.state.players,contracts:result.state.contracts});props.onTableSignal?.(result.feedback);}catch(e){setNotice(String(e));}}
  function peek(){try{const next=burnUniquePeek(live.current,human.id,peekTarget);if(!props.onBurnPiece(human.id,`UM_PEEK:${s.round}`)){setNotice('匹斯未支付，未打开封条。');return;}update(next);playSfx('chip');}catch(e){setNotice(e instanceof Error?e.message:'本轮不能透视。');}}
  useEffect(()=>{checkpoint(live.current);},[]);
  useEffect(()=>{if(s.status!=='AWAITING_REVEAL')return;const timer=window.setTimeout(()=>{if(live.current===s){update(resolveUniqueRound(s));playSfx('reveal');}},550);return()=>window.clearTimeout(timer);},[s]);
  const settled=['ROUND_RESULT','FINISHED'].includes(s.status),ownAvailable=uniqueAvailable(s,human.id),last=s.history.at(-1);
  return <section className="main-plugin um-game" data-testid="unique-game">
    <header className="um-header"><div><small>REMOVE ONE / 清算序号</small><h1>唯一最小数 <span>第{s.round} / 10轮</span></h1></div><b>{s.scores[human.id]}<small>分 · {s.wins[human.id]}胜</small></b></header>
    <div className="um-arena"><UniqueBoard data={data}/><section className="um-console" aria-label="唯一最小数核心操作"><header><h2>{s.status==='OFFER'?'① 选两张，等待同时亮牌':s.status==='LOCK'?'② 从两张候选暗锁一张':settled?'本轮核算完成':'封存完成，等待统一揭晓'}</h2><p>{s.round===6?'牌库已恢复1–8，重新计算。':'打出牌消耗，另一张只冻结下轮；第5轮后全员重置。'}</p></header>
      <div className="um-hand" aria-label="你的1至8号手牌">{UNIQUE_CARDS.map(n=>{const info=data.ownHand.find(c=>c.value===n),frozen=Boolean(info?.frozen),used=!info,disabled=s.status!=='OFFER'||!ownAvailable.includes(n);return <button className={`um-card ${pair.includes(n)&&s.status==='OFFER'?'selected':''} ${frozen?'frozen':''} ${used?'spent':''}`} key={n} data-testid={`unique-card-${n}`} aria-label={`${n}号牌 ${used?'已消耗':frozen?'本轮冻结':info?.freezesNext?'下轮冻结':'可用'}`} aria-pressed={s.status==='OFFER'&&pair.includes(n)} disabled={disabled} onClick={()=>choose(n)}><b>{n}</b><small>{used?'已耗':frozen?'冻结':info?.freezesNext?'下轮锁':'可用'}</small></button>;})}</div>
      {s.status==='OFFER'&&<button className="button primary" data-testid="unique-reveal-pair" disabled={pair.length!==2} onClick={()=>act(st=>lockUniqueOffer(st,human.id,pair as [number,number],rng.next))}>封存候选 {pair.join(' / ')} · 全员同时亮牌</button>}
      {s.status==='LOCK'&&<><div className="um-locks" aria-label="暗牌锁定">{s.offers[human.id]!.map(n=><button className="button primary" data-testid={`unique-lock-${n}`} key={n} onClick={()=>act(st=>lockUniqueChoice(st,human.id,n))}>秘密锁定 {n}</button>)}</div><div className="um-privilege"><label>透视对象<select data-testid="unique-peek-target" aria-label="唯一最小数透视对象" value={peekTarget} onChange={e=>setTarget(e.target.value)}>{npcs.map(p=><option value={p.id} key={p.id}>{p.name}</option>)}</select></label><button className="button burn-button" data-testid="unique-peek" disabled={!canPeekUnique(s,human.id,peekTarget)} onClick={peek}>烧1匹斯 · 查看最终项</button></div>{data.peek&&<p className="um-receipt">已合法透视 {npcs.find(p=>p.id===data.peek!.targetId)?.name}：锁定 {data.peek.value}（仅此人）</p>}
        <div className="um-escort"><label>定向护航<select aria-label="唯一最小数护航盟友" value={allyId} onChange={e=>setAlly(e.target.value)}><option value="">选择亮出1的可信盟友</option>{allies.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label><button className="button" data-testid="unique-loophole" disabled={!allyId||!!s.loopholes?.uses.some(u=>u.gameId===s.gameId&&u.round===s.round)} onClick={()=>act(st=>planUniqueEscort(st,human.id,allyId))}>约定撞1 · 护航高牌</button></div><p className="um-caption">可刻意撞号：请盟友打1压住小牌；你仍需靠真正唯一的牌赢分。</p></>}
      {s.status==='ROUND_RESULT'&&<><p className="um-receipt">{last?.winnerId?`${data.actors.find(p=>p.id===last.winnerId)?.name}赢下${last.gains[last.winnerId]}分`:'全部撞号，本轮无人得分'}{s.round===5?'；牌库现已全部恢复。':''}</p><button className="button primary" data-round-continue="true" data-testid="unique-next" onClick={()=>{pairRef.current=[];setPair([]);act(advanceUniqueRound);}}>进入第{s.round+1}轮</button></>}
      {s.status==='FINISHED'&&<button className="button primary" data-testid="unique-finish" onClick={()=>{if(!done.current){done.current=true;props.onComplete(getUniqueResult(live.current));}}}>确认十轮成绩，进入清算</button>}
      <p className="um-status" role="status">{notice||(s.status==='LOCK'?'候选牌公开，其他人最终锁定项继续封存。':'同分依次比较胜场、剩余手牌和与编号。')}</p>
    </section></div>
    <MatchRegion target="records"><BehaviorLedger frame={getUniqueLedger(s,human.id)} humanId={human.id}/><p>本轮冻结牌在下一回合不可用，再下一回合解冻。剩余手牌和包含尚未消耗的冻结牌。全场均撞号流局；只有最小的唯一牌得牌面分。终轮双倍词条只翻倍第10轮积分。</p>{s.history.map(h=><p key={h.round}>R{h.round}：{s.players.map(p=>`${p.name} ${h.choices[p.id]}${h.collided.includes(h.choices[p.id]!)?'×':''}`).join(' / ')}。</p>)}</MatchRegion>
    {props.m2Enabled&&<MatchRegion target="tactics"><TacticalSignals allies={signalAllies(s)} players={s.players} ui={ui} enabled={canSendSignal(s,ui)} onSignal={signal} onDismiss={()=>{signals.current={...signals.current,highlight:[]};setUi(signals.current);checkpoint(s);}} onDismissAll={()=>{signals.current={...signals.current,highlight:[]};setUi(signals.current);checkpoint(s);}}/></MatchRegion>}
  </section>;
}
