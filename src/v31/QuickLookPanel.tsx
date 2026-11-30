import {useEffect,useState} from 'react';
import BattleDrawer from './BattleDrawer';
import {getQuickLookCard} from './quicklookData';
import {quickLookPreferences,quickLookScope,type QuickLookStore} from './quicklook';

export interface QuickLookProps {gameId:string;matchId:string;scopeId?:string;open:boolean;onClose:()=>void;preferences?:QuickLookStore}
export default function QuickLook({gameId,matchId,scopeId,open,onClose,preferences=quickLookPreferences}:QuickLookProps){
  const [suppressRun,setSuppressRun]=useState(()=>preferences.getState().suppressedRuns.includes(quickLookScope(matchId,scopeId))),[suppressGlobal,setSuppressGlobal]=useState(()=>preferences.getState().suppressGlobal),card=getQuickLookCard(gameId);
  useEffect(()=>{if(!open)return;const saved=preferences.getState();setSuppressRun(saved.suppressedRuns.includes(quickLookScope(matchId,scopeId)));setSuppressGlobal(saved.suppressGlobal);},[open,matchId,scopeId,preferences]);
  if(!card)return null;
  const acknowledge=()=>{preferences.acknowledge(gameId,matchId,{scopeId,suppressRun,suppressGlobal});onClose();};
  return <BattleDrawer open={open} title={`${card.name} · 10秒速览`} kind="quicklook" onClose={acknowledge} className="quick-look-overlay">
    <div className="quick-look-cards" aria-label={`${card.name}三块图解`}>
      <section className="quick-look-goal"><span>目标</span><strong>{card.goal}</strong></section>
      <section className="quick-look-flow"><span>三步</span><ol>{card.steps.map((step,index)=><li key={step.icon}><b aria-hidden="true">{step.icon}</b><p>{step.text}</p>{index<2&&<i aria-hidden="true">→</i>}</li>)}</ol></section>
      <section className="quick-look-example"><span>例子</span><div className="quick-look-comparison"><b>{card.example.left}</b><i aria-hidden="true">vs</i><b>{card.example.right}</b></div><p>{card.example.outcome}</p></section>
    </div>
    <div className="quick-look-preferences"><label><input type="checkbox" checked={suppressRun} onChange={event=>setSuppressRun(event.target.checked)}/>本局不再自动弹出</label><label><input type="checkbox" checked={suppressGlobal} onChange={event=>setSuppressGlobal(event.target.checked)}/>全局不再自动弹出</label></div>
    <button className="button primary quick-look-understood" onClick={acknowledge}>我懂了</button>
  </BattleDrawer>;
}
