import {useEffect,useRef,useState} from 'react';
import type {SeasonState} from '../../types/season';
import {humanCanChooseDeathGame,recommendDeathGame} from '../../season/deathSelection';
import {GAME_CATALOGUE,type GameDescriptor} from '../../v40/catalog';
import {playSfx} from '../../utils/sfx';

interface DeathGameSelectionProps {
  season:SeasonState;
  onChoose:(gameId?:string)=>void;
}

/** Candidate browsing reads lightweight public descriptors, never the game runtime. */
export function deathSelectionCards(candidateIds:readonly string[]):GameDescriptor[] {
  return candidateIds.flatMap(id=>{
    const game=GAME_CATALOGUE.find(item=>item.id===id&&item.kind==='knockout');
    return game?[game]:[];
  });
}

export default function DeathGameSelection({season,onChoose}:DeathGameSelectionProps) {
  const manual=humanCanChooseDeathGame(season);
  const cards=deathSelectionCards(season.deathCandidates??[]);
  const [draft,setDraft]=useState<string|null>(null);
  const [recommendation,setRecommendation]=useState<string|null>(null);
  const automaticRun=useRef<string|null>(null);
  const automaticToken=`${season.sessionId}:${season.day}:${season.duelId}`;
  const selected=cards.find(game=>game.id===draft);
  useEffect(()=>{
    if(manual||season.phase!=='DEATH_MATCH_SELECT'||automaticRun.current===automaticToken)return;
    automaticRun.current=automaticToken;
    onChoose();
  },[manual,season.phase,automaticToken,onChoose]);

  if(!manual)return <section className="season-section death-game-selection" data-death-selection data-manual-choice="false" data-death-auto aria-live="polite"><h2>今夜，你在安全席。</h2><p className="season-copy">双方正在核对候选项目，即将进入对决。</p></section>;

  return <section className="season-section death-game-selection" data-death-selection data-manual-choice="true">
    <header className="death-selection-heading"><h2>选择本场淘汰赛</h2><p className="season-copy">对手已经锁定。NO.09 参战，本轮可自行选局；选定后确认开战。</p></header>
    <div className="v2-practice-games death-choice-cards" aria-label="本轮淘汰赛候选">
      {cards.map((game,index)=><button type="button" className={`v2-menu-button death-choice-card${selected?.id===game.id?' is-selected':''}`} key={game.id} data-death-game-card={game.id} aria-pressed={selected?.id===game.id} aria-label={`选择《${game.name}》`} onClick={()=>{setDraft(game.id);playSfx('card');}}>
        <span className="death-choice-card-meta"><small>候选 {index+1}</small><span>{game.archetype}</span></span>
        <b>《{game.name}》</b><span className="death-choice-description">{game.description}</span>
        <span className="death-choice-card-state">{selected?.id===game.id?'✓ 已选定':'点击选择'}{recommendation===game.id&&<small>性格推荐</small>}</span>
      </button>)}
    </div>
    <div className="death-choice-controls">
      <button type="button" className="button death-choice-recommend" data-death-recommend disabled={!cards.length} onClick={()=>{const gameId=recommendDeathGame(season);if(gameId&&cards.some(game=>game.id===gameId)){setDraft(gameId);setRecommendation(gameId);playSfx('click');}}}>按对手性格自动推荐</button>
      <p aria-live="polite" className="death-choice-current">{selected?<>已选：<b>{selected.name}</b></>:'先选一张候选卡'}</p>
      <button type="button" className="button primary death-choice-confirm" data-death-confirm disabled={!selected} onClick={()=>{if(selected){playSfx('slap');onChoose(selected.id);}}}>确认开战 →</button>
    </div>
    <p className="death-choice-help">推荐只参考对手性格，不会替你开战。确认前可任意改选。</p>
  </section>;
}
