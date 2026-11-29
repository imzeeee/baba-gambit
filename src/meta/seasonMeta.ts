import type { GlyphId, PieceItem, Player } from '../types/game';
import type { PlayerProfile } from '../types/meta';
import type { SeasonState } from '../types/season';

export type SpecialGlyph = Exclude<GlyphId, 'NONE'>;
const GLYPHS: readonly SpecialGlyph[] = ['A', 'B', 'C', 'D'];

function humanOf(state: SeasonState): Player | undefined {
  return state.players.find((player) => player.isHuman);
}

function isGlyph(value: GlyphId): value is SpecialGlyph {
  return value !== 'NONE' && GLYPHS.includes(value);
}

function playerBetrayals(state: SeasonState): number {
  return state.players.filter((player) => !player.isHuman)
    .reduce((total, player) => total + player.memory.observedPlayerBetrayals, 0);
}

function isComeback(state: SeasonState, human: Player): boolean {
  return Boolean(state.wasDetainedToday || human.isDetained)
    || human.tempChips > 0 && human.tempChips < 30 * 0.3
    || state.day >= 2 && human.pieces.length === 0;
}

/**
 * Decorate only pieces that actually entered the human inventory in this transition.
 * High-light glyphs are preferred, but each ordinary incoming piece can also fill a missing
 * impression. Nothing here mints, restores or changes the identity of a currency item.
 */
export function applySeasonMeta(
  previous: SeasonState,
  next: SeasonState,
  knownGlyphs: readonly GlyphId[] = [],
): SeasonState {
  if (previous === next) return next;
  const human = humanOf(next);
  if (!human) return next;
  const sameSession = previous.sessionId === next.sessionId;
  const priorHuman = sameSession ? humanOf(previous) : undefined;
  const priorIds = new Set(priorHuman?.pieces.map((piece) => piece.id) ?? []);
  const incoming = human.pieces.filter((piece) => !priorIds.has(piece.id));
  const known = new Set<SpecialGlyph>([
    ...knownGlyphs.filter(isGlyph),
    ...(priorHuman?.pieces.map((piece) => piece.glyphId).filter(isGlyph) ?? []),
    ...human.pieces.map((piece) => piece.glyphId).filter(isGlyph),
  ]);
  const processed = new Set(next.metaProcessedEventIds ?? (sameSession ? previous.metaProcessedEventIds : undefined) ?? []);
  const pending = [...new Set(next.pendingGlyphs ?? (sameSession ? previous.pendingGlyphs : undefined) ?? [])]
    .filter((glyph) => !known.has(glyph));
  let eventAdded = false;
  const queueEvent = (id: string, glyph: SpecialGlyph) => {
    if (processed.has(id)) return;
    processed.add(id);
    eventAdded = true;
    if (!known.has(glyph) && !pending.includes(glyph)) pending.push(glyph);
  };

  if (sameSession && priorHuman) {
    const mainSettled = next.settledMainMatchIds.some((id) => !previous.settledMainMatchIds.includes(id));
    const mainWinners = next.mainResult?.winnerIds ?? (next.mainResult ? [next.mainResult.winnerId] : []);
    const mainWin = mainSettled && mainWinners.includes(human.id);
    const newDuelIds = next.settledDuelIds.filter((id) => !previous.settledDuelIds.includes(id));
    const duelWin = newDuelIds.length > 0 && Boolean(next.lastDuelResult?.winnerIds.includes(human.id));
    if (mainWin && playerBetrayals(next) === playerBetrayals(previous)) {
      queueEvent(`${next.sessionId}-main-${next.day}-zero-betrayal`, 'B');
    }
    if (duelWin) queueEvent(`${next.sessionId}-duel-${next.duelId}-victory`, 'A');
    if ((mainWin || duelWin) && (isComeback(previous, priorHuman) || mainWin && next.mainResult?.lowResourceComeback === true)) {
      queueEvent(`${next.sessionId}-${mainWin ? `main-${next.day}` : `duel-${next.duelId}`}-comeback`, 'C');
    }
    const formerSuWanPieces = new Set(previous.players.find((player) => player.id === 'su-wan')?.pieces.map((piece) => piece.id) ?? []);
    const fromSuWan = incoming.some((piece) => formerSuWanPieces.has(piece.id));
    if (fromSuWan || duelWin && next.lastDuelResult?.loserId === 'su-wan') {
      const transferId = fromSuWan ? incoming.filter((piece) => formerSuWanPieces.has(piece.id)).map((piece) => piece.id).sort().join('|')
        : `duel-${next.duelId}`;
      queueEvent(`${next.sessionId}-su-wan-${transferId}`, 'D');
    }
  }

  const assignments = new Map<string, SpecialGlyph>();
  for (const piece of incoming) {
    if (piece.glyphId !== 'NONE') continue;
    while (pending.length && known.has(pending[0]!)) pending.shift();
    const glyph = pending.shift() ?? GLYPHS.find((candidate) => !known.has(candidate));
    if (!glyph) continue;
    assignments.set(piece.id, glyph);
    known.add(glyph);
  }
  const remaining = pending.filter((glyph) => !known.has(glyph));
  const pendingChanged = JSON.stringify(remaining) !== JSON.stringify(next.pendingGlyphs ?? []);
  if (assignments.size === 0 && !eventAdded && !pendingChanged) return next;
  return {
    ...next,
    ...(eventAdded ? { metaProcessedEventIds: [...processed] } : {}),
    ...(pendingChanged || next.pendingGlyphs ? { pendingGlyphs: remaining } : {}),
    players: assignments.size ? next.players.map((player) => player.id === human.id ? {
      ...player,
      pieces: player.pieces.map((piece) => assignments.has(piece.id) ? {
        ...piece, glyphId: assignments.get(piece.id)!,
      } : piece),
    } : player) : next.players,
  };
}

/** The terminal exists only on a living player's actual night, not on a results or combat screen. */
export function canEnterNightTerminal(state: SeasonState): boolean {
  const human = humanOf(state);
  return state.phase === 'NIGHT_SHIFT' && Boolean(human?.isAlive)
    && (state.day >= 2 || Boolean(human?.isDetained));
}

/** One claim token per calendar day of the season, including the extra third-day semifinal night. */
export function getNightToken(state: SeasonState): string {
  return `${state.sessionId}-night-${state.day}`;
}

/** Called only after the puzzle owner verifies success; the season still validates its claim token. */
export function grantBlackBoxCard(state: SeasonState, nightId: string): SeasonState {
  if (!canEnterNightTerminal(state) || nightId !== getNightToken(state)) throw new Error('当前不在可领取奖励的夜间终端。');
  const cards = state.blackBoxCards ?? [];
  if (cards.some((card) => card.claimedNightId === nightId)) throw new Error('本夜的黑箱底牌已领取。');
  const card = { id: `${nightId}-resource-cache`, kind: 'RESOURCE_CACHE' as const, claimedNightId: nightId, isUsed: false };
  return {
    ...state, blackBoxCards: [...cards, card],
    log: [...state.log, '终端奖励已封存：获得一张“资源补给”黑箱底牌，可在备战时兑换 2 枚匹斯。'],
  };
}

/** Redeem between games so a mounted plugin can never retain a stale private currency clone. */
export function useBlackBoxCard(state: SeasonState, cardId: string): SeasonState {
  const human = humanOf(state);
  if (!human?.isAlive || !(['PRE_MATCH_SOCIAL', 'ELIMINATION_PICK', 'NIGHT_SHIFT'] as SeasonState['phase'][]).includes(state.phase)) {
    throw new Error('只能在存活且未进入比赛的备战阶段使用黑箱底牌。');
  }
  const card = state.blackBoxCards?.find((entry) => entry.id === cardId);
  if (!card || card.kind !== 'RESOURCE_CACHE' || card.isUsed) throw new Error('这张黑箱底牌不存在或已使用。');
  const rewards: PieceItem[] = [1, 2].map((index) => ({
    id: `${card.id}-piece-${index}`, source: 'TRADE', glyphId: 'NONE', isFlipped: false, rotation: 0,
  }));
  const existing = new Set(state.players.flatMap((player) => player.pieces.map((piece) => piece.id)));
  if (rewards.some((piece) => existing.has(piece.id))) throw new Error('这张底牌的资源已发放，不能重复兑换。');
  return {
    ...state,
    blackBoxCards: state.blackBoxCards!.map((entry) => entry.id === cardId ? { ...entry, isUsed: true } : entry),
    players: state.players.map((player) => player.id === human.id ? { ...player, pieces: [...player.pieces, ...rewards] } : player),
    log: [...state.log, '已使用黑箱底牌“资源补给”：获得 2 枚匹斯。'],
  };
}

/** Ledger-derived deltas only. Fine-grained card/bid/bluff statistics are supplied by plugin callbacks. */
export function getProfileDelta(previous: SeasonState, next: SeasonState): Partial<PlayerProfile> {
  if (previous === next || previous.sessionId !== next.sessionId) return {};
  const human = humanOf(next);
  if (!human) return {};
  const currentMainBurns = Object.values(next.mainBurnCounts[human.id] ?? {}).reduce((sum, count) => sum + count, 0);
  const priorMainBurns = previous.mainMatchId === next.mainMatchId
    ? Object.values(previous.mainBurnCounts[human.id] ?? {}).reduce((sum, count) => sum + count, 0) : 0;
  const duelBurn = Number(next.burnedPlayerIds.includes(human.id))
    - Number(previous.duelId === next.duelId && previous.burnedPlayerIds.includes(human.id));
  const extraBurns=(state:SeasonState)=>Object.entries(state.deathBurnCounts??{}).filter(([key])=>key.endsWith(`:${human.id}`)).reduce((sum,[,counts])=>sum+Object.values(counts).reduce((a,b)=>a+b,0),0);
  return {
    seasonsPlayed: Number(previous.phase !== 'SEASON_END' && next.phase === 'SEASON_END'),
    piecesBurned: Math.max(0, currentMainBurns - priorMainBurns) + Math.max(0, duelBurn)+Math.max(0,extraBurns(next)-extraBurns(previous)),
    betrayalsCommitted: Math.max(0, playerBetrayals(next) - playerBetrayals(previous)),
    agreementsMade: next.contracts.filter((contract) => contract.members.includes(human.id)
      && !previous.contracts.some((entry) => entry.id === contract.id)).length,
  };
}
