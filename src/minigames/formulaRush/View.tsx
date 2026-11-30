import {MatchRegion} from '../../v31/BattleDock';
import {useEffect,useRef,useState} from 'react';
import type {MainMatchPluginProps} from '../../types/mainMatch';
import type {TableSignalKind} from '../../m2/types';
import {createTrackedRng} from '../../v2/random';
import {acceptedRuntime} from '../../v2/pluginRuntime';
import TacticalSignals from '../../m2/TacticalSignals';
import {canSendSignal,signalAllies,sendMatchSignal,restoreSignalUi,revealedBetrayalLines,type MatchSignalUi} from '../../m2/matchTactics';
import PixelAvatar from '../../components/pixel/PixelAvatar';
import {getContestantPresentation} from '../../data/npcs';
import {playSfx} from '../../utils/sfx';
import {FormulaPanel} from '../../v3/MainPanels';
import {buildFormulaDashboard,buildFormulaLedgerFrame} from '../../v3/mainAdapters';
import BehaviorLedger from '../../v3/BehaviorLedger';
import {createFormulaRush,prepareFormulaBids,lockFormulaBid,resolveFormulaAuction,lockFormulaExpression,resolveFormulaRound,advanceFormulaRound,canBurnFormula,burnFormulaSymbol,formulaExpression,formulaGain,searchFormula,getFormulaRushResult,validateFormulaRushRuntime,type FormulaRushState} from './engine';

export default function FormulaRushView(props:MainMatchPluginProps){
  const [saved]=useState(()=>acceptedRuntime(props.runtime,'formulaRush',props.matchId,v=>validateFormulaRushRuntime(v,props.players,props.matchId)));
  const [rng]=useState(()=>createTrackedRng(props.rngSeed??1,saved?.rngStep??0));
  const [s,set]=useState<FormulaRushState>(()=>saved?structuredClone(saved.state) as FormulaRushState:createFormulaRush({...props,contracts:props.secretContracts},rng.next));
  const live=useRef(s),done=useRef(false),[ui,setUi]=useState(()=>restoreSignalUi(saved?.ui?.tableSignals)),signals=useRef(ui);
  const [bid,setBid]=useState(0),[lot,setLot]=useState(''),[selected,setSelected]=useState<string[]>(()=>Array.isArray(saved?.ui?.formulaDraft)?saved!.ui!.formulaDraft as string[]:[]),draft=useRef(selected);
  const [symbolId,setSymbolId]=useState(''),[mode,setMode]=useState<'FLIP'|'REROLL'>('FLIP'),[notice,setNotice]=useState('');
  const human=s.players.find(p=>p.isHuman)!,hand=s.hands[human.id]!;
  const reservedIds=new Set(s.loopholes?.uses.flatMap(u=>u.reservedIds??[])??[]),availablePool=s.pool.filter(c=>!reservedIds.has(c.id));
  const deferring=s.loopholes?.uses.some(u=>u.gameId==='formulaRush'&&u.humanId===human.id&&u.round===s.round),claimed=s.loopholes?.uses.find(u=>u.gameId==='formulaRush'&&u.humanId===human.id&&u.round===s.round-1&&u.fulfilled),mustPass=Boolean(deferring||claimed);
  const chosenLot=availablePool.some(c=>c.id===lot)?lot:availablePool[0]?.id??'',symbols=hand.filter(c=>c.kind==='OPERATOR'),burnId=symbols.some(c=>c.id===symbolId)?symbolId:symbols[0]?.id??'';
  const currentDraft=selected.filter(id=>hand.some(c=>c.id===id));let preview:{value:number;text:string}|null=null,problem='';try{if(currentDraft.length)preview=formulaExpression(hand,currentDraft);}catch(e){problem=e instanceof Error?e.message:'算式尚未完成。';}
  function checkpoint(next:FormulaRushState){props.onRuntimeChange?.({pluginId:'formulaRush',matchId:props.matchId,state:next,rngStep:rng.getStep(),profileDelta:{},ui:{tableSignals:signals.current,formulaDraft:draft.current}});}
  function update(next:FormulaRushState){live.current=next;checkpoint(next);set(next);}
  function changeDraft(next:string[]){draft.current=next;setSelected(next);checkpoint(live.current);}
  function signalUpdate(next:MatchSignalUi){signals.current=next;setUi(next);}
  function act(fn:(state:FormulaRushState)=>FormulaRushState){try{update(fn(live.current));setNotice('');playSfx('click');}catch(e){setNotice(e instanceof Error?e.message:'操作无效。');}}
  const signalState=(current:FormulaRushState)=>({...current,bids:undefined});
  function send(id:string,kind:TableSignalKind){try{const sent=sendMatchSignal(signalState(live.current),signals.current,id,kind,rng.next);signalUpdate(sent.ui);update({...live.current,contracts:sent.state.contracts,players:sent.state.players});props.onTableSignal?.(sent.feedback);playSfx('click');}catch(e){setNotice(String(e));}}
  function dismiss(all=false){signalUpdate({...signals.current,highlight:all?[]:signals.current.highlight.slice(3)});checkpoint(live.current);}
  useEffect(()=>{checkpoint(live.current);},[]);
  useEffect(()=>{if(s.status!=='AWAITING_REVEAL')return;const timer=window.setTimeout(()=>{if(live.current!==s)return;const next=s.auctionResolved?resolveFormulaRound(s):resolveFormulaAuction(s),fresh=next.breaches.slice(s.breaches.length);if(fresh.length)signalUpdate({...signals.current,highlight:revealedBetrayalLines(next,fresh)});update(next);playSfx('reveal');},600);return()=>window.clearTimeout(timer);},[s]);
  useEffect(()=>{if(s.status==='FINISHED'&&!ui.highlight.length&&!done.current){done.current=true;props.onComplete(getFormulaRushResult(s));}},[s,ui.highlight.length,props.onComplete]);
  function burn(){try{const trial=createTrackedRng(props.rngSeed??1,rng.getStep()),next=burnFormulaSymbol(live.current,human.id,burnId,mode,trial.next);if(!props.onBurnPiece(human.id,`FORMULA_FLIP:${s.round}`)){setNotice('付款未生效，符号牌保持原样。');return;}while(rng.getStep()<trial.getStep())rng.next();update(next);playSfx('chip');setNotice('已烧1匹斯，本轮符号特权已用；已选牌会按新符号重新计算。');}catch(e){setNotice(e instanceof Error?e.message:'未扣费。');}}
  const last=s.history.at(-1),locked=Boolean(s.expressions[human.id]);
  return <div className="main-plugin formula-rush"><MatchRegion target="records"><div className="main-header"><div><span className="section-label">MAIN MATCH / FORMULA RUSH</span><h1>公式竞逐</h1></div><span>第 {s.round} / 5 轮</span></div></MatchRegion>
    <MatchRegion target="records"><p className="main-help">每轮目标为整数，发4张数字和加减符号，旧牌在下一轮回收。公共池每人暗标一张：所有报价都付款，最高报价获牌，同价按本轮轮换的参赛顺序优先；0筹码为放弃。乘除优先于加减，不能除零，不能重复用牌。</p></MatchRegion>
    <p className="main-notice">目标整数 <strong>{s.target}</strong> · 可用临时筹码 {s.cash[human.id]} · 精准命中15分，否则得 max(0,10−向上取整距离)。总分同分按编号排名。</p>
    <FormulaPanel data={buildFormulaDashboard(s,human.id,preview?.value)}/>
    <BehaviorLedger frame={buildFormulaLedgerFrame(s,human.id)} humanId={human.id}/>
    {props.m2Enabled&&<TacticalSignals allies={signalAllies(signalState(s))} players={s.players} ui={ui} enabled={canSendSignal(signalState(s),ui)} onSignal={send} onDismiss={()=>dismiss()} onDismissAll={()=>dismiss(true)}/>}
    <section className="main-decision" aria-label="公式公共卡牌池"><h2>公共牌池</h2><div className="v3-card-tray">{s.pool.map(c=><button type="button" className={`v3-card-tile ${chosenLot===c.id?'selected':''}`} disabled={mustPass||reservedIds.has(c.id)||!['DECLARE','CHOOSING'].includes(s.status)} key={c.id} aria-label={`公共${c.kind==='NUMBER'?'数字':'符号'}牌 ${c.value} ${c.id.split('-').at(-1)}`} onClick={()=>setLot(c.id)} aria-pressed={chosenLot===c.id}><small>{c.kind==='NUMBER'?'数字':'符号'}</small><b>{c.value}</b><small>{reservedIds.has(c.id)?'顺延优先已领':c.id.split('-').at(-1)}</small></button>)}</div></section>
    {mustPass&&<p className="main-notice" role="status">{deferring?'本轮已登记弃选，只能提交0筹码；下轮优先领取两张符号。':`顺延已生效：${claimed?.reservedIds?.map(id=>hand.find(c=>c.id===id)?.value).join(' / ')}已放入手牌。本轮不再竞标，直接封存弃拍后组式。`}</p>}
    {s.status==='DECLARE'&&<section className="main-decision"><h2>本轮策略准备</h2><p>手牌与算式只归你知晓。其他人只能盯着公共牌池，猜测你还缺哪一张。</p><button className="button primary" onClick={()=>act(st=>prepareFormulaBids(st,rng.next))}>开始本轮符号暗标</button></section>}
    {s.status==='CHOOSING'&&<section className="main-decision"><h2>选择一张公共牌并封存报价</h2><label>竞拍牌<select aria-label="公式竞拍公共牌" disabled={mustPass} value={chosenLot} onChange={e=>setLot(e.target.value)}>{availablePool.map(c=><option key={c.id} value={c.id}>{c.kind==='NUMBER'?'数字':'符号'} {c.value} · {c.id.split('-').at(-1)}</option>)}</select></label><label>暗标筹码<input aria-label="公式暗标筹码" disabled={mustPass} type="number" min={0} max={s.cash[human.id]} step={1} value={mustPass?0:bid} onChange={e=>setBid(Number(e.target.value))}/></label><p>所有暗标均支付。保留筹码用于后续轮次；报价0表示不争牌。</p><button className="button primary" disabled={!Number.isInteger(bid)||bid<0||bid>s.cash[human.id]!} onClick={()=>act(st=>lockFormulaBid(st,human.id,{cardId:!mustPass&&bid>0?chosenLot:null,amount:mustPass?0:bid}))}>封存公共牌暗标</button></section>}
    {s.auctionResolved&&<MatchRegion target="records"><p className="main-help">本轮公开分配：{s.players.map(p=>`${p.name} ${s.bids[p.id]?.amount??0}筹码／${s.awards[p.id]?s.pool.find(c=>c.id===s.awards[p.id])!.value:'未得牌'}`).join(' · ')}</p></MatchRegion>}
    <section className="main-decision" aria-label="你的公式手牌"><h2>你的自有手牌</h2><div className="v3-card-tray">{hand.map(c=><button key={c.id} className={`v3-card-tile ${currentDraft.includes(c.id)?'selected':''}`} aria-label={`选牌 ${c.kind==='NUMBER'?'数字':'符号'} ${c.value} ${c.id.split('-').at(-1)}`} disabled={s.status!=='COMPOSING'||locked||currentDraft.includes(c.id)||c.kind!==(currentDraft.length%2?'OPERATOR':'NUMBER')} onClick={()=>changeDraft([...currentDraft,c.id])}><small>{c.kind==='NUMBER'?'数字':'符号'}</small><b>{c.value}</b><small>{currentDraft.includes(c.id)?'已选':'手牌'}</small></button>)}</div>
      {s.status==='COMPOSING'&&<><p aria-live="polite">已选算式：{currentDraft.length?currentDraft.map(id=>hand.find(c=>c.id===id)!.value).join(' '):'尚未选牌'}</p><p className="main-notice" aria-label="公式实时计算预览">{preview?`计算值 ${Number(preview.value.toFixed(8))} · 距离 ${Number(Math.abs(preview.value-s.target).toFixed(8))} · 预计 ${formulaGain(preview.value,s.target)} 分`:problem||'先选数字，再选符号。'}</p><div className="main-actions"><button className="button" disabled={!currentDraft.length} onClick={()=>changeDraft(currentDraft.slice(0,-1))}>撤回最后一张</button><button className="button" onClick={()=>changeDraft([])}>一键重置算式</button>{s.difficulty==='rookie'&&<button className="button" onClick={()=>changeDraft(searchFormula(hand,s.target,'rookie'))}>菜鸟辅助 · 基础拼式建议</button>}<button className="button primary" disabled={!preview||ui.highlight.length>0} onClick={()=>act(st=>lockFormulaExpression(st,human.id,currentDraft))}>封存算式，统一计分</button></div>
      <div className="main-actions"><select aria-label="公式特权符号" value={burnId} onChange={e=>setSymbolId(e.target.value)}>{symbols.map(c=><option key={c.id} value={c.id}>{c.value} · {c.id.split('-').at(-1)}</option>)}</select><select aria-label="公式符号特权方式" value={mode} onChange={e=>setMode(e.target.value as typeof mode)}><option value="FLIP">反转加减／乘除</option><option value="REROLL">重抽此符号</option></select><button className="button burn-button" disabled={props.modifier?.disablePieceBurn || !canBurnFormula(s,human.id)} onClick={burn}>烧1匹斯 · 改写一张符号</button></div><MatchRegion target="records"><p className="main-help">现有匹斯 {human.pieces.length}，每轮仅一次；只改变自己的符号牌，不能改动已封存算式或他人手牌。</p></MatchRegion></>}
    </section>
    {s.status==='AWAITING_REVEAL'&&<p className="main-notice">{s.auctionResolved?'算式均已封存，正在统一计分…':'暗标均已封存，正在公开分牌…'}</p>}
    {last&&['ROUND_RESULT','FINISHED'].includes(s.status)&&<section className="main-round-result"><MatchRegion target="records"><details className="v3-compact-report"><summary>第{last.round}轮公式结果 · 展开公开算式</summary>{s.players.map(p=><p key={p.id}>{p.name}：{last.expressions[p.id]!.text} = {Number(last.expressions[p.id]!.value.toFixed(8))} · +{last.expressions[p.id]!.gain}分</p>)}</details></MatchRegion>{s.status==='ROUND_RESULT'&&<button className="button primary" disabled={ui.highlight.length>0} onClick={()=>{changeDraft([]);setBid(0);act(st=>advanceFormulaRound(st,rng.next));}}>进入下一轮公式竞逐</button>}</section>}
    <MatchRegion target="records"><div className="main-roster">{s.players.map(p=><div className="main-player" key={p.id}><PixelAvatar seed={p.avatarSeed} emotion={p.emotion} name={p.name} accent={getContestantPresentation(p.id).accent}/><b>{p.name}</b><span>{s.scores[p.id]}分 · 筹码{s.cash[p.id]}</span></div>)}</div></MatchRegion>{notice&&<p className="main-notice" role="status">{notice}</p>}
  </div>;
}
