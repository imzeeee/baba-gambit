import {useEffect,useRef,useState} from 'react';
import type {DifficultyLevel} from '../../v2/types';
import {performMindAction,type MindBackgroundContext,type InsightRuntime,type MindActor,type MindChange,type VerbalProbeType} from './mindReading';

const probes:Record<VerbalProbeType,{title:string;line:string}>={question_hand:{title:'质疑牌力',line:'你真的有把握撑到揭晓吗？'},warn_betrayal:{title:'敲打盟约',line:'别告诉我，你准备把承诺留在上一轮。'},taunt_ego:{title:'激将施压',line:'只剩这点胆量，也敢继续跟庄？'}};
export interface MindReadingPanelProps {background?:MindBackgroundContext;initialTargetId?:string;matchId:string;round:number;day:number;gameId:string;gameName?:string;seed:number|string;difficulty:DifficultyLevel;actors:readonly MindActor[];runtime:InsightRuntime;betweenRounds:boolean;onChange:(change:MindChange)=>void}
export default function MindReadingPanel(props:MindReadingPanelProps){
  const {actors,runtime,betweenRounds}=props,[target,setTarget]=useState(props.initialTargetId??actors[0]?.id??''),[probe,setProbe]=useState<VerbalProbeType>('question_hand'),[notice,setNotice]=useState('');
  const live=useRef(runtime);live.current=runtime;
  const replyTimer=useRef<number|null>(null);
  const actor=actors.find(a=>a.id===target)??actors[0],latest=runtime.clues.at(-1),[shown,setShown]=useState(0);
  useEffect(()=>{setShown(0);if(latest?.kind!=='PROBE'||!latest.reply)return;let count=0;const timer=window.setInterval(()=>{count+=3;setShown(count);if(count>=latest.reply!.length){window.clearInterval(timer);replyTimer.current=null;}},32);replyTimer.current=timer;return()=>{window.clearInterval(timer);replyTimer.current=null;};},[latest?.id]);
  if(!actor)return null;
  const act=(kind:'INSIGHT'|'PROBE')=>{
    const token=`${props.matchId}:${props.round}:${actor.id}:${kind}`;
    const change=performMindAction(live.current,{kind,actorId:actor.id,token,round:props.round,day:props.day,gameId:props.gameId,gameName:props.gameName,seed:props.seed,background:props.background,betweenRounds,probeType:probe},actor);
    if(!change){setNotice(kind==='PROBE'?'本轮已试探、次数用尽，或当前不在回合间隙。':'本轮已观察此人，或洞察点数已用尽。');return;}
    live.current=change.runtime;props.onChange(change);setNotice(kind==='PROBE'?change.runtime.probeRemaining===runtime.probeRemaining?'本次试探不计次数，回应已记录。':'试探已记录，回应正在形成……':'已消耗1点洞察，生理线索已写入行为履历。');
  };
  const observed=runtime.clues.some(c=>c.actorId===actor.id&&c.round===props.round&&c.kind==='INSIGHT'),probed=runtime.clues.some(c=>c.actorId===actor.id&&c.round===props.round&&c.kind==='PROBE');
  return <section className="mind-panel" aria-label="三层真读心控制台"><header><h2>观察，不等于透视。</h2><span>三层读心 / 资源独立</span></header>
    <p className="mind-free-note">Ⅰ 免费眼力：观察立绘的斜瞥、冷汗与微颤。高压时可能听到隐约心跳；破绽只提供方向，不证明牌面或身份。</p>
    <label className="mind-target">读心对象<select aria-label="读心对象" value={actor.id} onChange={e=>setTarget(e.target.value)}>{actors.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
    <div className="mind-action-grid"><article><h3>Ⅱ-A 主动洞察 <b>{runtime.insightRemaining} 点</b></h3><p>生理与行为区间线索，每场重新分配。不会公开任何隐藏数值、牌面或身份。</p><button className="button" disabled={runtime.insightRemaining<=0||observed} onClick={()=>act('INSIGHT')}>观察 {actor.name} · 消耗1洞察</button></article>
      <article><h3>Ⅱ-B 语言试探 <b>{runtime.probeRemaining} 次</b></h3><label>试探话术<select aria-label="语言试探话术" value={probe} onChange={e=>setProbe(e.target.value as VerbalProbeType)}>{Object.entries(probes).map(([id,p])=><option key={id} value={id}>{p.title}</option>)}</select></label><p>“{probes[probe].line}”</p><button className="button" disabled={!betweenRounds||runtime.probeRemaining<=0||probed} onClick={()=>act('PROBE')}>对 {actor.name} 发动语言试探</button><small>{betweenRounds?'回合间隙可用；失手也可能惹恼对方。':'本轮已进入封存／行动阶段，等待下一回合间隙。'}</small></article></div>
    <p className="mind-piece-note">Ⅲ 烧匹斯特权：继续使用下方本游戏原有按钮，消耗局外匹斯。洞察点数不能替代匹斯，也不会降低烧币次数。</p>
    {notice&&<p role="status" className="mind-notice">{notice}</p>}
    {latest&&<article className={`mind-clue mind-${latest.intensity}`} aria-label="最近获得的读心线索"><header><b>{latest.actorName} · R{latest.round}</b><small>估测心率约 {latest.estimatedBpm} BPM</small></header><p>{latest.physicalTell}</p><p>{latest.behavioralHint}</p>{latest.reply&&<><blockquote aria-label="语言试探回应">{latest.reply.slice(0,shown)}{shown<latest.reply.length&&<span className="mind-cursor">▌</span>}</blockquote>{shown<latest.reply.length&&<button className="text-button" onClick={()=>{if(replyTimer.current!==null)window.clearInterval(replyTimer.current);replyTimer.current=null;setShown(latest.reply!.length);}}>跳过回应停顿</button>}</>}</article>}
  </section>;
}
