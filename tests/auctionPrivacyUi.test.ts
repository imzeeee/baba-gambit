import assert from 'node:assert/strict';
import test from 'node:test';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {createRelationshipMatrix} from '../src/ai/relationships';
import {createSeasonPlayers} from '../src/data/npcs';
import {buildAuctionPublicView, createAuction, resolveAuctionRound} from '../src/minigames/blindAuction/engine';
import AuctionValuation from '../src/minigames/blindAuction/Valuation';

test('auction SVG and DOM contain the viewer clue but no hidden value, opponent clue or future value', () => {
  const players = createSeasonPlayers().slice(0, 4);
  const state = createAuction({players, relationships: createRelationshipMatrix(players), contracts: [], socialSignals: [], day: 1, matchId: 'ui-privacy', rngSeed: 4});
  state.hiddenLots[0] = {round: 1, trueValue: 47, clues: {human: {kind: 'LOWER', min: 17}, 'lin-mo': {kind: 'UPPER', max: 49}, 'lu-xiao': {kind: 'PARITY', parity: 'ODD'}, 'su-wan': {kind: 'RANGE', min: 43, max: 48}}};
  const view = buildAuctionPublicView(state);
  const before = renderToStaticMarkup(createElement(AuctionValuation, {data: view}));
  assert.match(before, /真值封存/);
  assert.match(before, /真值不低于 17/);
  assert.doesNotMatch(before, /真值 47|真值不高于 49|真值为奇数|43–48/);
  assert.doesNotMatch(before, /hiddenLots|profitByPlayer|trueValue|clues/);
  const poisonous = structuredClone(state);
  poisonous.hiddenLots.forEach(lot => {
    Object.defineProperty(lot, 'trueValue', {get() {throw new Error('unsettled value read');}});
    Object.keys(lot.clues).filter(id => id !== 'human').forEach(id => Object.defineProperty(lot.clues, id, {get() {throw new Error('opponent clue read');}}));
  });
  assert.equal(renderToStaticMarkup(createElement(AuctionValuation, {data: buildAuctionPublicView(poisonous)})), before);
  const settled = resolveAuctionRound({...state, status: 'AWAITING_REVEAL', bids: Object.fromEntries(players.map((player, i) => [player.id, [10,9,3,0][i]!]))});
  const after = renderToStaticMarkup(createElement(AuctionValuation, {data: buildAuctionPublicView(settled)}));
  assert.match(after, /真值 47/);
  assert.match(after, /中标价 10 · 赚 37/);
  assert.doesNotMatch(after, /真值不高于 49|真值为奇数|43–48/);
});
