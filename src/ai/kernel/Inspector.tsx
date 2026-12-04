import {useEffect,useState} from 'react';
import {getAiDecisionTraces,subscribeAiDecisionTraces} from './trace';
import {getBrainInspection,subscribeBrainInspection,profileMetrics} from './bridge';
import type {AiDecisionTrace,MetricName} from './types';
if(typeof document!=='undefined')void import('./inspector.css');
const labels:Record<MetricName,string>={bluffRate:'公开诈唬',aggressionRate:'主动进攻',betrayalRate:'背刺违约',conservatismRate:'保守止损',trapRate:'反杀设局'};
function PolicyTrace({trace}:{trace:AiDecisionTrace}){
 const search=trace.search;
 if(search)return <section className="cfr-policy" data-testid="ismcts-policy" data-engine-source="ismcts"><b data-testid="ismcts-source">ISMCTS 信息集搜索</b><small>{search.iterations} iters · {search.worlds} 个采样世界 · 深度 {search.maxDepth} · {search.elapsedMs.toFixed(2)} ms</small><div className="cfr-probabilities"><header><span>语义候选</span><span>访问 / 可用 · 估计收益</span></header>{search.top.map((row,i)=><p key={i} data-testid="ismcts-candidate"><span>{row.label}</span><span>{row.visits} / {row.availability} · {(row.winRate*100).toFixed(1)}%</span></p>)}</div></section>;
 const policy=trace.policy;if(!policy)return <small data-engine-source="utility">Utility+Softmax · 通用候选评分</small>;
 return <section className="cfr-policy" data-testid="cfr-policy" data-cfr-source={policy.source}>
  <b data-testid="cfr-source" data-engine-source={policy.source==='cfr'?'cfr':'utility'}>{policy.source==='cfr'?'CFR+ 纳什融合':'Utility+Softmax · Utility 兜底'}</b>
  <code data-testid="cfr-infoset">InfoSetKey · {policy.infoSetKey}</code>
  <small>脱敏索引；不展示私牌桶。{policy.fallback?`回退标记：${policy.fallback}`:`基线占比 ${(policy.anchor*100).toFixed(0)}%`}</small>
  {policy.final.length>0&&<div className="cfr-probabilities"><header><span>语义候选</span><span>纳什 → 最终</span></header>{policy.final.map((row,i)=><p key={i} data-testid="cfr-probability"><span>{row.label}</span><span>{policy.baseline.length?`${((policy.baseline[i]?.probability??0)*100).toFixed(1)}%`:'—'} → {(row.probability*100).toFixed(1)}%</span></p>)}</div>}
 </section>;
}
export default function BrainInspector(){
 const [revision,setRevision]=useState(0);
 useEffect(()=>{const update=()=>setRevision(v=>v+1),off=subscribeAiDecisionTraces(update),offProfile=subscribeBrainInspection(update);return()=>{off();offProfile();};},[]);
 const view=getBrainInspection(),metrics=profileMetrics(view.profile),traces=getAiDecisionTraces();
 return <section className="ai-inspector" aria-label="画像与决策" data-testid="ai-inspector" data-revision={revision}>
  <h3>决策透视</h3><p>仅公开事实 · 最近12次有效行为 · 样本 {metrics.sampleCount}</p>
  <div className="ai-metrics">{Object.entries(labels).map(([key,label])=><div key={key}><b>{label}</b><meter min="0" max="1" value={metrics[key as MetricName]}/><output data-ai-metric={key}>{metrics[key as MetricName].toFixed(3)}</output><small>n={metrics.metricSamples[key as MetricName]}</small></div>)}</div>
  <p>最近8条决策；牌面、报价与暗数不进入此记录。</p>
  <div className="ai-traces">{traces.length===0?<p>尚无本场决策。</p>:[...traces].reverse().map((t,i)=><article key={i} data-testid="ai-trace"><header><b>{t.npcName} · {t.gameId}</b><span>R{t.round} · {t.difficulty}{t.locked?' · 收紧锁定':''}</span></header>{t.candidates.map((c,n)=><p key={n}><span>{n+1}. {c.label}</span><span>效用 {c.finalScore.toFixed(2)} · {(c.probability*100).toFixed(1)}%</span></p>)}<PolicyTrace trace={t}/><small>{t.corrections.join(' / ')||'中性画像；仅性格加权'}</small></article>)}</div>
 </section>;
}
