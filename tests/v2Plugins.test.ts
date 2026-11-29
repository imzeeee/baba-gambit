import assert from 'node:assert/strict';
import test from 'node:test';
import { createConfiguredSeason, createSeason } from '../src/season/engine';
import { createSeasonConfig } from '../src/v2/types';
import { createTrackedRng } from '../src/v2/random';
import { GameRegistry, getMainPlugin, getDeathPlugin, listMainPlugins, listDeathPlugins, initializeMainMatch } from '../src/minigames/registry';
import { listMainMetadata, listDeathMetadata } from '../src/minigames/catalog';
import type { MainMatchInitContext, MainMatchPlugin, PluginRuntimeSnapshot } from '../src/v2/pluginTypes';
import { acceptedRuntime, validateAuctionRuntime, validateMinorityRuntime, validateBlackWhiteRuntime } from '../src/v2/pluginRuntime';
import {
  createAuction, declareAuctionInterest, prepareAuctionBids, lockAuctionBid, resolveAuctionRound, nextAuctionRound, type AuctionState,
} from '../src/minigames/blindAuction/engine';
import {
  createMinorityGame, declareMinorityRound, lockMinorityVotes, resolveMinorityRound, advanceMinorityRound, type MinorityState,
} from '../src/minigames/minorityGame/engine';
import { createMatch, lockCard, resolveRound, advanceRound, resolveTiebreak, buildAiObservation, type BlackAndWhiteState, type CardValue } from '../src/minigames/blackAndWhite/engine';
import { chooseCard } from '../src/minigames/blackAndWhite/ai';
import { createSeededRng } from '../src/utils/rng';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

function context(count = 8, id = 'plugin-test'): MainMatchInitContext {
  const season = createConfiguredSeason('plugin-season', createSeasonConfig('grand_5d', 'pro', 42));
  return {players: season.players.slice(0, count), relationships: season.relationships, contracts: [], socialSignals: [], day: 1, matchId: id, difficulty: 'pro', rngSeed: 42};
}

test('the registry exposes exactly the three implemented plugins and metadata agrees with actual view entries', () => {
  assert.deepEqual(listMainPlugins().map((game) => game.id), ['blindAuction','minorityGame']);
  assert.deepEqual(listDeathPlugins().map((game) => game.id), ['blackAndWhite']);
  assert.deepEqual(listMainMetadata().map((game) => game.id), listMainPlugins().map((game) => game.id));
  assert.deepEqual(listDeathMetadata().map((game) => game.id), listDeathPlugins().map((game) => game.id));
  assert.ok(listMainPlugins().every((plugin) => plugin.minPlayers === 3 && plugin.maxPlayers === 8 && typeof plugin.View === 'function'));
  assert.throws(() => getMainPlugin('not-implemented'));
  assert.throws(() => getDeathPlugin('future-game'));
});

test('isolated registration rejects duplicate ids across kinds and has no effect on the live practice pool', () => {
  const registry = new GameRegistry();
  const main = getMainPlugin('blindAuction');
  registry.registerMain(main);
  assert.strictEqual(registry.getMain(main.id), main);
  assert.throws(() => registry.registerMain(main));
  assert.throws(() => registry.registerDeath({...getDeathPlugin('blackAndWhite'), id: main.id}));
  assert.throws(() => registry.registerMain({...main, id: 'unsupported', maxPlayers: 6}));
  assert.equal(listMainPlugins().length, 2);
});

test('modifier mount hooks are explicit and refuse unsupported or wrongly scoped effects', () => {
  const registry = new GameRegistry();
  let calls = 0;
  const plugin: MainMatchPlugin = {...getMainPlugin('blindAuction'), id: 'test-only-hook',
    onModifierMount: (ctx) => { calls++; return {...ctx, initialChips: 22}; }};
  registry.registerMain(plugin);
  const modifier = {id: 'test-hook', name: '测试挂点', description: 'No live modifier is registered in M1.', appliesTo: 'main' as const};
  const state = registry.createMain(plugin.id, {...context(), modifier}) as AuctionState;
  assert.equal(calls, 1); assert.ok(state.players.every((player) => player.tempChips === 22));
  assert.throws(() => registry.createMain(plugin.id, {...context(), modifier: {...modifier, appliesTo: 'death'}}));
  assert.throws(() => initializeMainMatch('blindAuction', {...context(), modifier}));
  assert.equal(listMainPlugins().length, 2, 'Tests do not add a new production game.');
});

test('legacy constructors retain their original entry boundaries while standard plugins accept 3–8 entrants', () => {
  const ctx = context(3);
  assert.throws(() => createAuction(ctx));
  assert.throws(() => createMinorityGame(context(8)));
  assert.equal((getMainPlugin('blindAuction').createInitialState(ctx) as AuctionState).players.length, 3);
  assert.equal((getMainPlugin('minorityGame').createInitialState(context(8)) as MinorityState).players.length, 8);
});

test('registered auction initialization applies difficulty economy without mutating host players', () => {
  const plugin = getMainPlugin('blindAuction');
  const ctx = context(); const before = structuredClone(ctx);
  for (const [difficulty, expected] of [['rookie',35],['pro',30],['god',27]] as const) {
    const state = plugin.createInitialState({...ctx, difficulty}) as AuctionState;
    assert.ok(state.players.every((player) => player.tempChips === expected));
    assert.equal(plugin.validateRuntime(state, ctx), true);
  }
  assert.deepEqual(ctx, before);
});

test('auction registered rules finish and rank every participant at each scale from three to eight', () => {
  const plugin = getMainPlugin('blindAuction');
  for (let count = 3; count <= 8; count++) {
    const ctx = context(count, `auction-${count}`), rng = createSeededRng(count);
    let state = plugin.createInitialState(ctx) as AuctionState;
    for (let round = 0; round < 5; round++) {
      state = prepareAuctionBids(declareAuctionInterest(state, 'human', true), rng);
      state = resolveAuctionRound(lockAuctionBid(state, 'human', 0));
      if (state.status !== 'FINISHED') state = nextAuctionRound(state);
    }
    const result = plugin.getResult(state);
    assert.equal(result.rankingIds.length, count); assert.equal(new Set(result.rankingIds).size, count);
    assert.equal(result.winnerIds.length, 1); assert.equal(state.status, 'FINISHED');
    assert.equal(validateAuctionRuntime(state, ctx.players, ctx.matchId), true);
  }
});

test('minority registered rules converge for all 3–8-player scales including observed human elimination', () => {
  const plugin = getMainPlugin('minorityGame');
  for (let count = 3; count <= 8; count++) {
    const ctx = context(count, `minority-${count}`), rng = createSeededRng(count);
    let state = plugin.createInitialState(ctx) as MinorityState;
    for (let step = 0; step < 100 && state.phase !== 'FINISHED'; step++) {
      if (state.phase === 'DECLARE') state = declareMinorityRound(state, state.activeIds.includes('human') ? 'A' : undefined, rng);
      else if (state.phase === 'VOTE') state = lockMinorityVotes(state, state.activeIds.includes('human') ? 'B' : undefined, rng);
      else if (state.phase === 'REVEAL') state = resolveMinorityRound(state);
      else state = advanceMinorityRound(state);
    }
    const result = plugin.getResult(state);
    assert.equal(result.rankingIds.length, count); assert.equal(new Set(result.rankingIds).size, count);
    assert.ok(result.winnerIds.length > 0 && result.winnerIds.length <= 2);
    assert.equal(validateMinorityRuntime(state, ctx.players, ctx.matchId), true);
  }
});

test('a serialized sealed auction and consumed RNG cursor resume to exactly the same future bids', () => {
  const ctx = context(), source = createTrackedRng(991);
  let state = getMainPlugin('blindAuction').createInitialState(ctx) as AuctionState;
  state = prepareAuctionBids(declareAuctionInterest(state, 'human', true), source.next);
  const snapshot: PluginRuntimeSnapshot = JSON.parse(JSON.stringify({pluginId: 'blindAuction', matchId: ctx.matchId, state,
    rngStep: source.getStep(), profileDelta: {bidsPlaced: 0}}));
  const restored = acceptedRuntime(snapshot, 'blindAuction', ctx.matchId, (value) => validateAuctionRuntime(value, ctx.players, ctx.matchId))!;
  assert.ok(restored); assert.deepEqual((restored.state as AuctionState).bids, state.bids);
  const next = (current: AuctionState, rng: () => number) => prepareAuctionBids(declareAuctionInterest(nextAuctionRound(resolveAuctionRound(lockAuctionBid(current, 'human', 0))), 'human', false), rng);
  assert.deepEqual(next(restored.state as AuctionState, createTrackedRng(991, restored.rngStep).next), next(state, source.next));
});

test('invalid plugin ids, tokens, telemetry and corrupt private states cannot silently become valid checkpoints', () => {
  const ctx = context(), state = getMainPlugin('blindAuction').createInitialState(ctx);
  const snapshot: PluginRuntimeSnapshot = {pluginId: 'blindAuction', matchId: ctx.matchId, state, rngStep: 0, profileDelta: {bidsPlaced: 1}};
  const validate = (value: unknown) => validateAuctionRuntime(value, ctx.players, ctx.matchId);
  assert.ok(acceptedRuntime(snapshot, 'blindAuction', ctx.matchId, validate));
  assert.equal(acceptedRuntime({...snapshot, matchId: 'other'}, 'blindAuction', ctx.matchId, validate), undefined);
  assert.equal(acceptedRuntime({...snapshot, rngStep: -1}, 'blindAuction', ctx.matchId, validate), undefined);
  assert.equal(acceptedRuntime({...snapshot, profileDelta: {bidsPlaced: Number.NaN}}, 'blindAuction', ctx.matchId, validate), undefined);
  assert.equal(validateAuctionRuntime({...state as object, players: []}, ctx.players, ctx.matchId), false);
  assert.equal(validateMinorityRuntime({phase: 'DECLARE'}, ctx.players, ctx.matchId), false);
  assert.equal(validateBlackWhiteRuntime({round: 1}), false);
});

test('expired contracts involving already eliminated participants remain valid historical checkpoint data', () => {
  const original = createSeason();
  const ctx = context(3);
  ctx.contracts = [{id: 'past-day-contract', members: ['lin-mo','chen-yu'], dayCreated: 1, scope: 'NO_ATTACK', isBroken: true, plannedBetrayerIds: [], acceptedVia: 'ALLIANCE'} as never];
  ctx.relationships = {...original.relationships, ...ctx.relationships};
  const state = getMainPlugin('blindAuction').createInitialState(ctx);
  assert.equal(validateAuctionRuntime(state, ctx.players, ctx.matchId), true);
});

test('all difficulty card policies use only sanitized colors and the pro policy is exactly the legacy default', () => {
  const actor = createSeason().players.find((player) => !player.isHuman)!;
  const low = buildAiObservation(lockCard(createMatch(), 'human', 2));
  const high = buildAiObservation(lockCard(createMatch(), 'human', 8));
  assert.deepEqual(low, high);
  const profile = {cardsPlayed: 40, highCardsPlayed: 20, bidsPlaced: 10, bidAggressionTotal: 8, bluffOpportunities: 20, bluffsAttempted: 16};
  for (const difficulty of ['rookie','pro','god'] as const) {
    assert.deepEqual(chooseCard(low, actor, 1, createSeededRng(44), difficulty, profile), chooseCard(high, actor, 1, createSeededRng(44), difficulty, profile));
  }
  assert.deepEqual(chooseCard(low, actor, 1, createSeededRng(12)), chooseCard(low, actor, 1, createSeededRng(12), 'pro'));
});

test('god card policy actually responds to career tendencies rather than only relabeling the pro setting', () => {
  const actor = createSeason().players.find((player) => !player.isHuman)!;
  const observation = buildAiObservation(lockCard(createMatch(), 'human', 2));
  const passive = {cardsPlayed: 100, highCardsPlayed: 2, bluffOpportunities: 40, bluffsAttempted: 0};
  const aggressive = {...passive, highCardsPlayed: 90, bluffsAttempted: 38};
  assert.notDeepEqual(chooseCard(observation, actor, 1, createSeededRng(1), 'god', passive).probabilities,
    chooseCard(observation, actor, 1, createSeededRng(1), 'god', aggressive).probabilities);
});

test('death adapter reports the actual P0 winner and keeps runtime cards private in rendering', () => {
  const ctx = context(2), plugin = getDeathPlugin('blackAndWhite');
  const state = plugin.createInitialState({...ctx, contracts: []}) as {match: BlackAndWhiteState};
  assert.equal(plugin.validateRuntime(state, {...ctx, contracts: []}), true);
  assert.throws(() => plugin.getResult(state));
  for (let round = 0; round < 9 && state.match.status !== 'FINISHED'; round++) {
    const human = round as CardValue, ai = (8 - round) as CardValue;
    const first = state.match.turn!;
    state.match = lockCard(state.match, first, first === 'human' ? human : ai);
    state.match = lockCard(state.match, state.match.turn!, first === 'human' ? ai : human);
    state.match = resolveRound(state.match);
    if (state.match.status === 'ROUND_RESULT') state.match = advanceRound(state.match);
  }
  if (state.match.status === 'TIEBREAK') { let draw = 0; state.match = resolveTiebreak(state.match, () => draw++ === 0 ? 0.99 : 0); }
  assert.equal(plugin.getResult(state).winnerIds[0], 'human');
  const match = lockCard(createMatch('ai'), 'ai', 7);
  const html = renderToStaticMarkup(createElement(plugin.View, {...ctx, contracts: [], runtime: {pluginId: 'blackAndWhite', matchId: ctx.matchId, state: match, rngStep: 0, profileDelta: {}}, onBurnPiece: () => false, onComplete: () => undefined}));
  assert.match(html, /点数隐藏/); assert.equal(validateBlackWhiteRuntime(match), true);
});

test('registered death simulation is deterministic and refuses to simulate a real human participant', () => {
  const plugin = getDeathPlugin('blackAndWhite'), players = context().players.filter((player) => !player.isHuman).slice(0,2);
  const ctx = {players, contracts: [], day: 1, matchId: 'npc-duel', difficulty: 'god' as const};
  const initialized = plugin.createInitialState(ctx) as {match: BlackAndWhiteState; players: typeof players};
  assert.deepEqual(initialized.players.map((player) => player.id), players.map((player) => player.id));
  assert.doesNotThrow(() => plugin.getAiDecision(initialized, players[0]!.id, 'god', createSeededRng(71)));
  assert.deepEqual(plugin.simulate!(ctx, createSeededRng(71)), plugin.simulate!(ctx, createSeededRng(71)));
  assert.throws(() => plugin.simulate!({...ctx, players: context(2).players}, createSeededRng(71)));
});
