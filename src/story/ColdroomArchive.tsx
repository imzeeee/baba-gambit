import {lazy,Suspense,useState} from 'react';
import {type SecretContext} from '../coldroom/coldroomSecrets';
import {useSecretStore} from '../coldroom/secretStore';
const ColdroomJournal=lazy(()=>import('../coldroom/ColdroomJournal'));
import FoodPortrait from './FoodPortrait';
import {FOOD_NPC_PRESETS,FOOD_PROTAGONIST} from './foodRoster';
import {useColdroomLibrary} from './library';
import {POTATO_STORY_SCENES,type PotatoNodeId,type PotatoStage} from './potatoStory';
if(typeof document!=='undefined'){void import('./overlay.css');void import('./collections.css');}
import QualityIdentity from './QualityIdentity';
import {FoodStudyCard} from '../art/ArtGallery';
import {ENDING_GALLERY} from './endingGallery';
import {INGREDIENT_BANTER} from './ingredientBanter';
import {getFoodPreset} from './foodRoster';

export interface ColdroomArchiveProps {onReplay:(node:PotatoNodeId)=>void;qualityValue?:unknown;secretContext?:SecretContext;preview?:boolean}
export default function ColdroomArchive({onReplay,qualityValue,secretContext,preview=false}:ColdroomArchiveProps) {
  const [tab,setTab]=useState<'story'|'foods'|'banter'|'journal'>('story'),data=useColdroomLibrary(s=>s.data);
  const secretCount=useSecretStore(s=>s.data.discoveredColdroomSecrets.length);
  const journalContext=secretContext??{stage:0 as const},journalPreview=preview;
  return <section className="coldroom-archive"><nav role="tablist" aria-label="冷库档案分类" className="coldroom-archive-tabs"><button role="tab" aria-selected={tab==='story'} className="button" onClick={()=>setTab('story')}>冷库剧情档案</button><button role="tab" aria-selected={tab==='foods'} className="button" onClick={()=>setTab('foods')}>冷库食材名录</button><button role="tab" aria-selected={tab==='banter'} className="button" onClick={()=>setTab('banter')}>冷库冤家实录</button><button type="button" role="tab" aria-selected={tab==='journal'} className="button coldroom-journal-open" data-coldroom-journal-entry onClick={()=>setTab('journal')}>冷库见闻录 <span>{journalPreview?0:secretCount}/12</span></button></nav>
    {tab==='journal'&&<div role="tabpanel" aria-label="冷库见闻录" className="coldroom-archive-journal"><Suspense fallback={<p role="status">正在摊开见闻纸页…</p>}><ColdroomJournal context={journalContext} preview={journalPreview}/></Suspense></div>}
    {tab==='story'&&<div role="tabpanel"><h3 data-game-tooltip="hud.coldLight" tabIndex={0}>NO.09 · 强光下的变化</h3><QualityIdentity value={qualityValue}/><div className="coldroom-stage-strip">{([0,1,2] as PotatoStage[]).map(stage=><figure key={stage}><FoodPortrait actorId="human" stage={stage}/><figcaption>{['沾泥常态','微绿高压','发芽毒化'][stage]}</figcaption></figure>)}</div><h3>已留存幕章</h3><div className="coldroom-archive-grid">{(['prologue','first_blood','mid_pressure','final_eve'] as PotatoNodeId[]).map(node=>{const unlocked=data.nodes.includes(node);return <button key={node} data-food-chapter={node} disabled={!unlocked} className="v2-menu-button" onClick={()=>onReplay(node)}><b>{unlocked?POTATO_STORY_SCENES.find(s=>s.nodeId===node)?.title:'尚未经历'}</b><small>{unlocked?'重新展开图文分镜':'幕章尚未留存'}</small></button>;})}</div><EndingCollection unlockedIds={data.unlockedEndingIds} onReplay={onReplay}/></div>}
    {tab==='foods'&&<div role="tabpanel" className="coldroom-archive-grid" data-art-gallery="archive">{[FOOD_PROTAGONIST,...FOOD_NPC_PRESETS].map(p=><FoodStudyCard key={p.id} food={p} appearances={data.roster[p.id]?.appearances??0} eliminations={data.roster[p.id]?.eliminations??0} qualityValue={qualityValue}/>)}</div>}
    {tab==='banter'&&<div role="tabpanel" data-banter-gallery><h3>冷库冤家实录</h3><p className="coldroom-collection-progress">已收集 {data.unlockedBanterIds.length} / 18</p><div className="coldroom-banter-gallery">{INGREDIENT_BANTER.map(entry=>{const unlocked=data.unlockedBanterIds.includes(entry.id),pair=entry.participants.map(id=>getFoodPreset(id)!);return <article key={entry.id} className="coldroom-banter-card" data-banter-record={entry.id} data-unlocked={unlocked}><header><b>{pair.map(food=>`NO.${food.number}`).join(' × ')}</b><small>{unlocked?'同桌回音':'待同室触发'}</small></header><div className="coldroom-banter-portraits">{pair.map(food=><figure key={food.id}>{unlocked?<FoodPortrait actorId={food.id} mood="idle"/>:<span className="coldroom-unseen-food" aria-hidden="true">?</span>}<figcaption>{unlocked?food.name:`NO.${food.number}`}</figcaption></figure>)}</div>{unlocked?<div className="coldroom-banter-transcript">{entry.lines.map(line=><p key={line.speakerId}><b>{getFoodPreset(line.speakerId)?.name}：</b>{line.text}</p>)}</div>:<p>这两席还没在你的桌边拌过嘴。</p>}</article>;})}</div></div>}
  </section>;
}

export function EndingCollection({unlockedIds,onReplay}:{unlockedIds:readonly string[];onReplay:(node:PotatoNodeId)=>void}){return <><h3>结局陈列馆 <small>{unlockedIds.length} / 5</small></h3><div className="coldroom-ending-gallery">{ENDING_GALLERY.map((ending,index)=>{const unlocked=unlockedIds.includes(ending.id);return <button key={ending.id} data-ending-slot={ending.id} data-food-chapter={ending.nodeId} data-unlocked={unlocked} disabled={!unlocked} className="coldroom-ending-card" onClick={()=>onReplay(ending.nodeId)}><span className="coldroom-collection-number">回执 {String(index+1).padStart(2,'0')}</span><b>{unlocked?ending.title:'尚未留存'}</b><small>{unlocked?`${ending.acts} 幕完整分镜 · 点击重温`:ending.hint}</small></button>;})}</div></>;}
