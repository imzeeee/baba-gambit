import {ChallengeContext} from '../../season/ChallengeHud';
import {priceGauge,tableAside,tableCampaign} from '../../narrative/tableAsides';
import {lazy,Suspense} from 'react';
const RoundExplore=lazy(()=>import('../../coldroom/ColdroomExploreView'));
import RuntimeBoundary from '../../v40/RuntimeBoundary';
import {StickerSessionContext} from '../../archive/StickerSessionContext';
import {useStickerStore} from '../../archive/useStickerStore';
import {publicDeficit,publicResult} from '../../archive/publicStickerFacts';
import {GAME_CATALOGUE} from '../../v40/catalog';
import {brainProfile,brainPlayers,attachBrain,observePublicFrame,publishBrainInspection,universallyPublicFrame} from '../../ai/kernel/bridge';
import {buildRuntimeLedgerFrame} from '../adapters';
import {counterUtterance} from '../../ai/kernel/counterDialogue';
import {getAiDecisionTraces} from '../../ai/kernel/trace';
import {backgroundId} from '../../v32/backgrounds';
import {useContext,useEffect,useRef,useState,cloneElement,isValidElement,type ReactNode} from 'react';
import {DebugPreviewContext} from '../../release/DebugPreviewContext';
import type {Player} from '../../types/game';
import type {DifficultyLevel} from '../../v2/types';
import type {PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import PixelAvatar from '../../components/pixel/PixelAvatar';
import {getContestantPresentation} from '../../data/npcs';
import {GAME_NAMES} from './engine';
import {MindReadingProvider} from './context';
import MindReadingPanel from './MindReadingPanel';
import {readInsightRuntime,physicalCue,performMindAction,type MindChange} from './mindReading';
import {useObservationStore} from './mindNotes';
import {reconcileTableDialogue,selectTableDialogue,readTableLog,type TableUtterance} from './tableDialogue';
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
import BattleFrame from '../../v31/BattleFrame';
import {MatchRegion} from '../../v31/BattleDock';
import {publicSeats} from '../../v31/seats';
import {DIFFICULTY_LABELS} from '../../v2/types';
import AudioSettings from '../presentation/AudioSettings';
import {buildRoundRecap} from '../../v341/recaps';
import {useRoundRecapPreferences} from '../../v341/recapPreferences';
import {syncRecapState,dismissRecap} from '../../v341/recapState';

export interface PsychBinding {players:Player[];runtime:PluginRuntimeSnapshot|undefined;onRuntimeChange:(value:PluginRuntimeSnapshot)=>void;mountKey:string}
interface Props extends PsychMatchContext {onLeave?:()=>void;runtime?:PluginRuntimeSnapshot;scopeId?:string;difficulty?:DifficultyLevel;modifier?:MatchModifier;book?:BookState;onPayLoophole?:(cost:LoopholeCost)=>boolean;onCheckpoint?:(value:PluginRuntimeSnapshot)=>void;children:(binding:PsychBinding)=>ReactNode}
const fingerprint=(players:readonly Player[])=>JSON.stringify(players.map(p=>({id:p.id,psyche:p.psyche})));
const repairLoopholes=(runtime:PluginRuntimeSnapshot):PluginRuntimeSnapshot=>{
  const state=runtime.state as Record<string,unknown>|null;
  return state&&state.loopholes!==undefined?{...runtime,state:{...state,loopholes:readLoopholeRuntime(state.loopholes)}}:runtime;
};
/** A host-side cognition layer. Restoring the same private checkpoint never deals a new card or rewinds RNG. */
function PsychMatchBody(props:Props){
  const debugPreview=useContext(DebugPreviewContext);
  const campaign=useContext(ChallengeContext),[roaming,setRoaming]=useState(false);
  const tableStory=tableCampaign(campaign,props.scopeId,debugPreview);
  const stickerSession=useContext(StickerSessionContext),stickerBehind=useRef(false);
  const {matchId,gameId,seed,day,difficulty='pro'}=props;
  const stickerMain=GAME_CATALOGUE.find(game=>game.id===gameId)?.kind==='main',stickerMatchId=stickerSession.scope==='season'?`${stickerSession.instanceId??props.scopeId??matchId}:${matchId}`:matchId;
  const stickerBase={matchId:stickerMatchId,gameId,scope:stickerSession.scope,sessionId:stickerSession.instanceId,main:stickerMain,deathMatch:!stickerMain};
  useEffect(()=>{if(!debugPreview)useStickerStore.getState().observeGame({...stickerBase,stage:'started'});},[matchId,gameId,debugPreview,stickerSession.scope,stickerSession.instanceId]);
  const background={id:backgroundId(props.players),deathMatch:['blackAndWhite','indianPoker','dualCipher','limitedRps','liarsDice','twelveShogi','nineGridFlip','sniperPoker','siegeBlockade','unknownLaw','buckshotRoulette','choiceHoldem','doubleSidedPoker','onePoker','eCard','zeroNim','gradation','roulette24','choicePoker','pointOmok','monorail','wallGo2','threeStoryOmok','cardChess','cardJanggi','rpsChess','airPoker','handkerchief','dotty','blackWhite2'].includes(gameId)};
  const context:PsychMatchContext={...props,players:brainPlayers(preparePsychPlayers(props.players,props.relationships),brainProfile(props.runtime,props.players))};
  const [initial]=useState(()=>props.runtime?attachBrain(evolveMatchRuntime(repairLoopholes(props.runtime),context,props.runtime),context.players):undefined);
  const [initialRecap]=useState(()=>syncRecapState(initial?.ui?.roundRecap,initial?buildRoundRecap(initial,context.players):null,Boolean(props.runtime)));
  const recapRef=useRef(initialRecap),[recapState,setRecapState]=useState(initialRecap);
  const [book,setBook]=useState(()=>{const saved=readBookState(initial?.ui?.rulebook),global=readBookState(props.book);return readBookState({marks:[...saved.marks,...global.marks],clues:[...saved.clues,...global.clues]});});
  const [mindTarget,setMindTarget]=useState('');
  const bookRef=useRef(book),[loopholeNotice,setLoopholeNotice]=useState('');
  const live=useRef<PluginRuntimeSnapshot|undefined>(initial),generation=useRef(0),[revision,setRevision]=useState(0),[current,setCurrent]=useState(initial);
  const generationAtRender=generation.current;
  const publish=(value:PluginRuntimeSnapshot,remount=false)=>{const refined=reconcileTableDialogue(value,runtimePsychPlayers(value,context),seed);recapRef.current=syncRecapState(recapRef.current,buildRoundRecap(refined,context.players));setRecapState(recapRef.current);const snapshot={...refined,ui:{...refined.ui,rulebook:bookRef.current,roundRecap:recapRef.current}};live.current=snapshot;setCurrent(snapshot);if(!debugPreview){useObservationStore.getState().observe(mindActors(snapshot,context),props.scopeId??matchId);for(const id of getLoopholeBenefits(snapshot))useLoopholeRecordStore.getState().unlock(id,{matchId,day,benefit:1});}props.onCheckpoint?.(snapshot);if(remount){generation.current++;setRevision(generation.current);}};
  const pendingCompletion=useRef<(()=>void)|null>(null),completionDelivered=useRef(false),completionFrame=useRef<number|null>(null),mounted=useRef(true);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;pendingCompletion.current=null;if(completionFrame.current!==null)cancelAnimationFrame(completionFrame.current);};},[]);
  const deliverCompletion=()=>{completionFrame.current=null;const fn=pendingCompletion.current;if(!mounted.current||!fn||completionDelivered.current)return;pendingCompletion.current=null;completionDelivered.current=true;fn();};
  const completeAfterRecap=(fn:()=>void)=>{if(completionDelivered.current)return;const r=recapRef.current;if(r.last?.mode==='popup'&&useRoundRecapPreferences.getState().popupsEnabled&&!r.dismissedIds.includes(r.last.id)){pendingCompletion.current=fn;return;}pendingCompletion.current=fn;deliverCompletion();};
  const acknowledgeRecap=(id:string)=>{const next=dismissRecap(recapRef.current,id);if(next===recapRef.current)return;recapRef.current=next;setRecapState(next);if(live.current)publish(live.current);if(pendingCompletion.current&&completionFrame.current===null)completionFrame.current=requestAnimationFrame(deliverCompletion);};
  const checkpoint=(raw:PluginRuntimeSnapshot)=>{
    if(generationAtRender!==generation.current||raw.matchId!==matchId||raw.pluginId!==gameId)return;
    const previous=live.current,reading=previous?.ui?.mindReading??raw.ui?.mindReading;
    const publicRecap=buildRoundRecap(raw,context.players),publicFrame=universallyPublicFrame(context.players.map(p=>buildRuntimeLedgerFrame(raw,context.players,p.id))),profile=observePublicFrame(brainProfile(previous,context.players),publicFrame,publicRecap,context.players.find(p=>p.isHuman)?.id??'human');
    if(!debugPreview&&publicRecap){stickerBehind.current ||= publicDeficit(publicRecap);useStickerStore.getState().observeGame({...stickerBase,stage:'round',round:publicRecap.round});}
    publishBrainInspection(gameId,profile);
    const merged=attachBrain({...raw,ui:{...previous?.ui,...raw.ui,...(reading?{mindReading:reading}:{})}},context.players,profile);
    let next=evolveLoopholeReactions(evolveMatchRuntime(repairLoopholes(merged),context,previous),{humanId:context.players.find(p=>p.isHuman)?.id??'human',day,seed,difficulty});
    const counter=counterUtterance(runtimePsychPlayers(next,context),publicRecap,profile,getAiDecisionTraces(),readTableLog(next.ui?.psycheLog));
    if(counter)next={...next,ui:{...next.ui,psycheLog:[...readTableLog(next.ui?.psycheLog),counter]}};
    if(tableStory){
      const spoken=previous?.ui?.asideSpoken===true;
      const aside=(!publicRecap||publicRecap.id!==recapRef.current.last?.id)?tableAside(tableStory,{seats:context.players.map(p=>p.id),frame:publicFrame,
        recap:publicRecap,opening:!previous,spoken,logs:readTableLog(next.ui?.psycheLog)}):undefined;
      if(aside||spoken)next={...next,ui:{...next.ui,...(aside&&{psycheLog:aside.logs}),
        ...((spoken||aside?.spoken)&&{asideSpoken:true})}};
    }
    const rawPlayers=Array.isArray((raw.state as {players?:unknown})?.players)?(raw.state as {players:Player[]}).players:previous?runtimePsychPlayers(previous,context):context.players;
    const changed=fingerprint(rawPlayers)!==fingerprint(runtimePsychPlayers(next,context))||JSON.stringify(brainProfile(previous,context.players))!==JSON.stringify(profile);
    publish(next,changed);
  };
  const change=(value:MindChange)=>{
    const before=live.current;if(!before)return;
    const old=readInsightRuntime(before.ui?.mindReading,matchId,difficulty,background);
    if(value.runtime.actionIds.length!==old.actionIds.length+1||value.runtime.insightRemaining>old.insightRemaining||value.runtime.probeRemaining>old.probeRemaining)return;
    if(value.psyche&&!betweenPsychRounds(before,gameId))return;
    const snapshot=value.psyche?patchRuntimePsyche(before,value.actorId,value.psyche,context):before;
    let marked:PluginRuntimeSnapshot={...snapshot,ui:{...snapshot.ui,mindReading:value.runtime}};
    const clue=value.runtime.clues.at(-1);
    if(clue?.kind==='PROBE'){
      const result=selectTableDialogue(runtimePsychPlayers(marked,context),[{id:clue.id,actorId:clue.actorId,round:clue.round,kind:'PRESSURED',priority:90}],readTableLog(marked.ui?.psycheLog),seed);
      const state=marked.state as {players?:Player[]}|null;
      marked={...marked,state:Array.isArray(state?.players)?{...state,players:result.players}:marked.state,ui:{...marked.ui,psycheActors:result.players.map(p=>({id:p.id,psyche:p.psyche})),psycheLog:result.logs}} as typeof marked;
    }
    publish(marked,Boolean(value.psyche));
  };
  const runtime=current,players=brainPlayers(runtime?runtimePsychPlayers(runtime,context):[...context.players],brainProfile(runtime,context.players)),actors=mindActors(runtime,{...context,players});
  const tableHighlight=(runtime?.ui?.tableSignals as {highlight?:unknown}|undefined)?.highlight;
  const stage=runtime?.state as {round?:number;status?:string;phase?:string}|undefined;
  const insight=readInsightRuntime(runtime?.ui?.mindReading,matchId,difficulty,background),round=Number(stage?.round??1)+(stage?.status==='ROUND_RESULT'||stage?.phase==='ROUND_RESULT'?1:0);
  const logs=Array.isArray(runtime?.ui?.psycheLog)?runtime.ui.psycheLog as TableUtterance[]:[];
  const loopholeContext={humanId:players.find(p=>p.isHuman)?.id??'human',day,seed,difficulty};
  const modifier=props.modifier??(runtime?.state as {modifier?:MatchModifier}|undefined)?.modifier;
  const rules=<Rulebook backgroundId={background.id} gameId={gameId} modifier={modifier} state={book} onChange={value=>{bookRef.current=value;setBook(value);if(live.current)publish(live.current);}}/>;
  const mind=<MindReadingPanel background={background} key={mindTarget} initialTargetId={mindTarget} matchId={matchId} round={round} day={day} gameId={gameId} gameName={GAME_NAMES[gameId]} seed={seed} difficulty={difficulty} actors={actors} runtime={insight} betweenRounds={runtime?betweenPsychRounds(runtime,gameId):false} onChange={change}/>;
  const gameElement=props.children({players,runtime,onRuntimeChange:checkpoint,mountKey:`${matchId}:psyche:${revision}`});
  const gameView=isValidElement<{onComplete?:(result:unknown)=>void}>(gameElement)&&typeof gameElement.props.onComplete==='function'?cloneElement(gameElement,{onComplete:(result:unknown)=>completeAfterRecap(()=>{const outcome=publicResult(result,context.players.map(p=>p.id),context.players.find(p=>p.isHuman)?.id??'human');if(outcome&&!debugPreview)useStickerStore.getState().observeGame({...stickerBase,stage:'finished',outcome,underdogWin:outcome==='win'&&(stickerBehind.current||!stickerMain&&context.players.some(p=>p.id===stickerSession.leaderId&&!p.isHuman))});gameElement.props.onComplete?.(result);})}):gameElement;
  if(roaming&&campaign?.coldroom&&props.scopeId===campaign.sessionId)return <div className="coldroom-round-overlay"><Suspense fallback={<p>正在推开冷库门…</p>}><RoundExplore round={round} onClose={()=>setRoaming(false)}/></Suspense></div>;
  return <MindReadingProvider actors={actors} clues={insight.clues} difficulty={difficulty} scopeId={props.scopeId??matchId}>
  <BattleFrame priceGauge={priceGauge(tableStory)} onRoam={campaign?.coldroom&&props.scopeId===campaign.sessionId&&(betweenPsychRounds(runtime,gameId)||stage?.status==='ROUND_RESULT'||stage?.phase==='ROUND_RESULT')&&stage?.status!=='FINISHED'&&stage?.phase!=='FINISHED'?()=>setRoaming(true):undefined} qualityId={background.id} recapSuspended={Array.isArray(tableHighlight)&&tableHighlight.length>0} recapState={recapState} onDismissRecap={acknowledgeRecap} recapTerminal={stage?.status==='FINISHED'||stage?.phase==='FINISHED'} utterances={logs} onLeave={props.onLeave} stage={`${["blackAndWhite","indianPoker","dualCipher","limitedRps","liarsDice","twelveShogi","nineGridFlip","sniperPoker","siegeBlockade","unknownLaw","buckshotRoulette","choiceHoldem","doubleSidedPoker","onePoker","eCard","zeroNim","gradation","roulette24","choicePoker","pointOmok","monorail","wallGo2","threeStoryOmok","cardChess","cardJanggi","rpsChess","airPoker","handkerchief","dotty","blackWhite2"].includes(gameId)?"淘汰赛":"主赛"} · R${stage?.round??1}`} gameId={gameId} gameName={GAME_NAMES[gameId]??gameId} matchId={matchId} scopeId={props.scopeId} day={day} difficulty={DIFFICULTY_LABELS[difficulty]} pieces={players.find(p=>p.isHuman)?.pieces.length??0} modifier={modifier?.name} actors={actors} seats={publicSeats(runtime,players)} insight={insight.insightRemaining} probe={insight.probeRemaining} rules={rules} mind={mind} settings={<AudioSettings embedded/>} onObserve={id=>{setMindTarget(id);const actor=actors.find(a=>a.id===id);if(!actor||!runtime)return;const result=performMindAction(insight,{kind:'INSIGHT',actorId:id,token:`${matchId}:${round}:${id}:INSIGHT`,round,day,gameId,gameName:GAME_NAMES[gameId],seed,background,betweenRounds:betweenPsychRounds(runtime,gameId)},actor);if(result)change(result);}} onProbe={setMindTarget}>
    <MatchAtmosphere runtime={runtime} players={players} id={matchId} gameId={gameId} highPressureCue={actors.some(actor=>physicalCue(actor).intensity==='critical')}/>
    <MatchRegion target="records"><section className="mind-watch" aria-label="免费微表情观察窗"><header><span>席间观察</span><small>破绽只是一条线索。</small></header><div className="mind-watch-grid">{actors.map(actor=><div key={actor.id}><PixelAvatar seed={actor.avatarSeed} name={actor.name} emotion="calm" accent={getContestantPresentation(actor.id).accent} className="mind-watch-avatar"/><span>{actor.name}</span></div>)}</div></section></MatchRegion>
    <MatchRegion target="tactics">{runtime&&<LoopholePanel runtime={runtime} context={loopholeContext} book={book} notice={loopholeNotice} onExecute={action=>{
      const before=live.current;if(!before)return;const result=executeLoophole(before,loopholeContext,action);
      if(!result){setLoopholeNotice('当前不满足条款操作条件，未扣资源。');playSfx('error');return;}
      if(result.cost&&props.onPayLoophole&&!props.onPayLoophole(result.cost)){setLoopholeNotice('现有匹斯账本未接受付款，操作未生效。');playSfx('error');return;}
      setLoopholeNotice(result.notice);publish(result.runtime,true);playSfx('click');
    }}/>}</MatchRegion>
    {gameView}
    <MatchRegion target="records">{logs.length>0&&<details className="mind-dialogue-log"><summary>关键回应 · {logs.length} 条记录</summary>{logs.slice(-8).map(line=><p key={line.id}><b>{players.find(p=>p.id===line.actorId)?.name} · R{line.round}</b> “{line.line}”</p>)}</details>}</MatchRegion>
  </BattleFrame>
  </MindReadingProvider>;
}

export default function PsychMatchHost(props:Props){return <RuntimeBoundary gameId={props.gameId}><PsychMatchBody {...props}/></RuntimeBoundary>;}



