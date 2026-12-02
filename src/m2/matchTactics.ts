import type { EmotionState, Player } from '../types/game';
import type { SecretContract } from '../types/social';
import type { RandomSource } from '../utils/rng';
import type { TableSignalFeedback, TableSignalKind } from './types';
import {publiclyAvailablePact} from '../v34m2/publicPacts';

export interface MatchSignalUi {
  used: number;
  feedback: TableSignalFeedback[];
  highlight: {id: string; speakerId: string; line: string; expression: EmotionState}[];
}
export const emptySignalUi = (): MatchSignalUi => ({used: 0, feedback: [], highlight: []});
const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const kinds = ['hold', 'switch', 'warn', 'name'];
const emotions = ['calm', 'smirk', 'sweat', 'tilt'];

/** Fail closed on a corrupt usage counter; never silently grant two more signals on reload. */
export function restoreSignalUi(raw: unknown): MatchSignalUi {
  if (raw === undefined) return emptySignalUi();
  if (!object(raw) || !Number.isInteger(raw.used) || Number(raw.used) < 0 || Number(raw.used) > 2
    || !Array.isArray(raw.feedback) || raw.feedback.length !== raw.used
    || !raw.feedback.every((f) => object(f) && typeof f.id === 'string' && typeof f.targetId === 'string'
      && kinds.includes(String(f.kind)) && Number.isInteger(f.round) && Number(f.round) > 0
      && emotions.includes(String(f.expression)) && typeof f.dialogueLine === 'string'
      && typeof f.suspicion === 'number' && f.suspicion >= 0 && f.suspicion <= 100)) return {...emptySignalUi(), used: 2};
  const highlight = Array.isArray(raw.highlight) ? raw.highlight.filter((h) => object(h) && typeof h.id === 'string'
    && typeof h.speakerId === 'string' && typeof h.line === 'string' && emotions.includes(String(h.expression))) : [];
  return {used: Number(raw.used), feedback: structuredClone(raw.feedback) as TableSignalFeedback[], highlight: structuredClone(highlight) as MatchSignalUi['highlight']};
}

export function activeTactic(contract: SecretContract, round: number, enabled?: boolean): boolean {
  return !enabled || !contract.tactical || round <= contract.tactical.roundsCovered;
}

interface SignalState {
  gameId?:string; m2Enabled?: boolean; matchId: string; day: number; round: number;
  players: Player[]; contracts: SecretContract[]; status?: string; phase?: string;
  activeIds?: string[]; bids?: Record<string, number>; votes?: Record<string, string>;
}
export function signalAllies(state: SignalState): Player[] {
  const human = state.players.find((player) => player.isHuman);
  if (!human || state.activeIds && !state.activeIds.includes(human.id)) return [];
  return state.players.filter((player) => !player.isHuman && (!state.activeIds || state.activeIds.includes(player.id))
    && state.contracts.some((c) => publiclyAvailablePact(c) && c.dayCreated === state.day && c.members.includes(human.id)
      && c.members.includes(player.id) && activeTactic(c, state.round, state.m2Enabled)));
}
export function canSendSignal(state: SignalState, ui: MatchSignalUi): boolean {
  return !!state.m2Enabled && ui.used < 2 && ui.highlight.length === 0 && (state.status === 'DECLARE' || state.gameId==='auditLedger'&&['QUESTION','BETTING'].includes(state.status??'') || state.gameId==='smuggling'&&['LOAD','INSPECT'].includes(state.status??'') || state.gameId==='uniqueMinimum'&&state.status==='OFFER' || state.gameId==='lifetimeAuction'&&state.status==='BIDDING'&&!Object.keys(state.bids??{}).length
    || (state.phase === 'DECLARE' || state.phase === 'VOTE') && !Object.keys(state.votes ?? {}).length)
    && signalAllies(state).length > 0;
}

/** One RNG sample, public feedback only. A sweaty reply can be a false positive. */
export function sendMatchSignal<T extends SignalState>(state: T, ui: MatchSignalUi, targetId: string, kind: TableSignalKind, rng: RandomSource): {state: T; ui: MatchSignalUi; feedback: TableSignalFeedback} {
  if (!canSendSignal(state, ui) || !kinds.includes(kind) || !signalAllies(state).some((actor) => actor.id === targetId)) throw new Error('暗语已用尽、盟友不在场或本轮已经封存。');
  const human = state.players.find((player) => player.isHuman)!;
  const ownContracts = state.contracts.filter((c) => publiclyAvailablePact(c) && c.dayCreated === state.day && c.members.includes(human.id) && c.members.includes(targetId)
    && activeTactic(c, state.round, true));
  const target = state.players.find((player) => player.id === targetId)!;
  const ownPlan = ownContracts.some((c) => c.plannedBetrayerIds.includes(targetId));
  const roll = rng();
  if (!Number.isFinite(roll) || roll < 0 || roll >= 1) throw new Error('暗语随机数必须位于 [0, 1)。');
  const evasive = roll < (ownPlan ? 0.74 : 0.26);
  const expression: EmotionState = evasive ? 'sweat' : kind === 'warn' ? 'tilt' : kind === 'switch' ? 'smirk' : 'calm';
  const lines: Record<TableSignalKind, [string, string]> = {
    hold: ['记着呢。先看下一步再说。', '原计划，我记得每一个字。'],
    switch: ['临时改？……你先别盯着我。', '收到。我会重新权衡，承诺仍算数。'],
    warn: ['别这样看我。现在谁都不好过。', '警告收到了。别把我的沉默当退让。'],
    name: ['你点的那个人？我再想想。', '目标我看见了，只按公开局势行动。'],
  };
  const feedback: TableSignalFeedback = {id: `${state.matchId}-signal-${ui.used + 1}`, targetId, kind,
    round: state.round, expression, dialogueLine: `${target.name}：“${lines[kind][evasive ? 0 : 1]}”`,
    suspicion: Math.min(100, Math.round(20 + roll * 35 + (evasive ? 30 : 0)))};
  const contracts = state.contracts.map((c): SecretContract => ownContracts.includes(c) ? {...c,
    tactical: {...(c.tactical ?? {proposalId: c.id, type: c.scope === 'COOP_VOTE' ? 'vote_split' : 'auction_yield', roundsCovered: 100}), signal: kind}} : c);
  return {state: {...state, contracts, players: state.players.map((p) => p.id === targetId ? {...p, emotion: expression} : p)},
    ui: {...ui, used: ui.used + 1, feedback: [...ui.feedback, feedback]}, feedback};
}

/** Only realized, newly revealed violations reach this public three-line vignette. */
export function revealedBetrayalLines(state: Pick<SignalState, 'players' | 'contracts' | 'matchId'>, breaches: {contractId: string; betrayerId: string; round: number}[]): MatchSignalUi['highlight'] {
  const excuses: Record<string, string> = {
    human: '我还得拿着手术预约走出去。这次，是我欠你的。',
    'lin-mo': '收益已经转负了。合同不该要求我替错误模型买单。',
    'lu-xiao': '我弟弟还在外面等。桌上那句狠话，不能当真。',
    'su-wan': '局面变了。等我出去，我会替这件事找个体面的说法。',
    'chen-yu': '我只是在收旧账。你知道是哪一笔。',
    'xia-zhi': '你先把真话藏起来的。我不再替你的口供作保。',
    'zhou-mingyuan': '外面那本欠薪账还没清。我不能在这一步停手。',
    'gu-an': '我算错了……我以为你们会先变。',
  };
  return breaches.flatMap((b) => {
    const pact = state.contracts.find((c) => c.id === b.contractId);
    const betrayer = state.players.find((p) => p.id === b.betrayerId);
    const victim = state.players.find((p) => pact?.members.includes(p.id) && p.id !== b.betrayerId);
    if (!betrayer || !victim) return [];
    const prefix = `${state.matchId}-${b.contractId}-${b.round}`;
    return [
      {id: prefix + '-1', speakerId: victim.id, expression: 'sweat' as const, line: `${victim.name}：“这和说好的不一样。”`},
      {id: prefix + '-2', speakerId: betrayer.id, expression: 'smirk' as const, line: `${betrayer.name}：“${excuses[betrayer.id] ?? '签字的时候，我也没忘记自己欠着多少。'}”`},
      {id: prefix + '-3', speakerId: victim.id, expression: 'tilt' as const, line: `${victim.name}：“账我记住了。下一次别背对着我。”`},
    ];
  });
}
