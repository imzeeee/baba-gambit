import { useSeasonStore } from '../store/useSeasonStore';
import type { SeasonState } from '../types/season';
import { isMysteryRun } from './coldroomMystery';
import type { MysterySocialAction } from './mysterySocial';

if (typeof document !== 'undefined') void import('./mysterySocial.css');

export function hasMysteryOffers(s: SeasonState) {
  return isMysteryRun(s) && !!s.mystery && !s.mystery.decision &&
    (s.mystery.evidence.length > 0 || s.mystery.keys.includes('KEY_PRICE'));
}

export default function MysterySocialPanel({ season, targetId, roam = false }: {
  season: SeasonState; targetId: string; roam?: boolean;
}) {
  const m = season.mystery;
  const target = season.players.find(p => p.id === targetId && p.isAlive && !p.isHuman);
  const me = season.players.find(p => p.isHuman && p.isAlive);
  if (!m || !target || !me || !hasMysteryOffers(season)) return null;
  const blocked = season.phase !== 'PRE_MATCH_SOCIAL' ? '只限赛前' :
    season.m2?.pendingNegotiationId ? '先回应反条件' : season.actionPoints < 1 ? '行动点不足' : '';
  const show = m.shownTo.includes(targetId) ? '已出示' : blocked;
  const gift = m.giftedTo.includes(targetId) ? '已转赠' : blocked || (!me.pieces.length ? '匹斯不足' : '');
  const evidence = m.evidence.map(item => item === 'scale' ? '秤盘铁片' : '带桌号的冠军照').join('、');
  const act = (action: MysterySocialAction) => useSeasonStore.getState().mysterySocial(targetId, action, roam);
  const receipt = season.log.at(-1);
  return <section className="mystery-social" aria-label="场外交涉">
    <header>场外交涉 <small>每项每人限一次</small></header>
    <div className="mystery-social-actions">
      {evidence && <button type="button" disabled={!!show} onClick={() => act('show')}>
        亮出证物 · {show || '1 AP'}
        <small>{evidence}。盟友可共享真相，旁人可能记仇。</small>
      </button>}
      {m.keys.includes('KEY_PRICE') && <button type="button" disabled={!!gift} onClick={() => act('gift')}>
        场外赠予匹斯 · {gift || '1 AP / ◇1'}
        <small>转赠一枚，抬高对方身价。后厨按价点名。</small>
      </button>}
    </div>
    {receipt?.startsWith('场外交涉 · ' + target.name) && <output role="status">{receipt}</output>}
  </section>;
}
