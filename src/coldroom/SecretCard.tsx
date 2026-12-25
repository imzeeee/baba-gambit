import {EvidenceViewer} from './EvidenceViewer';
import {InspectionActions,inspectionText,type Inspection} from './MysteryInspection';
import {useEffect,useId,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {RisoShape,RisoLine,RisoDot,INK,PAPER,RED,YELLOW,GREEN,BLUE} from '../art/risoArt';
import {playSfx} from '../utils/sfx';
import {usePreferencesStore} from '../store/usePreferencesStore';
import FoodPortrait from '../story/FoodPortrait';
import {getFoodPreset} from '../story/foodRoster';
import {SECRET_ROOM_NAMES,resolveColdroomSecret,type SecretIconId,type SecretId,type SecretContext,type ResolvedColdroomSecret} from './coldroomSecrets';
import {useSecretStore} from './secretStore';
import PixelPortrait from './PixelPortrait';
import RpgDialogueFrame from './RpgDialogueFrame';
import type {AiSpeed} from '../tempo/types';
if(typeof document!=='undefined')void import('./secrets.css');

/** Small, self-contained hand-drawn plates: also reusable on SVG map hotspots. */
export function SecretIcon({icon,size=56,locked=false}:{icon:SecretIconId;size?:number;locked?:boolean}) {
  return <svg className="coldroom-secret-icon" viewBox="0 0 80 80" width={size} height={size} fill="none" aria-hidden="true" focusable="false" data-secret-icon={locked?'unknown':icon}>
    <path d="M9 66Q39 62 70 66M16 71Q42 68 64 71" stroke={INK} strokeWidth="1" opacity=".24"/>
    {locked?<><RisoShape d="M21 18Q38 13 59 18L60 60Q40 65 20 60Z" fill={YELLOW}/><RisoLine d="M31 31Q31 24 40 25Q52 25 49 35Q48 39 40 41L40 46" width={3}/><RisoDot x={40} y={54} size={1.8}/></>:
      icon==='scale'?<><RisoShape d="M19 53Q40 49 61 53L65 63Q39 66 15 63Z" fill={RED}/><RisoShape d="M25 25Q40 19 55 25L57 49Q39 54 23 49Z" fill={YELLOW}/><RisoLine d="M39 44L48 30M15 20Q39 27 65 20M21 19L23 13M59 19L57 13"/><RisoDot x={39} y={44}/></>:
      icon==='soil'?<><RisoShape d="M15 57Q18 46 27 45Q28 34 38 42Q51 35 53 45Q66 45 66 59Z" fill={YELLOW}/><RisoDot x={30} y={51}/><RisoDot x={47} y={49} size={1}/><RisoLine d="M21 31Q21 24 25 20Q31 28 27 32M53 27Q53 20 57 16Q64 23 60 29" stroke={BLUE}/></>:
      icon==='mirror'?<><RisoShape d="M21 12Q42 7 59 16L55 28L62 33L59 57Q40 66 22 57Z" fill={BLUE}/><RisoLine d="M28 20Q40 14 51 19M28 26L25 48M31 59L26 68M49 60L54 68M35 26L47 38M34 34L40 40"/></>:
      icon==='photos'?<><RisoLine d="M10 16Q41 23 70 16"/><RisoShape d="M13 25L37 23L39 58L15 60Z" fill={YELLOW}/><RisoShape d="M44 25L66 28L64 62L42 59Z" fill={GREEN}/><RisoLine d="M25 24L25 18M55 26L56 19M19 49L33 48M47 51L60 53"/><RisoDot x={26} y={36} size={4}/><RisoDot x={54} y={39} size={4}/><path d="M15 54L36 47M43 48L64 57" stroke={RED} strokeWidth={3}/></>:
      icon==='vent'?<><RisoShape d="M13 19Q41 16 67 21L65 59Q40 64 13 58Z" fill={BLUE}/>{[26,35,44,53].map(y=><RisoLine key={y} d={`M20 ${y}L59 ${y+1}`}/>)}<RisoShape d="M37 55Q49 43 60 45Q57 62 37 55Z" fill={GREEN}/></>:
      icon==='scratches'?<>{[17,39].map(x=><g key={x}><RisoLine d={`M${x} 27L${x+19} 28M${x+9} 28L${x+9} 53M${x+10} 39L${x+19} 38M${x+2} 40L${x+2} 54M${x-1} 54L${x+21} 54`} width={2}/></g>)}<RisoLine d="M20 63L58 60" stroke={RED}/></>:
      icon==='toothpick'?<><RisoShape d="M17 59L34 36L39 42L21 61Z" fill={YELLOW}/><RisoShape d="M45 32L60 14L50 36L44 40Z" fill={YELLOW}/><RisoLine d="M36 29L41 21M49 45L57 47M30 39L25 33" stroke={RED}/></>:
      icon==='claw'?<><RisoShape d="M29 12L48 13L47 29L58 39L55 57L47 61L43 45L36 46L32 61L23 55L21 39L30 28Z" fill={BLUE}/><RisoLine d="M27 40L33 34M48 34L54 41M33 20L43 21"/></>:
      <><RisoShape d={icon==='menu'?'M21 12L59 15L57 52L49 57L41 53L34 62L21 58Z':icon==='napkin'?'M16 18L36 21L44 16L63 22L60 63L42 58L33 64L17 58Z':'M21 12L60 16L58 65L18 61Z'} fill={icon==='memo'?YELLOW:PAPER}/><RisoLine d="M28 27L51 29M27 35L49 37M26 43L47 45"/><RisoLine d={icon==='poster'?'M25 48L54 50M25 53L52 55':icon==='memo'?'M26 54L49 54M35 48L35 59':icon==='napkin'?'M23 51L49 56M25 55L50 50':'M38 48Q50 44 53 52'} stroke={RED} width={3}/></>}
  </svg>;
}

export interface SecretCardProps {inspection?:Inspection;annotation?:string;secretId:SecretId;context:SecretContext;onClose:()=>void;preview?:boolean;recordDiscovery?:boolean;muted?:boolean;reducedMotion?:boolean;aiSpeed?:AiSpeed;presentation?:'reader'|'rpg'}
/** Read-only artwork and text, shared by the live paper and server-side presentation checks. */
export function SecretCardContents({secret,context}:{secret:ResolvedColdroomSecret;context:SecretContext}){
  return <div className="coldroom-secret-body">
    {secret.id==='egg_box_mirror'&&<div className="coldroom-secret-mirror" data-secret-mirror={context.stage}><FoodPortrait actorId="human" stage={context.stage} qualityId={context.qualityId} decorative/></div>}
    <p>{secret.body}</p>
    {secret.photos&&secret.photos.length>0&&<div className="coldroom-secret-photos">{secret.photos.map(photo=><figure key={photo.id} data-secret-photo={photo.id}>{getFoodPreset(photo.id)?<FoodPortrait actorId={photo.id} mood="eliminated" decorative/>:<SecretIcon icon="photos" size={54}/>}<figcaption><b>{photo.name}</b><strong>风味处理</strong>{photo.quote&&<blockquote>{photo.quote}</blockquote>}</figcaption></figure>)}</div>}
  </div>;
}
export default function SecretCard({inspection,annotation,secretId,context,onClose,preview=false,recordDiscovery=true,muted=false,reducedMotion,aiSpeed,presentation='reader'}:SecretCardProps) {
  const secret=resolveColdroomSecret(secretId,context),id=useId(),panel=useRef<HTMLElement>(null),close=useRef(onClose);
  const preference=usePreferencesStore(s=>s.reducedMotion),preferenceSpeed=usePreferencesStore(s=>s.aiSpeed);close.current=onClose;
  useEffect(()=>{
    if(!secret)return;
    if(recordDiscovery)useSecretStore.getState().discover(secretId,context.stage,{preview});
    if(!muted)playSfx('card');
    if(presentation==='rpg')return;
    const previous=document.activeElement instanceof HTMLElement?document.activeElement:null;
    panel.current?.focus();
    const onKey=(event:KeyboardEvent)=>{
      if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close.current();}
      if(event.key==='Tab'){
        const buttons=panel.current?.querySelectorAll<HTMLElement>('button,[href],input,select,textarea,[tabindex="0"]'),first=buttons?.[0],last=buttons?.[buttons.length-1];
        if(!first){event.preventDefault();return;}
        if(event.shiftKey&&(document.activeElement===first||document.activeElement===panel.current)){event.preventDefault();last?.focus();}
        else if(!event.shiftKey&&(document.activeElement===last||document.activeElement===panel.current)){event.preventDefault();first.focus();}
      }
    };
    document.addEventListener('keydown',onKey,true);
    return()=>{document.removeEventListener('keydown',onKey,true);if(previous?.isConnected)previous.focus();};
  // A live mirror can update without repeatedly flipping paper or refocusing the card.
  },[secretId,Boolean(secret),recordDiscovery,preview,muted,presentation]);
  if(!secret||typeof document==='undefined')return null;
  if(presentation==='rpg')return <RpgSecretDialogue inspection={inspection} key={secretId} secret={secret} context={context} onClose={onClose} preview={preview} recordDiscovery={recordDiscovery} reducedMotion={reducedMotion??preference} aiSpeed={aiSpeed??preferenceSpeed}/>;
  return createPortal(<div className="coldroom-secret-backdrop" data-secret-backdrop data-reduced-motion={reducedMotion??preference} onMouseDown={event=>{if(event.target===event.currentTarget)onClose();}}>
    <article className="coldroom-secret-paper" ref={panel} role="dialog" aria-modal="true" aria-labelledby={`${id}-title`} tabIndex={-1} data-secret-card={secret.id} data-secret-preview={preview||undefined} onKeyDown={event=>event.stopPropagation()}>
      <header><div className="coldroom-secret-stamp">{SECRET_ROOM_NAMES[secret.roomId]}</div><button type="button" className="button" onClick={onClose} aria-label="收起见闻卡">收起 <span aria-hidden="true">×</span></button></header>
      <div className="coldroom-secret-title"><SecretIcon icon={secret.icon} size={78}/><div><small>NO.09 / 冷库拾遗</small><h2 id={`${id}-title`}>{secret.title}</h2></div></div>
      <SecretCardContents secret={secret} context={context}/>{annotation&&<p className="mystery-note" data-mystery-note>{annotation}</p>}<footer>{preview?'纸页校样 · 本次不留档':recordDiscovery?'已夹入冷库见闻录 · 可以随时重读':'从见闻录展开的旧纸页'}<span>Esc 收起</span></footer>
    </article>
  </div>,document.body);
}

/** Physical objects narrate from the same bottom rail; archive readers keep the paper view. */
function RpgSecretDialogue({inspection,secret,context,onClose,preview,recordDiscovery,reducedMotion,aiSpeed}:{inspection?:Inspection;secret:ResolvedColdroomSecret;context:SecretContext;onClose:()=>void;preview:boolean;recordDiscovery:boolean;reducedMotion:boolean;aiSpeed:AiSpeed}) {
  const [photosExpanded,setPhotosExpanded]=useState(false),mirror=secret.id==='egg_box_mirror';
  const poster=secret.id==='egg_rule_poster';
  const [unfolded,setUnfolded]=useState(poster);
  if(inspection&&unfolded)return <EvidenceViewer id={secret.id} inspection={inspection} close={poster?onClose:()=>setUnfolded(false)} reduced={reducedMotion}/>;
  return <RpgDialogueFrame title={secret.title} eyebrow={`冷库拾遗 / ${SECRET_ROOM_NAMES[secret.roomId]}`} speaker="NO.09 · 你仔细看了看" text={inspection?inspectionText(inspection.season,secret.id,secret.body):secret.body} textKey={`${secret.id}:${context.stage}:${context.qualityId??''}`} marker={`secret:${secret.id}`} panelAttributes={{'data-secret-card':secret.id,'data-secret-preview':preview||undefined}} onClose={onClose} aiSpeed={aiSpeed} reducedMotion={reducedMotion} preview={preview}
    portraits={[{id:secret.id,name:mirror?'镜中的 NO.09':secret.title,number:mirror?'09':undefined,active:true,art:mirror?<div className="rpg-dialogue-secret-mirror" data-secret-mirror={context.stage}><PixelPortrait actorId="human" stage={context.stage} qualityId={context.qualityId} decorative/></div>:<SecretIcon icon={secret.icon} size={126}/>}]}
    actions={<>{inspection&&<InspectionActions inspection={inspection} id={secret.id} unfold={()=>setUnfolded(true)}/>}{secret.photos?.length?<button type="button" onClick={()=>setPhotosExpanded(value=>!value)} aria-expanded={photosExpanded}>{photosExpanded?'收好留影':'看看留影'} · {secret.photos.length} 张</button>:undefined}</>}
    details={photosExpanded&&secret.photos?.length?<div className="rpg-dialogue-photo-extra">{secret.photos.map(photo=><figure key={photo.id} data-secret-photo={photo.id}>{getFoodPreset(photo.id)?<PixelPortrait actorId={photo.id} mood="eliminated" decorative/>:<SecretIcon icon="photos" size={72}/>}<figcaption><b>{photo.name}</b><strong>风味处理</strong>{photo.quote&&<blockquote>{photo.quote}</blockquote>}</figcaption></figure>)}</div>:undefined}
    footer={<>{preview?'纸页校样 · 本次不留档':recordDiscovery?'已夹入冷库见闻录':'从见闻录展开的旧纸页'} · 点文字 / 空格继续</>}/>;
}
