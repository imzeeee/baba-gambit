import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { seasonPixelPlacements, withColdroomFormalContext } from '../src/coldroom/formalActions';
import { readExploreState } from '../src/coldroom/exploreState';
import { ensureM2 } from '../src/m2/engine';
import { readMystery } from '../src/narrative/coldroomMystery';
import { mysterySocial } from '../src/narrative/mysterySocial';
import { publicRelationshipReadout } from '../src/v34m2/publicPacts';
import MysterySocialPanel from '../src/narrative/MysterySocialPanel';
import { createConfiguredSeason } from '../src/season/engine';
import type { PersonalityVector, PieceItem } from '../src/types/game';
import type { SeasonState } from '../src/types/season';
import { createSeasonConfig, type SeasonMode } from '../src/v2/types';

const coin: PieceItem = { id: 'proof-coin', source: 'MAIN_MATCH', isFlipped: true, glyphId: 'C', rotation: 180 };
test('social receipt rounds the display without modifying fractional relationship state',()=>{
  const {s,id}=meeting();
  const edge=s.relationships[id]!.human!;
  edge.trust=31.400000000000006;
  assert.equal(publicRelationshipReadout(s.relationships,[],id).trust,31.4);
  assert.equal(edge.trust,31.400000000000006);
});
function meeting(traits: Partial<PersonalityVector> = {}, mode: SeasonMode = 'grand_5d') {
  const base = ensureM2(createConfiguredSeason('mystery-social', createSeasonConfig(mode, 'pro', 51)));
  const id = base.players.find(p => !p.isHuman)!.id;
  const s: SeasonState = {
    ...base, coldroom: true, mystery: readMystery({ evidence: ['scale'], keys: ['KEY_PRICE'] }),
    m2: { ...base.m2!, currentRoomId: base.m2!.locations[id] },
    players: base.players.map(p => p.isHuman ? { ...p, pieces: [coin] } :
      p.id === id ? { ...p, personality: { logic: .5, loyalty: .9, vengeance: .3, risk: .2, ...traits } } : p),
  };
  return { s, id };
}

for (const mode of ['grand_5d', 'compact_3d'] as const) {
  test(mode + ' · a loyal witness signs a real intel pact once and learns the truth', () => {
    const { s, id } = meeting({}, mode);
    const old = structuredClone(s);
    const next = mysterySocial(s, id, 'show');
    assert.deepEqual(s, old);
    assert.equal(next.rngStep, s.rngStep);
    assert.equal(next.actionPoints, s.actionPoints - 1);
    assert.equal(next.m2!.interactionCount, s.m2!.interactionCount + 1);
    assert.equal(next.mystery?.sharedWith, id);
    assert.deepEqual(next.mystery?.shownTo, [id]);
    assert.deepEqual(next.mystery?.evidence, ['scale']);
    const pact = next.contracts.at(-1)!;
    assert.equal(pact.scope, 'SHARE_INFO');
    assert.equal(pact.dayCreated, next.day);
    assert.ok(next.relationships[id].human.contractIds.includes(pact.id));
    assert.ok(next.relationships.human[id].contractIds.includes(pact.id));
    assert.equal(next.players.find(p => p.id === id)!.memory.trustTowardPlayer, 16);
    assert.equal(mysterySocial(next, id, 'show'), next);
  });

  test(mode + ' · transfer preserves the actual glyph, updates price, cannot be repeated after save', () => {
    const { s, id } = meeting({}, mode);
    const before = structuredClone(s);
    const next = mysterySocial(s, id, 'gift');
    assert.deepEqual(s, before);
    assert.equal(next.players.find(p => p.isHuman)?.pieces.length, 0);
    assert.deepEqual(next.players.find(p => p.id === id)?.pieces, [coin]);
    assert.equal(next.actionPoints, s.actionPoints - 1);
    assert.equal(next.relationships[id].human.trust, 10);
    assert.match(next.log.at(-1)!, /身价升至 1.*后厨/);
    const loaded = { ...next, players: s.players, mystery: readMystery(JSON.parse(JSON.stringify(next.mystery))) };
    assert.deepEqual(loaded.mystery.giftedTo, [id]);
    assert.equal(mysterySocial(loaded, id, 'gift'), loaded);
  });
}

test('a vindictive witness takes the photo as a threat while an analytical one will cross-check', () => {
  const { s, id } = meeting({ vengeance: 1 });
  s.mystery = readMystery({ evidence: ['photo'] });
  const angry = mysterySocial(s, id, 'show');
  assert.equal(angry.mystery?.sharedWith, undefined);
  assert.equal(angry.relationships[id].human.grudge, 16);
  assert.equal(angry.players.find(p => p.id === id)?.memory.grudgeByTarget.human, 16);
  const { s: careful } = meeting({ loyalty: .3, logic: .9 });
  const checked = mysterySocial(careful, id, 'show');
  assert.equal(checked.relationships[id].human.trust, 9);
  assert.equal(checked.mystery?.sharedWith, undefined);
  assert.equal(mysterySocial(careful, id, 'gift').relationships[id].human.grudge, 8);
});

test('sharing with an existing ally never duplicates or inspects hidden pact intentions', () => {
  const { s, id } = meeting({ loyalty: .2 });
  s.contracts.push({ id: 'pact', members: ['human', id], dayCreated: s.day, isBroken: false,
    scope: 'NO_ATTACK', plannedBetrayerIds: [id] });
  const shared = mysterySocial(s, id, 'show');
  assert.equal(shared.contracts, s.contracts);
  assert.equal(shared.mystery?.sharedWith, id);
  const pact = s.contracts.at(-1)!;
  const honest = mysterySocial({ ...s, contracts: [{ ...pact, plannedBetrayerIds: [] }] }, id, 'show');
  assert.deepEqual(shared.log, honest.log);
  assert.deepEqual(shared.mystery, honest.mystery);
  assert.equal(mysterySocial({ ...s, contracts: [{ ...pact, isBroken: true }] }, id, 'show').mystery?.sharedWith, undefined);
});

test('formal guards reject unavailable actions without modifying any season state', () => {
  const { s, id } = meeting();
  for (const invalid of [
    { ...s, mystery: undefined }, { ...s, mystery: readMystery() }, { ...s, actionPoints: 0 },
    { ...s, phase: 'NIGHT_SHIFT' }, { ...s, config: { ...s.config!, playMode: 'pure' } },
    { ...s, players: s.players.map(p => p.id === id ? { ...p, isAlive: false } : p) },
    { ...s, m2: { ...s.m2!, pendingNegotiationId: 'unresolved' } },
    { ...s, m2: { ...s.m2!, locations: {} } },
  ] satisfies SeasonState[]) {
    for (const action of ['gift', 'show'] as const) assert.equal(mysterySocial(invalid, id, action), invalid);
  }
  const broke = { ...s, players: s.players.map(p => ({ ...p, pieces: [] })) };
  assert.equal(mysterySocial(broke, id, 'gift'), broke);
  assert.equal(mysterySocial(s, 'human', 'gift'), s);
});

test('pixel conversations project a nearby witness only for the duration of the action', () => {
  const { s, id } = meeting();
  const { roomId, position } = seasonPixelPlacements(s).find(p => p.id === id)!;
  s.exploration = { ...readExploreState(undefined, s.sessionId), pixel: { roomId, position } };
  const next = withColdroomFormalContext(s, id, context => mysterySocial(context, id, 'gift'));
  assert.equal(next.actionPoints, s.actionPoints - 1);
  assert.equal(next.m2?.currentRoomId, s.m2?.currentRoomId);
  assert.deepEqual(next.m2?.locations, s.m2?.locations);
  assert.deepEqual(next.mystery?.giftedTo, [id]);
});

test('both formal views only expose unlocked actions, their costs and the transaction receipt', () => {
  const { s, id } = meeting();
  for (const roam of [true, false]) {
    const render = (season: SeasonState) => renderToStaticMarkup(createElement(MysterySocialPanel, { season, targetId: id, roam }));
    assert.equal(render({ ...s, mystery: undefined }), '');
    assert.equal(render({ ...s, mystery: readMystery() }), '');
    assert.match(render(s), /亮出证物 · 1 AP/);
    assert.match(render(s), /场外赠予匹斯 · 1 AP \/ ◇1/);
    assert.match(render(mysterySocial(s, id, 'show')), /签下今日情报同盟/);
    assert.match(render(mysterySocial(s, id, 'gift')), /已转赠/);
  }
});
