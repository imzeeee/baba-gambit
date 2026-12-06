import {useState} from 'react';
import FoodPortrait from './FoodPortrait';
import {FOOD_NPC_PRESETS,FOOD_PROTAGONIST} from './foodRoster';
import {useColdroomLibrary} from './library';
import {POTATO_STORY_SCENES,type PotatoNodeId,type PotatoStage} from './potatoStory';
import './overlay.css';
import QualityIdentity from './QualityIdentity';

export default function ColdroomArchive({onReplay,qualityValue}:{onReplay:(node:PotatoNodeId)=>void;qualityValue?:unknown}) {
  const [tab,setTab]=useState<'story'|'foods'>('story'),data=useColdroomLibrary(s=>s.data);
  return <section className="coldroom-archive"><nav role="tablist" aria-label="冷库档案分类" className="coldroom-archive-tabs"><button role="tab" aria-selected={tab==='story'} className="button" onClick={()=>setTab('story')}>冷库剧情档案</button><button role="tab" aria-selected={tab==='foods'} className="button" onClick={()=>setTab('foods')}>冷库食材名录</button></nav>
    {tab==='story'?<div role="tabpanel"><h3 data-game-tooltip="hud.coldLight" tabIndex={0}>NO.09 · 强光下的变化</h3><QualityIdentity value={qualityValue}/><div className="coldroom-stage-strip">{([0,1,2] as PotatoStage[]).map(stage=><figure key={stage}><FoodPortrait actorId="human" stage={stage}/><figcaption>{['沾泥常态','微绿高压','发芽毒化'][stage]}</figcaption></figure>)}</div><h3>已留存幕章</h3><div className="coldroom-archive-grid">{(['prologue','first_blood','mid_pressure','final_eve','victory','eliminated'] as PotatoNodeId[]).map(node=>{const unlocked=data.nodes.includes(node);return <button key={node} data-food-chapter={node} disabled={!unlocked} className="v2-menu-button" onClick={()=>onReplay(node)}><b>{unlocked?POTATO_STORY_SCENES.find(s=>s.nodeId===node)?.title:'尚未经历'}</b><small>{unlocked?'重新展开图文分镜':'幕章尚未留存'}</small></button>;})}</div></div>:
    <div role="tabpanel" className="coldroom-archive-grid">{[FOOD_PROTAGONIST,...FOOD_NPC_PRESETS].map(p=><article key={p.id} className="coldroom-food-card" data-food-record={p.id}><FoodPortrait actorId={p.id}/><small>NO.{p.number}</small><h3>{p.name}</h3>{p.id==='human'?<QualityIdentity value={qualityValue}/>:<p>{p.archetype}</p>}<p>{'description' in p?p.description:'一颗想回到泥土里的黄皮土豆。'}</p><small>出场 {data.roster[p.id]?.appearances??0} · 风味处理 {data.roster[p.id]?.eliminations??0}</small></article>)}</div>}
  </section>;
}
