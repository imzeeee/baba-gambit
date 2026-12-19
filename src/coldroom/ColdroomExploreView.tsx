import {lazy,Suspense,useEffect,useMemo,useRef,useState} from 'react';
import {useSeasonStore} from '../store/useSeasonStore';
import {usePreferencesStore} from '../store/usePreferencesStore';
import {useExplorePreferences} from './preferences';
import {SeasonLocation} from '../v50/SeasonLocation';
import {COLDROOM_ROOMS,type Point,type ColdroomRoomId} from './coldroomMap';
import {readExploreState,type ColdroomExploreState} from './exploreState';
import {seasonPixelPlacements} from './formalActions';
import {PIXEL_SECRETS,PIXEL_DOORS,readPixelLocation,withPixelLocation,findPixelPath,movePixelWithCollision,pixelArrival,pixelNpcApproach,type PixelLocation} from './pixelRooms';
import PixelCanvasRoom,{type CanvasTarget} from './PixelCanvasRoom';
import PixelMiniMap from './PixelMiniMap';
import {visibleColdroomSecrets,coldroomSecretContext,type SecretId,type SecretContext} from './coldroomSecrets';
import SecretCard from './SecretCard';
import ColdroomNpcCard from './ColdroomNpcCard';
import ColdroomJournal from './ColdroomJournal';
import RpgBanterDialogue from './RpgBanterDialogue';
import {getPotatoStage} from '../story/potatoStory';
import {chefPresentationStage} from '../season/chefModifiers';
import {ChefBadges} from '../season/ChallengeHud';
import {requestTableNavigation} from '../v31/focusState';
import {INGREDIENT_BANTER,type IngredientBanterEntry} from '../story/ingredientBanter';
import {useColdroomLibrary} from '../story/library';
import {useSecretStore} from './secretStore';
import {playPaperStep,playSfx} from '../utils/sfx';
import AudioSettings from '../v3/presentation/AudioSettings';
import './explore.css';
import './pixel.css';
const StickerBook=lazy(()=>import('../archive/StickerBookPanel'));
export const SECRET_POSITIONS=Object.fromEntries(Object.entries(PIXEL_SECRETS).map(([id,v])=>[id,v.point]));
const interactionDistance=(i:CanvasTarget,p:Point)=>{const point=i.kind==='npc'?i.point:i.approach;return Math.hypot(point.x-p.x,point.y-p.y);};
export interface ExploreProps {onClose?:()=>void;round?:number;preview?:boolean;stageOverride?:0|1|2;teleport?:ColdroomRoomId;previewSecret?:SecretId|null;previewSerial?:number}

export default function ColdroomExploreView({onClose,round=0,preview=false,stageOverride,teleport,previewSecret,previewSerial}:ExploreProps){
 const s=useSeasonStore(x=>x.season),epoch=useSeasonStore(x=>x.loadEpoch),error=useSeasonStore(x=>x.error),pref=usePreferencesStore();
 const scope=s.runInstanceId??s.sessionId;
 const [mapOpen,setMapOpen]=useState(false);
 const initial={...readExploreState(s.exploration,scope),placementDay:s.day,placementSeenIds:s.exploration?.placementDay===s.day?s.exploration.placementSeenIds:s.ingredientBanter?.seenIds??[]};
 const [explore,setExplore]=useState(()=>withPixelLocation(initial,readPixelLocation(initial))),live=useRef(explore),pixel=useRef(readPixelLocation(explore));
 const [target,setTarget]=useState<string|null>(null),[secret,setSecret]=useState<SecretId|null>(null),[journal,setJournal]=useState(false),[stickers,setStickers]=useState(false),[settings,setSettings]=useState(false);
 const [banter,setBanter]=useState<IngredientBanterEntry|null>(null),[banterReplay,setBanterReplay]=useState(false),[moving,setMoving]=useState(false),[facing,setFacing]=useState<'left'|'right'>('right'),[notice,setNotice]=useState(''),[walkTarget,setWalkTarget]=useState<Point|null>(null),[transitioning,setTransitioning]=useState(false);
 const keys=useRef(new Set<string>()),path=useRef<Point[]>([]),intent=useRef<CanvasTarget|null>(null),blocked=useRef(false),actionRef=useRef<(i:CanvasTarget)=>void>(()=>{}),stopSave=useRef<ReturnType<typeof setTimeout>>(),transitionTimer=useRef<ReturnType<typeof setTimeout>>(),saveRef=useRef<(v:ColdroomExploreState)=>void>(()=>{}),travelRef=useRef<(room:ColdroomRoomId)=>void>(()=>{}),doorCooldown=useRef(0),epochRef=useRef(epoch);
 epochRef.current=epoch;
 const stage=stageOverride??s.storyState?.potatoStage??getPotatoStage(s.players.filter(p=>p.isAlive).length,s.players.length),light=preview&&stageOverride!==undefined?stageOverride:chefPresentationStage(s.config,stage);
 const location=readPixelLocation(explore),roomId=location.roomId,room=COLDROOM_ROOMS.find(r=>r.id===roomId)!,alive=s.players.filter(p=>p.isAlive),human=s.players.find(p=>p.isHuman)!;
 const placements=useMemo(()=>seasonPixelPlacements({...s,exploration:initial},round),[s.rngSeed,s.day,round,scope,s.players,s.mainResult,s.lastDuelResult,s.eliminationPair]);
 const actors=placements.map(p=>({...p,name:s.players.find(n=>n.id===p.id)?.name??p.id,emotion:s.players.find(n=>n.id===p.id)?.emotion}));
 const context:SecretContext={...coldroomSecretContext(s),stage:light},secrets=visibleColdroomSecrets(context),known=useSecretStore(x=>x.data.discoveredColdroomSecrets);
 const targets:CanvasTarget[]=[...actors.filter(p=>p.roomId===roomId).map(p=>({kind:'npc' as const,id:p.id,point:p.position,approach:pixelNpcApproach(roomId,p.position,location.position,actors.filter(other=>other.roomId===roomId&&other.id!==p.id).map(other=>other.position)),label:`搭话 ${p.name}`})),...secrets.filter(e=>e.roomId===roomId).map(e=>({kind:'secret' as const,id:e.id,...PIXEL_SECRETS[e.id],label:`查看 ${e.title}`,discovered:known.includes(e.id)})),...PIXEL_DOORS[roomId].map(d=>({kind:'door' as const,id:d.id,point:d.point,approach:d.approach,label:`进入${d.label}`,targetRoom:d.target}))];
 if(roomId==='central_hall')targets.push({kind:'table',id:'main',point:{x:480,y:328},approach:{x:480,y:420},label:'走近主赛圆桌'});
 if(roomId==='potato_box')targets.push({kind:'stickers',id:'stickers',point:{x:560,y:413},approach:{x:560,y:426},label:'手账贴纸簿'});
 const pairs=[...new Set(actors.filter(p=>p.roomId===roomId).flatMap(p=>p.banterId?[p.banterId]:[]))];
 for(const id of pairs){const members=actors.filter(p=>p.banterId===id);targets.push({kind:'banter',id,point:{x:members.reduce((n,p)=>n+p.position.x,0)/members.length,y:Math.min(...members.map(p=>p.position.y))-108},approach:{x:members.reduce((n,p)=>n+p.position.x,0)/members.length,y:Math.max(...members.map(p=>p.position.y))+38},label:'偷听争执'});}
 const targetsRef=useRef(targets);targetsRef.current=targets;
 const near=targets.filter(i=>(i.kind==='npc'?Math.hypot(i.point.x-location.position.x,i.point.y-location.position.y)<=105:Math.hypot(i.approach.x-location.position.x,i.approach.y-location.position.y)<75)).sort((a,b)=>interactionDistance(a,location.position)-interactionDistance(b,location.position))[0];
 saveRef.current=value=>{if(!preview)useSeasonStore.getState().checkpointExplore(value,epochRef.current);};
 const stop=()=>{path.current=[];intent.current=null;keys.current.clear();setWalkTarget(null);};
 const update=(value:PixelLocation)=>{pixel.current=value;const next=withPixelLocation(live.current,value);live.current=next;setExplore(next);clearTimeout(stopSave.current);stopSave.current=setTimeout(()=>saveRef.current(next),200);};
 blocked.current=Boolean(target||secret||journal||stickers||settings||banter||transitioning||mapOpen);
 travelRef.current=id=>{if(transitioning||id===pixel.current.roomId)return;stop();setMoving(false);setTransitioning(true);const from=pixel.current.roomId;playSfx('card');clearTimeout(transitionTimer.current);transitionTimer.current=setTimeout(()=>{update({roomId:id,position:pixelArrival(from,id)});saveRef.current(live.current);doorCooldown.current=performance.now()+500;setTransitioning(false);},180);};
 const listenToPair=(id:string)=>{saveRef.current(live.current);const entry=preview?INGREDIENT_BANTER.find(e=>e.id===id):useSeasonStore.getState().playNearbyBanter(id,round);if(entry){stop();setBanterReplay(preview);setBanter(entry);return;}if(s.ingredientBanter?.seenIds.some(seen=>seen===id)){const old=INGREDIENT_BANTER.find(e=>e.id===id);if(old){stop();setBanterReplay(true);setBanter(old);}}};
 actionRef.current=i=>{saveRef.current(live.current);stop();if(i.kind==='door'&&i.targetRoom)travelRef.current(i.targetRoom);else if(i.kind==='npc')setTarget(i.id);else if(i.kind==='secret')setSecret(i.id as SecretId);else if(i.kind==='stickers')setStickers(true);else if(i.kind==='banter')listenToPair(i.id);else if(onClose)onClose();else if(!preview)useSeasonStore.getState().enterMain();};
 const walk=(destination:Point,interaction?:CanvasTarget)=>{if(blocked.current)return;const p=pixel.current,route=findPixelPath(p.roomId,p.position,destination);path.current=route.slice(1);intent.current=interaction??null;keys.current.clear();setNotice('');setWalkTarget(route.at(-1)??null);if(interaction&&Math.hypot(destination.x-p.position.x,destination.y-p.position.y)<50&&(interaction.kind!=='npc'||Math.hypot(interaction.point.x-p.position.x,interaction.point.y-p.position.y)<=100)){actionRef.current(interaction);return;}if(!route.length)setNotice('这边被挡住了，换个落脚处。');};
 useEffect(()=>{if(!preview)saveRef.current(live.current);return()=>{clearTimeout(stopSave.current);clearTimeout(transitionTimer.current);saveRef.current(live.current);};},[scope,epoch,preview]);
 useEffect(()=>{const flush=()=>saveRef.current(live.current);window.addEventListener('pagehide',flush,true);return()=>window.removeEventListener('pagehide',flush,true);},[]);
 useEffect(()=>{if(!preview||!teleport)return;stop();update({roomId:teleport,position:{x:480,y:430}});},[teleport,previewSerial]);
 useEffect(()=>{if(preview&&previewSecret){stop();setSecret(previewSecret);}},[previewSecret,previewSerial]);
 useEffect(()=>{
  let frame=0,last=0,distanceWalked=0;
  const down=(e:KeyboardEvent)=>{if(e.target instanceof Element&&e.target.closest('input,select,textarea,[role="dialog"]'))return;const key=e.key.toLowerCase();if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(key)){e.preventDefault();keys.current.add(key);path.current=[];intent.current=null;setWalkTarget(null);}if((key==='e'||e.code==='Space')&&!blocked.current&&!(e.target instanceof Element&&e.target.closest('button:not(.pixel-hit-target)'))){e.preventDefault();const p=pixel.current.position,nearest=targetsRef.current.filter(i=>(i.kind==='npc'?Math.hypot(i.point.x-p.x,i.point.y-p.y)<=105:Math.hypot(i.approach.x-p.x,i.approach.y-p.y)<75)).sort((a,b)=>interactionDistance(a,p)-interactionDistance(b,p))[0];if(nearest)actionRef.current(nearest);}};
  const up=(e:KeyboardEvent)=>keys.current.delete(e.key.toLowerCase()),blur=()=>keys.current.clear();
  const tick=(time:number)=>{const dt=Math.min(40,last?time-last:16)/1000;last=time;const loc=pixel.current,p=loc.position;let next=p;
   if(!blocked.current){const k=keys.current,dx=(k.has('d')||k.has('arrowright')?1:0)-(k.has('a')||k.has('arrowleft')?1:0),dy=(k.has('s')||k.has('arrowdown')?1:0)-(k.has('w')||k.has('arrowup')?1:0),length=Math.hypot(dx,dy)||1;if(dx||dy)next=movePixelWithCollision(loc.roomId,p,dx/length*170*dt,dy/length*170*dt);
    else if(path.current.length){const to=path.current[0],distance=Math.hypot(to.x-p.x,to.y-p.y),amount=Math.min(distance,220*dt);next=movePixelWithCollision(loc.roomId,p,(to.x-p.x)/Math.max(1,distance)*amount,(to.y-p.y)/Math.max(1,distance)*amount);if(distance<4)path.current.shift();if(!path.current.length){const chosen=intent.current;intent.current=null;setWalkTarget(null);if(chosen&&Math.hypot(chosen.approach.x-next.x,chosen.approach.y-next.y)<55)actionRef.current(chosen);}}
   }
   const changed=Math.hypot(next.x-p.x,next.y-p.y);setMoving(changed>.1);if(changed>.1){if(Math.abs(next.x-p.x)>.1)setFacing(next.x<p.x?'left':'right');update({roomId:loc.roomId,position:next});distanceWalked+=changed;if(distanceWalked>52){distanceWalked=0;playPaperStep();}if(!blocked.current&&time>doorCooldown.current){const door=targetsRef.current.find(d=>d.kind==='door'&&Math.hypot(d.approach.x-next.x,d.approach.y-next.y)<12);if(door?.targetRoom)travelRef.current(door.targetRoom);}}
   frame=requestAnimationFrame(tick);
  };window.addEventListener('keydown',down);window.addEventListener('keyup',up);window.addEventListener('blur',blur);frame=requestAnimationFrame(tick);return()=>{cancelAnimationFrame(frame);window.removeEventListener('keydown',down);window.removeEventListener('keyup',up);window.removeEventListener('blur',blur);};
 },[scope]);
 return <section className="coldroom-explore pixel-explore" data-coldroom-explore data-pixel-explore data-coldroom-preview={preview||undefined} data-room={roomId} data-x={location.position.x.toFixed(2)} data-y={location.position.y.toFixed(2)} data-stage={light} data-reduced-motion={pref.reducedMotion}>
 <header className="coldroom-explore-hud"><div><small>NO.09 · DAY {s.day}</small><b>{room.name}</b></div><span className="pixel-hud-resources">{onClose?`牌桌暂歇 R${round||1}`:`${alive.length}席 · AP ${s.actionPoints} · ◇${human.pieces.length}`} · 见闻 {known.length}/12</span><ChefBadges/>
 {!preview&&!onClose&&<SeasonLocation season={s} onOpenChange={open=>{keys.current.clear();setMapOpen(open);}}/>}
 <nav><button data-coldroom-switch disabled={preview} onClick={()=>{saveRef.current(live.current);if(onClose)onClose();else useExplorePreferences.getState().setView('classic');}}>经典大厅</button><button onClick={()=>setJournal(true)}>见闻录</button><button disabled={preview} onClick={()=>setSettings(true)}>设置</button><button data-coldroom-start className="primary" disabled={!onClose&&(preview||Boolean(s.m2?.pendingNegotiationId))} onClick={()=>{saveRef.current(live.current);if(onClose)onClose();else useSeasonStore.getState().enterMain();}}>{onClose?'返回牌桌':'直接开赛'}</button></nav></header>
 <div className="pixel-scene-wrap"><PixelCanvasRoom roomId={roomId} position={location.position} actors={actors.filter(p=>p.roomId===roomId)} targets={targets} stage={light} potatoStage={stage} qualityId={s.background?.id} moving={moving} facing={facing} nearId={blocked.current?undefined:near?.id} walkTarget={walkTarget} reducedMotion={pref.reducedMotion} transitioning={transitioning} onFloor={point=>walk(point)} onTarget={item=>walk(item.approach,item)}/>
 <PixelMiniMap roomId={roomId} placements={actors} context={context} seenBanterIds={s.ingredientBanter?.seenIds??[]} onTravel={id=>{if(!blocked.current)travelRef.current(id);}}/>
 {s.background?.clues?.find(c=>c.day===s.day)&&<button className="pixel-auditor-note" data-auditor-clue onClick={()=>setNotice(s.background!.clues!.find(c=>c.day===s.day)!.text)}>异常流水 · 留意聚集</button>}
 {notice&&<div className="pixel-walk-notice" role="status"><span>{notice}</span><button aria-label="收起提示" onClick={()=>setNotice('')}>×</button></div>}
 </div>
 <footer className="coldroom-explore-footer"><span>WASD / 方向键 · 点击寻路 · E / 空格搭话</span><span>{error??'闲聊与漫游不花 AP。正式交涉沿用本轮限额。'}</span><button data-version-trigger aria-label="版本 v5.0.0">5.0.0</button></footer>
 {target&&<ColdroomNpcCard preview={preview} targetId={target} round={round} onClose={()=>setTarget(null)}/>}
 {secret&&<SecretCard presentation="rpg" secretId={secret} context={{...context,stage:secret==='egg_box_mirror'?stage:light}} preview={preview} onClose={()=>setSecret(null)}/>}
 {banter&&<RpgBanterDialogue banter={banter} players={s.players} aiSpeed={pref.aiSpeed} reducedMotion={pref.reducedMotion} preview={preview||banterReplay} onShown={()=>useColdroomLibrary.getState().collectBanter(banter.id,preview||banterReplay)} onDismiss={()=>setBanter(null)}/>}
 {(journal||stickers||settings)&&<div className="coldroom-dialogue-backdrop" onClick={e=>{if(e.target===e.currentTarget){setJournal(false);setStickers(false);setSettings(false);}}}><section className="coldroom-dialogue" role="dialog" aria-modal="true" aria-label={journal?'冷库见闻录':stickers?'手账贴纸簿':'音效与设置'} onKeyDown={e=>{e.stopPropagation();if(e.key==='Escape'){setJournal(false);setStickers(false);setSettings(false);}}}><button autoFocus onClick={()=>{setJournal(false);setStickers(false);setSettings(false);}}>收起 ×</button>{journal?<ColdroomJournal context={{...context,stage}} preview={preview}/>:stickers?<Suspense fallback={<p>正在摊开手账…</p>}><StickerBook preview={preview}/></Suspense>:<><AudioSettings embedded withMaster/><div className="coldroom-card-actions"><button onClick={()=>requestTableNavigation('archives')}>黑箱档案</button><button onClick={()=>requestTableNavigation('save')}>存档与离席</button><button onClick={()=>requestTableNavigation('menu')}>返回主菜单</button></div></>}</section></div>}
 </section>;
}
