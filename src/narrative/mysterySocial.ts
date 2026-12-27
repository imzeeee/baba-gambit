import { adjustRelationship, attachContract, getVisibleContracts, syncPlayerMemories } from '../ai/relationships';
import type { SeasonState } from '../types/season';
import type { SecretContract } from '../types/social';
import { hasTrapEvidence, isMysteryRun, questionSuspect } from './coldroomMystery';
import type { TrapId } from './judasRoster';

export type MysterySocialAction = 'show' | 'gift' | { kind:'gift'; amount:number } | { kind:'trap'; trap:TrapId };

export function physicalEvidence(s: SeasonState): string[] {
  const m=s.mystery;
  if (!m) return [];
  const items:string[] = m.evidence.map(item=>item==='scale'?'09 号秤底铁片':'带桌号的冠军照');
  if (m.keys.includes('KEY_MENU') && (m.collectedMenu || m.revisited.includes('egg_torn_menu'))) items.push('蓝色复写点菜单');
  return items;
}

export function availableTraps(s: SeasonState) {
  return s.judas?.judasId ? (['A','B','C'] as const).filter(trap=>hasTrapEvidence(s,trap)) : [];
}

/** Only the player's balance falls as the gift increases. Other living seats stay put. */
export function minimumGiftToLead(s:SeasonState, id:string):number | undefined {
  const me=s.players.find(p=>p.isHuman&&p.isAlive);
  const target=s.players.find(p=>p.id===id&&!p.isHuman&&p.isAlive);
  if (!me || !target) return;
  const others=Math.max(0,...s.players.filter(p=>!p.isHuman&&p.id!==id&&p.isAlive).map(p=>p.pieces.length));
  const total=target.pieces.length;
  if (total>Math.max(others,me.pieces.length)) return;
  const amount=Math.max(others-total+1,Math.floor((me.pieces.length-total)/2)+1);
  if (amount<=me.pieces.length) return amount;
}

/** Roaming validates proximity before projecting the same room context as the classic hall. */
export function mysterySocial(s: SeasonState, id: string, action: MysterySocialAction): SeasonState {
  const { m2, mystery: m } = s;
  if (!isMysteryRun(s) || !s.config || !m || m.decision || s.phase !== 'PRE_MATCH_SOCIAL'
    || !Number.isInteger(s.actionPoints) || s.actionPoints < 1 || m2?.day !== s.day
    || !m2.currentRoomId || m2.locations[id] !== m2.currentRoomId || m2.pendingNegotiationId) return s;
  const me = s.players.find(p => p.isHuman && p.isAlive);
  const target = s.players.find(p => p.id === id && !p.isHuman && p.isAlive);
  if (!me || !target || !s.relationships[id]?.[me.id] || !s.relationships[me.id]?.[id]) return s;

  if (typeof action === 'object' && action?.kind === 'trap') {
    // The case engine owns the AP charge and refuses duplicate or locked questions.
    const next=questionSuspect(s,id,action.trap);
    if (next===s) return s;
    const reply=next.judas!.statements.at(-1)!;
    return {...next,m2:{...m2,interactionCount:m2.interactionCount+1},
      log:[...s.log,'场外交涉 · '+target.name+'：“'+reply.quote+'”']};
  }
  let { players, relationships, contracts } = s;
  const mystery = { ...m };
  const { loyalty, vengeance, logic } = target.personality;
  let line: string;
  if (action === 'gift' || (typeof action === 'object' && action?.kind === 'gift')) {
    const amount = action === 'gift' ? 1 : action.amount;
    if (!m.keys.includes('KEY_PRICE') || m.giftedTo.includes(id) || !Number.isSafeInteger(amount)
      || amount < 1 || amount > me.pieces.length) return s;
    // Transfer original counters including their glyphs and rotations.
    players = players.map(p => p.id === me.id ? { ...p, pieces: p.pieces.slice(amount) }
      : p.id === id ? { ...p, pieces: [...p.pieces,...me.pieces.slice(0,amount)] } : p);
    const wary = logic >= .8;
    relationships = adjustRelationship(relationships, id, me.id,
      wary ? { trust: -3, grudge: 8 } : { trust: 10, grudge: -3 });
    mystery.giftedTo = [...m.giftedTo, id];
    const today=m.giftedToday?.day===s.day?m.giftedToday.ids:[];
    mystery.giftedToday={day:s.day,ids:[...today,id]};
    const value = target.pieces.length + amount;
    const first = players.every(p => p.id===id || !p.isAlive || p.pieces.length < value);
    line = '收下 '+amount+' 匹斯，身价升至 ' + value + '。' + (first ? '后厨在价目表头圈了号。' : '后厨添了一笔。')
      + (wary ? '“你把我的号往前挪了。”' : '“算我欠你一回。”');
  } else if (action === 'show') {
    if (!physicalEvidence(s).length || m.shownTo.includes(id)) return s;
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
      mystery.confidants = [...new Set([...(mystery.confidants??[]),id])];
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
