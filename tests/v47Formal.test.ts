import assert from 'node:assert/strict';
import test from 'node:test';
import { ensureM2, assertRoomTarget, proposeTactic, respondNegotiation } from '../src/m2/engine';
import type { NegotiationRecord, RoomId } from '../src/m2/types';
import { createConfiguredSeason, social } from '../src/season/engine';
import { createSeasonConfig } from '../src/v2/types';
import type { SeasonState } from '../src/types/season';
import { createSeededRng } from '../src/utils/rng';
import { COLDROOM_SPAWN, getColdroomRoom, isColdroomWalkable } from '../src/coldroom/coldroomMap';
import { moveExploreState, readExploreState, updateExplorePosition } from '../src/coldroom/exploreState';
import { seasonColdroomPlacements, withColdroomFormalContext, withColdroomNegotiationResponse } from '../src/coldroom/formalActions';

const roomMap: Record<string, RoomId> = { central_hall: 'hall', shelf_alcove: 'dining', waiting_room: 'infirmary', kitchen_door: 'smoking', potato_box: 'data_wall' };
function nearTarget(seed = 47): { state: SeasonState; targetId: string } {
  let state = ensureM2(createConfiguredSeason('formal-test', createSeasonConfig('grand_5d', 'pro', seed)));
  const placement = seasonColdroomPlacements(state)[0];
  state = { ...state, mainSchedule: ['blindAuction', ...state.mainSchedule!.slice(1)], exploration: {
    version: 1, mapRevision: 2, scope: state.runInstanceId ?? state.sessionId, position: { ...placement.position },
    revealedRooms: ['potato_box', placement.roomId], placementSeenIds: [], placementDay: state.day,
  } };
  return { state, targetId: placement.id };
}
function probe(state: SeasonState, targetId: string): SeasonState {
  return withColdroomFormalContext(state, targetId, context => {
    assertRoomTarget(context, targetId);
    return social(context, { kind: 'PROBE', paid: false, targetId }, createSeededRng('v47-formal-probe'));
  });
}

test('free exploration does not pay AP or advance rule RNG, while a formal action still costs 1 AP', () => {
  const { state, targetId } = nearTarget(), before = JSON.stringify(state);
  const moved = moveExploreState(state.exploration, 8, 0);
  assert.ok(isColdroomWalkable(moved.position));
  assert.equal(state.actionPoints, 4); assert.equal(JSON.stringify(state), before);
  const next = probe(state, targetId);
  assert.equal(next.actionPoints, state.actionPoints - 1);
  assert.equal(next.rngStep, state.rngStep); assert.equal(next.rngSeed, state.rngSeed);
  assert.equal(next.m2!.currentRoomId, state.m2!.currentRoomId); assert.equal(next.m2!.locations, state.m2!.locations);
  assert.ok(next.log.length > state.log.length); assert.ok(next.socialSignals.length > state.socialSignals.length);
  assert.equal(JSON.stringify(state), before);
});

test('temporary context projects every NPC, then restores only old room and locations', () => {
  const { state, targetId } = nearTarget(), placements = seasonColdroomPlacements(state);
  const next = withColdroomFormalContext(state, targetId, context => {
    assert.equal(context.actionPoints, state.actionPoints); assert.equal(context.rngStep, state.rngStep);
    assert.equal(context.m2!.currentRoomId, roomMap[placements.find(placement => placement.id === targetId)!.roomId]);
    for (const placement of placements) assert.equal(context.m2!.locations[placement.id], roomMap[placement.roomId]);
    return { ...context, actionPoints: context.actionPoints - 1, log: [...context.log, 'kept'], rngStep: (context.rngStep ?? 0) + 2,
      m2: { ...context.m2!, interactionCount: 19, rngStep: context.m2!.rngStep + 3, discoveredSquadIds: ['kept-squad'], pendingNegotiationId: 'kept-negotiation' } };
  });
  assert.equal(next.m2!.currentRoomId, state.m2!.currentRoomId); assert.equal(next.m2!.locations, state.m2!.locations);
  assert.equal(next.actionPoints, state.actionPoints - 1); assert.equal(next.rngStep, (state.rngStep ?? 0) + 2);
  assert.equal(next.log.at(-1), 'kept'); assert.equal(next.m2!.interactionCount, 19);
  assert.equal(next.m2!.rngStep, state.m2!.rngStep + 3); assert.deepEqual(next.m2!.discoveredSquadIds, ['kept-squad']);
  assert.equal(next.m2!.pendingNegotiationId, 'kept-negotiation');
});

test('formal actions preserve the original engine rejection of missing AP and unavailable resources', () => {
  const { state, targetId } = nearTarget();
  for (const ap of [0, -1, NaN, .5]) {
    const unavailable = { ...state, actionPoints: ap };
    assert.throws(() => probe(unavailable, targetId), /行动点/);
    assert.equal(unavailable.m2!.currentRoomId, state.m2!.currentRoomId);
    assert.equal(unavailable.m2!.locations, state.m2!.locations);
  }
  assert.throws(() => withColdroomFormalContext(state, targetId, context => social(context, { kind: 'PROBE', paid: true, targetId }, createSeededRng(1))), /匹斯/);
});

test('real tactical proposals preserve AP, negotiation RNG and resulting agreements', () => {
  const { state, targetId } = nearTarget();
  const next = withColdroomFormalContext(state, targetId, context => proposeTactic(context, { type: 'auction_yield', targetIds: [targetId] }));
  assert.equal(next.actionPoints, state.actionPoints - 1); assert.equal(next.m2!.negotiations.length, state.m2!.negotiations.length + 1);
  assert.ok(next.m2!.rngStep > state.m2!.rngStep);
  assert.equal(next.m2!.currentRoomId, state.m2!.currentRoomId); assert.equal(next.m2!.locations, state.m2!.locations);
  const record = next.m2!.negotiations.at(-1)!;
  if (record.state === 'signed') assert.ok(next.contracts.some(contract => contract.tactical?.proposalId === record.id));
});

test('the bridge refuses remote, invalid, stale, dead and out-of-phase targets before execution', () => {
  const { state, targetId } = nearTarget();
  let calls = 0;
  const run = (input: SeasonState, target = targetId, extra: string[] = []) => withColdroomFormalContext(input, target, context => { calls++; return context; }, extra);
  const invalid: SeasonState[] = [
    { ...state, phase: 'MAIN_MATCH' }, { ...state, m2: undefined }, { ...state, m2: { ...state.m2!, day: state.day + 1 } },
    { ...state, exploration: undefined },
    { ...state, exploration: { ...state.exploration!, scope: 'stale-run' } },
    { ...state, exploration: { ...state.exploration!, position: { x: 864, y: 680 } } },
    { ...state, exploration: { ...state.exploration!, position: { x: NaN, y: 100 } } },
    { ...state, exploration: { ...state.exploration!, position: { ...COLDROOM_SPAWN } } },
    { ...state, players: state.players.map(player => player.id === targetId ? { ...player, isAlive: false } : player) },
    { ...state, players: state.players.map(player => player.isHuman ? { ...player, isAlive: false } : player) },
  ];
  for (const input of invalid) assert.throws(() => run(input));
  assert.throws(() => run(state, 'human')); assert.throws(() => run(state, 'missing-id'));
  const far = seasonColdroomPlacements(state).find(placement => placement.roomId !== state.exploration!.revealedRooms.at(-1))!;
  assert.throws(() => run(state, targetId, [far.id])); assert.equal(calls, 0);
  run(state, targetId, [targetId]); assert.equal(calls, 1);
});

test('genuine adjacent banter partners can join the same formal conversation', () => {
  const { state } = nearTarget(), pair = seasonColdroomPlacements(state).filter(placement => placement.banterId);
  assert.equal(pair.length, 2);
  const adjacent = { ...state, exploration: { ...state.exploration!, position: { ...pair[0].position } } };
  assert.doesNotThrow(() => withColdroomFormalContext(adjacent, pair[0].id, context => context, [pair[1].id]));
});

test('the 110-unit distance boundary is enforced even in one room, and a nearby different room fails', () => {
  const { state } = nearTarget(), placements = seasonColdroomPlacements(state);
  let boundaryChecked = false, crossRoomChecked = false;
  for (const placement of placements) {
    for (let angle = 0; angle < 360 && !boundaryChecked; angle += 15) {
      const offset = { x: Math.cos(angle * Math.PI / 180), y: Math.sin(angle * Math.PI / 180) };
      const at = { x: placement.position.x + offset.x * 110, y: placement.position.y + offset.y * 110 };
      const beyond = { x: placement.position.x + offset.x * 111, y: placement.position.y + offset.y * 111 };
      if (!isColdroomWalkable(at) || !isColdroomWalkable(beyond) || getColdroomRoom(at)?.id !== placement.roomId || getColdroomRoom(beyond)?.id !== placement.roomId) continue;
      assert.doesNotThrow(() => withColdroomFormalContext({ ...state, exploration: { ...state.exploration!, position: at } }, placement.id, context => context));
      assert.throws(() => withColdroomFormalContext({ ...state, exploration: { ...state.exploration!, position: beyond } }, placement.id, context => context));
      boundaryChecked = true;
    }
    for (let y = placement.position.y - 100; y <= placement.position.y + 100 && !crossRoomChecked; y += 20) for (let x = placement.position.x - 100; x <= placement.position.x + 100; x += 20) {
      const point = { x, y };
      if (!isColdroomWalkable(point) || getColdroomRoom(point)?.id === placement.roomId || Math.hypot(x - placement.position.x, y - placement.position.y) > 110) continue;
      assert.throws(() => withColdroomFormalContext({ ...state, exploration: { ...state.exploration!, position: point } }, placement.id, context => context));
      crossRoomChecked = true; break;
    }
  }
  assert.ok(boundaryChecked); assert.ok(crossRoomChecked);
});

function pendingNegotiation(): { state: SeasonState; targetId: string; record: NegotiationRecord } {
  const { state, targetId } = nearTarget();
  const proposal = { id: 'v47-pending', matchId: 'formal-test-main-1', type: 'auction_yield' as const,
    proposerId: 'human', targetIds: [targetId], depositPieces: 0, roundsCovered: 5 };
  const record: NegotiationRecord = { id: proposal.id, targetId, proposal, attempts: 0, state: 'pending',
    privateIntentsById: { [targetId]: false }, outcome: { status: 'countered', dialogueLine: '限前两轮。', expression: 'calm',
      counterCondition: 'shorter', counterProposal: { ...proposal, roundsCovered: 2 } } };
  return { state: { ...state, actionPoints: 0, exploration: { ...state.exploration!, position: { ...COLDROOM_SPAWN } },
    m2: { ...state.m2!, negotiations: [record], pendingNegotiationId: record.id } }, targetId, record };
}

test('a pending negotiation can be answered after walking away without extra AP or a distance guard', () => {
  const { state, record } = pendingNegotiation();
  assert.throws(() => respondNegotiation(state, 'accept'), /房间/);
  const next = withColdroomNegotiationResponse(state, context => respondNegotiation(context, 'accept'));
  assert.equal(next.actionPoints, 0); assert.equal(next.m2!.pendingNegotiationId, null);
  assert.equal(next.m2!.negotiations[0].state, 'signed');
  assert.ok(next.contracts.some(contract => contract.tactical?.proposalId === record.id));
  assert.equal(next.m2!.currentRoomId, state.m2!.currentRoomId); assert.equal(next.m2!.locations, state.m2!.locations);
});

test('a newly requested third member still passes the original same-room validation', () => {
  const { state, targetId, record } = pendingNegotiation(), placements = seasonColdroomPlacements(state);
  const target = placements.find(placement => placement.id === targetId)!;
  const far = placements.find(placement => placement.roomId !== target.roomId)!;
  const amended: NegotiationRecord = { ...record, outcome: { ...record.outcome, counterCondition: 'third_member',
    counterProposal: { ...record.outcome.counterProposal!, targetIds: [targetId, far.id] } } };
  const input = { ...state, m2: { ...state.m2!, negotiations: [amended] } };
  assert.throws(() => withColdroomNegotiationResponse(input, context => respondNegotiation(context, 'accept')), /房间/);
  assert.equal(input.m2.locations, state.m2!.locations);
});

test('legacy negotiation responses without roaming context pass straight to their engine', () => {
  const { state } = nearTarget();
  assert.equal(withColdroomNegotiationResponse(state, context => context), state);
  const legacy = { ...pendingNegotiation().state, exploration: undefined };
  assert.equal(withColdroomNegotiationResponse(legacy, context => context), legacy);
});

test('legacy exploration defaults, safe migration and scoped fog remain presentation-only', () => {
  const legacy = readExploreState(undefined, 'run-1');
  assert.deepEqual(legacy.position, COLDROOM_SPAWN); assert.deepEqual(legacy.revealedRooms, ['potato_box']);
  const malformed = readExploreState({ mapRevision: 2, scope: 'run-1', position: { x: 864, y: 680 }, revealedRooms: ['shelf_alcove', 'unknown', 'shelf_alcove'],
    placementSeenIds: ['wagyu_radish', 'wagyu_radish', null], placementDay: 2, actionPoints: 999, rngStep: 999 }, 'run-1');
  assert.deepEqual(malformed.position, COLDROOM_SPAWN); assert.deepEqual(malformed.revealedRooms, ['shelf_alcove', 'potato_box']);
  assert.deepEqual(malformed.placementSeenIds, ['wagyu_radish']); assert.equal(malformed.placementDay, 2);
  assert.equal('actionPoints' in malformed, false); assert.equal('rngStep' in malformed, false);
  assert.deepEqual(readExploreState(malformed, 'another-run'), { ...legacy, scope: 'another-run' });
  assert.deepEqual(updateExplorePosition(legacy, { x: 900, y: 600 }).position, legacy.position);
  assert.deepEqual(readExploreState(JSON.parse(JSON.stringify(malformed))), malformed);
});
