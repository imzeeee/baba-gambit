import {useEffect,type ReactNode} from 'react';
import TitleArt from './TitleArt';
import MasterSoundButton from '../components/MasterSoundButton';
import {titleContinueSummary,type ContinueTitleMeta} from './menuData';

export interface TitleMenuProps {
  canContinue:boolean;continueMeta?:ContinueTitleMeta;reducedMotion?:boolean;audio?:ReactNode;install?:ReactNode;challenge?:ReactNode;
  onContinue:()=>void;onNew:()=>void;onSaves:()=>void;onModes:()=>void;onArchives:()=>void;onSettings:()=>void;
}
export default function TitleMenu({canContinue,continueMeta,reducedMotion=false,audio,install,challenge,onContinue,onNew,onSaves,onModes,onArchives,onSettings}:TitleMenuProps){
  useEffect(()=>{
    const body=document.body,html=document.documentElement,bodyHad=body.classList.contains('v33-title-active'),htmlHad=html.classList.contains('v33-title-active');
    body.classList.add('v33-title-active');html.classList.add('v33-title-active');
    return()=>{if(!bodyHad)body.classList.remove('v33-title-active');if(!htmlHad)html.classList.remove('v33-title-active');};
  },[]);
  return <section className="v33-title-screen v2-menu" aria-label="特级食材筛选室启动封面" data-reduced-motion={reducedMotion}>
    <TitleArt/>
    <header className="v33-title-tools">{install}<MasterSoundButton/><div className="v33-title-audio">{audio}</div><button className="v33-title-icon" aria-label="设置" onClick={onSettings}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3h8l1 4 4 1v8l-4 1-1 4H8l-1-4-4-1V8l4-1Z"/><path d="M9 9h6v6H9z"/></svg></button></header>
    <div className="v33-title-content"><header className="v33-title-brand"><p className="v33-title-location">冷链封存区 · 今夜开席</p><h1>特级食材<span>筛选室</span></h1><p className="v33-title-subtitle">THE PRIME INGREDIENT</p><div className="v33-title-case"><i/>待筛选 NO.09 <span>黄皮土豆</span></div></header>
      {challenge}
      <nav className="v33-title-navigation" aria-label="主菜单">
        <button data-title-action="continue" className={canContinue?'v33-title-primary':''} disabled={!canContinue} onClick={onContinue}><span className="v33-title-order">01</span><span className="v33-title-action"><b>继续筛选</b><small>{continueMeta?titleContinueSummary(continueMeta):'暂无待续筛选记录'}</small></span><span className="v33-title-arrow" aria-hidden="true">→</span></button>
        <button data-title-action="new" onClick={onNew}><span className="v33-title-order">02</span><span className="v33-title-action"><b>开始新局</b><small>核对条码，登记生存手段</small></span><span className="v33-title-arrow" aria-hidden="true">→</span></button>
        <button data-title-action="saves" onClick={onSaves}><span className="v33-title-order">03</span><span className="v33-title-action"><b>读取存档</b><small>查阅三份留存记录</small></span><span className="v33-title-arrow" aria-hidden="true">→</span></button>
        <button data-title-action="modes" onClick={onModes}><span className="v33-title-order">04</span><span className="v33-title-action"><b>纯玩模式</b><small>锦标赛 · 死斗 · 擂台 · 练习</small></span><span className="v33-title-arrow" aria-hidden="true">→</span></button>
        <button data-title-action="archives" onClick={onArchives}><span className="v33-title-order">05</span><span className="v33-title-action"><b>冷库档案</b><small>筛选回执与食材观察记录</small></span><span className="v33-title-arrow" aria-hidden="true">→</span></button>
      </nav>
    </div>
    <p className="v33-title-bottom">{continueMeta?.revised?<strong style={{color:'#D99B38'}}>免粗烹排号已确认</strong>:'免烹登记尚未签发'} <span>·</span> 保持新鲜，等待叫号</p>
    <button className="version-trigger v33-title-version" data-version-trigger aria-label="版本 v5.1.0">5.1.0</button>
  </section>;
}
