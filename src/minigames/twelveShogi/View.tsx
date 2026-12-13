import {setAiTimeout,clearAiTimeout,type AiDelayHandle} from '../../tempo/timers';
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
import {ShogiDashboard} from '../../v3/DeathPanels';
import {buildShogiDashboard,buildShogiLedgerFrame} from '../../v3/deathAdapters';
import BehaviorLedger from '../../v3/BehaviorLedger';
import {createTwelveShogi,validateTwelveShogiRuntime,legalShogiActions,applyShogiAction,buildShogiObservation,searchShogi,undoShogiMove,canUndoShogi,getShogiResult,SHOGI_LABELS,CAPTIVE_KINDS,shogiAdjudicationScores,type ShogiAction,type CaptiveKind,type TwelveShogiState,type ShogiSearchResult} from './engine';

export default function TwelveShogiView(props:MinigamePluginProps){
  const gate=useRevealGate();const id=props.matchId??'practice-shogi';
  const [saved]=useState(()=>acceptedRuntime(props.runtime,'twelveShogi',id,v=>validateTwelveShogiRuntime(v,props.players,id)));
  const [rng]=useState(()=>createTrackedRng(props.rngSeed??1,saved?.rngStep??0));
  const [s,set]=useState<TwelveShogiState>(()=>saved?structuredClone(saved.state) as TwelveShogiState:createTwelveShogi({...props,matchId:id}));
  const live=useRef(s),done=useRef(false);const [from,setFrom]=useState<number|null>(null),[drop,setDrop]=useState<CaptiveKind|null>(null),[pending,setPending]=useState<ShogiAction|null>(null),[notice,setNotice]=useState(''),[analysis,setAnalysis]=useState('');
  const humanSide=s.players.findIndex(p=>p.isHuman) as 0|1,human=s.players[humanSide]!,npc=s.players[humanSide===0?1:0]!,humanTurn=s.status==='PLAYING'&&s.players[s.turn]!.isHuman;
  const actions=humanTurn?legalShogiActions(s):[],targets=actions.filter(action=>action.kind==='MOVE'?action.from===from:action.piece===drop).map(action=>action.to),scores=shogiAdjudicationScores(s);
  const dashboard=buildShogiDashboard(s);
  function checkpoint(next:TwelveShogiState){props.onRuntimeChange?.({pluginId:'twelveShogi',matchId:id,state:next,rngStep:rng.getStep(),profileDelta:{}});}
  function update(next:TwelveShogiState){const before=live.current;const publish=()=>{if(live.current!==before)return;live.current=next;checkpoint(next);set(next);setFrom(null);setDrop(null);setPending(null);};if(next.status==='FINISHED'&&before.status!=='FINISHED')gate.defer(`${id}:shogi:${next.round}`,'棋盘终裁即将揭晓',publish);else publish();}
  function act(action:ShogiAction){if(gate.pending())return;try{update(applyShogiAction(live.current,human.id,action));setNotice('');if(!gate.pending())playSfx('card');}catch(error){setNotice(error instanceof Error?error.message:'此步无效。');}}
  useEffect(()=>{checkpoint(live.current);},[]);
  useEffect(()=>{
    if(s.status!=='PLAYING'||s.players[s.turn]!.isHuman)return;
    let canceled=false,worker:Worker|undefined,timer:AiDelayHandle|undefined;
    const accept=(result:ShogiSearchResult&{step:number})=>{
      if(canceled||live.current!==s)return;
      while(rng.getStep()<result.step)rng.next();
      try{setAnalysis(`对手完成 ${result.depth} 层搜索，访问 ${result.nodes} 节点。`);update(applyShogiAction(s,npc.id,result.action));if(!gate.pending())playSfx('card');}
      catch(error){setNotice(error instanceof Error?error.message:'搜索结果无效。');}
      worker?.terminate();
    };
    const fallback=()=>{worker?.terminate();timer=setAiTimeout(()=>{if(canceled||live.current!==s)return;const copy=createTrackedRng(props.rngSeed??1,rng.getStep());accept({...searchShogi(buildShogiObservation(s,npc.id),copy.next),step:copy.getStep()});},50);};
    try{worker=new Worker(new URL('./worker.ts',import.meta.url),{type:'module'});
      worker.onmessage=(event:MessageEvent<(ShogiSearchResult&{step:number})|{error:string}>)=>{'error'in event.data?fallback():accept(event.data);};
      worker.onerror=(event)=>{event.preventDefault();fallback();};
      worker.postMessage({observation:buildShogiObservation(s,npc.id),seed:props.rngSeed??1,step:rng.getStep()});
    }catch{fallback();}
    return()=>{canceled=true;worker?.terminate();if(timer!==undefined)clearAiTimeout(timer);};
  },[s]);
  useEffect(()=>{if(s.status==='FINISHED'&&!done.current){done.current=true;props.onComplete(getShogiResult(s));}},[s,props.onComplete]);
  function chooseSquare(to:number){if(!humanTurn)return;if(s.board[to]?.owner===humanSide){setFrom(to);setDrop(null);setPending(null);return;}const action=actions.find(candidate=>candidate.to===to&&(candidate.kind==='MOVE'?candidate.from===from:candidate.piece===drop));if(action)setPending(action);}
  function undo(){try{const next=undoShogiMove(live.current,human.id);if(!props.onBurnPiece(human.id,`SHOGI_UNDO:${s.round}`)){setNotice('支付未成功，棋盘未回退。');return;}update(next);setNotice('已烧1匹斯，回到自己上次落子之前；对手响应一并撤销，既定牌序与已用次数保留。');playSfx('chip');}catch(error){setNotice(error instanceof Error?error.message:'当前不能重演。');}}
  function suggest(){try{const result=searchShogi({...buildShogiObservation(live.current,human.id),difficulty:'rookie'},rng.next);setFrom(result.action.kind==='MOVE'?result.action.from:null);setDrop(result.action.kind==='DROP'?result.action.piece:null);setPending(result.action);checkpoint(live.current);setNotice('建议仅依据公开棋盘和俘虏，确认后才落子。');}catch(error){setNotice(String(error));}}
  return <section className="main-plugin m3-death m5-shogi"><MatchRegion target="records"><div className="main-header"><div><span className="section-label">DEATH MATCH / TWELVE SHOGI</span><h1>十二将棋</h1></div><span>第 {s.round} 手 / 80 手</span></div></MatchRegion>
    <MatchRegion target="records"><p className="main-help">将走八邻格；车走四正交，相走四斜，兵向前一步；兵走入敌方底线升侯（四正交＋前两斜）。俘虏可打入任意合法空格，侯被吃还原兵。吃将立即获胜；将安全踏入敌方底线即 Try 获胜。禁止令己将下一手可被吃的自陷着；无任何合法着时判负。</p></MatchRegion>
    <MatchRegion target="records"><p className="main-help">相同棋盘、俘虏和行动方第三次出现，或达到80手，以车相5／兵2／侯4及俘虏原值的战力裁决，战力优先、再比将推进格数；完全相同由开局优先签决定。当前裁决值 {scores[0]} : {scores[1]}，同值优先签为 {s.players[s.tiePriority]!.name}。</p></MatchRegion>
    <div className="m3-duel-faces">{s.players.map((p,side)=><article key={p.id}><PixelAvatar seed={p.avatarSeed} name={p.name} emotion={p.emotion} accent={getContestantPresentation(p.id).accent}/><h2>{p.name}</h2><span>{side===0?'下方 · 向上':'上方 · 向下'} · ◇{p.pieces.length}</span><div data-game-tooltip="twelveShogi.drop" className="shogi-captives" aria-label={`${p.name}的俘虏`}>{CAPTIVE_KINDS.map(kind=><GameTooltip key={kind} tooltip={`twelveShogi.${kind}`} unavailable={(!humanTurn||side!==humanSide||s.hands[side as 0|1][kind]===0)?((!humanTurn)?"仅限己方行动回合":"当前步骤尚未完成，请核对本项的使用条件。"):undefined}><button className="button" key={kind} aria-pressed={humanSide===side&&drop===kind} disabled={!humanTurn||side!==humanSide||s.hands[side as 0|1][kind]===0} onClick={()=>{setDrop(kind);setFrom(null);setPending(null);}}><span className="shogi-captive-icon" aria-hidden="true">{SHOGI_LABELS[kind]}</span>{SHOGI_LABELS[kind]} × {s.hands[side as 0|1][kind]}</button></GameTooltip>)}</div></article>)}</div>
    <MatchRegion target="records"><ShogiDashboard data={dashboard}/></MatchRegion><BehaviorLedger frame={buildShogiLedgerFrame(s)}/>
    <h2>{humanTurn?'轮到你落子':s.status==='PLAYING'?'对手正在思考…':'棋局已结束'}</h2>
    <div className="shogi-board" role="group" aria-label="十二将棋3乘4棋盘">{s.board.map((piece,index)=><GameTooltip key={index} tooltip={piece?`twelveShogi.${piece.kind}`:"twelveShogi.square"} unavailable={(!humanTurn)?((!humanTurn)?"仅限己方行动回合":"当前步骤尚未完成，请核对本项的使用条件。"):undefined}><button key={index} className={`shogi-square ${piece?`seat-${piece.owner}`:'empty'} ${from===index?'selected':''} ${targets.includes(index)?'legal':''} ${pending?.to===index?'pending':''} ${dashboard.lastMove?.from===index?'last-from':''} ${dashboard.lastMove?.to===index?'last-to':''} ${index<3||index>=9?'try-rank':''}`} disabled={!humanTurn} aria-label={`将棋格 ${Math.floor(index/3)+1}行${index%3+1}列 ${piece?`${s.players[piece.owner]!.name}的${SHOGI_LABELS[piece.kind]}`:'空格'}`} onClick={()=>chooseSquare(index)}><small>{index+1}</small><b>{piece?SHOGI_LABELS[piece.kind]:'·'}</b>{targets.includes(index)&&<i aria-hidden="true">＋</i>}{dashboard.lastMove?.to===index&&<em aria-hidden="true">落</em>}{dashboard.lastMove?.from===index&&<em aria-hidden="true">起</em>}</button></GameTooltip>)}</div>
    <MatchRegion target="records"><p className="main-help">选择己方棋子或俘虏，再点高亮格并确认。{pending?pending.kind==='MOVE'?` 已选 ${pending.from+1}→${pending.to+1}。`:` 已选打入${SHOGI_LABELS[pending.piece]}至${pending.to+1}。`:' 尚未选择落点。'}</p></MatchRegion>
    <div className="main-actions"><GameTooltip tooltip={"twelveShogi.confirm"} unavailable={(!humanTurn||!pending)?((!humanTurn)?"仅限己方行动回合":(!pending)?"尚未选择合法落点":"先选己方棋子或俘虏，再点合法落点。"):undefined}><button className="button primary" disabled={!humanTurn||!pending} onClick={()=>pending&&act(pending)}>确认落子</button></GameTooltip><GameTooltip tooltip={"twelveShogi.confirm"} unavailable={(!humanTurn)?((!humanTurn)?"仅限己方行动回合":"先选己方棋子或俘虏，再点合法落点。"):undefined}><button className="button" disabled={!humanTurn} onClick={()=>{setFrom(null);setDrop(null);setPending(null);}}>重选棋子</button></GameTooltip>{s.difficulty==='rookie'&&<GameTooltip tooltip={"twelveShogi.confirm"} unavailable={(!humanTurn)?((!humanTurn)?"仅限己方行动回合":"先选己方棋子或俘虏，再点合法落点。"):undefined}><button className="button" disabled={!humanTurn} onClick={suggest}>菜鸟辅助 · 建议一步公开走法</button></GameTooltip>}<GameTooltip tooltip={"twelveShogi.burn"} unavailable={(props.modifier?.disablePieceBurn || !canUndoShogi(s,human.id))?((props.modifier?.disablePieceBurn)?"本轮词条禁止烧匹斯":"需有己方上次落子且尚未终局；每局一次，并需持有匹斯。"):undefined}><button className="button burn-button" disabled={props.modifier?.disablePieceBurn || !canUndoShogi(s,human.id)} onClick={undo}>烧1匹斯 · 重演上次落子</button></GameTooltip></div>
    <MatchRegion target="records"><p className="main-help">重演每局一次，仅己方回合且未分胜负时可用，需有自己的上次落子；不退回已付匹斯，也不回退既定牌序。{s.undoUsedIds.includes(human.id)?'本局已经使用。':`现有匹斯 ${human.pieces.length}。`}</p></MatchRegion>
    {analysis&&<MatchRegion target="records"><p className="main-help" role="status">{analysis}</p></MatchRegion>}{notice&&<p className="main-notice" role="status">{notice}</p>}
    <MatchRegion target="records"><details><summary>公开棋谱（{s.history.length}手）</summary>{s.history.map((h,i)=><p key={i}>第{h.round}手 · {h.line}</p>)}</details></MatchRegion>
  </section>;
}
