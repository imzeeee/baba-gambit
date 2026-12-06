import FoodFarewell from '../story/FoodFarewell';
import GameFilters from '../v40/GameFilters';
import {availableGames} from '../v40/availableGames';
import type {GameFilter} from '../v40/catalog';
import {canPayMinorityBribe} from '../minigames/minorityGame/control';
import type {MinorityState} from '../minigames/minorityGame/engine';
import {transferMinorityBribe} from '../v31/minorityPayments';
import { useRef, useState } from 'react';
import { listMainPlugins, listDeathPlugins, getMainPlugin, getDeathPlugin } from '../v40/registry';
import { createFoodSeasonPlayers } from '../story/foodRoster';
import FoodOpponentPicker from '../story/FoodOpponentPicker';
import { createRelationshipMatrix } from '../ai/relationships';
import { createSeededRng } from '../utils/rng';
import type { MinigameResult } from '../types/minigame';
import type { Player } from '../types/game';
import type { DifficultyLevel } from './types';
import { DIFFICULTY_LABELS } from './types';
import { newRunSeed } from './random';
import { useMetaStore } from '../store/useMetaStore';
import CompactReport from '../v3/CompactReport';
import BehaviorLedger from '../v3/BehaviorLedger';
import {buildRuntimeLedgerFrame} from '../v3/adapters';
import type {PluginRuntimeSnapshot} from './pluginTypes';
import RuntimeDashboard from '../v3/RuntimeDashboard';
import PsychMatchHost from '../v3/psychology/PsychMatchHost';
import ReadbackProvider from '../v3/psychology/ReadbackProvider';
import {transferLoopholePiece,type LoopholeCost} from '../v3/intrigue/campaign';

interface PracticeSession {id: string; gameId: string; kind: 'MAIN_MATCH' | 'DEATH_MATCH'; players: Player[]; seed: number; difficulty: DifficultyLevel}
export default function PracticeRoom({onBack}: {onBack: () => void}) {
  const [session, setSession] = useState<PracticeSession | null>(null);
  const [result, setResult] = useState<MinigameResult | null>(null);
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('pro');
  const [count, setCount] = useState(6);
  const [foodOpponentIds,setFoodOpponentIds]=useState<string[]>([]);
  const [privilege, setPrivilege] = useState(false);
  const [filter,setFilter]=useState<GameFilter>({});
  const completed = useRef(false);
  const runtime = useRef<PluginRuntimeSnapshot|null>(null);
  const start = (gameId: string, kind: PracticeSession['kind']) => {
    const seed = newRunSeed();
    const game = kind==='MAIN_MATCH'?getMainPlugin(gameId):getDeathPlugin(gameId);
    const actualCount = kind==='DEATH_MATCH'?2:Math.max(game.minPlayers,Math.min(game.maxPlayers,count));
    const players = createFoodSeasonPlayers(actualCount,createSeededRng(seed),foodOpponentIds.slice(0,actualCount-1)).map((player) => ({...player, pieces: privilege ? [{id: `practice-${seed}-${player.id}`, source: 'TRADE' as const, glyphId: 'NONE' as const, isFlipped: false, rotation: 0 as const}] : []}));
    completed.current = false; runtime.current = null; setResult(null);
    setSession({id: `practice-${seed}-${Date.now()}`, gameId, kind, players, seed, difficulty});
  };
  const burn = (playerId: string,reason='') => {
    if (!session || result || !session.players.find((player) => player.id === playerId)?.pieces.length) return false;
    if(reason.startsWith('MINORITY_BRIBE:')){
      if(session.gameId!=='minorityGame'||!runtime.current||!canPayMinorityBribe(runtime.current.state as MinorityState,playerId,reason))return false;
      const players=transferMinorityBribe(session.players,playerId,reason);if(!players)return false;setSession({...session,players});return true;
    }
    setSession((current) => current ? {...current, players: current.players.map((player) => player.id === playerId ? {...player, pieces: player.pieces.slice(1)} : player)} : current);
    return true;
  };
  const complete = (value: MinigameResult) => {
    if (!session || completed.current) return;
    completed.current = true; setResult(value);
    useMetaStore.getState().recordProfile({...value.profileDelta, piecesBurned: value.playerStatsDelta.piecesBurned}, `${session.id}-profile`);
  };
  const payLoophole=(cost:LoopholeCost)=>{if(!session||result)return false;const players=transferLoopholePiece(session.players,cost);if(!players)return false;setSession({...session,players});return true;};
  const checkpoint = (value:PluginRuntimeSnapshot) => {
    if(session&&!completed.current&&value.matchId===session.id&&value.pluginId===session.gameId)runtime.current=value;
  };
  if (session) {
    const common = {players: session.players, contracts: [], day: 1, matchId: session.id, rngSeed: session.seed,
      difficulty: session.difficulty, profileSnapshot: useMetaStore.getState().playerProfile, onBurnPiece: burn, onComplete: complete,onRuntimeChange:checkpoint};
    const Death = session.kind === 'DEATH_MATCH' ? getDeathPlugin(session.gameId).View : null;
    const Main = session.kind === 'MAIN_MATCH' ? getMainPlugin(session.gameId).View : null;
    return <section className="v2-practice-session"><div className="v2-practice-bar"><span>独立练习 · {DIFFICULTY_LABELS[session.difficulty]} · {session.players.length} 人{privilege ? ' · 演练匹斯' : ''}</span><button className="text-button" onClick={() => {runtime.current=null;setSession(null); setResult(null);}}>返回练习室</button></div>
      {result ? <ReadbackProvider runtimes={runtime.current?[runtime.current]:[]} players={session.players} scopeId={session.id} difficulty={session.difficulty}><div className="v2-practice-result"><span className="section-label">PRACTICE COMPLETE / 练习结束</span><h2>{result.winnerIds.includes('human') ? '你赢得了这次演练。' : '本次演练已结算。'}</h2><p>演练账已结清，正式赛季的匹斯不受影响。</p>{session.kind==='DEATH_MATCH'&&<FoodFarewell loserId={result.loserId} eventId={session.id}/>}<BehaviorLedger frame={runtime.current?buildRuntimeLedgerFrame(runtime.current,session.players):undefined}/>{runtime.current&&<details className="v3-compact-report"><summary>查看终场盘面</summary><RuntimeDashboard runtime={runtime.current} players={session.players}/></details>}<CompactReport lines={result.summaryLog}/><button className="button primary" onClick={() => start(session.gameId, session.kind)}>重新练习此项目</button></div></ReadbackProvider>
        : <PsychMatchHost onLeave={()=>{runtime.current=null;setSession(null);setResult(null);}} key={session.id} gameId={session.gameId} matchId={session.id} players={session.players} day={1} seed={session.seed} difficulty={session.difficulty} relationships={createRelationshipMatrix(session.players)} onPayLoophole={payLoophole} onCheckpoint={checkpoint}>{binding=>Main?<Main {...common} key={binding.mountKey} players={binding.players} runtime={binding.runtime} onRuntimeChange={binding.onRuntimeChange} relationships={createRelationshipMatrix(session.players)} secretContracts={[]} socialSignals={[]}/>:Death?<Death {...common} key={binding.mountKey} players={binding.players} runtime={binding.runtime} onRuntimeChange={binding.onRuntimeChange}/>:null}</PsychMatchHost>}
    </section>;
  }
  return <section className="v2-practice-menu"><button className="text-button" onClick={onBack}>← 返回主菜单</button><span className="section-label">TRAINING / 全游戏练习室</span><h1>先读规则，再上牌桌。</h1><p className="v2-help">入场前先试一局。演练账户与赛季分开结算，已经留下的档案仍会保留。</p><div className="v2-practice-config"><label data-game-tooltip="hud.difficulty">难度<select aria-label="练习难度" value={difficulty} onChange={(event) => setDifficulty(event.target.value as DifficultyLevel)}>{Object.entries(DIFFICULTY_LABELS).map(([id,label]) => <option key={id} value={id}>{label}</option>)}</select></label><label data-game-tooltip="mode.players">主赛人数<select aria-label="练习主赛人数" value={count} onChange={(event) => setCount(Number(event.target.value))}>{[3,4,5,6,7,8].map((value) => <option key={value} value={value}>{value} 人</option>)}</select></label><label className="v2-practice-privilege" data-game-tooltip="mode.practice"><input type="checkbox" checked={privilege} onChange={(event) => setPrivilege(event.target.checked)} />特权练习：每人1枚演练匹斯</label></div>
      <FoodOpponentPicker value={foodOpponentIds.slice(0,count-1)} onChange={setFoodOpponentIds} max={count-1}/><GameFilters value={filter} onChange={setFilter} count={availableGames(filter).length}/><div className="v40-catalogue-scroll">
      <section className="v2-practice-group" aria-label={`主赛（${listMainPlugins().length}款）`}><h2>主赛（{listMainPlugins().length}款）<span>MAIN MATCH</span></h2><div className="v2-practice-games">{availableGames(filter).filter(g=>g.kind==='main').map((game,index) => <button key={game.id} className="v2-menu-button" onClick={() => start(game.id, 'MAIN_MATCH')}><span>{String(index+1).padStart(2,'0')} / {game.minPlayers}–{game.maxPlayers} 人主赛</span><b>练习《{game.name}》</b><small>{game.description}</small></button>)}</div></section>
      <section className="v2-practice-group" aria-label={`淘汰赛（${listDeathPlugins().length}款）`}><h2>淘汰赛（{listDeathPlugins().length}款）<span>DEATH MATCH</span></h2><div className="v2-practice-games">{availableGames(filter).filter(g=>g.kind==='knockout').map((game,index) => <button key={game.id} className="v2-menu-button" onClick={() => start(game.id, 'DEATH_MATCH')}><span>{String(index+1).padStart(2,'0')} / 1v1 淘汰赛</span><b>练习《{game.name}》</b><small>{game.description}</small></button>)}</div></section>
    </div></section>;
}
