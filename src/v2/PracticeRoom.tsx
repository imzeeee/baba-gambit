import { useRef, useState } from 'react';
import { listMainPlugins, listDeathPlugins, getMainPlugin, getDeathPlugin } from '../minigames/registry';
import { createV2SeasonPlayers } from '../data/npcs';
import { createRelationshipMatrix } from '../ai/relationships';
import { createSeededRng } from '../utils/rng';
import type { MinigameResult } from '../types/minigame';
import type { Player } from '../types/game';
import type { DifficultyLevel } from './types';
import { DIFFICULTY_LABELS } from './types';
import { newRunSeed } from './random';
import { useMetaStore } from '../store/useMetaStore';

interface PracticeSession {id: string; gameId: string; kind: 'MAIN_MATCH' | 'DEATH_MATCH'; players: Player[]; seed: number; difficulty: DifficultyLevel}
export default function PracticeRoom({onBack}: {onBack: () => void}) {
  const [session, setSession] = useState<PracticeSession | null>(null);
  const [result, setResult] = useState<MinigameResult | null>(null);
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('pro');
  const [count, setCount] = useState(6);
  const [privilege, setPrivilege] = useState(false);
  const completed = useRef(false);
  const start = (gameId: string, kind: PracticeSession['kind']) => {
    const seed = newRunSeed();
    const all = createV2SeasonPlayers(8, createSeededRng(seed));
    const players = all.slice(0, kind === 'DEATH_MATCH' ? 2 : count).map((player) => ({...player, pieces: privilege ? [{id: `practice-${seed}-${player.id}`, source: 'TRADE' as const, glyphId: 'NONE' as const, isFlipped: false, rotation: 0 as const}] : []}));
    completed.current = false; setResult(null);
    setSession({id: `practice-${seed}-${Date.now()}`, gameId, kind, players, seed, difficulty});
  };
  const burn = (playerId: string) => {
    if (!session || result || !session.players.find((player) => player.id === playerId)?.pieces.length) return false;
    setSession((current) => current ? {...current, players: current.players.map((player) => player.id === playerId ? {...player, pieces: player.pieces.slice(1)} : player)} : current);
    return true;
  };
  const complete = (value: MinigameResult) => {
    if (!session || completed.current) return;
    completed.current = true; setResult(value);
    useMetaStore.getState().recordProfile({...value.profileDelta, piecesBurned: value.playerStatsDelta.piecesBurned}, `${session.id}-profile`);
  };
  if (session) {
    const common = {players: session.players, contracts: [], day: 1, matchId: session.id, rngSeed: session.seed,
      difficulty: session.difficulty, profileSnapshot: useMetaStore.getState().playerProfile, onBurnPiece: burn, onComplete: complete};
    const Death = session.kind === 'DEATH_MATCH' ? getDeathPlugin(session.gameId).View : null;
    const Main = session.kind === 'MAIN_MATCH' ? getMainPlugin(session.gameId).View : null;
    return <section className="v2-practice-session"><div className="v2-practice-bar"><span>独立练习 · {DIFFICULTY_LABELS[session.difficulty]} · {session.players.length} 人{privilege ? ' · 测试匹斯' : ''}</span><button className="text-button" onClick={() => {setSession(null); setResult(null);}}>返回练习室</button></div>
      {result ? <div className="v2-practice-result"><span className="section-label">PRACTICE COMPLETE / 练习结束</span><h2>{result.winnerIds.includes('human') ? '你赢得了这次演练。' : '本次演练已结算。'}</h2><p>独立练习不会转移或发放赛季资源。</p>{result.summaryLog.map((line, index) => <p key={index}>{line}</p>)}<button className="button primary" onClick={() => start(session.gameId, session.kind)}>重新练习此项目</button></div>
        : Main ? <Main key={session.id} {...common} relationships={createRelationshipMatrix(session.players)} secretContracts={[]} socialSignals={[]} /> : Death ? <Death key={session.id} {...common} /> : null}
    </section>;
  }
  return <section className="v2-practice-menu"><button className="text-button" onClick={onBack}>← 返回主菜单</button><span className="section-label">TRAINING / 全游戏练习室</span><h1>先读规则，再上牌桌。</h1><p className="v2-help">自由演练当前已注册的项目。对手与资源独立于赛季，永久档案不会被重置。</p><div className="v2-practice-config"><label>难度<select aria-label="练习难度" value={difficulty} onChange={(event) => setDifficulty(event.target.value as DifficultyLevel)}>{Object.entries(DIFFICULTY_LABELS).map(([id,label]) => <option key={id} value={id}>{label}</option>)}</select></label><label>主赛人数<select aria-label="练习主赛人数" value={count} onChange={(event) => setCount(Number(event.target.value))}>{[3,4,5,6,7,8].map((value) => <option key={value} value={value}>{value} 人</option>)}</select></label><label className="v2-practice-privilege"><input type="checkbox" checked={privilege} onChange={(event) => setPrivilege(event.target.checked)} />特权练习：每人 1 枚测试匹斯</label></div>
      <section className="v2-practice-group" aria-label={`主赛（${listMainPlugins().length}款）`}><h2>主赛（{listMainPlugins().length}款）<span>MAIN MATCH</span></h2><div className="v2-practice-games">{listMainPlugins().map((game,index) => <button key={game.id} className="v2-menu-button" onClick={() => start(game.id, 'MAIN_MATCH')}><span>{String(index+1).padStart(2,'0')} / {game.minPlayers}–{game.maxPlayers} 人主赛</span><b>练习《{game.name}》</b><small>{game.subtitle}</small></button>)}</div></section>
      <section className="v2-practice-group" aria-label={`淘汰赛（${listDeathPlugins().length}款）`}><h2>淘汰赛（{listDeathPlugins().length}款）<span>DEATH MATCH</span></h2><div className="v2-practice-games">{listDeathPlugins().map((game,index) => <button key={game.id} className="v2-menu-button" onClick={() => start(game.id, 'DEATH_MATCH')}><span>{String(index+1).padStart(2,'0')} / 1v1 淘汰赛</span><b>练习《{game.name}》</b><small>{game.subtitle}</small></button>)}</div></section>
    </section>;
}
