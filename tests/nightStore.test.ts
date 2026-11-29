import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { GLYPH_ORDER, GLYPH_TARGET_ROTATIONS, emptyPuzzleSlots, isCircuitClosed } from '../src/meta/pieces';
import { getNightToken } from '../src/meta/seasonMeta';
import { EMPTY_PLAYER_PROFILE, useMetaStore } from '../src/store/useMetaStore';
import { useSeasonStore } from '../src/store/useSeasonStore';
import type { PieceItem } from '../src/types/game';
import type { SeasonState } from '../src/types/season';

beforeEach(() => {
  useSeasonStore.getState().restart();
  useMetaStore.setState({
    unlockedArchives: [], playerProfile: { ...EMPTY_PLAYER_PROFILE }, trueEndingUnlocked: false,
    imprints: [], imprintSourceIds: {}, puzzleSlots: emptyPuzzleSlots(), puzzleSolved: false, processedEventIds: [],
  });
});

function enterNight({ day = 2, detained = false }: { day?: number; detained?: boolean } = {}): SeasonState {
  const current = useSeasonStore.getState().season;
  const night: SeasonState = {
    ...current, day, phase: 'NIGHT_SHIFT', actionPoints: 0,
    players: current.players.map((player) => player.isHuman ? { ...player, isDetained: detained } : player),
  };
  useSeasonStore.setState({ season: night, error: null });
  return night;
}

/** Use the same inspect/place/rotate actions as the tray, never forge the puzzleSolved flag. */
function prepareImprints(): void {
  const pieces: PieceItem[] = GLYPH_ORDER.map((glyphId) => ({
    id: `night-test-physical-${glyphId}`, source: 'MAIN_MATCH', glyphId, isFlipped: false, rotation: 0,
  }));
  useMetaStore.getState().observePieces(pieces);
  for (const [index, glyph] of GLYPH_ORDER.entries()) {
    const id = `imprint-${glyph}`;
    useMetaStore.getState().flipImprint(id);
    useMetaStore.getState().placeImprint(id, index);
  }
}

function closeCircuit(): void {
  if (useMetaStore.getState().imprints.length === 0) prepareImprints();
  for (const [index, glyph] of GLYPH_ORDER.entries()) {
    const target = GLYPH_TARGET_ROTATIONS[glyph];
    while (useMetaStore.getState().puzzleSlots[index]!.rotation !== target) useMetaStore.getState().rotateSlot(index);
  }
  assert.equal(isCircuitClosed(useMetaStore.getState().puzzleSlots), true);
  assert.equal(useMetaStore.getState().puzzleSolved, true);
}

function humanBalance(): number {
  return useSeasonStore.getState().season.players.find((player) => player.isHuman)!.pieces.length;
}

test('normal play cannot open the terminal in social, first-day ordinary night or after human elimination', () => {
  const initial = useSeasonStore.getState().season;
  assert.equal(useSeasonStore.getState().beginTerminal(), null);
  assert.strictEqual(useSeasonStore.getState().season, initial);
  assert.deepEqual(useSeasonStore.getState().nightAttempts, {});
  enterNight({ day: 1 });
  assert.equal(useSeasonStore.getState().beginTerminal(), null);
  const night = enterNight();
  useSeasonStore.setState({ season: { ...night, players: night.players.map((player) => player.isHuman ? { ...player, isAlive: false } : player) } });
  assert.equal(useSeasonStore.getState().beginTerminal(), null);
  assert.deepEqual(useSeasonStore.getState().nightAttempts, {});
});

test('a normal-night attempt keeps its original sixty-second deadline when the terminal is reopened', (context) => {
  let now = 1_000;
  context.mock.method(Date, 'now', () => now);
  const night = enterNight();
  const attempt = useSeasonStore.getState().beginTerminal();
  assert.ok(attempt);
  assert.equal(attempt.id, getNightToken(night));
  assert.equal(attempt.nightId, attempt.id);
  assert.equal(attempt.sessionId, night.sessionId);
  assert.equal(attempt.status, 'ACTIVE');
  assert.equal(attempt.detained, false);
  assert.equal(attempt.deadlineAt, 61_000);
  now += 17_000;
  assert.strictEqual(useSeasonStore.getState().beginTerminal(), attempt);
  assert.equal(useSeasonStore.getState().nightAttempts[attempt.id]!.deadlineAt, 61_000);
  assert.equal(Object.keys(useSeasonStore.getState().nightAttempts).length, 1);
});

test('an explicitly failed attempt stays failed on reopening and cannot unlock cards or archives', () => {
  enterNight();
  closeCircuit();
  const attempt = useSeasonStore.getState().beginTerminal()!;
  useSeasonStore.getState().failTerminal(attempt.id);
  const failed = useSeasonStore.getState().nightAttempts[attempt.id]!;
  assert.equal(failed.status, 'FAILED');
  assert.strictEqual(useSeasonStore.getState().beginTerminal(), failed);
  assert.equal(useSeasonStore.getState().claimTerminal(attempt.id), false);
  assert.equal(useSeasonStore.getState().season.blackBoxCards?.length ?? 0, 0);
  assert.deepEqual(useMetaStore.getState().unlockedArchives, []);
  const attempts = useSeasonStore.getState().nightAttempts;
  useSeasonStore.getState().failTerminal(attempt.id);
  assert.strictEqual(useSeasonStore.getState().nightAttempts, attempts);
});

test('claiming at the exact ordinary-night deadline fails atomically even after the tray puzzle is solved', (context) => {
  let now = 10_000;
  context.mock.method(Date, 'now', () => now);
  enterNight();
  closeCircuit();
  const attempt = useSeasonStore.getState().beginTerminal()!;
  const originalSeason = useSeasonStore.getState().season;
  now = attempt.deadlineAt!;
  assert.equal(useSeasonStore.getState().claimTerminal(attempt.id), false);
  assert.equal(useSeasonStore.getState().nightAttempts[attempt.id]!.status, 'FAILED');
  assert.strictEqual(useSeasonStore.getState().season, originalSeason);
  assert.equal(humanBalance(), 0);
  assert.deepEqual(useMetaStore.getState().unlockedArchives, []);
});

test('reopening an expired ordinary attempt marks the old attempt failed instead of restarting its clock', (context) => {
  let now = 100;
  context.mock.method(Date, 'now', () => now);
  enterNight();
  const first = useSeasonStore.getState().beginTerminal()!;
  now += 60_001;
  const reopened = useSeasonStore.getState().beginTerminal()!;
  assert.equal(reopened.id, first.id);
  assert.equal(reopened.status, 'FAILED');
  assert.equal(reopened.deadlineAt, first.deadlineAt);
  assert.equal(Object.keys(useSeasonStore.getState().nightAttempts).length, 1);
});

test('detention opens even the first night without any deadline and preserves that privilege on reopening', (context) => {
  let now = 3_000;
  context.mock.method(Date, 'now', () => now);
  enterNight({ day: 1, detained: true });
  closeCircuit();
  const attempt = useSeasonStore.getState().beginTerminal()!;
  assert.equal(attempt.detained, true);
  assert.equal(attempt.deadlineAt, null);
  now += 365 * 24 * 60 * 60 * 1_000;
  assert.strictEqual(useSeasonStore.getState().beginTerminal(), attempt);
  assert.equal(useSeasonStore.getState().claimTerminal(attempt.id), true);
  assert.equal(useSeasonStore.getState().nightAttempts[attempt.id]!.status, 'CLAIMED');
  assert.deepEqual(useMetaStore.getState().unlockedArchives, ['01']);
});

test('reward claim requires a genuinely closed tray circuit, not merely collecting or flipping all four glyphs', () => {
  enterNight({ detained: true });
  const attempt = useSeasonStore.getState().beginTerminal()!;
  assert.equal(useSeasonStore.getState().claimTerminal(attempt.id), false);
  prepareImprints();
  assert.equal(useMetaStore.getState().imprints.length, 4);
  assert.ok(useMetaStore.getState().imprints.every((piece) => piece.isFlipped));
  assert.equal(useMetaStore.getState().puzzleSolved, false);
  assert.equal(useSeasonStore.getState().claimTerminal(attempt.id), false);
  assert.equal(useSeasonStore.getState().nightAttempts[attempt.id]!.status, 'ACTIVE');
  assert.equal(useSeasonStore.getState().season.blackBoxCards?.length ?? 0, 0);
  assert.deepEqual(useMetaStore.getState().unlockedArchives, []);
  closeCircuit();
  assert.equal(useSeasonStore.getState().claimTerminal(attempt.id), true);
  assert.equal(useSeasonStore.getState().season.blackBoxCards!.length, 1);
  assert.deepEqual(useMetaStore.getState().unlockedArchives, ['01']);
});

test('a successful claim grants one unused card and one permanent archive exactly once with no instant currency', () => {
  enterNight({ detained: true });
  closeCircuit();
  const attempt = useSeasonStore.getState().beginTerminal()!;
  assert.equal(useSeasonStore.getState().claimTerminal(attempt.id), true);
  const claimed = useSeasonStore.getState().season;
  const archiveEvents = [...useMetaStore.getState().processedEventIds];
  assert.equal(claimed.blackBoxCards!.length, 1);
  assert.equal(claimed.blackBoxCards![0]!.isUsed, false);
  assert.equal(humanBalance(), 0);
  assert.equal(useSeasonStore.getState().claimTerminal(attempt.id), false);
  assert.strictEqual(useSeasonStore.getState().season, claimed);
  assert.deepEqual(useMetaStore.getState().unlockedArchives, ['01']);
  assert.deepEqual(useMetaStore.getState().processedEventIds, archiveEvents);
  assert.equal(useSeasonStore.getState().beginTerminal()!.status, 'CLAIMED');
});

test('third-day semifinal night reuses the calendar-night claim and cannot produce another card or archive', () => {
  const night = enterNight({ day: 3, detained: true });
  closeCircuit();
  const attempt = useSeasonStore.getState().beginTerminal()!;
  assert.equal(useSeasonStore.getState().claimTerminal(attempt.id), true);
  const claimed = useSeasonStore.getState().season;
  useSeasonStore.setState({ season: { ...claimed, finalStage: 'SEMIFINAL', duelId: night.duelId + 1 } });
  assert.equal(getNightToken(useSeasonStore.getState().season), attempt.nightId);
  assert.equal(useSeasonStore.getState().beginTerminal()!.status, 'CLAIMED');
  assert.equal(useSeasonStore.getState().claimTerminal(attempt.id), false);
  assert.equal(useSeasonStore.getState().season.blackBoxCards!.length, 1);
  assert.deepEqual(useMetaStore.getState().unlockedArchives, ['01']);
});

test('old session callbacks cannot fail or claim a fresh attempt while archive progress survives restart', () => {
  enterNight({ detained: true });
  closeCircuit();
  const oldAttempt = useSeasonStore.getState().beginTerminal()!;
  assert.equal(useSeasonStore.getState().claimTerminal(oldAttempt.id), true);
  useSeasonStore.getState().restart();
  assert.deepEqual(useSeasonStore.getState().nightAttempts, {});
  assert.deepEqual(useMetaStore.getState().unlockedArchives, ['01']);
  enterNight({ detained: true });
  const newAttempt = useSeasonStore.getState().beginTerminal()!;
  assert.notEqual(newAttempt.sessionId, oldAttempt.sessionId);
  assert.notEqual(newAttempt.id, oldAttempt.id);
  const current = useSeasonStore.getState().season;
  useSeasonStore.getState().failTerminal(oldAttempt.id);
  assert.equal(useSeasonStore.getState().claimTerminal(oldAttempt.id), false);
  assert.strictEqual(useSeasonStore.getState().season, current);
  assert.equal(useSeasonStore.getState().nightAttempts[newAttempt.id]!.status, 'ACTIVE');
  assert.equal(useSeasonStore.getState().claimTerminal(newAttempt.id), true);
  assert.deepEqual(useMetaStore.getState().unlockedArchives, ['01', '02']);
});

test('a previous day active callback cannot claim against a different current night or fail its attempt', () => {
  enterNight({ day: 2, detained: true });
  closeCircuit();
  const prior = useSeasonStore.getState().beginTerminal()!;
  const state = useSeasonStore.getState().season;
  useSeasonStore.setState({ season: { ...state, day: 3 } });
  const current = useSeasonStore.getState().beginTerminal()!;
  assert.notEqual(prior.nightId, current.nightId);
  assert.equal(useSeasonStore.getState().claimTerminal(prior.id), false);
  useSeasonStore.getState().failTerminal(prior.id);
  assert.equal(useSeasonStore.getState().nightAttempts[current.id]!.status, 'ACTIVE');
  assert.equal(useSeasonStore.getState().claimTerminal(current.id), true);
  assert.deepEqual(useMetaStore.getState().unlockedArchives, ['01']);
});

test('leaving night or losing the human seat blocks a pending success callback without granting anything', () => {
  const night = enterNight({ detained: true });
  closeCircuit();
  const attempt = useSeasonStore.getState().beginTerminal()!;
  useSeasonStore.setState({ season: { ...night, phase: 'DEATH_MATCH' } });
  assert.equal(useSeasonStore.getState().claimTerminal(attempt.id), false);
  useSeasonStore.setState({ season: { ...night, players: night.players.map((player) => player.isHuman ? { ...player, isAlive: false } : player) } });
  assert.equal(useSeasonStore.getState().claimTerminal(attempt.id), false);
  assert.deepEqual(useMetaStore.getState().unlockedArchives, []);
  assert.equal(useSeasonStore.getState().season.blackBoxCards?.length ?? 0, 0);
});

test('claimed resource cards cannot mutate an active game clone and redeem only once in a safe preparation phase', () => {
  enterNight({ detained: true });
  closeCircuit();
  const attempt = useSeasonStore.getState().beginTerminal()!;
  assert.equal(useSeasonStore.getState().claimTerminal(attempt.id), true);
  const claimed = useSeasonStore.getState().season;
  const cardId = claimed.blackBoxCards![0]!.id;
  for (const phase of ['MAIN_MATCH', 'DEATH_MATCH'] as const) {
    const active = { ...claimed, phase };
    useSeasonStore.setState({ season: active, error: null });
    useSeasonStore.getState().redeemCard(cardId);
    assert.strictEqual(useSeasonStore.getState().season, active);
    assert.match(useSeasonStore.getState().error!, /备战阶段/);
    assert.equal(humanBalance(), 0);
    assert.equal(useSeasonStore.getState().season.blackBoxCards![0]!.isUsed, false);
  }
  useSeasonStore.setState({ season: { ...claimed, phase: 'PRE_MATCH_SOCIAL' }, error: null });
  useSeasonStore.getState().redeemCard(cardId);
  const redeemed = useSeasonStore.getState().season;
  assert.equal(humanBalance(), 2);
  assert.equal(redeemed.blackBoxCards![0]!.isUsed, true);
  assert.equal(new Set(redeemed.players.flatMap((player) => player.pieces.map((piece) => piece.id))).size, 2);
  useSeasonStore.getState().redeemCard(cardId);
  assert.strictEqual(useSeasonStore.getState().season, redeemed);
  assert.equal(humanBalance(), 2);
  assert.deepEqual(useMetaStore.getState().unlockedArchives, ['01']);
});

test('night and nomination preparations can both redeem the resource card before a main or duel is mounted', () => {
  for (const phase of ['NIGHT_SHIFT', 'ELIMINATION_PICK'] as const) {
    useSeasonStore.getState().restart();
    enterNight({ detained: true });
    closeCircuit();
    const attempt = useSeasonStore.getState().beginTerminal()!;
    assert.equal(useSeasonStore.getState().claimTerminal(attempt.id), true);
    const claimed = useSeasonStore.getState().season;
    useSeasonStore.setState({ season: { ...claimed, phase } });
    useSeasonStore.getState().redeemCard(claimed.blackBoxCards![0]!.id);
    assert.equal(useSeasonStore.getState().error, null);
    assert.equal(humanBalance(), 2);
    assert.equal(useSeasonStore.getState().season.blackBoxCards![0]!.isUsed, true);
  }
});

test('developer preview is unavailable by default and cannot interrupt an already running main match', () => {
  const original = useSeasonStore.getState().season;
  assert.equal(original.developerSkipMain, false);
  useSeasonStore.getState().startNightPreview(false);
  assert.strictEqual(useSeasonStore.getState().season, original);
  assert.match(useSeasonStore.getState().error!, /开发者跳过/);
  assert.deepEqual(useSeasonStore.getState().nightAttempts, {});
  assert.deepEqual(useMetaStore.getState().imprints, []);
  useSeasonStore.getState().setDeveloperSkipMain(true);
  useSeasonStore.getState().enterMain();
  const main = useSeasonStore.getState().season;
  useSeasonStore.getState().startNightPreview(true);
  assert.strictEqual(useSeasonStore.getState().season, main);
  assert.match(useSeasonStore.getState().error!, /开发者跳过/);
});

test('explicitly enabled preview clearly creates an isolated test night and cannot silently enable itself on restart', () => {
  useSeasonStore.getState().setDeveloperSkipMain(true);
  const sourceSession = useSeasonStore.getState().season.sessionId;
  useSeasonStore.getState().startNightPreview(true);
  const preview = useSeasonStore.getState().season;
  assert.notEqual(preview.sessionId, sourceSession);
  assert.equal(preview.phase, 'NIGHT_SHIFT');
  assert.equal(preview.day, 2);
  assert.equal(preview.developerSkipMain, true);
  assert.equal(preview.players.find((player) => player.isHuman)!.isDetained, true);
  assert.equal(humanBalance(), 4);
  assert.match(preview.log[0]!, /P2 开发者测试夜/);
  assert.equal(useSeasonStore.getState().beginTerminal()!.deadlineAt, null);
  useSeasonStore.getState().restart();
  assert.equal(useSeasonStore.getState().season.developerSkipMain, false);
  assert.deepEqual(useSeasonStore.getState().nightAttempts, {});
  assert.equal(humanBalance(), 0);
});
