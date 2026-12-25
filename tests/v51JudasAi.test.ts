import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/v40/bootstrap';
import {isJudasProtected, nominationAdjustment, withJudasTactics} from '../src/narrative/judasAi';
import {syncMystery} from '../src/narrative/coldroomMystery';
import {createConfiguredSeason, pickEliminationOpponent, chooseDeathGame, completeSeasonDuel} from '../src/season/engine';
import {startColdroom} from '../src/story/campaign';
import {useSeasonStore} from '../src/store/useSeasonStore';
import type {SeasonState} from '../src/types/season';
import {createSeasonConfig, type SeasonMode} from '../src/v2/types';

function campaign(mode: SeasonMode = 'grand_5d'): SeasonState {
  const config = createSeasonConfig(mode, 'pro', 51009);
  const s = syncMystery(undefined, startColdroom(createConfiguredSeason('duel', config)));
  assert.ok(s.judas?.judasId);
  return {...s, phase:'MAIN_MATCH'};
}

for (const mode of ['grand_5d', 'compact_3d'] as const) {
  test(mode + ' | temporary opening discipline does not expose the case or overwrite any player', () => {
    const s = campaign(mode), before = structuredClone(s);
    const earlyDays = mode === 'grand_5d' ? 2 : 1;
    for (let day = 1; day <= s.config!.days; day++) {
      assert.equal(isJudasProtected({...s, day}), day <= earlyDays);
    }
    const seats = withJudasTactics(s, s.players);
    const actor = seats.find(p => p.id === s.judas!.judasId)!;
    assert.ok(actor.personality.risk <= .16 && actor.personality.logic >= .9);
    assert.doesNotMatch(JSON.stringify(seats), /judasId|statements|closeCall/);
    for (const p of s.players) if (p.id !== actor.id) assert.equal(seats.find(a => a.id === p.id), p);
    assert.deepEqual(s, before);
    const duel: SeasonState = {...s, phase:'DEATH_MATCH'};
    for (const opponent of [s.players[0]!, s.players.find(p => !p.isHuman && p.id !== actor.id)!]) {
      const original = s.players.find(p => p.id === actor.id)!;
      const pair = [opponent, original];
      const adjusted = withJudasTactics(duel, pair);
      assert.equal(adjusted[0], opponent);
      assert.ok(adjusted[1]!.personality.risk < original.personality.risk);
      assert.equal(adjusted[1]!.hasImmunity, false);
      assert.equal(withJudasTactics({...duel, day:earlyDays + 1}, pair), pair);
    }
  });

  test(mode + ' | after day one, an exposed lead cools aggression and a deficit invites a comeback', () => {
    const s = campaign(mode);
    const urgency = (lead: boolean) => {
      const players = s.players.map(p => ({
        ...p,
        pieces: (p.id === s.judas!.judasId) === lead
          ? [{id:p.id, source:'TRADE' as const, glyphId:'NONE' as const, isFlipped:false, rotation:0 as const}] : [],
      }));
      return withJudasTactics({...s, day:3, players}, players)
        .find(p => p.id === s.judas!.judasId)!.foodPersona!.offense;
    };
    assert.ok(urgency(true) < urgency(false));
  });
}

test('finals, pure, debug, legacy and eliminated actors keep their original match decisions', () => {
  const s = campaign();
  assert.equal(withJudasTactics(s, s.players, true), s.players);
  assert.equal(nominationAdjustment(s, s.judas!.judasId!, true), 0);
  for (const patch of [
    {finalStage:'SEMIFINAL'}, {finalStage:'FINAL'}, {judas:undefined}, {coldroom:undefined},
    {config:{...s.config!, playMode:'pure'}}, {developerOverridePreview:true}, {developerSkipMain:true},
    {players:s.players.map(p => ({...p, isAlive:p.id !== s.judas!.judasId}))},
  ] satisfies Partial<SeasonState>[]) {
    const run: SeasonState = {...s, ...patch};
    assert.equal(isJudasProtected(run), false);
    assert.equal(withJudasTactics(run, run.players), run.players);
  }
});

test('soft nomination penalty never vetoes human choice, forced NPC choice or an actual duel loss', () => {
  const s = campaign(), id = s.judas!.judasId!;
  const opponent = s.players.find(p => !p.isHuman && p.id !== id)!.id;
  const pick = (loserId: string): SeasonState => ({
    ...s, phase:'ELIMINATION_PICK',
    mainResult:{loserId, winnerId:s.players.find(p => p.id !== id && p.id !== loserId)!.id,
      detainedPlayerId:id, rankingIds:s.players.map(p => p.id)},
  });
  assert.ok(nominationAdjustment(pick(opponent), id) < 0);
  assert.equal(nominationAdjustment(pick(opponent), 'human'), 0);
  const forced = pick(opponent);
  forced.players = forced.players.map(p => ({...p, hasImmunity:p.id !== id && p.id !== opponent}));
  assert.deepEqual(pickEliminationOpponent(forced).eliminationPair, [opponent, id]);
  const nomination = pickEliminationOpponent(pick('human'), id);
  assert.deepEqual(nomination.eliminationPair, ['human', id]);
  const duel = chooseDeathGame(nomination, nomination.deathCandidates![0]!, 'human');
  const settled = completeSeasonDuel(duel, {
    winnerIds:['human'], loserId:id, pieceRewards:{}, summaryLog:[],
    playerStatsDelta:{bluffsAttempted:0, bluffsCaught:0, betrayalsCommitted:0, piecesBurned:0},
  }, duel.duelId);
  assert.equal(settled.players.find(p => p.id === id)!.isAlive, false);
  assert.deepEqual(settled.lastDuelResult?.winnerIds, ['human']);
});

test('a plain NO.09 restart keeps the coldroom and initializes a fresh case', () => {
  const old = useSeasonStore.getState();
  try {
    old.startSeason(createSeasonConfig('compact_3d','pro',51), true);
    old.beginPlainBackground(useSeasonStore.getState().loadEpoch);
    assert.equal(useSeasonStore.getState().season.backgroundPending, false);
    old.restart();
    const next = useSeasonStore.getState().season;
    assert.equal(next.coldroom, true);
    assert.ok(next.judas?.judasId);
    assert.deepEqual(next.judas.statements, []);
    assert.equal(next.players.length, 6);
  } finally {
    useSeasonStore.setState(old, true);
  }
});
