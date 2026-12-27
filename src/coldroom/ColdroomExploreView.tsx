import {eveWindow} from '../narrative/finale';
import {availableActions,isMysteryRun,isFinalEve} from '../narrative/coldroomMystery';
import {lazy,Suspense,useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {useSeasonStore} from '../store/useSeasonStore';
import {usePreferencesStore} from '../store/usePreferencesStore';
import {useExplorePreferences} from './preferences';
import {COLDROOM_ROOMS,type Point,type ColdroomRoomId} from './coldroomMap';
import {readExploreState} from './exploreState';
import {seasonPixelPlacements} from './formalActions';
import {PIXEL_SECRETS,PIXEL_DOORS,readPixelLocation,withPixelLocation,findPixelPath,movePixelWithCollision,pixelArrival,pixelNpcApproach,type PixelLocation} from './pixelRooms';
import PixelCanvasRoom,{nearestTarget,type CanvasTarget} from './PixelCanvasRoom';
import {facingAfterStep,keyboardDirection,POTATO_NATIVE_FACING,motionBlocked,type PixelMotion} from './pixelMotion';
import {placeFootPin} from './pixelPlan';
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
export interface ExploreProps {onClose?:()=>void;round?:number;preview?:boolean;stageOverride?:0|1|2;teleport?:ColdroomRoomId;previewSecret?:SecretId|null;previewSerial?:number}

export default function ColdroomExploreView({onClose,round=0,preview=false,stageOverride,teleport,previewSecret,previewSerial}:ExploreProps){
 const s=useSeasonStore(x=>x.season),epoch=useSeasonStore(x=>x.loadEpoch),error=useSeasonStore(x=>x.error),pref=usePreferencesStore();
 const scope=s.runInstanceId??s.sessionId;
 const advance=useRef<(time:number)=>void>(()=>{});
 const root=useRef<HTMLElement>(null),pin=useRef<SVGGElement>(null);
 const initial={...readExploreState(s.exploration,scope),placementDay:s.day,placementSeenIds:s.exploration?.placementDay===s.day?s.exploration.placementSeenIds:s.ingredientBanter?.seenIds??[]};
 const [start]=useState(()=>withPixelLocation(initial,readPixelLocation(initial)));
 const live=useRef(start);
 const pixel=useRef<PixelMotion>({...start.pixel!,moving:false,facing:POTATO_NATIVE_FACING});
 const [roomId,setRoomId]=useState(pixel.current.roomId);
 const syncPose=()=>{
  const pose=pixel.current;
  placeFootPin(pin.current,pose);
  if(root.current){
   root.current.dataset.x=pose.position.x.toFixed(2);
   root.current.dataset.y=pose.position.y.toFixed(2);
   root.current.dataset.facing=pose.facing;
  }
 };
 useLayoutEffect(syncPose,[roomId]);
 const [target,setTarget]=useState<string|null>(null),[secret,setSecret]=useState<SecretId|null>(null),[journal,setJournal]=useState(false),[stickers,setStickers]=useState(false),[settings,setSettings]=useState(false);
 const [banter,setBanter]=useState<IngredientBanterEntry|null>(null),[banterReplay,setBanterReplay]=useState(false),[notice,setNotice]=useState(''),[walkTarget,setWalkTarget]=useState<Point|null>(null),[transitioning,setTransitioning]=useState(false);
 const keys=useRef(new Set<string>()),path=useRef<Point[]>([]),intent=useRef<CanvasTarget|null>(null),blocked=useRef(false),actionRef=useRef<(i:CanvasTarget)=>void>(()=>{}),stopSave=useRef<ReturnType<typeof setTimeout>>(),transitionTimer=useRef<ReturnType<typeof setTimeout>>(),saveRef=useRef<()=>void>(()=>{}),travelRef=useRef<(room:ColdroomRoomId)=>void>(()=>{}),doorCooldown=useRef(0),epochRef=useRef(epoch);
 epochRef.current=epoch;
 const stage=stageOverride??s.storyState?.potatoStage??getPotatoStage(s.players.filter(p=>p.isAlive).length,s.players.length),light=preview&&stageOverride!==undefined?stageOverride:chefPresentationStage(s.config,stage);
 const room=COLDROOM_ROOMS.find(r=>r.id===roomId)!,alive=s.players.filter(p=>p.isAlive),human=s.players.find(p=>p.isHuman)!;
 const placements=useMemo(()=>seasonPixelPlacements({...s,exploration:initial},round),[s.rngSeed,s.day,round,scope,s.players,s.mainResult,s.lastDuelResult,s.eliminationPair]);
 const actors=placements.map(p=>({...p,name:s.players.find(n=>n.id===p.id)?.name??p.id,emotion:s.players.find(n=>n.id===p.id)?.emotion}));
 const isolated=useSeasonStore(x=>x.debugSession)||preview;
 const mystery=!isolated&&isMysteryRun(s)?s.mystery:undefined;
 const unread=!!(mystery?.unread.length||mystery?.testimonyUnread);
 const night=s.phase==='NIGHT_SHIFT';
 const context:SecretContext={...coldroomSecretContext(s),stage:light},secrets=visibleColdroomSecrets(context),known=useSecretStore(x=>x.data.discoveredColdroomSecrets);
 const targets:CanvasTarget[]=[...actors.filter(p=>p.roomId===roomId).map(p=>({kind:'npc' as const,id:p.id,point:p.position,approach:pixelNpcApproach(roomId,p.position,pixel.current.position,actors.filter(other=>other.roomId===roomId&&other.id!==p.id).map(other=>other.position)),label:`搭话 ${p.name}`})),...secrets.filter(e=>e.roomId===roomId).map(e=>({kind:'secret' as const,id:e.id,...PIXEL_SECRETS[e.id],label:`查看 ${e.title}`,discovered:(mystery?.seen??known).includes(e.id),revisit:!!mystery&&availableActions(s,e.id).length>0})),...PIXEL_DOORS[roomId].map(d=>({kind:'door' as const,id:d.id,point:d.point,approach:d.approach,label:`进入${d.label}`,targetRoom:d.target}))];
 if(roomId==='central_hall')targets.push({kind:'table',id:'main',point:{x:480,y:328},approach:{x:480,y:420},label:'走近主赛圆桌'});
 if(roomId==='potato_box')targets.push({kind:'stickers',id:'stickers',point:{x:560,y:413},approach:{x:560,y:426},label:'手账贴纸簿'});
 const pairs=[...new Set(actors.filter(p=>p.roomId===roomId).flatMap(p=>p.banterId?[p.banterId]:[]))];
 for(const id of pairs){const members=actors.filter(p=>p.banterId===id);targets.push({kind:'banter',id,point:{x:members.reduce((n,p)=>n+p.position.x,0)/members.length,y:Math.min(...members.map(p=>p.position.y))-108},approach:{x:members.reduce((n,p)=>n+p.position.x,0)/members.length,y:Math.max(...members.map(p=>p.position.y))+38},label:'偷听争执'});}
 const targetsRef=useRef(targets);targetsRef.current=targets;
 // Only checkpoint events project the live feet back into legacy save space.
 saveRef.current=()=>{
  clearTimeout(stopSave.current);
  if(preview)return;
  live.current=withPixelLocation(live.current,pixel.current);
  useSeasonStore.getState().checkpointExplore(live.current,epochRef.current);
 };
 const stop=()=>{path.current=[];intent.current=null;keys.current.clear();setWalkTarget(null);};
 const arrive=(value:PixelLocation)=>{
  const next=withPixelLocation(live.current,value);
  live.current=next;
  pixel.current={...next.pixel!,moving:false,facing:pixel.current.facing};
  if(roomId!==value.roomId)setRoomId(value.roomId);
  else syncPose();
 };
 blocked.current=motionBlocked({target,secret,journal,stickers,settings,banter,transitioning});
 travelRef.current=id=>{
  if(transitioning||id===pixel.current.roomId)return;
  stop();
  pixel.current.moving=false;
  setTransitioning(true);
  const from=pixel.current.roomId;
  playSfx('card');
  clearTimeout(transitionTimer.current);
  transitionTimer.current=setTimeout(()=>{
   arrive({roomId:id,position:pixelArrival(from,id)});
   saveRef.current();
   doorCooldown.current=performance.now()+500;
   setTransitioning(false);
  },180);
 };
 const listenToPair=(id:string)=>{saveRef.current();const entry=preview?INGREDIENT_BANTER.find(e=>e.id===id):useSeasonStore.getState().playNearbyBanter(id,round);if(entry){stop();setBanterReplay(preview);setBanter(entry);return;}if(s.ingredientBanter?.seenIds.some(seen=>seen===id)){const old=INGREDIENT_BANTER.find(e=>e.id===id);if(old){stop();setBanterReplay(true);setBanter(old);}}};
 actionRef.current=i=>{saveRef.current();stop();if(i.kind==='door'&&i.targetRoom)travelRef.current(i.targetRoom);else if(i.kind==='npc')setTarget(i.id);else if(i.kind==='secret'){if(mystery)useSeasonStore.getState().investigate(i.id as SecretId,'look',epoch);setSecret(i.id as SecretId);}else if(i.kind==='stickers')setStickers(true);else if(i.kind==='banter')listenToPair(i.id);else if(onClose)onClose();else if(!preview)useSeasonStore.getState().enterMain();};
 const walk=(destination:Point,interaction?:CanvasTarget)=>{if(blocked.current)return;const p=pixel.current,route=findPixelPath(p.roomId,p.position,destination);path.current=route.slice(1);intent.current=interaction??null;keys.current.clear();setNotice('');setWalkTarget(route.at(-1)??null);if(interaction&&Math.hypot(destination.x-p.position.x,destination.y-p.position.y)<50&&(interaction.kind!=='npc'||Math.hypot(interaction.point.x-p.position.x,interaction.point.y-p.position.y)<=100)){actionRef.current(interaction);return;}if(!route.length)setNotice('这边被挡住了，换个落脚处。');};
 useEffect(()=>{if(!preview)saveRef.current();return()=>{clearTimeout(stopSave.current);clearTimeout(transitionTimer.current);saveRef.current();};},[scope,epoch,preview]);
 useEffect(()=>{const flush=()=>saveRef.current();window.addEventListener('pagehide',flush,true);return()=>window.removeEventListener('pagehide',flush,true);},[]);
 useEffect(()=>{if(!preview||!teleport)return;stop();arrive({roomId:teleport,position:{x:480,y:430}});},[teleport,previewSerial]);
 useEffect(()=>{if(preview&&previewSecret){stop();setSecret(previewSecret);}},[previewSecret,previewSerial]);
 useEffect(()=>{
  let last=0,distanceWalked=0;
  const down=(e:KeyboardEvent)=>{
   const source=e.target instanceof Element?e.target:null;
   if(source?.closest('input,select,textarea,[role="dialog"]'))return;
   const key=e.key.toLowerCase();
   if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(key)){
    e.preventDefault();
    if(keys.current.has(key))return;
    // Tab/Space still operate the plan. Walking hands focus back to the room
    // so the next Space interacts with a nearby person or door.
    if(source?.closest('[data-pixel-minimap]')){
     root.current?.querySelector<HTMLCanvasElement>('[data-pixel-canvas]')?.focus({preventScroll:true});
    }
    keys.current.add(key);
    path.current=[];intent.current=null;setWalkTarget(null);
   }
   if((key==='e'||e.code==='Space')&&!blocked.current&&!source?.closest('button:not(.pixel-hit-target)')){
    e.preventDefault();
    const nearest=nearestTarget(targetsRef.current,pixel.current.position);
    if(nearest)actionRef.current(nearest);
   }
  };
  const up=(e:KeyboardEvent)=>keys.current.delete(e.key.toLowerCase()),blur=()=>keys.current.clear();
  const tick=(time:number)=>{const dt=Math.min(40,last?time-last:16)/1000;last=time;const loc=pixel.current,p=loc.position;let next=p,chosen:CanvasTarget|null=null;
   if(!blocked.current){const {x:dx,y:dy}=keyboardDirection(keys.current);
    if(dx||dy)next=movePixelWithCollision(loc.roomId,p,dx*170*dt,dy*170*dt);
    else if(path.current.length){const to=path.current[0],distance=Math.hypot(to.x-p.x,to.y-p.y),amount=Math.min(distance,220*dt);next=movePixelWithCollision(loc.roomId,p,(to.x-p.x)/Math.max(1,distance)*amount,(to.y-p.y)/Math.max(1,distance)*amount);if(distance<4)path.current.shift();if(!path.current.length){chosen=intent.current;intent.current=null;setWalkTarget(null);}}
   }
   const deltaX=next.x-p.x,changed=Math.hypot(deltaX,next.y-p.y);
   loc.moving=changed>.1;
   if(changed>.1){
    loc.facing=facingAfterStep(loc.facing,deltaX);
    loc.position=next;
    syncPose();
    clearTimeout(stopSave.current);
    stopSave.current=setTimeout(()=>saveRef.current(),200);
    distanceWalked+=changed;if(distanceWalked>52){distanceWalked=0;playPaperStep();}
   }
   if(chosen&&Math.hypot(chosen.approach.x-next.x,chosen.approach.y-next.y)<55)actionRef.current(chosen);
   else if(loc.moving){
    if(!blocked.current&&time>doorCooldown.current){const door=targetsRef.current.find(d=>d.kind==='door'&&Math.hypot(d.approach.x-next.x,d.approach.y-next.y)<12);if(door?.targetRoom)travelRef.current(door.targetRoom);}
   }
  };window.addEventListener('keydown',down);window.addEventListener('keyup',up);window.addEventListener('blur',blur);advance.current=tick;return()=>{advance.current=()=>{};window.removeEventListener('keydown',down);window.removeEventListener('keyup',up);window.removeEventListener('blur',blur);};
 },[scope]);
 return <section ref={root} className="coldroom-explore pixel-explore" data-coldroom-explore data-pixel-explore data-coldroom-preview={preview||undefined} data-room={roomId} data-stage={light} data-reduced-motion={pref.reducedMotion}>
 <header className="coldroom-explore-hud"><div><small>NO.09 · DAY {s.day}</small><b>{room.name}</b></div><span className="pixel-hud-resources">{night?(eveWindow(s)?"终局前夜":isFinalEve(s)?"决赛前":"夜巡")+" · ◇"+human.pieces.length:onClose?`牌桌暂歇 R${round||1}`:`${alive.length}席 · AP ${s.actionPoints} · ◇${human.pieces.length}`} · 见闻 {mystery?.seen.length??known.length}/12</span><ChefBadges/>
 <nav><button data-coldroom-switch disabled={preview} onClick={()=>{saveRef.current();if(onClose)onClose();else useExplorePreferences.getState().setView('classic');}}>{night?'夜间战报':'经典大厅'}</button><button data-journal-unread={unread} onClick={()=>{setJournal(true);if(unread)useSeasonStore.getState().investigate('egg_box_mirror','read',epoch);}}>见闻录</button><button disabled={preview} onClick={()=>setSettings(true)}>设置</button><button data-coldroom-start className="primary" disabled={!onClose&&(preview||Boolean(s.m2?.pendingNegotiationId))} onClick={()=>{saveRef.current();if(onClose)onClose();else useSeasonStore.getState().enterMain();}}>{night?'结束夜巡':onClose?'返回牌桌':'直接开赛'}</button></nav></header>
 <div className="pixel-scene-wrap"><PixelCanvasRoom roomId={roomId} pixel={pixel} advance={advance} actors={actors.filter(p=>p.roomId===roomId)} targets={targets} stage={light} potatoStage={mystery&&mystery.sprout!=='none'?2:stage} qualityId={s.background?.id} blocked={blocked} walkTarget={walkTarget} reducedMotion={pref.reducedMotion} transitioning={transitioning} onFloor={point=>walk(point)} onTarget={item=>{const dest=item.kind==='npc'?pixelNpcApproach(roomId,item.point,pixel.current.position,actors.filter(a=>a.roomId===roomId&&a.id!==item.id).map(a=>a.position)):item.approach;walk(dest,{...item,approach:dest});}}/>
 <PixelMiniMap seenClues={mystery?.seen} pin={pin} roomId={roomId} placements={actors} context={context} seenBanterIds={s.ingredientBanter?.seenIds??[]} onTravel={id=>{if(!blocked.current)travelRef.current(id);}}/>
 {s.background?.clues?.find(c=>c.day===s.day)&&<button className="pixel-auditor-note" data-auditor-clue onClick={()=>setNotice(s.background!.clues!.find(c=>c.day===s.day)!.text)}>异常流水 · 留意聚集</button>}
 {notice&&<div className="pixel-walk-notice" role="status"><span>{notice}</span><button aria-label="收起提示" onClick={()=>setNotice('')}>×</button></div>}
 </div>
 <footer className="coldroom-explore-footer" data-mystery-revised={!!mystery?.revised}><span>WASD / 方向键 · 点击寻路 · E / 空格搭话</span><span>{error??(mystery?.revised?<><b>免粗烹排号已确认</b> · 保持新鲜，等待叫号</>:'免烹登记尚未签发 · 保持新鲜，等待叫号')}</span><button data-version-trigger aria-label="版本 v5.1.1">5.1.1</button></footer>
 {target&&<ColdroomNpcCard preview={preview} targetId={target} round={round} onClose={()=>setTarget(null)}/>}
 {secret&&<SecretCard inspection={mystery?{season:s,act:action=>useSeasonStore.getState().investigate(secret,action,epoch)}:undefined} presentation="rpg" secretId={secret} context={{...context,stage:secret==='egg_box_mirror'?(mystery&&mystery.sprout!=='none'?2:stage):light}} preview={isolated} onClose={()=>setSecret(null)}/>}
 {banter&&<RpgBanterDialogue banter={banter} players={s.players} aiSpeed={pref.aiSpeed} reducedMotion={pref.reducedMotion} preview={preview||banterReplay} onShown={()=>useColdroomLibrary.getState().collectBanter(banter.id,preview||banterReplay)} onDismiss={()=>setBanter(null)}/>}
 {(journal||stickers||settings)&&<div className="coldroom-dialogue-backdrop" onClick={e=>{if(e.target===e.currentTarget){setJournal(false);setStickers(false);setSettings(false);}}}><section className="coldroom-dialogue" role="dialog" aria-modal="true" aria-label={journal?'冷库见闻录':stickers?'手账贴纸簿':'音效与设置'} onKeyDown={e=>{e.stopPropagation();if(e.key==='Escape'){setJournal(false);setStickers(false);setSettings(false);}}}><button autoFocus onClick={()=>{setJournal(false);setStickers(false);setSettings(false);}}>收起 ×</button>{journal?<ColdroomJournal season={mystery?s:undefined} context={{...context,stage}} preview={preview}/>:stickers?<Suspense fallback={<p>正在摊开手账…</p>}><StickerBook preview={preview}/></Suspense>:<><AudioSettings embedded withMaster/><div className="coldroom-card-actions"><button onClick={()=>requestTableNavigation('archives')}>黑箱档案</button><button onClick={()=>requestTableNavigation('save')}>存档与离席</button><button onClick={()=>requestTableNavigation('menu')}>返回主菜单</button></div></>}</section></div>}
 </section>;
}
