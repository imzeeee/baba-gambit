import FoodFarewell from '../story/FoodFarewell';
import GameFilters from '../v40/GameFilters';
import FoodOpponentPicker from '../story/FoodOpponentPicker';
import {reconcileRuntimeWallets} from '../v40/runtimeWallets';
import {availableGames} from '../v40/availableGames';
import type {GameFilter} from '../v40/catalog';
import {useRef,useState} from 'react';
import {listMainPlugins,listDeathPlugins,getMainPlugin,getDeathPlugin} from '../v40/registry';
import {DIFFICULTY_LABELS,type DifficultyLevel} from '../v2/types';
import {newRunSeed} from '../v2/random';
import {useMetaStore} from '../store/useMetaStore';
import type {PluginRuntimeSnapshot} from '../v2/pluginTypes';
import type {MinigameResult} from '../types/minigame';
import {createArena,settleArena,burnModePiece,validModeResult,ARCHETYPES,type ArenaConfig,type ArenaRun,type MatchKind} from './modes';
import {readModeSaves,writeModeSaves,type ModeSaves} from './modeSaves';
import {listCompatibleModifiers} from './modifiers';
import ModeMatch from './ModeMatch';
import CompactReport from '../v3/CompactReport';
import BehaviorLedger from '../v3/BehaviorLedger';
import {buildRuntimeLedgerFrame} from '../v3/adapters';
import RuntimeDashboard from '../v3/RuntimeDashboard';
import ReadbackProvider from '../v3/psychology/ReadbackProvider';
import {payModeLoophole} from './modes';
import type {LoopholeCost} from '../v3/intrigue/campaign';

export default function ArenaView({onBack}:{onBack:()=>void}){
  const [foodOpponentIds,setFoodOpponentIds]=useState<string[]>([]);
  const [filter,setFilter]=useState<GameFilter>({});
  const [loaded]=useState(readModeSaves),[saved,setSaved]=useState<ModeSaves>(loaded.state),live=useRef(saved),[notice,setNotice]=useState(loaded.notice??'');
  const [gameId,setGameId]=useState(listMainPlugins()[0]!.id),[count,setCount]=useState(6),[difficulty,setDifficulty]=useState<DifficultyLevel>('pro'),[seed,setSeed]=useState(newRunSeed),[archetypes,setArchetypes]=useState<string[]>(Array(7).fill('balanced')),[modifierId,setModifierId]=useState('');
  const isMain=listMainPlugins().some(p=>p.id===gameId),kind:MatchKind=isMain?'MAIN_MATCH':'DEATH_MATCH',actualCount=isMain?Math.max(getMainPlugin(gameId).minPlayers,Math.min(getMainPlugin(gameId).maxPlayers,count)):2;
  const compatible=listCompatibleModifiers(gameId,isMain?'main':'death'),chosen=compatible.some(m=>m.id===modifierId)?modifierId:null;
  function commit(next:ModeSaves){live.current=next;setSaved(next);if(!writeModeSaves(next))setNotice('归档通道暂不可用；本轮记录仅在当前终端保留。');}
  function update(next:ArenaRun){commit({...live.current,arena:next});}
  function start(){try{const config:ArenaConfig={gameId,kind,count:actualCount,difficulty,seed,archetypes:archetypes.slice(0,actualCount-1),modifierId:chosen,foodOpponentIds:foodOpponentIds.slice(0,actualCount-1)};update(createArena(config,`arena-${seed}-${Date.now()}`));setNotice('');}catch(e){setNotice(e instanceof Error?e.message:'擂台条款无效。');}}
  function checkpoint(v:PluginRuntimeSnapshot){const active=live.current.arena;if(active?.stage!=='PLAYING'||v.matchId!==active.id||v.pluginId!==active.current.gameId)return;update({...active,current:{...active.current,runtime:reconcileRuntimeWallets(v,active.current.players)}});}
  function burn(id:string,reason:string){const active=live.current.arena;if(active?.stage!=='PLAYING')return false;try{update({...active,current:burnModePiece(active.current,id,reason)});return true;}catch{return false;}}
  function payLoophole(cost:LoopholeCost){const active=live.current.arena;if(active?.stage!=='PLAYING')return false;try{update({...active,current:payModeLoophole(active.current,cost)});return true;}catch{return false;}}
  function finish(result:MinigameResult,token:string){const active=live.current.arena;if(active?.stage!=='PLAYING'||active.id!==token)return;if(!validModeResult(active.current,result)){setNotice('清算记录未获确认。');return;}useMetaStore.getState().recordProfile({...result.profileDelta,piecesBurned:result.playerStatsDelta.piecesBurned},`${active.id}-profile`);update(settleArena(active,result,token));}
  const run=saved.arena;
  if(run){const game=run.current.kind==='MAIN_MATCH'?getMainPlugin(run.current.gameId):getDeathPlugin(run.current.gameId);return <section className="m6-mode-page"><div className="m6-mode-toolbar"><button className="text-button" onClick={onBack}>← 主菜单（保留擂台）</button><button className="text-button" onClick={()=>commit({...live.current,arena:null})}>返回擂台配置</button></div><p className="m6-mode-score">自定义擂台 · {game.name} · {DIFFICULTY_LABELS[run.current.difficulty]} · 局号 {run.config.seed} · {run.config.count}人</p>
    {run.stage==='PLAYING'?<ModeMatch round={run.current} onCheckpoint={checkpoint} onBurn={burn} onPayLoophole={payLoophole} onResult={v=>finish(v,run.id)}/>:<ReadbackProvider runtimes={run.current.runtime?[run.current.runtime]:[]} players={run.current.players} scopeId={run.id} difficulty={run.current.difficulty}><section className="v2-practice-result"><h1>{run.result!.winnerIds.includes('human')?'擂台获胜':'擂台已结算'}</h1><p>擂台单独结账，这一局仍会留下你的手迹。</p>{run.current.kind==='DEATH_MATCH'&&<FoodFarewell loserId={run.result!.loserId} eventId={run.id}/>}<BehaviorLedger frame={run.current.runtime?buildRuntimeLedgerFrame(run.current.runtime,run.current.players):undefined}/>{run.current.runtime&&<details className="v3-compact-report"><summary>查看终场盘面</summary><RuntimeDashboard runtime={run.current.runtime} players={run.current.players}/></details>}<CompactReport lines={run.result!.summaryLog}/><button className="button primary" onClick={()=>commit({...live.current,arena:null})}>配置下一场擂台</button></section></ReadbackProvider>}{notice&&<p role="status">{notice}</p>}</section>;}
  return <section className="m6-mode-page"><button className="text-button" onClick={onBack}>← 返回主菜单</button><span className="section-label">CUSTOM ARENA / 自定义擂台</span><h1>自己定人，自己选局。</h1><p>从在册赌局中任选对手与难度。每人3枚擂台匹斯；附加条款按当前赌局列示，同一局号始终使用同一副牌。</p><div className="v40-arena-layout"><section className="v40-arena-games"><GameFilters value={filter} onChange={setFilter} count={availableGames(filter).length}/><div className="v40-catalogue-scroll"><div className="v40-catalogue-grid">{availableGames(filter).map(g=><button className="v40-game-card" key={g.id} aria-pressed={gameId===g.id} data-arena-game={g.id} onClick={()=>{setGameId(g.id);setModifierId('');}}><small>{g.kind==='main'?'主赛':'淘汰赛'} · {g.archetype}</small><b>{g.name}</b><span>{g.description}</span></button>)}</div></div></section><section className="v40-arena-config"><div className="m6-config-grid">
    <label data-game-tooltip="hud.quicklook">比赛项目<select aria-label="擂台游戏" value={gameId} onChange={e=>{setGameId(e.target.value);setModifierId('');}}><optgroup label={`主赛（${listMainPlugins().length}款）`}>{listMainPlugins().map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</optgroup><optgroup label={`淘汰赛（${listDeathPlugins().length}款）`}>{listDeathPlugins().map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</optgroup></select></label>
    <label data-game-tooltip="mode.players" tabIndex={!isMain?0:undefined} data-tooltip-unavailable={!isMain?'淘汰赛固定2人，不能更改人数':undefined}>人数<select aria-label="擂台人数" value={actualCount} disabled={!isMain} style={!isMain?{pointerEvents:'none'}:undefined} onChange={e=>setCount(Number(e.target.value))}>{(isMain?Array.from({length:getMainPlugin(gameId).maxPlayers-getMainPlugin(gameId).minPlayers+1},(_,i)=>getMainPlugin(gameId).minPlayers+i):[2]).map(n=><option key={n} value={n}>{n}人</option>)}</select></label>
    <label data-game-tooltip="hud.difficulty">难度<select aria-label="擂台难度" value={difficulty} onChange={e=>setDifficulty(e.target.value as DifficultyLevel)}>{Object.entries(DIFFICULTY_LABELS).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
    <label data-game-tooltip="mode.seed">协议编号<input aria-label="擂台协议编号" type="number" min="0" max="4294967295" value={seed} onChange={e=>setSeed(Number(e.target.value))}/></label>
    <label data-game-tooltip="mode.modifier">规则词条<select aria-label="擂台规则词条" value={chosen??''} onChange={e=>setModifierId(e.target.value)}><option value="">标准规则（关闭词条）</option>{compatible.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label></div>
    {chosen&&<p className="m6-rule-bar" data-game-tooltip="mode.modifier" tabIndex={0}>{compatible.find(m=>m.id===chosen)!.description}</p>}
    <fieldset className="m6-archetypes" data-game-tooltip="mode.archetype"><legend>对手性格组合</legend>{Array.from({length:actualCount-1},(_,i)=><label key={i}>对手{i+1}<select aria-label={`擂台对手${i+1}性格`} value={archetypes[i]} onChange={e=>setArchetypes(prev=>prev.map((x,j)=>j===i?e.target.value:x))}>{Object.entries(ARCHETYPES).map(([id,a])=><option key={id} value={id}>{a.name}</option>)}</select></label>)}</fieldset>
    <FoodOpponentPicker value={foodOpponentIds.slice(0,actualCount-1)} onChange={setFoodOpponentIds} max={actualCount-1}/><button className="button primary" onClick={start}>开始自定义擂台</button>{notice&&<p role="status">{notice}</p>}</section></div></section>;
}
