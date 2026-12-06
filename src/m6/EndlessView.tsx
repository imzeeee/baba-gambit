import {useRef,useState} from 'react';
import {reconcileRuntimeWallets} from '../v40/runtimeWallets';
import {getMainPlugin,getDeathPlugin} from '../v40/registry';
import {useMetaStore} from '../store/useMetaStore';
import {useProgressStore} from '../store/useProgressStore';
import {DIFFICULTY_LABELS,type DifficultyLevel} from '../v2/types';
import {newRunSeed} from '../v2/random';
import type {MinigameResult} from '../types/minigame';
import type {PluginRuntimeSnapshot} from '../v2/pluginTypes';
import {createEndlessRun,startEndlessRound,advanceEndless,useEndlessCard,settleEndless,burnModePiece,modifierOf,CARD_LABELS,type EndlessRun} from './modes';
import {readModeSaves,writeModeSaves,upsertStreak,type ModeSaves} from './modeSaves';
import ModeMatch from './ModeMatch';
import CompactReport from '../v3/CompactReport';
import BehaviorLedger,{LedgerHistoryProvider} from '../v3/BehaviorLedger';
import {buildRuntimeLedgerFrame} from '../v3/adapters';
import RuntimeDashboard from '../v3/RuntimeDashboard';
import ReadbackProvider from '../v3/psychology/ReadbackProvider';
import {createV2SeasonPlayers} from '../data/npcs';
import {createSeededRng} from '../utils/rng';
import {payModeLoophole} from './modes';
import type {LoopholeCost} from '../v3/intrigue/campaign';

export default function EndlessView({onBack}:{onBack:()=>void}){
  const [loaded]=useState(readModeSaves),[saved,setSaved]=useState<ModeSaves>(loaded.state),live=useRef(saved);
  const [difficulty,setDifficulty]=useState<DifficultyLevel>('rookie'),[seed,setSeed]=useState(newRunSeed),[modifiers,setModifiers]=useState(true),[notice,setNotice]=useState(loaded.notice??'');
  const run=saved.endless;
  function commit(next:ModeSaves){live.current=next;setSaved(next);if(!writeModeSaves(next))setNotice('归档通道暂不可用；本轮记录仅在当前终端保留。');}
  function update(next:EndlessRun){commit({...live.current,endless:next});}
  function act(fn:()=>void){try{setNotice('');fn();}catch(e){setNotice(e instanceof Error?e.message:'当前操作不可用。');}}
  function start(){act(()=>update(createEndlessRun(seed,difficulty,modifiers,`endless-${seed}-${Date.now()}`,true)));}
  function checkpoint(snapshot:PluginRuntimeSnapshot){const active=live.current.endless;if(active?.stage!=='PLAYING'||snapshot.matchId!==active.current.matchId||snapshot.pluginId!==active.current.gameId)return;update({...active,current:{...active.current,runtime:reconcileRuntimeWallets(snapshot,active.current.players)}});}
  function burn(id:string,reason:string){const active=live.current.endless;if(!active||active.stage!=='PLAYING')return false;try{const current=burnModePiece(active.current,id,reason);update({...active,current,pieces:current.players.find(p=>p.isHuman)!.pieces});return true;}catch{return false;}}
  function payLoophole(cost:LoopholeCost){const active=live.current.endless;if(active?.stage!=='PLAYING')return false;try{const current=payModeLoophole(active.current,cost);update({...active,current,pieces:current.players.find(p=>p.isHuman)!.pieces});return true;}catch{return false;}}
  function finish(value:MinigameResult,token:string){const active=live.current.endless;if(!active||token!==active.current.matchId||active.stage!=='PLAYING')return;act(()=>{
    const next=settleEndless(active,value,token);if(next===active)return;
    const eventId=`${active.id}-round-${active.round}-profile`;
    useMetaStore.getState().recordProfile({...value.profileDelta,piecesBurned:value.playerStatsDelta.piecesBurned},eventId);
    const leaderboard=upsertStreak(live.current.leaderboard,{runId:active.id,seed:active.seed,streak:next.streak,difficulty:active.initialDifficulty,updatedAt:new Date().toISOString()});
    useProgressStore.getState().recordEndlessStreak(active.id,next.streak);
    commit({...live.current,endless:next,leaderboard});
  });}
  const board=<section className="m6-leaderboard" aria-label="无尽生还纪录"><h2>生还纪录榜</h2>{saved.leaderboard.length?<ol>{saved.leaderboard.map(e=><li key={e.runId}><b>{e.streak} 连胜</b><span>{DIFFICULTY_LABELS[e.difficulty]}起步 · 局号 {e.seed}</span></li>)}</ol>:<p>榜上尚无名字。活过下一轮，便会留下记录。</p>}</section>;
  if(!run)return <section className="m6-mode-page"><button className="text-button" onClick={onBack}>← 返回主菜单</button><span className="section-label">ENDLESS SURVIVAL / 无尽死斗</span><h1>这一次，没有终点。</h1><p>淘汰赛与多人主赛交替抽签，各自从全部在册项目中轮换，不连续重复。主赛不是垫底即可晋级；淘汰赛必须胜出。每过一轮奖励匹斯与一张随机黑箱底牌，每3连胜提升一档难度，最高赌神级。</p><div className="m6-config-grid"><label data-game-tooltip="hud.difficulty">起始难度<select aria-label="无尽起始难度" value={difficulty} onChange={e=>setDifficulty(e.target.value as DifficultyLevel)}>{Object.entries(DIFFICULTY_LABELS).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label><label data-game-tooltip="mode.seed">协议编号<input aria-label="无尽协议编号" type="number" min="0" max="4294967295" value={seed} onChange={e=>setSeed(Number(e.target.value))}/></label><label className="m6-check" data-game-tooltip="mode.modifier"><input type="checkbox" checked={modifiers} onChange={e=>setModifiers(e.target.checked)}/>采用附加规则条款</label></div><button className="button primary" onClick={start}>进入无尽死斗 · 3匹斯开局</button>{notice&&<p role="status">{notice}</p>}{board}</section>;
  const current=run.current,game=current.kind==='MAIN_MATCH'?getMainPlugin(current.gameId):getDeathPlugin(current.gameId),modifier=modifierOf(current);
  const mindPlayers=[...current.players,...createV2SeasonPlayers(8,createSeededRng(0)).filter(p=>!current.players.some(a=>a.id===p.id)).map(p=>({...p,...(run.psycheByActor?.[p.id]?{psyche:run.psycheByActor[p.id]}:{})}))];
  return <LedgerHistoryProvider frames={run.publicLedgerHistory??[]}><ReadbackProvider runtimes={[...(run.mindHistory??[]),...(current.runtime?[current.runtime]:[])]} players={mindPlayers} scopeId={run.id} difficulty={current.difficulty}><section className="m6-mode-page"><div className="m6-mode-toolbar"><button className="text-button" onClick={onBack}>← 主菜单（保留无尽续战）</button><span>局号 {run.seed} · 每个操作自动存档</span></div><div className="m6-mode-score"><span>第 {run.round} 层</span><b data-game-tooltip="mode.endless" tabIndex={0}>{run.streak} 连胜</b><span data-game-tooltip="hud.pieces" tabIndex={0}>◇ {run.pieces.length} 匹斯</span><span>{DIFFICULTY_LABELS[current.difficulty]}</span></div>
    {run.stage==='PLAYING'?<ModeMatch round={current} onCheckpoint={checkpoint} onBurn={burn} onPayLoophole={payLoophole} onResult={v=>finish(v,current.matchId)}/>:<>
      <span className="section-label">{run.stage==='FINISHED'?'RUN CLOSED / 本轮结束':'NEXT CHALLENGE / 连胜挑战'}</span><h1>{run.stage==='FINISHED'?`止步第${run.round}层`:`${current.kind==='MAIN_MATCH'?'多人主赛':'1v1淘汰赛'} · ${game.name}`}</h1>
      <BehaviorLedger frame={current.runtime?buildRuntimeLedgerFrame(current.runtime,current.players):undefined}/>
      {run.stage!=='READY'&&current.runtime&&<details className="v3-compact-report"><summary>查看终场盘面</summary><RuntimeDashboard runtime={current.runtime} players={current.players}/></details>}
      {run.stage==='READY'&&<><p>本层{current.players.length}人 · {DIFFICULTY_LABELS[current.difficulty]}。{current.kind==='MAIN_MATCH'?'垫底结束，其余安全晋级。':'获胜晋级，落败结束。'}{modifier?`规则词条：${modifier.name}。${modifier.description}`:'本层为标准规则。'}</p><button className="button primary" onClick={()=>act(()=>update(startEndlessRound(live.current.endless!)))}>开始第{run.round}层 · {game.name}</button></>}
      {run.lastResult&&<section className="m6-last-result"><h2>{run.stage==='REWARD'?'已晋级，奖励到账':'连胜已封存入榜'}</h2><CompactReport lines={run.lastResult.summaryLog}/></section>}
      {run.stage==='REWARD'&&<button className="button primary" onClick={()=>act(()=>update(advanceEndless(live.current.endless!)))}>领取完毕，抽取下一层</button>}
      {run.stage!=='FINISHED'&&<section className="m6-card-inventory" data-game-tooltip="blackbox.endless" tabIndex={0}><h2>黑箱底牌 · 轮间补给</h2>{run.cards.some(c=>!c.used)?run.cards.filter(c=>!c.used).map(c=><article key={c.id}><b>{CARD_LABELS[c.kind].name}</b><p>{CARD_LABELS[c.kind].description}</p><button className="button" onClick={()=>act(()=>update(useEndlessCard(live.current.endless!,c.id)))}>使用底牌 · +{CARD_LABELS[c.kind].amount}匹斯</button></article>):<p>晋级后随机获得一张。可保留到后续层数使用。</p>}</section>}
      <button className="text-button" onClick={()=>commit({...live.current,endless:null})}>{run.stage==='FINISHED'?'重新配置无尽挑战':'结束本次挑战并重新配置'}</button>{board}
    </>}{notice&&<p role="status">{notice}</p>}</section></ReadbackProvider></LedgerHistoryProvider>;
}
