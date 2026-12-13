import {setAiTimeout,clearAiTimeout} from '../../tempo/timers';
import GameTooltip from '../../components/GameTooltip';
import {MatchRegion} from '../../v31/BattleDock';
import {useRevealGate} from '../../v3/presentation/revealGate';
import {useEffect,useRef,useState} from 'react';
import type {MinigamePluginProps} from '../../types/minigame';
import {acceptedRuntime} from '../../v2/pluginRuntime';
import {createTrackedRng} from '../../v2/random';
import {playSfx} from '../../utils/sfx';
import PixelAvatar from '../../components/pixel/PixelAvatar';
import {getContestantPresentation} from '../../data/npcs';
import {FlipDashboard} from '../../v3/DeathPanels';
import {buildFlipDashboard,buildFlipLedgerFrame} from '../../v3/deathAdapters';
import BehaviorLedger from '../../v3/BehaviorLedger';
import {createNineGridFlip,buildFlipObservation,chooseFlipMove,placeFlipCard,canPeekFlip,peekFlip,getFlipResult,validateNineGridFlipRuntime,flipScores,flipCardTotal,previewFlipPlacement,type NineGridFlipState,type FlipCard} from './engine';

function CardFace({card}:{card:FlipCard}){return <span data-game-tooltip="nineGridFlip.card" tabIndex={0} className="m5-flip-card" aria-label={`上${card.edges[0]}右${card.edges[1]}下${card.edges[2]}左${card.edges[3]}`}><b className="edge-up">{card.edges[0]}</b><b className="edge-right">{card.edges[1]}</b><b className="edge-down">{card.edges[2]}</b><b className="edge-left">{card.edges[3]}</b><small>Σ{flipCardTotal(card)}</small></span>;}
export default function NineGridFlipView(props:MinigamePluginProps){
  const gate=useRevealGate();const id=props.matchId??'practice-nine-grid';
  const [saved]=useState(()=>acceptedRuntime(props.runtime,'nineGridFlip',id,value=>validateNineGridFlipRuntime(value,props.players,id)));
  const [rng]=useState(()=>createTrackedRng(props.rngSeed??1,saved?.rngStep??0));
  const [state,setState]=useState<NineGridFlipState>(()=>saved?structuredClone(saved.state) as NineGridFlipState:createNineGridFlip({...props,matchId:id},rng.next));
  const current=useRef(state),done=useRef(false);
  const [selectedId,setSelectedId]=useState(''),[notice,setNotice]=useState('');
  const human=state.players.find(p=>p.isHuman)!,npc=state.players.find(p=>!p.isHuman)!,humanTurn=state.status==='PLAYING'&&state.turn===human.id;
  const hand=state.hands[human.id]!,selected=hand.find(c=>c.id===selectedId)??hand[0],scores=flipScores(state.board,state.players.map(p=>p.id)),dashboard=buildFlipDashboard(state);
  function checkpoint(next:NineGridFlipState){props.onRuntimeChange?.({pluginId:'nineGridFlip',matchId:id,state:next,rngStep:rng.getStep(),profileDelta:{}});}
  function update(next:NineGridFlipState){const before=current.current;const publish=()=>{if(current.current!==before)return;current.current=next;checkpoint(next);setState(next);};if(next.status==='FINISHED'&&before.status!=='FINISHED')gate.defer(`${id}:flip:${next.round}`,'九宫归属终裁即将揭晓',publish);else publish();}
  function place(cell:number){if(gate.pending())return;try{if(!selected)return;update(placeFlipCard(current.current,human.id,selected.id,cell));setSelectedId('');setNotice('');if(!gate.pending())playSfx('card');}catch(error){setNotice(error instanceof Error?error.message:'不能落在这里。');}}
  useEffect(()=>{checkpoint(current.current);},[]);
  useEffect(()=>{if(state.status!=='PLAYING'||state.turn===human.id)return;const timer=setAiTimeout(()=>{if(current.current!==state)return;const move=chooseFlipMove(buildFlipObservation(state,npc.id),rng.next);update(placeFlipCard(state,npc.id,move.cardId,move.cell));if(!gate.pending())playSfx('reveal');},500);return()=>clearAiTimeout(timer);},[state]);
  useEffect(()=>{if(state.status==='FINISHED'&&!done.current){done.current=true;props.onComplete(getFlipResult(state));}},[state,props.onComplete]);
  function peek(){try{const next=peekFlip(current.current,human.id);if(!props.onBurnPiece(human.id,`FLIP_PEEK:${state.round}`)){setNotice('支付未成功，未透露暗牌。');return;}update(next);setNotice('已烧1匹斯，最高总值暗牌已持续标记。');playSfx('chip');}catch(error){setNotice(error instanceof Error?error.message:'未支付。');}}
  return <section className="main-plugin m3-death m5-flip"><MatchRegion target="records"><div className="main-header"><div><span className="section-label">DEATH MATCH / NINE GRID FLIP</span><h1>九宫翻色棋</h1></div><span>第 {state.round} / 9 手</span></div></MatchRegion>
    <MatchRegion target="records"><p className="main-help">双方各5张四向1–9卡牌，各自总预算严格100。轮流落入九宫空格：上／右／下／左严格大于相邻敌牌的对应边才翻色，同数不翻、不连锁。9格填满比较归属，奇数盘面无平局；对手未出牌保持暗扣。</p></MatchRegion>
    <MatchRegion target="records"><div className="m5-flip-status">{state.players.map(p=><article key={p.id} className={p.isHuman?'human':'opponent'}><PixelAvatar seed={p.avatarSeed} emotion={p.emotion} name={p.name} accent={getContestantPresentation(p.id).accent}/><div><b>{p.name}</b><span>归属 {scores[p.id]} 格 · 手牌 {state.hands[p.id]!.length} · ◇{p.pieces.length}</span></div></article>)}</div></MatchRegion>
    <FlipDashboard data={dashboard}/><BehaviorLedger frame={buildFlipLedgerFrame(state)}/>
    <h2>{humanTurn?'选择手牌，再选择空格':'对手正在计算公开弱边…'}</h2>
    <div className="m5-flip-board" role="group" aria-label="九宫翻色棋盘">{state.board.map((cell,index)=>{
      const flips=humanTurn&&selected&&!cell?previewFlipPlacement(state.board,human.id,selected,index).flippedCells.length:0;
      return <GameTooltip key={index} tooltip={"nineGridFlip.square"} unavailable={(!humanTurn||Boolean(cell)||!selected)?((!humanTurn)?"仅限己方行动回合":"请选择本人手牌并点击空格，已有牌的格子不能覆盖。"):undefined}><button key={index} className={`m5-flip-cell ${cell?(cell.ownerId===human.id?'human':'opponent'):'empty'} ${dashboard.lastPlaced===index?'last-placed':''} ${dashboard.lastFlipped.includes(index)?'last-flipped':''}`} disabled={!humanTurn||Boolean(cell)||!selected} aria-label={cell?`第${index+1}格，${state.players.find(p=>p.id===cell.ownerId)!.name}归属，上${cell.card.edges[0]}右${cell.card.edges[1]}下${cell.card.edges[2]}左${cell.card.edges[3]}`:`落子到第${index+1}格`} onClick={()=>place(index)}>{cell?<><CardFace card={cell.card}/>{dashboard.lastFlipped.includes(index)&&<em className="m5-flip-changed" aria-hidden="true">翻</em>}</>:<><small>{index+1}</small><span>＋</span>{flips>0&&<b>可翻{flips}格</b>}</>}</button></GameTooltip>;
    })}</div>
    <section className="main-decision"><h3>你的剩余手牌 · 点选一张</h3><div className="m5-flip-hand">{hand.map((card,index)=><GameTooltip key={card.id} tooltip={"nineGridFlip.card"} unavailable={(!humanTurn)?((!humanTurn)?"仅限己方行动回合":"当前步骤尚未完成，请核对本项的使用条件。"):undefined}><button key={card.id} className={`m5-flip-hand-card ${selected?.id===card.id?'selected':''}`} disabled={!humanTurn} aria-pressed={selected?.id===card.id} aria-label={`选择第${index+1}张翻色牌，上${card.edges[0]}右${card.edges[1]}下${card.edges[2]}左${card.edges[3]}`} onClick={()=>setSelectedId(card.id)}><CardFace card={card}/></button></GameTooltip>)}</div></section>
    <section className="main-decision"><h3>对手的未出牌 · 见上方暗牌槽</h3><GameTooltip tooltip={"nineGridFlip.burn"} unavailable={(props.modifier?.disablePieceBurn || !canPeekFlip(state,human.id))?((props.modifier?.disablePieceBurn)?"本轮词条禁止烧匹斯":"每局最多2次、每己方回合1次；需有未亮暗牌和匹斯。"):undefined}><button className="button burn-button" disabled={props.modifier?.disablePieceBurn || !canPeekFlip(state,human.id)} onClick={peek}>烧1匹斯 · 透视最高总值暗牌</button></GameTooltip><MatchRegion target="records"><p className="main-help">每局至多2次，每个己方回合1次；只揭示尚未亮出的剩余暗牌。全亮、无暗牌、匹斯不足或本回合已付费时禁用。</p></MatchRegion>
    </section>
    <MatchRegion target="records"><details className="main-round-result"><summary>查看公开落子历史</summary>{state.history.map(h=><p key={h.round}>第{h.round}手 · {state.players.find(p=>p.id===h.actorId)!.name} → {h.cell+1}号格，翻转{h.flippedCells.length}格；四向 {h.card.edges.join(' / ')}。</p>)}</details></MatchRegion>
    {notice&&<p className="main-notice" role="status">{notice}</p>}
  </section>;
}
