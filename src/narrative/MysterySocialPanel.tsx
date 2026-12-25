import { useRef, useState } from 'react';
import { useSeasonStore } from '../store/useSeasonStore';
import type { SeasonState } from '../types/season';
import { playSfx } from '../utils/sfx';
import { isMysteryRun } from './coldroomMystery';
import { TRAP_PROMPTS } from './judasRoster';
import { availableTraps, minimumGiftToLead, physicalEvidence, type MysterySocialAction } from './mysterySocial';

if (typeof document !== 'undefined') void import('./mysterySocial.css');

export function hasMysteryOffers(s: SeasonState) {
  return isMysteryRun(s) && !!s.mystery && !s.mystery.decision &&
    (physicalEvidence(s).length>0 || s.mystery.keys.includes('KEY_PRICE') || availableTraps(s).length>0);
}

export default function MysterySocialPanel({ season, targetId, roam = false }: {
  season: SeasonState; targetId: string; roam?: boolean;
}) {
  const [offer, setOffer] = useState({id:targetId,amount:1});
  const receiptRef = useRef<HTMLOutputElement>(null);
  const m = season.mystery;
  const target = season.players.find(p => p.id === targetId && p.isAlive && !p.isHuman);
  const me = season.players.find(p => p.isHuman && p.isAlive);
  if (!m || !target || !me || !hasMysteryOffers(season)) return null;
  const blocked = season.phase !== 'PRE_MATCH_SOCIAL' ? '只限赛前' :
    season.m2?.pendingNegotiationId ? '先回应反条件' : season.actionPoints < 1 ? '行动点不足' : '';
  const show = m.shownTo.includes(targetId) ? '已出示' : blocked;
  const gift = m.giftedTo.includes(targetId) ? '已转赠' : blocked || (!me.pieces.length ? '匹斯不足' : '');
  const evidence = physicalEvidence(season).join('、');
  const traps = availableTraps(season);
  const canGift = m.keys.includes('KEY_PRICE');
  const limit = me.pieces.length;
  const amount = offer.id === targetId ? Math.min(limit,offer.amount) : 1;
  const pick = (amount:number) => setOffer({id:targetId,amount});
  const lead = minimumGiftToLead(season,targetId);
  const act = (action: MysterySocialAction) => {
    const {mysterySocial, season:before} = useSeasonStore.getState();
    mysterySocial(targetId, action, roam);
    const after = useSeasonStore.getState().season;
    if (after.actionPoints === before.actionPoints) return;
    if (typeof action === 'object' && action.kind === 'trap' && after.judas?.statements.at(-1)?.mark === '?')
      playSfx('pencil');
    requestAnimationFrame(() => receiptRef.current?.scrollIntoView({block:'nearest'}));
  };
  const receipt = season.log.at(-1);
  return <section className="mystery-social" aria-label="场外交涉">
    <header>场外交涉 <small>每样只找同一位谈一次</small></header>
    {receipt?.startsWith('场外交涉 · ' + target.name) && <output role="status" ref={receiptRef}>{receipt}</output>}
    {traps.length>0 && <div className="mystery-traps">
      {traps.map(trap=>{
        const used=season.judas?.statements.some(q=>q.actorId===targetId && q.trap===trap);
        return <button key={trap} type="button" data-trap={trap} disabled={!!blocked || used}
          onClick={()=>act({kind:'trap',trap})}>
          设套试探 {trap} · {used?'已问过':blocked || '1 AP'}
          <small>“{TRAP_PROMPTS[trap]}”</small>
        </button>;
      })}
    </div>}
    {(evidence || canGift) && <div className="mystery-social-actions">
      {evidence && <button type="button" data-offer="show" disabled={!!show} onClick={() => act('show')}>
        亮出证物 · {show || '1 AP'}
        <small>{evidence}。有人会结盟，有人会记仇。</small>
      </button>}
      {canGift && <button type="button" data-offer="gift" disabled={!!gift} onClick={() => act({kind:'gift',amount})}>
        场外转赠匹斯 · {gift || '1 AP / ◇'+amount}
        <small>{gift ? '后厨按价点名。' : '你余 '+(limit-amount)+' 枚，'+target.name+' 升至 '+(target.pieces.length+amount)+' 枚。'}</small>
      </button>}
    </div>}
    {canGift && !gift && limit>1 && <div className="mystery-gift-strip" role="group" aria-label="调整转赠数量">
      <button type="button" aria-label="少送一枚" disabled={amount<=1} onClick={()=>pick(amount-1)}>−</button>
      <span>送 {amount} 枚</span>
      <button type="button" data-gift-plus aria-label="多送一枚" disabled={amount>=limit} onClick={()=>pick(amount+1)}>＋</button>
      {lead!==undefined && <button type="button" data-gift-top onClick={()=>pick(lead)}>选 {lead} 枚抬到第一</button>}
    </div>}
  </section>;
}
