import {listMainMetadata,listDeathMetadata} from '../minigames/catalog';
import {useState} from 'react';
import {useProgressStore} from '../store/useProgressStore';
import {DIFFICULTY_LABELS,SEASON_MODE_LABELS,type DifficultyLevel,type SeasonMode} from '../v2/types';

export default function PureMenu({onPractice,onEndless,onCustom,onTournament}:{onPractice:()=>void;onEndless:()=>void;onCustom:()=>void;onTournament:(mode:SeasonMode,difficulty:DifficultyLevel,modifiers:boolean)=>void}){
  const unlocked=useProgressStore(s=>s.pureUnlocked),[tournament,setTournament]=useState(false),[mode,setMode]=useState<SeasonMode>('grand_5d'),[difficulty,setDifficulty]=useState<DifficultyLevel>('pro'),[modifiers,setModifiers]=useState(true);
  return <div className="v33-pure-menu"><p>{unlocked?'保留谈判与规则，直接开始下一场清算。':'练习室随时开放。取得一次冠军后，开放其余清算方式。'}</p><div className="v33-mode-grid"><button className="v2-menu-button" disabled={!unlocked} onClick={()=>setTournament(true)}><b>纯净锦标赛</b><small>自选三日／五日与难度</small></button><button className="v2-menu-button" disabled={!unlocked} onClick={onEndless}><b>无尽死斗</b><small>连续晋级，直到最后一局</small></button><button className="v2-menu-button" disabled={!unlocked} onClick={onCustom}><b>自定义擂台</b><small>指定项目、对手与附加条款</small></button><button className="v2-menu-button" onClick={onPractice}><b>全游戏练习室</b><small>{listMainMetadata().length}项主赛与{listDeathMetadata().length}项淘汰赛</small></button></div>
    {tournament&&<section className="v33-tournament-config"><h3>纯净锦标赛</h3><label>清算期限<select aria-label="锦标赛赛制" value={mode} onChange={e=>setMode(e.target.value as SeasonMode)}>{Object.entries(SEASON_MODE_LABELS).map(([id,text])=><option key={id} value={id}>{text}</option>)}</select></label><label>难度<select aria-label="锦标赛难度" value={difficulty} onChange={e=>setDifficulty(e.target.value as DifficultyLevel)}>{Object.entries(DIFFICULTY_LABELS).map(([id,text])=><option key={id} value={id}>{text}</option>)}</select></label><label><input type="checkbox" checked={modifiers} onChange={e=>setModifiers(e.target.checked)}/>开启附加规则</label><button className="button primary" onClick={()=>onTournament(mode,difficulty,modifiers)}>确认入场</button></section>}
  </div>;
}
