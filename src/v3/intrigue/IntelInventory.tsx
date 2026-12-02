import {useState} from 'react';
import type {SeasonState} from '../../types/season';
import {readCampaignIntrigue} from './campaign';
import {intelRecipientAffinity,type IntelAction,type IntelCommand} from './intel';
import {playSfx} from '../../utils/sfx';
import {requestAmbientMoment} from '../presentation/atmosphere';

export default function IntelInventory({season,onUse,initialSelection=''}:{season:SeasonState;onUse:(action:IntelAction)=>void;initialSelection?:string}) {
  const intel=readCampaignIntrigue(season.intrigue).intel,held=intel.chips.filter(c=>!c.consumed);
  const [selection,setSelection]=useState(initialSelection),[recipient,setRecipient]=useState(''),[vote,setVote]=useState<'A'|'B'>('A'),[lane,setLane]=useState(0),[symbol,setSymbol]=useState<'+'|'-'|'×'|'÷'>('×'),[gift,setGift]=useState(false);
  const chip=intel.chips.find(c=>c.id===selection)??held[0]??intel.chips[0],human=season.players.find(p=>p.isHuman)!;
  const game=season.mainSchedule?.[season.day-1]??(season.day===2?'minorityGame':'blindAuction');
  const candidates=season.players.filter(p=>!p.isHuman&&p.isAlive&&p.id!==chip?.targetActorId).sort((a,b)=>intelRecipientAffinity(chip?.targetActorId??'',b.id)-intelRecipientAffinity(chip?.targetActorId??'',a.id));
  const receiver=candidates.find(p=>p.id===recipient)?.id??candidates[0]?.id??'';
  const canUse=season.phase==='PRE_MATCH_SOCIAL'&&!season.m2?.pendingNegotiationId&&!chip?.consumed&&season.players.some(p=>p.id===chip?.targetActorId&&p.isAlive);
  const command:IntelCommand=(game==='minorityGame'||game==='auditLedger')?{kind:vote==='A'?'VOTE_A':'VOTE_B'}:game==='commonsPlunder'?{kind:'BUILD'}:(game==='goldenMean'||game==='uniqueMinimum')?{kind:'LOW_NUMBER'}:game==='darkHorseRace'?{kind:'PUSH_LANE',lane:lane as 0|1|2|3}:game==='silentContact'?{kind:'CONTACT_PLAYER'}:game==='formulaRush'?{kind:'YIELD_SYMBOL',symbol}:{kind:'YIELD_AUCTION'};
  const use=(action:IntelAction)=>{onUse(action);playSfx('click');requestAmbientMoment(`${season.sessionId}:intel:${action.chipId}`,'night_shadow',2400);};
  return <details className="intel-inventory"><summary>情报筹码 · {held.length} 张可用 / {intel.chips.length} 份秘密</summary>
    <p>软肋档案解锁后，每个秘密每赛季只发一张。三种路线共用这一张，使用后无法撤回。</p>
    {!chip?<p>尚无筹码。高信任交涉、真实交易、旁听异常聚集或夜间调查可获得软肋档案。</p>:<>
      <label>选择秘密<select aria-label="情报筹码" value={chip.id} onChange={e=>setSelection(e.target.value)}>{intel.chips.map(c=><option key={c.id} value={c.id}>{season.players.find(p=>p.id===c.targetActorId)?.name??c.targetActorId} · {c.status==='HELD'?'有效':c.status==='SEALED'?'已封存':'已消耗'}</option>)}</select></label>
      <article className="intel-physical-chip" data-status={chip.status}><small>INTEL / 第 {chip.acquiredDay} 天取得</small><h3>{chip.title}</h3><p>{chip.secretSummary}</p><strong>{chip.status==='HELD'?'有效 · 尚未出牌':chip.status==='SEALED'?'已封存 · 保密承诺已生效':'已消耗 · 本赛季不可再用'}</strong></article>
      <div className="intel-routes"><section><h4>私下勒索 / 强迫配合</h4><p>只约束本场主赛，脱离控制后记仇反噬。不会展示对手底牌。</p>
        {(game==='minorityGame'||game==='auditLedger')?<label>指定阵营<select aria-label="勒索投票阵营" value={vote} onChange={e=>setVote(e.target.value as 'A'|'B')}><option value="A">{game==='auditLedger'?'真账':'A'}</option><option value="B">{game==='auditLedger'?'假账':'B'}</option></select></label>:game==='darkHorseRace'?<label>指定赛道<select aria-label="勒索推马赛道" value={lane} onChange={e=>setLane(Number(e.target.value))}>{[0,1,2,3].map(i=><option key={i} value={i}>{i+1}号赛道</option>)}</select></label>:game==='formulaRush'?<label>让出符号<select aria-label="勒索让出符号" value={symbol} onChange={e=>setSymbol(e.target.value as typeof symbol)}>{['+','-','×','÷'].map(s=><option key={s}>{s}</option>)}</select></label>:<p>指令：{game==='commonsPlunder'?'本场优先共筑，不得掠夺':game==='goldenMean'?'提交低位数字 0':game==='uniqueMinimum'?'在合法候选中锁定较小数字':game==='silentContact'?'优先接受／邀约玩家接触':game==='smuggling'?'担任稽查官时履行本场放行指令':'主动让标，出价 0'}。</p>}
        <button className="button" disabled={!canUse} onClick={()=>use({kind:'blackmail',chipId:chip.id,command})}>亮出黑料 · 私下勒索</button></section>
        <section><h4>雪中送炭 / 保密承诺</h4><p>封存秘密，建立持续至本赛季结束的忠诚与掩护倾向。</p><label><input type="checkbox" checked={gift} disabled={!human.pieces.length} onChange={e=>setGift(e.target.checked)}/>同时转赠 1 匹斯（现有 {human.pieces.length}）</label><button className="button" disabled={!canUse||(gift&&!human.pieces.length)} onClick={()=>use({kind:'protect',chipId:chip.id,gift})}>封存黑料 · 雪中送炭</button></section>
        <section><h4>借刀杀人 / 第三方施压</h4><p>定向递交秘密，改变收件人对目标的敌意。极小概率暴露消息源。</p><label>秘密收件人<select aria-label="情报收件人" value={receiver} onChange={e=>setRecipient(e.target.value)}>{candidates.map(p=><option key={p.id} value={p.id}>{p.name}{intelRecipientAffinity(chip.targetActorId,p.id)>1?' · 立场契合':''}</option>)}</select></label><button className="button" disabled={!canUse||!receiver} onClick={()=>use({kind:'frame',chipId:chip.id,recipientId:receiver})}>私递黑料 · 借刀杀人</button></section></div>
    </>}
    {intel.records.length>0&&<div className="intel-receipts"><h4>本赛季使用／封存记录</h4>{intel.records.map(r=><p key={r.id}>Day {r.day} · {season.players.find(p=>p.id===r.targetActorId)?.name} · {r.mode==='protect'?'保密封存':r.mode==='frame'?'秘密转递':'勒索指令'}{r.sourceExposed?' · 来源已暴露':''}</p>)}</div>}
  </details>;
}
