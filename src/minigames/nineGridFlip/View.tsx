import {useEffect,useRef,useState} from 'react';
import type {MinigamePluginProps} from '../../types/minigame';
import {acceptedRuntime} from '../../v2/pluginRuntime';
import {createTrackedRng} from '../../v2/random';
import {playSfx} from '../../utils/sfx';
import PixelAvatar from '../../components/pixel/PixelAvatar';
import {getContestantPresentation} from '../../data/npcs';
import {createNineGridFlip,buildFlipObservation,chooseFlipMove,placeFlipCard,canPeekFlip,peekFlip,getFlipResult,validateNineGridFlipRuntime,flipScores,flipCardTotal,previewFlipPlacement,type NineGridFlipState,type FlipCard} from './engine';

function CardFace({card}:{card:FlipCard}){return <span className="m5-flip-card" aria-label={`上${card.edges[0]}右${card.edges[1]}下${card.edges[2]}左${card.edges[3]}`}><b className="edge-up">{card.edges[0]}</b><b className="edge-right">{card.edges[1]}</b><b className="edge-down">{card.edges[2]}</b><b className="edge-left">{card.edges[3]}</b><small>Σ{flipCardTotal(card)}</small></span>;}
export default function NineGridFlipView(props:MinigamePluginProps){
  const id=props.matchId??'practice-nine-grid';
  const [saved]=useState(()=>acceptedRuntime(props.runtime,'nineGridFlip',id,value=>validateNineGridFlipRuntime(value,props.players,id)));
  const [rng]=useState(()=>createTrackedRng(props.rngSeed??1,saved?.rngStep??0));
  const [state,setState]=useState<NineGridFlipState>(()=>saved?structuredClone(saved.state) as NineGridFlipState:createNineGridFlip({...props,matchId:id},rng.next));
  const current=useRef(state),done=useRef(false);
  const [selectedId,setSelectedId]=useState(''),[notice,setNotice]=useState('');
  const human=state.players.find(p=>p.isHuman)!,npc=state.players.find(p=>!p.isHuman)!,humanTurn=state.status==='PLAYING'&&state.turn===human.id;
  const hand=state.hands[human.id]!,selected=hand.find(c=>c.id===selectedId)??hand[0],scores=flipScores(state.board,state.players.map(p=>p.id));
  function checkpoint(next:NineGridFlipState){props.onRuntimeChange?.({pluginId:'nineGridFlip',matchId:id,state:next,rngStep:rng.getStep(),profileDelta:{}});}
  function update(next:NineGridFlipState){current.current=next;checkpoint(next);setState(next);}
  function place(cell:number){try{if(!selected)return;update(placeFlipCard(current.current,human.id,selected.id,cell));setSelectedId('');setNotice('');playSfx('card');}catch(error){setNotice(error instanceof Error?error.message:'不能落在这里。');}}
  useEffect(()=>{checkpoint(current.current);},[]);
  useEffect(()=>{if(state.status!=='PLAYING'||state.turn===human.id)return;const timer=window.setTimeout(()=>{if(current.current!==state)return;const move=chooseFlipMove(buildFlipObservation(state,npc.id),rng.next);update(placeFlipCard(state,npc.id,move.cardId,move.cell));playSfx('reveal');},500);return()=>window.clearTimeout(timer);},[state]);
  useEffect(()=>{if(state.status==='FINISHED'&&!done.current){done.current=true;props.onComplete(getFlipResult(state));}},[state,props.onComplete]);
  function peek(){try{const next=peekFlip(current.current,human.id);if(!props.onBurnPiece(human.id,`FLIP_PEEK:${state.round}`)){setNotice('支付未成功，未透露暗牌。');return;}update(next);setNotice('已烧1匹斯，最高总值暗牌已持续标记。');playSfx('chip');}catch(error){setNotice(error instanceof Error?error.message:'未支付。');}}
  return <section className="main-plugin m3-death m5-flip"><div className="main-header"><div><span className="section-label">DEATH MATCH / NINE GRID FLIP</span><h1>九宫翻色棋</h1></div><span>第 {state.round} / 9 手</span></div>
    <p className="main-help">双方各5张四向1–9卡牌，各自总预算严格100。轮流落入九宫空格：上／右／下／左严格大于相邻敌牌的对应边才翻色，同数不翻、不连锁。9格填满比较归属，奇数盘面无平局；对手未出牌默认暗扣。</p>
    <div className="m5-flip-status">{state.players.map(p=><article key={p.id} className={p.isHuman?'human':'opponent'}><PixelAvatar seed={p.avatarSeed} emotion={p.emotion} name={p.name} accent={getContestantPresentation(p.id).accent}/><div><b>{p.name}</b><span>归属 {scores[p.id]} 格 · 手牌 {state.hands[p.id]!.length} · ◇{p.pieces.length}</span></div></article>)}</div>
    <h2>{humanTurn?'选择手牌，再选择空格':'对手正在计算公开弱边…'}</h2>
    <div className="m5-flip-board" role="group" aria-label="九宫翻色棋盘">{state.board.map((cell,index)=>{
      const flips=humanTurn&&selected&&!cell?previewFlipPlacement(state.board,human.id,selected,index).flippedCells.length:0;
      return <button key={index} className={`m5-flip-cell ${cell?(cell.ownerId===human.id?'human':'opponent'):'empty'}`} disabled={!humanTurn||Boolean(cell)||!selected} aria-label={cell?`第${index+1}格，${state.players.find(p=>p.id===cell.ownerId)!.name}归属，上${cell.card.edges[0]}右${cell.card.edges[1]}下${cell.card.edges[2]}左${cell.card.edges[3]}`:`落子到第${index+1}格`} onClick={()=>place(index)}>{cell?<CardFace card={cell.card}/>:<><small>{index+1}</small><span>＋</span>{flips>0&&<b>可翻{flips}格</b>}</>}</button>;
    })}</div>
    <section className="main-decision"><h3>你的剩余手牌 · 点选一张</h3><div className="m5-flip-hand">{hand.map((card,index)=><button key={card.id} className={`m5-flip-hand-card ${selected?.id===card.id?'selected':''}`} disabled={!humanTurn} aria-pressed={selected?.id===card.id} aria-label={`选择第${index+1}张翻色牌，上${card.edges[0]}右${card.edges[1]}下${card.edges[2]}左${card.edges[3]}`} onClick={()=>setSelectedId(card.id)}><CardFace card={card}/></button>)}</div></section>
    <section className="main-decision"><h3>对手的未出牌</h3><div className="m5-flip-hidden" aria-label={`对手剩余${state.hands[npc.id]!.length}张暗牌`}>{Array.from({length:state.hands[npc.id]!.length},(_,i)=><span key={i}>？</span>)}</div><button className="button burn-button" disabled={props.modifier?.disablePieceBurn || !canPeekFlip(state,human.id)} onClick={peek}>烧1匹斯 · 透视最高总值暗牌</button><p className="main-help">每局至多2次，每个己方回合1次；只揭示尚未亮出的剩余暗牌。全亮、无暗牌、匹斯不足或本回合已付费时禁用。</p>
      {(state.revealed[human.id]?.length??0)>0&&<div className="m5-flip-known" aria-label="已合法透视的对手卡牌">{state.revealed[human.id]!.map(card=><div key={card.id}><CardFace card={card}/><small>{state.hands[npc.id]!.some(c=>c.id===card.id)?'持续透视 · 尚未出牌':'此牌已公开落子'}</small></div>)}</div>}
    </section>
    <details className="main-round-result"><summary>查看公开落子历史</summary>{state.history.map(h=><p key={h.round}>第{h.round}手 · {state.players.find(p=>p.id===h.actorId)!.name} → {h.cell+1}号格，翻转{h.flippedCells.length}格；四向 {h.card.edges.join(' / ')}。</p>)}</details>
    {notice&&<p className="main-notice" role="status">{notice}</p>}
  </section>;
}
