import { create } from 'zustand';
import {
  burnMainPiece, burnSeasonPiece, buyImmunity, completeMainMatch, completeSeasonDuel, createSeason, debugMainMatch,
  enterMainMatch, nextDay, pickEliminationOpponent, setDeveloperSkipMain, simulateSeasonDuel, social,
} from '../season/engine';
import type { MainMatchResult } from '../types/mainMatch';
import type { MinigameResult } from '../types/minigame';
import type { SeasonState } from '../types/season';
import type { SocialAction } from '../types/social';
import type { NightAttempt } from '../types/night';
import type { PieceItem } from '../types/game';
import { buildAiObservation, type CardValue } from '../minigames/blackAndWhite/engine';
import { applyEndingProgression, addProfile, completeOverrideEnding } from '../override/progression';
import {
  createOverrideBattle, purchaseOverride, lockOverrideCard, resolveOverrideRound, advanceOverrideRound, resolveOverrideTiebreak,
  type OverrideBattleState, type OverrideRule,
} from '../override/engine';
import { buildMirrorModel, chooseMirrorCard, type MirrorModel } from '../override/mirror';
import { GLYPH_ORDER, GLYPH_TARGET_ROTATIONS } from '../meta/pieces';
import { useMetaStore } from './useMetaStore';
import {
  applySeasonMeta, canEnterNightTerminal, getNightToken, grantBlackBoxCard,
  useBlackBoxCard, getProfileDelta,
} from '../meta/seasonMeta';

interface SeasonStore {
  season: SeasonState;
  error: string | null;
  restart: () => void;
  act: (action: SocialAction) => void;
  purchaseImmunity: () => void;
  enterMain: () => void;
  simulateMain: (loserId?: string) => void;
  setDeveloperSkipMain: (enabled: boolean) => void;
  burnMain: (playerId: string, reason: string, sessionId: string, matchId: string) => boolean;
  completeMain: (result: MainMatchResult, sessionId: string, matchId: string) => void;
  nominate: (targetId?: string) => void;
  burn: (playerId: string, reason: string, sessionId: string, duelId: number) => boolean;
  complete: (result: MinigameResult, sessionId: string, duelId: number) => void;
  simulateDuel: (sessionId: string, duelId: number) => void;
  advance: () => void;
  nightAttempts: Record<string, NightAttempt>;
  beginTerminal: () => NightAttempt | null;
  failTerminal: (attemptId: string) => void;
  claimTerminal: (attemptId: string) => boolean;
  redeemCard: (cardId: string) => void;
  startNightPreview: (detained: boolean) => void;
  inspectPiece: (pieceId: string) => void;
  overrideBattle: OverrideBattleState | null;
  mirrorModel: MirrorModel | null;
  mirrorLog: string[];
  beginOverride: (sessionId: string) => void;
  dispatchOverride: (action: OverrideCommand, sessionId: string, revision: number) => void;
  startEndingPreview: (kind: 'NORMAL' | 'OVERRIDE') => void;
}

export type OverrideCommand = { kind: 'PURCHASE'; rule: OverrideRule } | { kind: 'PLAY'; card: CardValue }
  | { kind: 'BOSS' | 'REVEAL' | 'ADVANCE' | 'TIEBREAK' };

let sequence = 1;
let observationSequence = 0;
const sessionPrefix = `season-${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`}`;
export const useSeasonStore = create<SeasonStore>((set, get) => {
  const commit = (previous: SeasonState, raw: SeasonState) => {
    if (raw === previous) { set({ error: null }); return; }
    const meta = useMetaStore.getState();
    let next = applySeasonMeta(previous, raw, meta.imprints.map((piece) => piece.glyphId));
    next = applyEndingProgression(previous, next, meta);
    meta.observePieces(next.players.find((player) => player.isHuman)!.pieces);
    const delta = getProfileDelta(previous, next);
    next = { ...next, runProfile: addProfile(next.runProfile, delta) };
    set({ season: next, error: null });
    if (Object.values(delta).some((value) => value > 0)) {
      meta.recordProfile(delta, `${next.sessionId}-transition-${++observationSequence}`);
    }
  };
  const transition = (apply: (state: SeasonState) => SeasonState) => {
    try { const previous = get().season; commit(previous, apply(previous)); }
    catch (error) { set({ error: error instanceof Error ? error.message : '操作未完成。' }); }
  };
  return {
    season: createSeason(`${sessionPrefix}-${sequence}`),
    error: null,
    nightAttempts: {},
    overrideBattle: null, mirrorModel: null, mirrorLog: [],
    restart: () => set({ season: createSeason(`${sessionPrefix}-${++sequence}`), error: null, nightAttempts: {},
      overrideBattle: null, mirrorModel: null, mirrorLog: [] }),
    act: (action) => transition((state) => social(state, action)),
    purchaseImmunity: () => transition((state) => buyImmunity(state)),
    enterMain: () => transition((state) => enterMainMatch(state)),
    simulateMain: (loserId) => transition((state) => debugMainMatch(state, { loserId })),
    setDeveloperSkipMain: (enabled) => transition((state) => setDeveloperSkipMain(state, enabled)),
    burnMain: (playerId, reason, sessionId, matchId) => {
      const state = get().season;
      if (state.sessionId !== sessionId || state.mainMatchId !== matchId) return false;
      try { commit(state, burnMainPiece(state, playerId, reason, matchId)); return true; }
      catch (error) { set({ error: error instanceof Error ? error.message : '无法使用主赛匹斯特权。' }); return false; }
    },
    completeMain: (result, sessionId, matchId) => {
      if (get().season.sessionId !== sessionId) return;
      const before = get().season;
      transition((state) => completeMainMatch(state, result, matchId));
      if (before !== get().season && get().season.settledMainMatchIds.includes(matchId) && result.profileDelta) {
        useMetaStore.getState().recordProfile(result.profileDelta, `${sessionId}-${matchId}-profile`);
        set({ season: { ...get().season, runProfile: addProfile(get().season.runProfile, result.profileDelta) } });
      }
    },
    nominate: (targetId) => transition((state) => pickEliminationOpponent(state, targetId)),
    burn: (playerId, reason, sessionId, duelId) => {
      const state = get().season;
      if (state.sessionId !== sessionId || state.duelId !== duelId) return false;
      try { commit(state, burnSeasonPiece(state, playerId, reason)); return true; }
      catch (error) { set({ error: error instanceof Error ? error.message : '无法烧毁匹斯。' }); return false; }
    },
    complete: (result, sessionId, duelId) => {
      if (get().season.sessionId !== sessionId) return;
      const before = get().season;
      transition((state) => completeSeasonDuel(state, result, duelId));
      if (before !== get().season && get().season.settledDuelIds.includes(duelId) && result.profileDelta) {
        useMetaStore.getState().recordProfile(result.profileDelta, `${sessionId}-duel-${duelId}-profile`);
        set({ season: { ...get().season, runProfile: addProfile(get().season.runProfile, result.profileDelta) } });
      }
    },
    simulateDuel: (sessionId, duelId) => {
      if (get().season.sessionId !== sessionId || get().season.duelId !== duelId) return;
      transition((state) => completeSeasonDuel(state, simulateSeasonDuel(state), duelId));
    },
    advance: () => transition((state) => nextDay(state)),
    beginTerminal: () => {
      const state = get().season;
      if (!canEnterNightTerminal(state)) { set({ error: '当前不是可进入暗线的夜晚。' }); return null; }
      const nightId = getNightToken(state);
      const existing = get().nightAttempts[nightId];
      if (existing) {
        if (existing.status === 'ACTIVE' && existing.deadlineAt !== null && Date.now() >= existing.deadlineAt) {
          const expired = { ...existing, status: 'FAILED' as const };
          set({ nightAttempts: { ...get().nightAttempts, [nightId]: expired } });
          return expired;
        }
        return existing;
      }
      const detained = state.players.find((player) => player.isHuman)!.isDetained;
      const attempt: NightAttempt = { id: nightId, nightId, sessionId: state.sessionId, detained,
        deadlineAt: detained ? null : Date.now() + 60_000, status: 'ACTIVE' };
      set({ nightAttempts: { ...get().nightAttempts, [nightId]: attempt }, error: null });
      return attempt;
    },
    failTerminal: (attemptId) => {
      const attempt = get().nightAttempts[attemptId];
      if (!attempt || attempt.status !== 'ACTIVE' || attempt.sessionId !== get().season.sessionId) return;
      set({ nightAttempts: { ...get().nightAttempts, [attemptId]: { ...attempt, status: 'FAILED' } } });
    },
    claimTerminal: (attemptId) => {
      const { season: state, nightAttempts } = get();
      const attempt = nightAttempts[attemptId];
      if (!attempt || attempt.status !== 'ACTIVE' || attempt.sessionId !== state.sessionId
        || !canEnterNightTerminal(state) || getNightToken(state) !== attempt.nightId
        || !useMetaStore.getState().puzzleSolved) return false;
      if (attempt.deadlineAt !== null && Date.now() >= attempt.deadlineAt) { get().failTerminal(attemptId); return false; }
      try {
        const next = grantBlackBoxCard(state, attempt.nightId);
        commit(state, next);
        set({ nightAttempts: { ...get().nightAttempts, [attemptId]: { ...attempt, status: 'CLAIMED' } } });
        useMetaStore.getState().unlockNextArchive(attempt.nightId);
        return true;
      } catch (error) { set({ error: error instanceof Error ? error.message : '本次奖励已失效。' }); return false; }
    },
    redeemCard: (cardId) => transition((state) => useBlackBoxCard(state, cardId)),
    inspectPiece: (pieceId) => {
      transition((state) => {
        const human = state.players.find((player) => player.isHuman)!;
        if (!human.pieces.some((piece) => piece.id === pieceId)) return state;
        return { ...state, players: state.players.map((player) => player.isHuman ? {
          ...player, pieces: player.pieces.map((piece) => piece.id === pieceId ? { ...piece, isFlipped: true } : piece),
        } : player) };
      });
      const battle = get().overrideBattle;
      if (get().season.phase === 'OVERRIDE' && battle?.pieces.some((piece) => piece.id === pieceId && !piece.isFlipped)) {
        set({ overrideBattle: { ...battle, pieces: battle.pieces.map((piece) => piece.id === pieceId ? { ...piece, isFlipped: true } : piece) } });
      }
    },
    startNightPreview: (detained) => {
      const previous = get().season;
      if (previous.phase !== 'PRE_MATCH_SOCIAL' || !previous.developerSkipMain) {
        set({ error: '请先在赛前打开开发者跳过开关。' }); return;
      }
      const preview = createSeason(`${sessionPrefix}-p2-preview-${++sequence}`);
      const glyphs = ['A', 'B', 'C', 'D'] as const;
      const pieces: PieceItem[] = glyphs.map((glyphId) => ({
        id: `${preview.sessionId}-test-${glyphId}`, source: 'TRADE', glyphId, isFlipped: false, rotation: 0,
      }));
      const next: SeasonState = { ...preview, day: 2, phase: 'NIGHT_SHIFT', developerSkipMain: true,
        actionPoints: 0, players: preview.players.map((player) => player.isHuman
          ? { ...player, pieces, isDetained: detained }
          : ['lin-mo', 'chen-yu'].includes(player.id) ? { ...player, isAlive: false } : player),
        log: [`[P2 开发者测试夜] ${detained ? '隔离室，无倒计时' : '常规夜，60 秒警报'}。4 枚测试匹斯用于翻转拼图，成功破译仍会写入本机档案。`],
      };
      set({ season: next, error: null, nightAttempts: {}, overrideBattle: null, mirrorModel: null, mirrorLog: [] });
      useMetaStore.getState().observePieces(pieces);
    },
    beginOverride: (sessionId) => {
      const state = get().season;
      if (state.sessionId !== sessionId || state.phase !== 'OVERRIDE' || state.overrideStage !== 'HIJACK') return;
      const human = state.players.find((player) => player.isHuman)!;
      set({ season: { ...state, overrideStage: 'BATTLE' },
        overrideBattle: createOverrideBattle(`${sessionId}-mirror`, human.pieces, {systemSelfCheck: true}),
        mirrorModel: buildMirrorModel(useMetaStore.getState().playerProfile, state.developerOverridePreview), mirrorLog: [], error: null });
    },
    dispatchOverride: (action, sessionId, revision) => {
      const { season: state, overrideBattle: battle, mirrorModel: model } = get();
      if (state.sessionId !== sessionId || state.phase !== 'OVERRIDE' || state.overrideStage !== 'BATTLE'
        || !battle || !model || battle.id !== `${sessionId}-mirror` || battle.revision !== revision) return;
      try {
        let next: OverrideBattleState;
        let decisionLine: string | undefined;
        switch (action.kind) {
          case 'PURCHASE': next = purchaseOverride(battle, action.rule); break;
          case 'PLAY': next = lockOverrideCard(battle, 'human', action.card); break;
          case 'BOSS': {
            if (battle.match.status !== 'PLAYING' || battle.match.turn !== 'ai') return;
            const decision = chooseMirrorCard(buildAiObservation(battle.match), model, battle.activeRules);
            decisionLine = decision.log;
            next = lockOverrideCard(battle, 'ai', decision.card); break;
          }
          case 'REVEAL': next = resolveOverrideRound(battle); break;
          case 'ADVANCE': next = advanceOverrideRound(battle); break;
          case 'TIEBREAK': next = resolveOverrideTiebreak(battle); break;
        }
        const log = [...state.log];
        if (action.kind === 'PURCHASE') {
          const label = { INVERT: '大小反转', INTERFERENCE: '信号干扰', DOUBLE: '强制双倍' }[action.rule];
          log.push(`覆写${battle.match.status === 'TIEBREAK' ? `加赛 ${battle.match.tiebreakCount + 1}` : `R${battle.match.round}`}：烧掉 ${battle.pieces.length - next.pieces.length} 枚匹斯，执行“${label}”。`);
        }
        if (action.kind === 'REVEAL') {
          const record = next.match.history.at(-1)!;
          log.push(`覆写 R${record.round}：你·${record.colors.human === 'black' ? '黑' : '白'} / 镜像·${record.colors.ai === 'black' ? '黑' : '白'}，${record.winner === 'human' ? '你得分' : record.winner === 'ai' ? '镜像得分' : '平局'}，${record.scores.human}:${record.scores.ai}。`);
        }
        if (action.kind === 'TIEBREAK') log.push(`覆写加赛 ${next.match.tiebreakCount}：${next.match.winner === 'human' ? '你获胜' : next.match.winner === 'ai' ? '镜像获胜' : '同值，重新抽牌'}，${next.match.scores.human}:${next.match.scores.ai}。`);
        if (!battle.selfCheck?.triggered && next.selfCheck?.triggered) log.push(`镜像触发一次系统自检：第 ${next.selfCheck.surchargeRound} 回合每种覆写费用 +1 匹斯，仅持续一回合。`);
        const nextSeason = { ...state, log, players: state.players.map((player) => player.isHuman ? { ...player, pieces: next.pieces } : player) };
        set({ overrideBattle: next, ...(decisionLine ? { mirrorLog: [...get().mirrorLog, decisionLine].slice(-8) } : {}) });
        if (next.match.status === 'FINISHED' && next.match.winner) {
          const ending = completeOverrideEnding(nextSeason, next.match.winner, next.match.scores);
          commit(state, { ...ending, runProfile: addProfile(ending.runProfile, next.profileDelta) });
          useMetaStore.getState().recordProfile(next.profileDelta, `${sessionId}-mirror-profile`);
          if (next.match.winner === 'human') useMetaStore.getState().unlockTrueEnding(sessionId);
        } else commit(state, nextSeason);
      } catch (error) { set({ error: error instanceof Error ? error.message : '覆写未被接受。' }); }
    },
    startEndingPreview: (kind) => {
      const previous = get().season;
      if (previous.phase !== 'PRE_MATCH_SOCIAL' || !previous.developerSkipMain) { set({ error: '请先在赛前打开开发者跳过开关。' }); return; }
      const preview = createSeason(`${sessionPrefix}-p3-preview-${++sequence}`);
      const pieces: PieceItem[] = Array.from({ length: 24 }, (_, index) => ({
        id: `${preview.sessionId}-test-${index}`, source: 'TRADE', glyphId: GLYPH_ORDER[index] ?? 'NONE', isFlipped: index < 4, rotation: 0,
      }));
      const meta = useMetaStore.getState();
      if (kind === 'OVERRIDE') {
        meta.observePieces(pieces);
        for (const [index, glyph] of GLYPH_ORDER.entries()) {
          meta.flipImprint(`imprint-${glyph}`); meta.placeImprint(`imprint-${glyph}`, index);
          while (useMetaStore.getState().puzzleSlots[index]!.rotation !== GLYPH_TARGET_ROTATIONS[glyph]) meta.rotateSlot(index);
          meta.unlockNextArchive(`${preview.sessionId}-fixture-${index}`);
        }
      }
      const humanId = preview.players.find((player) => player.isHuman)!.id;
      const final: SeasonState = { ...preview, day: 3, phase: 'DEATH_MATCH', finalStage: 'FINAL', duelId: 1,
        developerSkipMain: true, developerOverridePreview: true, overrideEligibleAtFinal: kind === 'OVERRIDE',
        eliminationPair: [humanId, 'lu-xiao'], actionPoints: 0,
        players: preview.players.map((player) => ({ ...player, isAlive: player.isHuman || player.id === 'lu-xiao', pieces: player.isHuman ? pieces : [] })),
        log: [`[P3 开发者验收] 独立测试赛季，24 枚测试匹斯。${kind === 'OVERRIDE' ? '已补齐本机四档案和闭合密钥；须实际击败镜像，徽章将保存。' : '本次模拟未获得隐藏资格的常规冠军。'}`],
      };
      const champion = completeSeasonDuel(final, { winnerIds: [humanId], loserId: 'lu-xiao', pieceRewards: {},
        playerStatsDelta: { bluffsAttempted: 0, bluffsCaught: 0, betrayalsCommitted: 0, piecesBurned: 0 }, summaryLog: ['开发者模拟：第 3 天冠军已决出。'] }, 1);
      const next = applyEndingProgression(final, champion, useMetaStore.getState());
      set({ season: next, nightAttempts: {}, overrideBattle: null, mirrorModel: null, mirrorLog: [], error: null });
    },
  };
});
