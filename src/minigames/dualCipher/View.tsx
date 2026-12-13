import {setAiTimeout,clearAiTimeout} from '../../tempo/timers';
import GameTooltip from '../../components/GameTooltip';
import {MatchRegion} from '../../v31/BattleDock';
import {useRevealGate} from '../../v3/presentation/revealGate';
import {useState,useEffect,useRef} from 'react';
import type {MinigamePluginProps} from '../../types/minigame';
import {acceptedRuntime} from '../../v2/pluginRuntime';
import {createTrackedRng} from '../../v2/random';
import {upgradeDualCipherRuntime,applyCipherTactic,canCipherTactic,cipherTactics,type CipherTactic,createDualCipher,validCipher,setCipherSecret,submitCipherGuess,resolveCipherTiebreak,canRevealCipher,revealCipherSymbol,getCipherResult,validateDualCipherRuntime,chooseCipherGuess,buildCipherObservation,cipherCandidates,CIPHER_SYMBOLS,type DualCipherState} from './engine';
import PixelAvatar from '../../components/pixel/PixelAvatar';
import {getContestantPresentation} from '../../data/npcs';
import {playSfx} from '../../utils/sfx';
import {CipherDashboard} from '../../v3/DeathPanels';
import {buildCipherDashboard,buildCipherLedgerFrame} from '../../v3/deathAdapters';
import BehaviorLedger from '../../v3/BehaviorLedger';

export default function DualCipherView(props:MinigamePluginProps){
  const gate=useRevealGate();const id=props.matchId??'practice-cipher';const [saved]=useState(()=>acceptedRuntime(props.runtime?{...props.runtime,state:upgradeDualCipherRuntime(props.runtime.state)}:undefined,'dualCipher',id,v=>validateDualCipherRuntime(v,props.players,id)));
  const [rng]=useState(()=>createTrackedRng(props.rngSeed??1,saved?.rngStep??0));const [s,set]=useState<DualCipherState>(()=>saved?structuredClone(saved.state) as DualCipherState:createDualCipher({...props,matchId:id},rng.next));
  const current=useRef(s),done=useRef(false),[input,setInput]=useState([0,1,2,3]),[notice,setNotice]=useState('');
  const [notes,setNotes]=useState<number[]>(()=>Array.from({length:6},(_,i)=>{const note=Array.isArray(saved?.ui?.cipherNotes)?saved.ui.cipherNotes[i]:0;return note===1||note===2?note:0;}));
  const noteRef=useRef(notes);
  const human=s.players.find(p=>p.isHuman)!,npc=s.players.find(p=>!p.isHuman)!;const humanTurn=s.status==='PLAYING'&&s.turn===human.id;
  const checkpoint=(next:DualCipherState)=>props.onRuntimeChange?.({pluginId:'dualCipher',matchId:id,state:next,rngStep:rng.getStep(),profileDelta:{},ui:{cipherNotes:[...noteRef.current]}});
  function note(index:number){const next=noteRef.current.map((value,i)=>i===index?(value+1)%3:value);noteRef.current=next;setNotes(next);checkpoint(current.current);}
  function update(next:DualCipherState){const before=current.current;const publish=()=>{if(current.current!==before)return;current.current=next;checkpoint(next);set(next);};if(['FINISHED','TIEBREAK'].includes(next.status)&&next.status!==before.status)gate.defer(`${id}:cipher:${next.round}:${next.status}`,'密码竞速终裁即将揭晓',publish);else publish();}
  function act(fn:(state:DualCipherState)=>DualCipherState){if(gate.pending())return;try{update(fn(current.current));setNotice('');if(!gate.pending())playSfx('card');}catch(e){setNotice(e instanceof Error?e.message:'输入无效。');}}
  useEffect(()=>{checkpoint(current.current);},[]);
  useEffect(()=>{if(s.status!=='PLAYING'||s.turn===human.id)return;const timer=setAiTimeout(()=>{if(current.current!==s)return;act(st=>{const o=buildCipherObservation(st,npc.id),kind:CipherTactic=o.round%2?'BLUFF':'JAM';const next=canCipherTactic(st,npc.id,kind)&&rng.next()<.45?applyCipherTactic(st,npc.id,kind,rng.next):st;return submitCipherGuess(next,npc.id,chooseCipherGuess(buildCipherObservation(next,npc.id),rng.next));});},600);return()=>clearAiTimeout(timer);},[s]);
  useEffect(()=>{if(s.status==='FINISHED'&&!done.current){done.current=true;props.onComplete(getCipherResult(s));}},[s,props.onComplete]);
  const reveal=()=>{if(!canRevealCipher(current.current,human.id))return;const stream=createTrackedRng(props.rngSeed??1,rng.getStep());try{const next=revealCipherSymbol(current.current,human.id,stream.next);if(!props.onBurnPiece(human.id,`DC_SYMBOL:${s.round}`)){setNotice('未支付成功，未揭示符号。');return;}rng.next();update(next);playSfx('chip');}catch(e){setNotice(String(e));}};
  const duplicate=s.attempts[human.id]!.some(a=>a.guess.join('')===input.join(''));
  return <section className="main-plugin m3-death"><MatchRegion target="records"><div className="main-header"><div><span className="section-label">DEATH MATCH / DUAL CIPHER</span><h1>双向密码战</h1></div><span>公平推理轮 {s.round} / 8</span></div></MatchRegion><MatchRegion target="records"><p className="main-help">从六种符号中设四个不重复的密码。双方同一轮各猜一次，Bull 为位置与符号全对，Cow 为仅符号对。先手破解仍给后手本轮追平机会；同轮皆解或八轮未分胜负，比较每步反馈累计排除的候选数量；完全相同才公开无放回抽牌加赛，不偏向座位。</p></MatchRegion>
    <MatchRegion target="records"><div className="m3-cipher-opponent"><PixelAvatar seed={npc.avatarSeed} name={npc.name} emotion="calm" accent={getContestantPresentation(npc.id).accent}/><div><b>{npc.name}的密码</b><p>■ ■ ■ ■</p><small>他的草稿上只有历次反馈。你的密码仍压在封条之下。</small></div></div></MatchRegion>
    {s.modifier&&<p className="main-notice">本场词条：{s.modifier.name}</p>}
    {s.status==='SETUP'&&<h2>设定你的四位密码</h2>}{s.status==='PLAYING'&&<h2>{humanTurn?'猜测对方密码':'对手正在筛选候选集…'}</h2>}
    {s.status==='PLAYING'&&<section className="cipher-tactics" aria-label="主动战术"><b>战术点 {cipherTactics(s).remaining[human.id]??0} / 2</b><GameTooltip tooltip={"dualCipher.jam"} unavailable={(!canCipherTactic(s,human.id,'JAM'))?("需轮到自己且对手本轮未受扰；整局2次战术额度共用。"):undefined}><button className="button" disabled={!canCipherTactic(s,human.id,'JAM')} onClick={()=>act(st=>applyCipherTactic(st,human.id,'JAM',rng.next))}>信号干扰</button></GameTooltip><GameTooltip tooltip={"dualCipher.bluff"} unavailable={(!canCipherTactic(s,human.id,'BLUFF'))?("仅己方回合可施压，整局2次战术额度共用。"):undefined}><button className="button" disabled={!canCipherTactic(s,human.id,'BLUFF')} onClick={()=>act(st=>applyCipherTactic(st,human.id,'BLUFF',rng.next))}>诈称破译</button></GameTooltip><small>战术点独立于匹斯；每局共两次。</small></section>}
    {cipherTactics(s).reactions.at(-1)&&<p className="cipher-reaction" role="status">{s.players.find(p=>p.id===cipherTactics(s).reactions.at(-1)!.targetId)?.name}：“{cipherTactics(s).reactions.at(-1)!.text}”</p>}
    {(s.status==='SETUP'||s.status==='PLAYING')&&<><div className="mastermind-row">{input.map((n,index)=><label key={index}>第{index+1}位<GameTooltip tooltip={"dualCipher.code"} unavailable={(s.status==='PLAYING'&&!humanTurn)?((!humanTurn)?"仅限己方行动回合":"请输入4位互不重复的有效符号，且不能重复提交旧猜测。"):undefined}><select aria-label={`对战密码第${index+1}位`} value={n} disabled={s.status==='PLAYING'&&!humanTurn} onChange={e=>setInput(old=>old.map((v,i)=>i===index?Number(e.target.value):v))}>{CIPHER_SYMBOLS.map((symbol,j)=><option value={j} key={symbol}>{symbol}</option>)}</select></GameTooltip></label>)}</div>
      {s.status==='SETUP'?<GameTooltip tooltip={"dualCipher.code"} unavailable={(!validCipher(input))?("请输入4位互不重复的有效符号，且不能重复提交旧猜测。"):undefined}><button className="button primary" disabled={!validCipher(input)} onClick={()=>act(st=>setCipherSecret(st,human.id,input))}>锁定自己的密码，开始竞速</button></GameTooltip>:<div className="main-actions"><GameTooltip tooltip={"dualCipher.code"} unavailable={(!humanTurn||!validCipher(input)||duplicate)?((!humanTurn)?"仅限己方行动回合":"请输入4位互不重复的有效符号，且不能重复提交旧猜测。"):undefined}><button className="button primary" disabled={!humanTurn||!validCipher(input)||duplicate} onClick={()=>act(st=>submitCipherGuess(st,human.id,input))}>提交对敌方密码的猜测</button></GameTooltip><GameTooltip tooltip={"dualCipher.burn"} unavailable={(props.modifier?.disablePieceBurn || !canRevealCipher(s,human.id))?((props.modifier?.disablePieceBurn)?"本轮词条禁止烧匹斯":"需要合法破译窗口和1枚匹斯，本局包含符号特权限用。"):undefined}><button className="button burn-button" disabled={props.modifier?.disablePieceBurn || !canRevealCipher(s,human.id)} onClick={reveal}>烧1匹斯 · 锁定真实符号</button></GameTooltip>{props.difficulty==='rookie'&&<GameTooltip tooltip={"dualCipher.guess"} unavailable={(!humanTurn)?((!humanTurn)?"仅限己方行动回合":"当前步骤尚未完成，请核对本项的使用条件。"):undefined}><button className="button" disabled={!humanTurn} onClick={()=>{setInput(chooseCipherGuess({...buildCipherObservation(s,human.id),difficulty:'pro'},rng.next));checkpoint(s);}}>菜鸟辅助 · 从合法候选提出建议</button></GameTooltip>}</div>}
      {!validCipher(input)&&<p className="main-notice">四个符号不能重复。</p>}{duplicate&&s.status==='PLAYING'&&<p className="main-notice">这组猜测已有反馈，不重复消耗回合。</p>}
    </>}
    {s.revealed[human.id]!.length>0&&<p className="main-notice">你已合法锁定的符号：{s.revealed[human.id]!.map(n=>CIPHER_SYMBOLS[n]).join(' / ')}（不含位置）</p>}
    {s.solvedAt[s.players[0]!.id]!==null&&s.status==='PLAYING'&&<p className="main-notice">先手已破解，后手保留本轮同等追平机会。</p>}
    {s.status==='TIEBREAK'&&<button className="button primary" onClick={()=>act(st=>resolveCipherTiebreak(st,rng.next))}>同轮平局，进行有效线索裁决</button>}
    <CipherDashboard data={buildCipherDashboard(s)} notes={notes} onNote={note}/><BehaviorLedger frame={buildCipherLedgerFrame(s)}/>
    {props.difficulty==='rookie'&&s.status==='PLAYING'&&<MatchRegion target="records"><p className="main-help">基于你已获得的信息，尚有 {cipherCandidates(buildCipherObservation(s,human.id)).length} 个合法候选。</p></MatchRegion>}{notice&&<p role="status" className="main-notice">{notice}</p>}
  </section>;
}
