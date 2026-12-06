import {useProgressStore} from '../store/useProgressStore';
import {HONORS,getHonorFrameClass} from './progression';
import './honors.css';

export default function HonorShowcase({compact=false}:{compact?:boolean}) {
  const progress=useProgressStore(),{pureStats}=progress;
  return <section className={`m6-honors ${compact?'m6-honors-compact':''} ${getHonorFrameClass(progress.honors)}`} aria-label="永久荣誉与纯净战绩">
    <div className="section-label">CAREER / 永久荣誉</div>
    <div className="m6-honor-grid">{HONORS.map(h=>{const earned=progress.honors[h.id],hidden=h.id==='true_clear'&&!earned,name=hidden?'未知协议':h.name,description=hidden?'尚未发现的荣誉':h.description;return <article key={h.id} className={`m6-honor ${earned?'earned':''}`} aria-label={`${name}，${earned?'已获得':'未解锁'}`} data-game-tooltip="mode.honor" tabIndex={0} aria-description={description}><b aria-hidden="true">{earned?h.symbol:'▧'}</b><span>{name}<small>{earned?'已获得':description}</small></span></article>;})}</div>
    <p className="m6-pure-record">纯净锦标赛：{pureStats.runs} 局 / {pureStats.wins} 冠军 · 胜率 {pureStats.runs?Math.round(pureStats.wins/pureStats.runs*100):0}% · 最高积分 {pureStats.bestScore}<br/>无尽最高连胜：{progress.bestEndlessStreak}</p>
    {!compact&&<p className="v2-help">锦标赛积分＝冠军100分＋每个存活常规日10分＋剩余匹斯。荣誉与纪录跨周目保留，读取旧赛季不会撤回。</p>}
    {progress.notice&&<p role="status" className="v2-help">{progress.notice}</p>}
  </section>;
}
