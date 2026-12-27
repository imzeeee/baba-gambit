import TableTactile from '../v48/TableTactile';
import {ChefBadges,SeasonSeedShare} from '../season/ChallengeHud';
import {modifierTooltipId} from '../data/tooltips/global';
import {IngredientBanterSlot} from '../story/BanterContext';
import QualityIdentity from '../story/QualityIdentity';
import type {BackgroundId} from '../v32/backgrounds';
import FoodPortrait from '../story/FoodPortrait';
import AiSpeedControl from '../tempo/AiSpeedControl';
import MasterSoundButton from '../components/MasterSoundButton';
import {usePotatoAppearance} from '../story/appearance';
import {useEffect,useRef,useState,useReducer,type ReactNode} from 'react';
import SeatSpeech,{useSeatSpeech} from './SeatSpeech';
import type {TableUtterance} from '../v3/psychology/tableDialogue';
import type {MindActor} from '../v3/psychology/mindReading';
import PixelAvatar from '../components/pixel/PixelAvatar';
import {getContestantPresentation} from '../data/npcs';
import BattleDrawer from './BattleDrawer';
import QuickLook from './QuickLookPanel';
import {quickLookPreferences} from './quicklook';
import {setActiveBattle,requestTableNavigation} from './focusState';
import {drawerReducer} from './drawerState';
import RoundRecapPanel,{RoundRecapBar} from '../v341/RoundRecapPanel';
import {shouldAutoRecap,type RoundRecapState} from '../v341/recapState';
import {useRoundRecapPreferences} from '../v341/recapPreferences';
import {signedNumber} from '../v341/recapTypes';
import {DockContext,MatchRegion,type Pocket} from './BattleDock';
export {MatchRegion} from './BattleDock';
const keys:Pocket[]=['ledger','records','tactics','mind','settings'];
function MountedTarget({target}:{target:HTMLElement|null}){const host=useRef<HTMLDivElement>(null);useEffect(()=>{if(!target||!host.current)return;const parent=host.current;parent.appendChild(target);target.querySelectorAll<HTMLDetailsElement>('details').forEach(el=>{el.open=true;});return()=>{if(target.parentNode===parent)parent.removeChild(target);};},[target]);return <div className="battle-drawer-content" ref={host}/>;}
export interface PublicSeat {id:string;name:string;resource:string;score?:string}
export interface BattleFrameProps {priceGauge?:string;onRoam?:()=>void;qualityId?:BackgroundId;recapState?:RoundRecapState;onDismissRecap?:(id:string)=>void;recapTerminal?:boolean;recapSuspended?:boolean;utterances?:readonly TableUtterance[];onLeave?:()=>void;stage?:string;gameId:string;gameName:string;matchId:string;scopeId?:string;day:number;difficulty:string;pieces:number;modifier?:string;actors:readonly MindActor[];seats:PublicSeat[];insight:number;probe:number;rules:ReactNode;mind:ReactNode;settings:ReactNode;onObserve:(id:string)=>void;onProbe:(id:string)=>void;children:ReactNode}
export default function BattleFrame(props:BattleFrameProps){

  const [targets]=useState(()=>typeof document==='undefined'?null:Object.fromEntries(keys.map(key=>[key,document.createElement('div')])) as unknown as Record<Pocket,HTMLElement>);
  const [panels,dispatch]=useReducer(drawerReducer,{active:quickLookPreferences.shouldAutoOpen(props.gameId,props.matchId,props.scopeId)?'quicklook':null});const quick=panels.active==='quicklook',drawer=panels.active&&panels.active!=='quicklook'&&panels.active!=='recap'?panels.active as Pocket:null;const setDrawer=(kind:Pocket|null)=>dispatch(kind?{type:'OPEN',kind}:{type:'CLOSE'});
  useEffect(()=>{setActiveBattle(props.matchId);return()=>setActiveBattle(null,props.matchId);},[props.matchId]);
  const recap=props.recapState?.last??null,popupsEnabled=useRoundRecapPreferences(s=>s.popupsEnabled),acknowledge=useRef(props.onDismissRecap);acknowledge.current=props.onDismissRecap;
  const [foreignModal,setForeignModal]=useState(false),closingRecap=useRef(false),manualRecap=useRef(false),stageRef=useRef<HTMLElement>(null),frameRef=useRef<HTMLElement>(null);
  useEffect(()=>{const inspect=()=>setForeignModal([...document.querySelectorAll('[role="dialog"][aria-modal="true"]')].some(node=>!node.closest('.round-recap-backdrop')&&node.getClientRects().length>0));inspect();const observer=new MutationObserver(inspect);observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','aria-hidden','aria-modal']});return()=>observer.disconnect();},[]);
  useEffect(()=>{if(panels.active==='recap')closingRecap.current=false;},[panels.active,recap?.id]);
  useEffect(()=>{if(!recap||!props.recapState)return;if(!popupsEnabled){if(panels.active==='recap'&&!manualRecap.current)dispatch({type:'CLOSE'});if(!props.recapState.dismissedIds.includes(recap.id))acknowledge.current?.(recap.id);return;}if(shouldAutoRecap(props.recapState,true)&&panels.active===null&&!foreignModal&&!props.recapSuspended){manualRecap.current=false;dispatch({type:'OPEN',kind:'recap'});}},[recap?.id,props.recapState,popupsEnabled,panels.active,foreignModal,props.recapSuspended]);
  const closeRecap=(advance=false)=>{if(!recap||closingRecap.current)return;closingRecap.current=true;manualRecap.current=false;acknowledge.current?.(recap.id);dispatch({type:'CLOSE'});if(advance&&recap.mode==='popup')requestAnimationFrame(()=>stageRef.current?.querySelector<HTMLButtonElement>('button[data-round-continue]:not(:disabled)')?.click());};

  // A review sheet or rule drawer can cover a reaction for minutes. Start its
  // normal reading time only once the seats are visible again.
  const speech=useSeatSpeech(props.utterances,!!panels.active||foreignModal||!!props.recapSuspended||
    !!(props.recapState&&shouldAutoRecap(props.recapState,popupsEnabled)));
  const potato=usePotatoAppearance();
  const seasonMatch=Boolean(props.scopeId&&(props.matchId===`${props.scopeId}-main-${props.day}`||props.matchId.startsWith(`${props.scopeId}-duel-`)));
  const open=(kind:Pocket)=>dispatch({type:'TOGGLE',kind}),title=drawer==='ledger'?'行为履历':drawer==='records'?'牌桌记录':drawer==='tactics'?'条款战术':drawer==='mind'?'洞察与试探':'音效与设置';
  return <DockContext.Provider value={{targets,open:kind=>setDrawer(kind)}}><section ref={frameRef} className="battle-frame" data-keyboard-scope="table" data-game={props.gameId} data-has-recap={!!recap} aria-label={`${props.gameName}比赛画框`}>
    <header className="battle-topbar"><div className="battle-identity"><FoodPortrait actorId="human" stage={potato.stage} qualityId={props.qualityId} won={recap?.highlights.some(h=>h.actorId==='human'&&h.winner)} className="battle-potato-token"/><b>{props.gameName}</b><span>DAY {props.day} · {props.stage??'对决'} · {seasonMatch?<button className="battle-piece-balance" data-game-tooltip="hud.pieces" onClick={()=>requestTableNavigation('pieces')}>◇{props.pieces}</button>:<span data-game-tooltip="hud.pieces" tabIndex={0}>◇{props.pieces}</span>}{props.priceGauge&&<strong data-pcs-gap="">{props.priceGauge}</strong>}</span></div><div className="battle-badges"><ChefBadges/><QualityIdentity value={props.qualityId} compact/><span data-game-tooltip="hud.difficulty" tabIndex={0}>{props.difficulty}</span>{props.modifier&&<span data-game-tooltip={modifierTooltipId(props.modifier)} tabIndex={0}>{props.modifier}</span>}</div><nav aria-label="牌桌抽屉">{props.onRoam&&<button data-coldroom-round-entry onClick={props.onRoam}>回合间漫游</button>}<AiSpeedControl compact/><MasterSoundButton/><button data-game-tooltip="hud.quicklook" onClick={()=>dispatch({type:'OPEN',kind:'quicklook'})}>10秒速览</button>{props.rules}<button data-game-tooltip="hud.ledger" onClick={()=>open('ledger')} aria-expanded={drawer==='ledger'}>行为履历</button><button onClick={()=>open('records')} aria-expanded={drawer==='records'}>牌桌记录</button><button onClick={()=>open('settings')} aria-expanded={drawer==='settings'}>音效/设置</button><button onClick={()=>props.onLeave?props.onLeave():requestTableNavigation('menu')}>离席</button></nav></header>
    {recap&&<RoundRecapBar key={recap.id} recap={recap} onOpen={()=>{manualRecap.current=true;dispatch({type:'OPEN',kind:'recap'});}}/>}
    <div className="battle-layout"><main ref={stageRef} className="battle-stage" aria-label="当前主战场" onPointerDownCapture={speech.dismiss} onKeyDownCapture={event=>{if(event.key==='Enter'||event.key===' ')speech.dismiss();}}>{props.children}</main><aside className="battle-sidebar" aria-label="对手状态与读心"><IngredientBanterSlot/><header><b>席间动态</b><small data-game-tooltip="hud.insight" tabIndex={0}>洞察 {props.insight} · 试探 {props.probe}</small></header><div className="battle-seat-list">{props.actors.map(actor=>{const seat=props.seats.find(s=>s.id===actor.id),change=recap?.highlights.find(h=>h.actorId===actor.id);return <article className="battle-seat" data-table-actor={actor.id} data-recap-winner={change?.winner??false} key={actor.id}><SeatSpeech name={actor.name} order={speech.visible.findIndex(l=>l.actorId===actor.id)} line={speech.visible.find(l=>l.actorId===actor.id)}/><PixelAvatar seed={actor.avatarSeed} name={actor.name} emotion="calm" won={change?.winner} chips={/^0\s*(?:筹码|氧|电)/.test(seat?.resource??'')?0:undefined} accent={getContestantPresentation(actor.id).accent}/><div><b>{actor.name}</b><span data-game-tooltip="hud.publicResource" tabIndex={0}>{seat?.resource??'在席'}{seat?.score?` · ${seat.score}`:''}</span>{change&&<span className={`recap-seat-delta recap-${change.tone}`}>{change.winner&&<i>胜</i>}{recap?.mode==='banner'?'上步':'上轮'} {signedNumber(change.delta)} {change.unit}</span>}<div className="battle-seat-actions"><span className="game-tooltip-anchor" tabIndex={props.insight<1?0:undefined} data-game-tooltip="hud.insight" data-tooltip-unavailable={props.insight<1?'洞察点数已用尽':undefined}><button disabled={props.insight<1} style={props.insight<1?{pointerEvents:'none'}:undefined} onClick={()=>{props.onObserve(actor.id);setDrawer('mind');}}>洞察</button></span><span className="game-tooltip-anchor" tabIndex={props.probe<1?0:undefined} data-game-tooltip="hud.probe" data-tooltip-unavailable={props.probe<1?'本场普通试探次数已用尽，免费品相次数以读心面板为准':undefined}><button disabled={props.probe<1} style={props.probe<1?{pointerEvents:'none'}:undefined} onClick={()=>{props.onProbe(actor.id);setDrawer('mind');}}>试探</button></span></div></div></article>;})}</div><div className="battle-side-actions"><button onClick={()=>open('mind')}>主动读心</button><button data-game-tooltip="hud.tactics" onClick={()=>open('tactics')}>条款战术</button><button onClick={()=>requestTableNavigation('save')}>存档与离席</button></div></aside></div>
    <MatchRegion target="mind">{props.mind}</MatchRegion><MatchRegion target="settings">{seasonMatch&&<button className="button" onClick={()=>requestTableNavigation('archives')}>冷库档案 · 筛选记录</button>}{props.settings}<SeasonSeedShare/></MatchRegion>
    <BattleDrawer open={drawer!==null} title={title} kind={drawer??undefined} onClose={()=>setDrawer(null)}><MountedTarget target={drawer&&targets?targets[drawer]:null}/></BattleDrawer>
    <RoundRecapPanel recap={recap} open={panels.active==='recap'&&!foreignModal} terminal={props.recapTerminal} onClose={()=>closeRecap()} onContinue={()=>closeRecap(true)}/>
    <TableTactile root={frameRef} stage={stageRef} recap={recap} blocked={panels.active!==null||foreignModal||!!props.recapSuspended}/>
    <QuickLook gameId={props.gameId} matchId={props.matchId} scopeId={props.scopeId} open={quick} onClose={()=>dispatch({type:'CLOSE'})}/>
  </section></DockContext.Provider>;
}
