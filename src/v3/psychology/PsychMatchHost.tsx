import {useRef,useState,type ReactNode} from 'react';
import type {Player} from '../../types/game';
import type {DifficultyLevel} from '../../v2/types';
import type {PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import PixelAvatar from '../../components/pixel/PixelAvatar';
import {getContestantPresentation} from '../../data/npcs';
import {GAME_NAMES} from './engine';
import {MindReadingProvider} from './context';
import MindReadingPanel from './MindReadingPanel';
import {readInsightRuntime,physicalCue,type MindChange} from './mindReading';
import {useObservationStore} from './mindNotes';
import {preparePsychPlayers,evolveMatchRuntime,runtimePsychPlayers,mindActors,betweenPsychRounds,patchRuntimePsyche,type PsychMatchContext} from './runtime';
import Rulebook from '../intrigue/RulebookPanel';
import LoopholePanel from '../intrigue/LoopholePanel';
import {readBookState,type BookState} from '../intrigue/rulebook';
import {executeLoophole,getLoopholeBenefits,evolveLoopholeReactions} from '../intrigue/loopholes';
import {readLoopholeRuntime} from '../intrigue/loopholeTypes';
import {useLoopholeRecordStore} from '../intrigue/records';
import type {LoopholeCost} from '../intrigue/campaign';
import type {MatchModifier} from '../../v2/pluginTypes';
import {playSfx} from '../../utils/sfx';
import MatchAtmosphere from '../presentation/MatchAtmosphere';

export interface PsychBinding {players:Player[];runtime:PluginRuntimeSnapshot|undefined;onRuntimeChange:(value:PluginRuntimeSnapshot)=>void;mountKey:string}
interface Props extends PsychMatchContext {runtime?:PluginRuntimeSnapshot;scopeId?:string;difficulty?:DifficultyLevel;modifier?:MatchModifier;book?:BookState;onPayLoophole?:(cost:LoopholeCost)=>boolean;onCheckpoint?:(value:PluginRuntimeSnapshot)=>void;children:(binding:PsychBinding)=>ReactNode}
const fingerprint=(players:readonly Player[])=>JSON.stringify(players.map(p=>({id:p.id,psyche:p.psyche})));
const repairLoopholes=(runtime:PluginRuntimeSnapshot):PluginRuntimeSnapshot=>{
  const state=runtime.state as Record<string,unknown>|null;
  return state&&state.loopholes!==undefined?{...runtime,state:{...state,loopholes:readLoopholeRuntime(state.loopholes)}}:runtime;
};
/** A host-side cognition layer. Restoring the same private checkpoint never deals a new card or rewinds RNG. */
export default function PsychMatchHost(props:Props){
  const {matchId,gameId,seed,day,difficulty='pro'}=props;
  const context:PsychMatchContext={...props,players:preparePsychPlayers(props.players,props.relationships)};
  const [initial]=useState(()=>props.runtime?evolveMatchRuntime(repairLoopholes(props.runtime),context,props.runtime):undefined);
  const [book,setBook]=useState(()=>{const saved=readBookState(initial?.ui?.rulebook),global=readBookState(props.book);return readBookState({marks:[...saved.marks,...global.marks],clues:[...saved.clues,...global.clues]});});
  const bookRef=useRef(book),[loopholeNotice,setLoopholeNotice]=useState('');
  const live=useRef<PluginRuntimeSnapshot|undefined>(initial),generation=useRef(0),[revision,setRevision]=useState(0),[current,setCurrent]=useState(initial);
  const generationAtRender=generation.current;
  const publish=(value:PluginRuntimeSnapshot,remount=false)=>{const snapshot={...value,ui:{...value.ui,rulebook:bookRef.current}};live.current=snapshot;setCurrent(snapshot);useObservationStore.getState().observe(mindActors(snapshot,context),props.scopeId??matchId);for(const id of getLoopholeBenefits(snapshot))useLoopholeRecordStore.getState().unlock(id,{matchId,day,benefit:1});props.onCheckpoint?.(snapshot);if(remount){generation.current++;setRevision(generation.current);}};
  const checkpoint=(raw:PluginRuntimeSnapshot)=>{
    if(generationAtRender!==generation.current||raw.matchId!==matchId||raw.pluginId!==gameId)return;
    const previous=live.current,reading=previous?.ui?.mindReading??raw.ui?.mindReading;
    const merged={...raw,ui:{...previous?.ui,...raw.ui,...(reading?{mindReading:reading}:{})}};
    const next=evolveLoopholeReactions(evolveMatchRuntime(repairLoopholes(merged),context,previous),{humanId:context.players.find(p=>p.isHuman)?.id??'human',day,seed,difficulty});
    const rawPlayers=Array.isArray((raw.state as {players?:unknown})?.players)?(raw.state as {players:Player[]}).players:previous?runtimePsychPlayers(previous,context):context.players;
    const changed=fingerprint(rawPlayers)!==fingerprint(runtimePsychPlayers(next,context));
    publish(next,changed);
  };
  const change=(value:MindChange)=>{
    const before=live.current;if(!before)return;
    const old=readInsightRuntime(before.ui?.mindReading,matchId,difficulty);
    if(value.runtime.actionIds.length!==old.actionIds.length+1||value.runtime.insightRemaining>old.insightRemaining||value.runtime.probeRemaining>old.probeRemaining)return;
    if(value.psyche&&!betweenPsychRounds(before,gameId))return;
    const snapshot=value.psyche?patchRuntimePsyche(before,value.actorId,value.psyche,context):before;
    publish({...snapshot,ui:{...snapshot.ui,mindReading:value.runtime}},Boolean(value.psyche));
  };
  const runtime=current,players=runtime?runtimePsychPlayers(runtime,context):[...context.players],actors=mindActors(runtime,{...context,players});
  const stage=runtime?.state as {round?:number;status?:string;phase?:string}|undefined;
  const insight=readInsightRuntime(runtime?.ui?.mindReading,matchId,difficulty),round=Number(stage?.round??1)+(stage?.status==='ROUND_RESULT'||stage?.phase==='ROUND_RESULT'?1:0);
  const logs=Array.isArray(runtime?.ui?.psycheLog)?runtime.ui.psycheLog as {id:string;actorId:string;round:number;line:string;emotion:string}[]:[];
  const loopholeContext={humanId:players.find(p=>p.isHuman)?.id??'human',day,seed,difficulty};
  return <MindReadingProvider actors={actors} clues={insight.clues} difficulty={difficulty} scopeId={props.scopeId??matchId}>
    <MatchAtmosphere runtime={runtime} players={players} id={matchId} gameId={gameId} highPressureCue={actors.some(actor=>physicalCue(actor).intensity==='critical')}/>
    <div className="intrigue-match-toolbar"><Rulebook gameId={gameId} modifier={props.modifier??(runtime?.state as {modifier?:MatchModifier}|undefined)?.modifier} state={book} onChange={value=>{bookRef.current=value;setBook(value);if(live.current)publish(live.current);}}/></div>
    <section className="mind-watch" aria-label="免费微表情观察窗"><header><span>Ⅰ 免费眼力 / 观察窗</span><small>破绽不是牌面证明 · 心跳服从全局静音</small></header><div className="mind-watch-grid">{actors.map(actor=><div key={actor.id}><PixelAvatar seed={actor.avatarSeed} name={actor.name} emotion="calm" accent={getContestantPresentation(actor.id).accent} className="mind-watch-avatar"/><span>{actor.name}</span></div>)}</div></section>
    {runtime&&<details className="mind-console-drawer"><summary>主动读心 · 洞察 {insight.insightRemaining} 点 · 试探 {insight.probeRemaining} 次</summary><MindReadingPanel matchId={matchId} round={round} day={day} gameId={gameId} gameName={GAME_NAMES[gameId]} seed={seed} difficulty={difficulty} actors={actors} runtime={insight} betweenRounds={betweenPsychRounds(runtime,gameId)} onChange={change}/></details>}
    {runtime&&<LoopholePanel runtime={runtime} context={loopholeContext} book={book} notice={loopholeNotice} onExecute={action=>{
      const before=live.current;if(!before)return;const result=executeLoophole(before,loopholeContext,action);
      if(!result){setLoopholeNotice('当前不满足条款操作条件，未扣资源。');playSfx('error');return;}
      if(result.cost&&props.onPayLoophole&&!props.onPayLoophole(result.cost)){setLoopholeNotice('现有匹斯账本未接受付款，操作未生效。');playSfx('error');return;}
      setLoopholeNotice(result.notice);publish(result.runtime,true);playSfx('click');
    }}/>}
    {props.children({players,runtime,onRuntimeChange:checkpoint,mountKey:`${matchId}:psyche:${revision}`})}
    {logs.length>0&&<details className="mind-dialogue-log"><summary>牌桌回应 · {logs.length} 条已发生记录</summary>{logs.slice(-8).map(line=><p key={line.id}><b>{players.find(p=>p.id===line.actorId)?.name} · R{line.round}</b> “{line.line}”</p>)}</details>}
  </MindReadingProvider>;
}
