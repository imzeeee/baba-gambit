import { adjustRelationship, attachContract, getVisibleContracts, syncPlayerMemories } from '../ai/relationships';
import type { SeasonState } from '../types/season';
import type { SecretContract } from '../types/social';
import { isMysteryRun } from './coldroomMystery';

export type MysterySocialAction = 'show' | 'gift';

/** Roaming validates proximity before projecting the same room context as the classic hall. */
export function mysterySocial(s: SeasonState, id: string, action: MysterySocialAction): SeasonState {
  const { m2, mystery: m } = s;
  if (!isMysteryRun(s) || !s.config || !m || m.decision || s.phase !== 'PRE_MATCH_SOCIAL'
    || !Number.isInteger(s.actionPoints) || s.actionPoints < 1 || m2?.day !== s.day
    || !m2.currentRoomId || m2.locations[id] !== m2.currentRoomId || m2.pendingNegotiationId) return s;
  const me = s.players.find(p => p.isHuman && p.isAlive);
  const target = s.players.find(p => p.id === id && !p.isHuman && p.isAlive);
  if (!me || !target || !s.relationships[id]?.[me.id] || !s.relationships[me.id]?.[id]) return s;

  let { players, relationships, contracts } = s;
  const mystery = { ...m };
  const { loyalty, vengeance, logic } = target.personality;
  let line: string;
  if (action === 'gift') {
    const piece = me.pieces[0];
    if (!m.keys.includes('KEY_PRICE') || m.giftedTo.includes(id) || !piece) return s;
    // Transfer the original counter, including its glyph and rotation. No award or new piece.
    players = players.map(p => p.id === me.id ? { ...p, pieces: p.pieces.slice(1) }
      : p.id === id ? { ...p, pieces: [...p.pieces, piece] } : p);
    const wary = logic >= .8;
    relationships = adjustRelationship(relationships, id, me.id,
      wary ? { trust: -3, grudge: 8 } : { trust: 10, grudge: -3 });
    mystery.giftedTo = [...m.giftedTo, id];
    const value = target.pieces.length + 1;
    const first = players.every(p => !p.isAlive || p.pieces.length <= value);
    line = '收下 1 匹斯，身价升至 ' + value + '。' + (first ? '后厨在价目表头圈了号。' : '后厨添了一笔。')
      + (wary ? '“你把我的号往前挪了。”' : '“算我欠你一回。”');
  } else if (action === 'show') {
    if (!m.evidence.length || m.shownTo.includes(id)) return s;
    mystery.shownTo = [...m.shownTo, id];
    // Only use the public terms of today's pacts, never a sealed breach or intention.
    const pacts = getVisibleContracts(contracts, me.id).filter(c => c.dayCreated === s.day && c.members.includes(id));
    const allied = pacts.some(c => !c.isBroken);
    const offer = !pacts.length && loyalty >= .65 && loyalty > vengeance;
    if (offer) {
      const members = [me.id, id].sort() as [string, string];
      const pact: SecretContract = {
        id: `contract-${s.day}-${members.join('-')}-SHARE_INFO`, members,
        dayCreated: s.day, scope: 'SHARE_INFO', isBroken: false, plannedBetrayerIds: [],
      };
      contracts = [...contracts, pact];
      relationships = attachContract(relationships, pact);
    }
    if (allied || offer) {
      mystery.sharedWith ??= id;
      relationships = adjustRelationship(relationships, id, me.id, { trust: 16, grudge: -6 });
      line = (offer ? '签下今日情报同盟。' : '按约收下口信。') + '“后厨拿咱们当菜点。再有消息，彼此通个气。”';
    } else if (vengeance >= .75 || pacts.length) {
      relationships = adjustRelationship(relationships, id, me.id, { trust: -8, grudge: 16 });
      line = '推回证物。“拿这东西吓我？这笔账我记着。”';
    } else {
      relationships = adjustRelationship(relationships, id, me.id, { trust: logic >= .8 ? 9 : 4 });
      line = logic >= .8 ? '抄下了编号。“我去对菜单，先别声张。”' : '扫了一眼。“我信一半。别往我身上贴。”';
    }
  } else return s;
  return {
    ...s, players: syncPlayerMemories(players, relationships), relationships, contracts, mystery,
    m2: { ...m2, interactionCount: m2.interactionCount + 1 },
    actionPoints: s.actionPoints - 1, log: [...s.log, '场外交涉 · ' + target.name + line],
  };
}
