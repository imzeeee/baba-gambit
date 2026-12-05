import { useState } from 'react';
import { useSaveStore } from '../store/useSaveStore';
import { DIFFICULTY_LABELS, SEASON_MODE_LABELS, type DifficultyLevel, type SeasonMode } from './types';
import type { SaveSlotId } from './saves';
import { getDifficultyConfig } from './difficulty';
import {useProgressStore} from '../store/useProgressStore';
import HonorShowcase from '../m6/HonorShowcase';
import {getSeasonBackgroundPresentation} from '../v33/menuData';

export interface NewSeasonOptions {skipStory?:boolean;pure?:boolean}

export interface MainMenuProps {
  onStart: (mode: SeasonMode, difficulty: DifficultyLevel,modifiers?:boolean,options?:NewSeasonOptions) => void;
  onLoad: (slot: SaveSlotId) => void;
  onPractice: () => void;
  onCollection: () => void;
  onEndless?:()=>void;
  onCustom?:()=>void;
  debugUnlocked?:boolean;
}

const PHASES: Record<string, string> = {PRE_MATCH_SOCIAL: '赛前密谋', MAIN_MATCH: '主赛进行', ELIMINATION_PICK: '淘汰赛提名', DEATH_MATCH_SELECT: '候选钦点', DEATH_MATCH: '淘汰赛', NIGHT_SHIFT: '夜间休整', OVERRIDE: '协议异常', SEASON_END: '终局归档'};

export function SaveSlots({ onLoad, onSave }: { onLoad: (slot: SaveSlotId) => void; onSave?: (slot: SaveSlotId) => void }) {
  const {slots, notice} = useSaveStore();
  return <div className="v2-save-slots"><p className="v2-help">自动槽跟随当前赛季更新。手动槽允许保留不同策略的进度，牌序与局面一同封存。</p>
    {(['autosave', 'slot_1', 'slot_2', 'slot_3'] as const).map((id, index) => {
      const record=slots[id],meta=record?.meta,background=getSeasonBackgroundPresentation(record?.snapshot.season);
      return <article key={id} className={`v2-save-card ${meta?.ironmanLocked ? 'ironman' : ''}`}>
        <header><h3>{index ? `手动槽 ${index}` : '自动存档'}</h3><span>{meta?.ironmanLocked ? '铁人锁定' : meta ? '可读取' : '空槽位'}</span></header>
        {meta ? <><b>{record?.snapshot.season.config?.playMode === 'pure' ? '纯净锦标赛 · ' : ''}{SEASON_MODE_LABELS[meta.mode]} · {DIFFICULTY_LABELS[meta.difficulty]}</b><div className="v2-save-facts"><span>品相 · {background?.title??'品相待核'}</span><span>Day {meta.day} · {PHASES[meta.phase] ?? meta.phase}</span><span>存活 {meta.aliveCount} 人</span><span>匹斯 ◇ {meta.playerPieces}</span></div><time>{new Date(meta.savedAt).toLocaleString('zh-CN', {hour12: false})}</time></> : <p>尚未记录赛季。</p>}
        <div className="v2-save-actions"><button className="button" disabled={!meta || (meta.ironmanLocked && id !== 'autosave')} onClick={() => onLoad(id)}>{meta?.terminal ? '读取终局记录' : '读取存档'}</button>{onSave && id !== 'autosave' && <button className="button" onClick={() => onSave(id)}>保存到此槽</button>}</div>
      </article>;
    })}{notice && <p className="season-error" role="status">{notice}</p>}
  </div>;
}

export default function MainMenu({onStart, onLoad, onPractice, onCollection,onEndless,onCustom,debugUnlocked=false}: MainMenuProps) {
  const {slots} = useSaveStore();
  const [page, setPage] = useState<'home' | 'new' | 'pure' | 'load'>('home');
  const [mode, setMode] = useState<SeasonMode>('grand_5d');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('pro');
  const [modifiers,setModifiers]=useState(true);
  const [skipStory,setSkipStory]=useState(false);
  const pureUnlocked=useProgressStore(s=>s.pureUnlocked);
  const pureStats=useProgressStore(s=>s.pureStats);
  const auto = slots.autosave?.meta;
  const autoBackground=getSeasonBackgroundPresentation(slots.autosave?.snapshot.season);
  const level = getDifficultyConfig(difficulty);
  return <div className="v2-menu"><aside className="v2-menu-cover"><span className="section-label">COLDROOM / 冷库筛选记录</span><div className="v2-menu-mark" aria-hidden="true"><i /><i /></div><h1>特级食材筛选室</h1><p className="v2-menu-en">THE PRIME INGREDIENT</p><p>待筛选食材：NO.09 黄皮土豆。入库履历待核。</p><div className="v2-contract-stamp">冷链封存<br /><b>品相待核</b></div><small>八份入库记录，一张免烹登记。<br />每一条规则，都有它的代价。</small></aside>
    <section className="v2-menu-panel"><span className="section-label">{page === 'home' ? 'TERMINAL / 主菜单' : page === 'new' ? 'NEW CONTRACT / 赛季配置' : page==='pure'?'PURE TOURNAMENT / 纯净锦标赛':'RECOVERY / 读取存档'}</span>
      {page !== 'home' && <button className="text-button v2-back" onClick={() => setPage('home')}>← 返回主菜单</button>}
      {page === 'home' ? <><h2>再次进入黑箱。</h2><nav className="v2-menu-actions" aria-label="初始主菜单">
        <button className="v2-menu-button primary" disabled={!auto} onClick={() => onLoad('autosave')}><b>继续游戏</b><small>{auto ? `${slots.autosave?.snapshot.season.config?.playMode === 'pure' ? '纯净锦标赛 · ' : ''}${SEASON_MODE_LABELS[auto.mode]} · ${autoBackground?.title??'品相待核'} · Day ${auto.day} · ${DIFFICULTY_LABELS[auto.difficulty]}${auto.terminal ? ' · 终局归档' : ''}` : '尚无自动存档'}</small></button>
        <button className="v2-menu-button" onClick={() => setPage('new')}><b>开始新赛季</b><small>选择赛制与难度，查看入库履历。</small></button>
        <button className="v2-menu-button" onClick={() => setPage('load')}><b>读取存档</b><small>1 个自动槽与 3 个手动槽。</small></button>
        <button className="v2-menu-button" onClick={onPractice}><b>全游戏练习室</b><small>单独体验当前开放的主赛与淘汰赛。</small></button>
        <button className="v2-menu-button" onClick={onCollection}><b>黑箱档案与图鉴</b><small>查阅永久收集、参赛者档案与徽章。</small></button>
      </nav><section className="m6-pure-menu" aria-label="纯粹博弈模式"><h3>纯粹博弈模式 {pureUnlocked?' / 已解锁':' / 待解锁'}</h3><p className="v2-help">{pureUnlocked?'保留规则，跳过过场。普通赛季与无尽进度各自保存。':'达成任意冠军结局后永久开放。'}</p><div className="v2-menu-actions"><button className="v2-menu-button" disabled={!pureUnlocked} onClick={()=>setPage('pure')}><b>纯净锦标赛</b><small>3日／5日、难度与词条自选。{pureStats.runs>0?`战绩 ${pureStats.wins}/${pureStats.runs} 冠军 · 最高积分 ${pureStats.bestScore}`:'建立你的锦标赛战绩。'}</small></button><button className="v2-menu-button" disabled={!pureUnlocked} onClick={onEndless}><b>无尽死斗</b><small>主赛与1v1轮换，失败即止，争夺生还纪录。</small></button><button className="v2-menu-button" disabled={!pureUnlocked} onClick={onCustom}><b>自定义擂台</b><small>在册项目任选，指定对手性格与兼容规则。</small></button></div></section><HonorShowcase compact/>{debugUnlocked&&<button className="button m6-debug-unlock" onClick={()=>useProgressStore.getState().setPureUnlocked(!pureUnlocked)}>调试：{pureUnlocked?'锁定':'解锁'}纯粹博弈模式</button>}<p className="v2-help">协议已待命。每一次落笔，都有人记账。</p></>
        : page === 'new'||page==='pure' ? <><h2>{page==='pure'?'纯粹博弈':'赛季登记'}</h2><fieldset className="v2-config-field"><legend>赛季模式</legend>{(['grand_5d', 'compact_3d'] as const).map((value) => <button key={value} className={`v2-choice ${mode === value ? 'selected' : ''}`} aria-pressed={mode === value} onClick={() => setMode(value)}><b>{SEASON_MODE_LABELS[value]}</b><small>{value === 'grand_5d' ? '八份债务，五日清算；主赛轮换，最终只留一人。' : '六名参赛者，三日清算；席位更少，退路更短。'}</small></button>)}</fieldset>
          <fieldset className="v2-config-field"><legend>难度</legend><div className="v2-difficulties">{(['rookie', 'pro', 'god'] as const).map((value) => <button key={value} className={`v2-choice ${difficulty === value ? 'selected' : ''}`} aria-pressed={difficulty === value} onClick={() => {setDifficulty(value);setModifiers(value!=='rookie');}}>{DIFFICULTY_LABELS[value]}</button>)}</div><p className="v2-help">{difficulty === 'rookie' ? '对手尚有破绽，规则提示随行；竞拍初始35筹码。' : difficulty === 'pro' ? '报价与旧约都会被记住；竞拍初始30筹码。' : '习惯会被看穿，领先者易受围攻；竞拍初始27筹码，仅保留铁人自动记录。'}</p><p className="v2-ironman-note">{level.ironman ? '铁人协议：每步落笔即归档，牌序锁定，不留手动分岔记录。' : '可在安全决策时保存到 3 个手动槽。重读同一记录，也不会换来另一副牌。'}</p></fieldset>
          <label className="v2-help"><input type="checkbox" checked={modifiers} onChange={e=>setModifiers(e.target.checked)}/> 开启附加规则（每场至多一条）</label>
          {difficulty==='rookie'&&<p className="v2-help">菜鸟级按原章程入场；主动加条款时只采用轻度限制。</p>}
          {pureUnlocked&&<label className="v2-help"><input type="checkbox" aria-label="跳过剧情演出" checked={page==='pure'||skipStory} disabled={page==='pure'} onChange={e=>setSkipStory(e.target.checked)}/> 跳过剧情演出（保留谈判、情报与结算）</label>}
          {auto && <p className="v2-help">新赛季会覆盖自动槽；原有手动槽与永久收集保留。</p>}<button className="button primary v2-start" onClick={() => onStart(mode, difficulty,modifiers,{skipStory:page==='pure'||pureUnlocked&&skipStory,pure:page==='pure'})}>登记品相 →</button></>
          : <><h2>恢复观测记录。</h2><SaveSlots onLoad={onLoad} /></>}
    </section></div>;
}
