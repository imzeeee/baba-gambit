import {seasonColdroomPlacements} from './formalActions';
import MysterySocialPanel from '../narrative/MysterySocialPanel';
import {getWeakestSquadMember} from '../m2/engine';
import {useState} from 'react';
import {useSeasonStore} from '../store/useSeasonStore';
import {usePreferencesStore} from '../store/usePreferencesStore';
import PixelPortrait from './PixelPortrait';
import {getMainMetadata} from '../minigames/catalog';
import {getSeasonMainGameId} from '../season/engine';
import {publicRelationshipReadout} from '../v34m2/publicPacts';
import IntelInventory from '../v3/intrigue/IntelInventory';
import type {ProposeTacticInput} from '../m2/types';
import {coldroomSmallTalk} from './smallTalk';
import {getFoodPreset} from '../story/foodRoster';
import RpgDialogueFrame from './RpgDialogueFrame';
import type {AiSpeed} from '../tempo/types';

export interface ColdroomNpcCardProps {targetId:string;onClose:()=>void;round?:number;preview?:boolean;aiSpeed?:AiSpeed;reducedMotion?:boolean}
export default function ColdroomNpcCard({targetId,onClose,round=0,preview=false,aiSpeed,reducedMotion}:ColdroomNpcCardProps){
 const store=useSeasonStore(),s=store.season,target=s.players.find(p=>p.id===targetId),human=s.players.find(p=>p.isHuman)!;
 const preferenceSpeed=usePreferencesStore(p=>p.aiSpeed),preferenceReduced=usePreferencesStore(p=>p.reducedMotion);
 const [chat,setChat]=useState(0),[formal,setFormal]=useState(false),[intel,setIntel]=useState(false),[type,setType]=useState(''),[third,setThird]=useState(''),[focus,setFocus]=useState(''),[side,setSide]=useState<'A'|'B'>('A'),[track,setTrack]=useState(0),[operator,setOperator]=useState<'+'|'-'|'×'|'÷'>('×'),[deposit,setDeposit]=useState(false);
 if(!target)return null;
 const relation=publicRelationshipReadout(s.relationships,s.contracts,targetId,human.id),templates=getMainMetadata(getSeasonMainGameId(s)).proposalTemplates??[],template=templates.find(t=>t.type===type)??templates[0];
 const pending=s.m2?.negotiations.find(n=>n.id===s.m2?.pendingNegotiationId),latest=pending??s.m2?.negotiations.filter(n=>n.targetId===targetId).at(-1),available=!preview&&s.phase==='PRE_MATCH_SOCIAL'&&s.actionPoints>0&&!pending,others=s.players.filter(p=>!p.isHuman&&p.isAlive&&p.id!==targetId),placements=seasonColdroomPlacements(s),sameRoom=others.filter(p=>placements.find(x=>x.id===p.id)?.roomId===placements.find(x=>x.id===targetId)?.roomId),knownSquads=(s.m2?.npcSquads??[]).filter(q=>s.m2?.discoveredSquadIds.includes(q.id)&&q.members.includes(targetId));
 const submit=()=>{if(!template||!available)return;const input:ProposeTacticInput={type:template.type,targetIds:[targetId,...(third?[third]:[])],roundsCovered:1,depositPieces:deposit?1:0,assignedSide:side,...(template.requiresTarget?{targetId:focus||others.find(p=>p.id!==third)?.id}:{}),...(template.requiresTrack?{trackIndex:track}:{}),...(template.requiresOperator?{operator:template.operatorOptions?.includes(operator)?operator:template.operatorOptions?.[0]??'+'}:{})};store.roamPropose(input);};
 return <RpgDialogueFrame title={`与${target.name}搭话`} eyebrow="NO.09 / 同室闲谈" speaker={target.name} text={coldroomSmallTalk(target.id,s.day,chat+round,target.emotion,target.personality)} textKey={`${targetId}:${round}:${chat}`} marker={`npc:${targetId}`} aiSpeed={aiSpeed??preferenceSpeed} reducedMotion={reducedMotion??preferenceReduced} preview={preview} onClose={onClose}
 portraits={[
  {id:human.id,name:human.name,number:'09',art:<PixelPortrait actorId="human" stage={s.storyState?.potatoStage??0} qualityId={s.background?.id} decorative/>},
  {id:target.id,name:target.name,number:getFoodPreset(target.id)?.number??target.codename,active:true,art:<PixelPortrait actorId={target.id} mood={target.emotion==='sweat'||target.emotion==='tilt'?'panic':target.emotion==='smirk'?'smug':'idle'} decorative/>},
 ]}
 actions={<><button onClick={()=>setChat(n=>n+1)}>再聊两句 · 免费</button><button data-game-tooltip="social.negotiate" disabled={preview} onClick={()=>{if(!preview)setFormal(v=>!v);}} aria-expanded={!preview&&formal}>正式交涉 · AP {s.actionPoints}</button><button data-game-tooltip="intel.inventory" disabled={preview} onClick={()=>{if(!preview)setIntel(v=>!v);}} aria-expanded={!preview&&intel}>情报筹码</button></>}
 footer={<>对你：信任 {relation.trust} · 记仇 {relation.grudge}　|　点文字 / 空格：全文，再按收起</>}
 details={!preview&&(formal||intel||store.error)?<>
 {formal&&<div className="coldroom-formal"><p>闲聊不改变关系；以下交涉沿用本轮行动上限。{s.phase!=='PRE_MATCH_SOCIAL'&&'本轮已封盘，回到赛前再谈。'}</p>
 <MysterySocialPanel season={s} targetId={targetId} roam/>
 <div className="coldroom-card-actions"><button data-game-tooltip="social.probe" disabled={!available} onClick={()=>store.roamRoomAct({kind:'PROBE',targetId,paid:false})}>打探意图 · 1 AP</button><button data-game-tooltip="social.alliance" disabled={!available} onClick={()=>store.roamRoomAct({kind:'ALLIANCE',targetId,scope:'NO_ATTACK'})}>互不攻击 · 1 AP</button><button data-game-tooltip="social.give" disabled={!available||!human.pieces.length} onClick={()=>store.roamRoomAct({kind:'TRADE',targetId,direction:'GIVE',scope:'NO_ATTACK'})}>赠予匹斯 · 1 AP / ◇1</button><button data-game-tooltip="social.listen" disabled={!available} onClick={()=>store.roamListen(targetId)}>仔细旁听 · 1 AP</button><button data-game-tooltip="social.paidProbe" disabled={!available||!human.pieces.length} onClick={()=>store.roamRoomAct({kind:'PROBE',targetId,paid:true})}>付费打探 · 1 AP / ◇1</button><button disabled={!available||!target.pieces.length} onClick={()=>store.roamRoomAct({kind:'TRADE',targetId,direction:'REQUEST',scope:'NO_ATTACK'})}>索要匹斯 · 1 AP</button><button data-game-tooltip="social.rumor" disabled={!available||!others.length} onClick={()=>store.roamRoomAct({kind:'RUMOR',targetId,rumorTargetId:focus||others[0]!.id})}>散播所选流言 · 1 AP</button></div>
 <label>流言指向<select value={focus} onChange={e=>setFocus(e.target.value)}>{others.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>{knownSquads.map(q=><div key={q.id}><p>已掌握同盟：{q.members.map(id=>s.players.find(p=>p.id===id)?.name).join(' / ')}</p><button disabled={!available||!human.pieces.length||getWeakestSquadMember(s,q.id)!==targetId} onClick={()=>store.roamPoach({squadId:q.id,targetId,offer:'piece'})}>秘密策反 · 1 AP / ◇1</button></div>)}{template&&<><label>本轮战术<select value={template.type} onChange={e=>setType(e.target.value)}>{templates.map(t=><option key={t.type} value={t.type}>{t.label}</option>)}</select></label><p>{template.description}</p><div className="coldroom-terms"><label>第三位成员<select value={third} onChange={e=>setThird(e.target.value)}><option value="">先谈两人</option>{sameRoom.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>{template.requiresTarget&&<label>共同目标<select value={focus} onChange={e=>setFocus(e.target.value)}>{others.filter(p=>p.id!==third).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}{template.requiresTrack&&<label>赛道<select value={track} onChange={e=>setTrack(Number(e.target.value))}>{[0,1,2,3].map(i=><option key={i} value={i}>{i+1}</option>)}</select></label>}{template.requiresOperator&&<label>符号<select value={operator} onChange={e=>setOperator(e.target.value as typeof operator)}>{template.operatorOptions?.map(o=><option key={o}>{o}</option>)}</select></label>}<label>约定阵营<select value={side} onChange={e=>setSide(e.target.value as 'A'|'B')}><option>A</option><option>B</option></select></label><label><input type="checkbox" checked={deposit} onChange={e=>setDeposit(e.target.checked)}/>附1匹斯保证金</label></div><button data-game-tooltip="social.negotiate" disabled={!available} onClick={submit}>提出战术条件 · 1 AP</button></>}
 {latest&&<div className="coldroom-negotiation"><p>{latest.outcome.dialogueLine}</p>{pending&&<div className="coldroom-card-actions"><button onClick={()=>store.roamRespond('accept')}>接受反条件，成交</button><button disabled={pending.attempts>=1} onClick={()=>store.roamRespond('raise')}>加码／还价</button><button onClick={()=>store.roamRespond('walk')}>终止谈判</button></div>}</div>}
 </div>}{intel&&<IntelInventory season={s} onUse={action=>{if(!preview)store.useIntel(action);}}/>}{store.error&&<p role="alert" className="rpg-dialogue-error">{store.error}</p>}
 </>:undefined}/>;
}
