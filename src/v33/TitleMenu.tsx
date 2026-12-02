import {useEffect,type ReactNode} from 'react';
import TitleArt from './TitleArt';
import {titleContinueSummary,type ContinueTitleMeta} from './menuData';

export interface TitleMenuProps {
  canContinue:boolean;continueMeta?:ContinueTitleMeta;reducedMotion?:boolean;audio?:ReactNode;
  onContinue:()=>void;onNew:()=>void;onSaves:()=>void;onModes:()=>void;onArchives:()=>void;onSettings:()=>void;
}
export default function TitleMenu({canContinue,continueMeta,reducedMotion=false,audio,onContinue,onNew,onSaves,onModes,onArchives,onSettings}:TitleMenuProps){
  useEffect(()=>{
    const body=document.body,html=document.documentElement,bodyHad=body.classList.contains('v33-title-active'),htmlHad=html.classList.contains('v33-title-active');
    body.classList.add('v33-title-active');html.classList.add('v33-title-active');
    return()=>{if(!bodyHad)body.classList.remove('v33-title-active');if(!htmlHad)html.classList.remove('v33-title-active');};
  },[]);
  return <section className="v33-title-screen v2-menu" aria-label="东区三号冷库启动封面" data-reduced-motion={reducedMotion}>
    <TitleArt/>
    <header className="v33-title-tools"><div className="v33-title-audio">{audio}</div><button className="v33-title-icon" aria-label="设置" onClick={onSettings}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3h8l1 4 4 1v8l-4 1-1 4H8l-1-4-4-1V8l4-1Z"/><path d="M9 9h6v6H9z"/></svg></button></header>
    <div className="v33-title-content"><header className="v33-title-brand"><p className="v33-title-location">东区 · 三号冷库</p><h1>黑箱<span>豁免协议</span></h1><p className="v33-title-subtitle">BLACKBOX PROTOCOL</p><div className="v33-title-case"><i/>清算编号 NO.07 <span>¥2,400,000</span></div></header>
      <nav className="v33-title-navigation" aria-label="主菜单">
        <button data-title-action="continue" className={canContinue?'v33-title-primary':''} disabled={!canContinue} onClick={onContinue}><span className="v33-title-order">01</span><span className="v33-title-action"><b>继续清算</b><small>{titleContinueSummary(continueMeta)}</small></span><span className="v33-title-arrow" aria-hidden="true">→</span></button>
        <button data-title-action="new" onClick={onNew}><span className="v33-title-order">02</span><span className="v33-title-action"><b>开始新局</b><small>核对经历，确认清算期限</small></span><span className="v33-title-arrow" aria-hidden="true">→</span></button>
        <button data-title-action="saves" onClick={onSaves}><span className="v33-title-order">03</span><span className="v33-title-action"><b>读取存档</b><small>查阅三份留存记录</small></span><span className="v33-title-arrow" aria-hidden="true">→</span></button>
        <button data-title-action="modes" onClick={onModes}><span className="v33-title-order">04</span><span className="v33-title-action"><b>纯玩模式</b><small>锦标赛 · 死斗 · 擂台 · 练习</small></span><span className="v33-title-arrow" aria-hidden="true">→</span></button>
        <button data-title-action="archives" onClick={onArchives}><span className="v33-title-order">05</span><span className="v33-title-action"><b>黑箱档案</b><small>查案实录与参赛人员卷宗</small></span><span className="v33-title-arrow" aria-hidden="true">→</span></button>
      </nav>
    </div>
    <p className="v33-title-bottom">标的待核销 <span>·</span> 通讯设备已封存</p>
    <button className="version-trigger v33-title-version" data-version-trigger aria-label="版本 v3.4.1">3.4.1</button>
  </section>;
}
