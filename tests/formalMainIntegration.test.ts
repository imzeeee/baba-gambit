import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createAuction, declareAuctionInterest, prepareAuctionBids, lockAuctionBid,
  resolveAuctionRound, nextAuctionRound, getAuctionResult,
} from '../src/minigames/blindAuction/engine';
import {
  createMinorityGame, declareMinorityRound, lockMinorityVote, resolveMinorityRound,
  getMinorityResult, advanceMinorityRound,
} from '../src/minigames/minorityGame/engine';
import { createSeason, social, enterMainMatch, completeMainMatch } from '../src/season/engine';
import { getScheduledMainMatch } from '../src/minigames/registry';
import { createSeededRng } from '../src/utils/rng';

test('a real five-round auction breach is applied exactly once by the season host, with no matrix replacement', () => {
  const promised = social(createSeason('real-auction'), { kind: 'ALLIANCE', targetId: 'chen-yu', scope: 'NO_ATTACK' }, () => 0);
  const host = enterMainMatch(promised, createSeededRng(4));
  let game = createAuction({ players: host.players, relationships: host.relationships, contracts: host.contracts,
    socialSignals: host.socialSignals, day: host.day, matchId: host.mainMatchId });
  for (let round = 1; round <= 5; round++) {
    game = prepareAuctionBids(declareAuctionInterest(game, 'human', true), () => 0);
    assert.equal(game.declarations['chen-yu'], true);
    game = resolveAuctionRound(lockAuctionBid(game, 'human', 1));
    if (round < 5) game = nextAuctionRound(game);
  }
  const result = getAuctionResult(game);
  const contract = promised.contracts[0]!;
  assert.equal(result.breaches.filter((event) => event.contractId === contract.id).length, 1);
  const settled = completeMainMatch(host, result, host.mainMatchId);
  assert.equal(settled.phase, 'ELIMINATION_PICK');
  assert.deepEqual(settled.relationships['chen-yu']['human'], game.relationships['chen-yu']['human']);
  assert.equal(settled.players.find((player) => player.id === 'chen-yu')!.memory.observedPlayerBetrayals, 1);
  assert.equal(settled.players.reduce((sum, player) => sum + player.pieces.length, 0), 3);
  assert.ok(settled.players.every((player) => player.tempChips === 0 && player.isAlive));
  assert.strictEqual(completeMainMatch(settled, result, host.mainMatchId), settled);
  assert.equal(host.contracts.find((entry) => entry.id === contract.id)!.isBroken, false);
});

test('a real minority ballot writes the broken pact back while keeping all five season survivors alive', () => {
  const initial = createSeason('real-minority');
  const dayTwo = { ...initial, day: 2, players: initial.players.map((player) => player.id === 'xia-zhi' ? { ...player, isAlive: false } : player) };
  const promised = social(dayTwo, { kind: 'ALLIANCE', targetId: 'chen-yu', scope: 'COOP_VOTE' }, () => 0);
  const host = enterMainMatch(promised, createSeededRng(2));
  let game = declareMinorityRound(createMinorityGame({ players: host.players, relationships: host.relationships,
    contracts: host.contracts, socialSignals: host.socialSignals, day: 2, matchId: host.mainMatchId }), 'B', createSeededRng(5));
  for (const id of game.activeIds) game = lockMinorityVote(game, id, id === 'human' || id === 'chen-yu' ? 'A' : 'B');
  game = resolveMinorityRound(game);
  while(game.phase!=='FINISHED'){game=declareMinorityRound(advanceMinorityRound(game),'B',createSeededRng(game.round));for(const id of game.activeIds)game=lockMinorityVote(game,id,id==='human'?'A':'B');game=resolveMinorityRound(game);}
  const result = getMinorityResult(game);
  assert.deepEqual(result.winnerIds,['human']);
  const settled = completeMainMatch(host, result, host.mainMatchId);
  assert.equal(settled.players.filter((player) => player.isAlive).length, 5);
  assert.deepEqual(settled.relationships['chen-yu']['human'], game.relationships['chen-yu']['human']);
  assert.ok(settled.players.find((player) => player.id === 'chen-yu')!.isTilted);
  assert.equal(settled.players.reduce((sum, player) => sum + player.pieces.length, 0), 2);
  assert.equal(settled.players.filter((player) => player.hasImmunity).length, 1);
  assert.strictEqual(completeMainMatch(settled, result, host.mainMatchId), settled);
});

test('the plugin registry dispatches two distinct formal plugins over the unchanged three-day schedule', () => {
  const first = getScheduledMainMatch(1);
  const second = getScheduledMainMatch(2);
  const third = getScheduledMainMatch(3);
  assert.equal(first.id, 'blindAuction');
  assert.equal(second.id, 'minorityGame');
  assert.equal(third.id, first.id);
  assert.notEqual(first.View, second.View);
  assert.equal(first.kind, 'MAIN_MATCH');
});
