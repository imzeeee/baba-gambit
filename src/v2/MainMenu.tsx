import { useState } from 'react';
import { useSaveStore } from '../store/useSaveStore';
import { DIFFICULTY_LABELS, SEASON_MODE_LABELS, type DifficultyLevel, type SeasonMode } from './types';
import type { SaveSlotId } from './saves';
import { getDifficultyConfig } from './difficulty';
import {useProgressStore} from '../store/useProgressStore';
import HonorShowcase from '../m6/HonorShowcase';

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
  return <div className="v2-save-slots"><p className="v2-help">自动槽跟随当前赛季更新。手动槽允许保留不同策略的进度，随机种子与局面一同保存。</p>
    {(['autosave', 'slot_1', 'slot_2', 'slot_3'] as const).map((id, index) => {
      const meta = slots[id]?.meta;
      return <article key={id} className={`v2-save-card ${meta?.ironmanLocked ? 'ironman' : ''}`}>
        <header><h3>{index ? `手动槽 ${index}` : '自动存档'}</h3><span>{meta?.ironmanLocked ? '铁人锁定' : meta ? '可读取' : '空槽位'}</span></header>
        {meta ? <><b>{slots[id]?.snapshot.season.config?.playMode === 'pure' ? '纯净锦标赛 · ' : ''}{SEASON_MODE_LABELS[meta.mode]} · {DIFFICULTY_LABELS[meta.difficulty]}</b><div className="v2-save-facts"><span>Day {meta.day} · {PHASES[meta.phase] ?? meta.phase}</span><span>存活 {meta.aliveCount} 人</span><span>匹斯 ◇ {meta.playerPieces}</span></div><time>{new Date(meta.savedAt).toLocaleString('zh-CN', {hour12: false})}</time></> : <p>尚未记录赛季。</p>}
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
  const level = getDifficultyConfig(difficulty);
  return <div className="v2-menu"><aside className="v2-menu-cover"><span className="section-label">DEBT CLEARANCE / 第 008 号协议</span><div className="v2-menu-mark" aria-hidden="true"><i /><i /></div><h1>黑箱豁免协议</h1><p className="v2-menu-en">BLACKBOX PROTOCOL</p><p>你欠下的，远不止一笔债。</p><div className="v2-contract-stamp">资产冻结<br /><b>等待签署</b></div><small>八份债务，一份豁免。<br />每一条规则，都有它的代价。</small></aside>
    <section className="v2-menu-panel"><span className="section-label">{page === 'home' ? 'TERMINAL / 主菜单' : page === 'new' ? 'NEW CONTRACT / 赛季配置' : page==='pure'?'PURE TOURNAMENT / 纯净锦标赛':'RECOVERY / 读取存档'}</span>
      {page !== 'home' && <button className="text-button v2-back" onClick={() => setPage('home')}>← 返回主菜单</button>}
      {page === 'home' ? <><h2>再次进入黑箱。</h2><nav className="v2-menu-actions" aria-label="初始主菜单">
        <button className="v2-menu-button primary" disabled={!auto} onClick={() => onLoad('autosave')}><b>继续游戏</b><small>{auto ? `${slots.autosave?.snapshot.season.config?.playMode === 'pure' ? '纯净锦标赛 · ' : ''}${SEASON_MODE_LABELS[auto.mode]} · Day ${auto.day} · ${DIFFICULTY_LABELS[auto.difficulty]}${auto.terminal ? ' · 终局归档' : ''}` : '尚无自动存档'}</small></button>
        <button className="v2-menu-button" onClick={() => setPage('new')}><b>开始新赛季</b><small>选择赛制与难度，签署一份新的协议。</small></button>
        <button className="v2-menu-button" onClick={() => setPage('load')}><b>读取存档</b><small>1 个自动槽与 3 个手动槽。</small></button>
        <button className="v2-menu-button" onClick={onPractice}><b>全游戏练习室</b><small>单独体验当前开放的主赛与淘汰赛。</small></button>
        <button className="v2-menu-button" onClick={onCollection}><b>黑箱档案与图鉴</b><small>查阅永久收集、参赛者档案与徽章。</small></button>
      </nav><section className="m6-pure-menu" aria-label="纯粹博弈模式"><h3>纯粹博弈模式 {pureUnlocked?' / 已解锁':' / 待解锁'}</h3><p className="v2-help">{pureUnlocked?'保留规则，跳过过场。普通赛季与无尽进度各自保存。':'达成任意冠军结局后永久开放。'}</p><div className="v2-menu-actions"><button className="v2-menu-button" disabled={!pureUnlocked} onClick={()=>setPage('pure')}><b>纯净锦标赛</b><small>3日／5日、难度与词条自选。{pureStats.runs>0?`战绩 ${pureStats.wins}/${pureStats.runs} 冠军 · 最高积分 ${pureStats.bestScore}`:'建立你的锦标赛战绩。'}</small></button><button className="v2-menu-button" disabled={!pureUnlocked} onClick={onEndless}><b>无尽死斗</b><small>主赛与1v1轮换，失败即止，冲击本地连胜榜。</small></button><button className="v2-menu-button" disabled={!pureUnlocked} onClick={onCustom}><b>自定义擂台</b><small>14款任选，指定对手性格与兼容规则。</small></button></div></section><HonorShowcase compact/>{debugUnlocked&&<button className="button m6-debug-unlock" onClick={()=>useProgressStore.getState().setPureUnlocked(!pureUnlocked)}>调试：{pureUnlocked?'锁定':'解锁'}纯粹博弈模式</button>}<p className="v2-help">所有决策在本机计算。无需登录，不调用外部 AI。</p></>
        : page === 'new'||page==='pure' ? <><h2>{page==='pure'?'只留博弈。':'选择你的协议。'}</h2><fieldset className="v2-config-field"><legend>赛季模式</legend>{(['grand_5d', 'compact_3d'] as const).map((value) => <button key={value} className={`v2-choice ${mode === value ? 'selected' : ''}`} aria-pressed={mode === value} onClick={() => setMode(value)}><b>{SEASON_MODE_LABELS[value]}</b><small>{value === 'grand_5d' ? '主线默认 · 8 人，5 天，轮换主赛后决赛收束。' : '经典紧凑 · 6 人，3 天，保留原版规则节奏。'}</small></button>)}</fieldset>
          <fieldset className="v2-config-field"><legend>难度</legend><div className="v2-difficulties">{(['rookie', 'pro', 'god'] as const).map((value) => <button key={value} className={`v2-choice ${difficulty === value ? 'selected' : ''}`} aria-pressed={difficulty === value} onClick={() => {setDifficulty(value);setModifiers(value!=='rookie');}}>{DIFFICULTY_LABELS[value]}</button>)}</div><p className="v2-help">{difficulty === 'rookie' ? '一阶即时收益、较高决策噪声与规则提示；竞拍初始 35 筹码。' : difficulty === 'pro' ? '二阶历史推理，原版默认强度；竞拍初始 30 筹码。' : '三阶画像反制与领先者围剿；竞拍初始 27 筹码，只使用铁人自动槽。'}</p><p className="v2-ironman-note">{level.ironman ? '铁人协议：关键决策自动覆盖，随机种子锁定，禁止手动多槽复制。' : '可在安全决策时保存到 3 个手动槽。重读不会重抽同一种子下的随机序列。'}</p></fieldset>
          <label className="v2-help"><input type="checkbox" checked={modifiers} onChange={e=>setModifiers(e.target.checked)}/> 开启兼容规则词条（每场确定性抽取0–1条）</label>
          {difficulty==='rookie'&&<p className="v2-help">菜鸟默认不挂词条；主动开启时只抽轻度规则。</p>}
          {pureUnlocked&&<label className="v2-help"><input type="checkbox" aria-label="跳过剧情演出" checked={page==='pure'||skipStory} disabled={page==='pure'} onChange={e=>setSkipStory(e.target.checked)}/> 跳过剧情演出（保留谈判、情报与结算）</label>}
          {auto && <p className="v2-help">新赛季会覆盖自动槽；原有手动槽与永久收集保留。</p>}<button className="button primary v2-start" onClick={() => onStart(mode, difficulty,modifiers,{skipStory:page==='pure'||pureUnlocked&&skipStory,pure:page==='pure'})}>签署协议，开始赛季</button></>
          : <><h2>恢复观测记录。</h2><SaveSlots onLoad={onLoad} /></>}
    </section></div>;
}
