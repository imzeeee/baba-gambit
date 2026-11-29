import assert from 'node:assert/strict';
import test from 'node:test';
import { createConfiguredSeason, createSeason } from '../src/season/engine';
import { createSeasonConfig } from '../src/v2/types';
import type { SeasonState } from '../src/types/season';
import type { PieceItem } from '../src/types/game';
import { createSeededRng } from '../src/utils/rng';
import { buildRoomLayout, getBaseRoom, getRoomOccupants, ROOMS } from '../src/m2/rooms';
import { evaluateNegotiation } from '../src/m2/negotiation';
import { ensureM2, refreshM2, enterRoom, listenRoom, assertRoomTarget, discoverTargetSquads, getAvailableProposals,
  proposeTactic, respondNegotiation, getWeakestSquadMember, poach, getPublicM2, getSquadSuspicion } from '../src/m2/engine';
import type { NegotiationRecord, RoomId, TacticalProposal } from '../src/m2/types';

function piece(id: string): PieceItem {return {id, source: 'TRADE', glyphId: 'NONE', isFlipped: false, rotation: 0};}
function fresh(seed = 42): SeasonState {return ensureM2(createConfiguredSeason('test-m2', createSeasonConfig('grand_5d', 'pro', seed)));}
function wealth(state: SeasonState, id: string, amount: number): SeasonState {
  return {...state, players: state.players.map((player) => player.id === id ? {...player, pieces: Array.from({length: amount}, (_, index) => piece(`${id}-${index}`))} : player)};
}
function roomWith(state: SeasonState, ids: string[], room: RoomId = 'dining'): SeasonState {
  return {...state, m2: {...state.m2!, currentRoomId: room, locations: {...state.m2!.locations, ...Object.fromEntries(ids.map((id) => [id, room]))}}};
}
function pendingFixture(condition: 'deposit' | 'third_member' | 'shorter' = 'deposit'): SeasonState {
  const state = roomWith(wealth(fresh(), 'human', 3), ['lin-mo', 'chen-yu']);
  const proposal: TacticalProposal = {id: 'pending-test', matchId: 'test-m2-main-1', type: 'auction_yield', proposerId: 'human',
    targetIds: ['lin-mo'], depositPieces: 0, roundsCovered: 5};
  const counter = {...proposal, depositPieces: condition === 'deposit' ? 1 : 0,
    targetIds: condition === 'third_member' ? ['lin-mo', 'chen-yu'] : ['lin-mo'], roundsCovered: condition === 'shorter' ? 2 : 5};
  const record: NegotiationRecord = {id: proposal.id, targetId: 'lin-mo', proposal,
    outcome: {status: 'countered', dialogueLine: '先给保证金。', expression: 'calm', counterCondition: condition, counterProposal: counter, secretWillBetray: true},
    privateIntentsById: {'lin-mo': true, ...(condition === 'third_member' ? {'chen-yu': false} : {})}, state: 'pending', attempts: 0};
  return {...state, m2: {...state.m2!, negotiations: [record], pendingNegotiationId: record.id}};
}
function acceptedFixture(two = false): SeasonState {
  const base = roomWith(wealth(fresh(), 'human', 3), ['chen-yu', 'zhou-mingyuan']);
  const targets = two ? ['chen-yu', 'zhou-mingyuan'] : ['chen-yu'];
  // High, reciprocal trust makes a principled acceptance overwhelmingly likely, while retaining seeded AI.
  const relationships = structuredClone(base.relationships);
  for (const target of targets) {relationships[target]!.human!.trust = 100; relationships.human![target]!.trust = 100;}
  for (let step = 0; step < 100; step++) {
    const trial = proposeTactic({...base, relationships, m2: {...base.m2!, rngStep: step}}, {type: 'auction_yield', targetIds: targets});
    if (trial.m2!.negotiations.at(-1)!.state === 'signed') return trial;
  }
  throw new Error('Could not find a seeded acceptance fixture.');
}

test('five room descriptors and all eight fixed routine preferences match the debt roster', () => {
  assert.equal(ROOMS.length, 5); assert.equal(new Set(ROOMS.map((room) => room.id)).size, 5);
  assert.deepEqual(['human', 'lin-mo', 'lu-xiao', 'su-wan', 'chen-yu', 'xia-zhi', 'zhou-mingyuan', 'gu-an'].map(getBaseRoom),
    ['infirmary', 'data_wall', 'smoking', 'dining', 'smoking', 'hall', 'dining', 'data_wall']);
  assert.ok(ROOMS.every((room) => room.name && room.description));
});
test('legacy snapshots remain untouched, while missing M2 data is initialized idempotently', () => {
  const legacy = createSeason(); assert.equal(ensureM2(legacy), legacy);
  const state = createConfiguredSeason('compat', createSeasonConfig('compact_3d', 'pro', 93));
  const snapshot = JSON.stringify(state); const initialized = ensureM2(state);
  assert.equal(JSON.stringify(state), snapshot); assert.ok(initialized.m2); assert.equal(ensureM2(initialized), initialized);
  assert.equal(initialized.rngStep, state.rngStep); assert.equal(initialized.rngSeed, state.rngSeed);
});
test('room/squad draws reproduce from opening seed regardless of run identity and do not consume the M1 stream', () => {
  const left = fresh(890); const right = ensureM2(createConfiguredSeason('different-id', createSeasonConfig('grand_5d', 'pro', 890)));
  assert.deepEqual(left.m2, right.m2); assert.equal(left.rngStep, right.rngStep);
  assert.notDeepEqual(left.m2, fresh(891).m2);
});
test('daily NPC formation always creates one or two disjoint two-to-three-person squads using living NPCs', () => {
  for (let seed = 0; seed < 40; seed++) {
    const state = fresh(seed); const squads = state.m2!.npcSquads;
    assert.ok(squads.length >= 1 && squads.length <= 2);
    assert.ok(squads.every((squad) => squad.members.length >= 2 && squad.members.length <= 3));
    const members = squads.flatMap((squad) => squad.members);
    assert.equal(new Set(members).size, members.length); assert.ok(!members.includes('human'));
    assert.ok(members.every((id) => state.players.some((player) => player.id === id && player.isAlive)));
    assert.ok(squads.every((squad) => squad.members.every((id) => state.m2!.locations[id] === squad.roomId)));
  }
});
test('autonomous NPC squads create genuine pairwise tactical contracts and directed matrix links', () => {
  const state = fresh();
  for (const squad of state.m2!.npcSquads) for (let a = 0; a < squad.members.length; a++) for (let b = a + 1; b < squad.members.length; b++) {
    const contract = state.contracts.find((entry) => entry.members.includes(squad.members[a]!) && entry.members.includes(squad.members[b]!) && entry.tactical?.squadId === squad.id)!;
    assert.ok(contract); assert.equal(contract.tactical?.type, squad.goal);
    assert.ok(state.relationships[squad.members[a]!]![squad.members[b]!]!.contractIds.includes(contract.id));
    assert.ok(state.relationships[squad.members[b]!]![squad.members[a]!]!.contractIds.includes(contract.id));
  }
});
test('day-one zero balances do not make the entire starting roster seek emergency loans', () => {
  const state = fresh(); assert.ok(Object.values(state.m2!.anomalies).every((anomaly) => anomaly.kind !== 'ZERO_PIECES'));
  const layout = buildRoomLayout(state, [], {});
  assert.deepEqual(layout.anomalies, {});
  for (const player of state.players.filter((player) => !player.isHuman)) assert.equal(layout.locations[player.id], getBaseRoom(player));
});
test('zero-piece borrowing activates from day two or after previous income, and co-locates a contact', () => {
  const state = fresh();
  const later = buildRoomLayout({...state, day: 2}, [], {});
  assert.equal(later.anomalies['lin-mo']?.kind, 'ZERO_PIECES');
  const firstDay = buildRoomLayout(state, [], {'lin-mo': true});
  assert.equal(firstDay.anomalies['lin-mo']?.kind, 'ZERO_PIECES');
  assert.equal(firstDay.locations['lin-mo'], firstDay.locations[firstDay.anomalies['lin-mo']!.targetId!]);
  assert.notEqual(firstDay.locations['lin-mo'], getBaseRoom('lin-mo'));
});
test('high directed grudge produces a secluded same-room confrontation instead of a random relocation', () => {
  const state = fresh(); const relationships = structuredClone(state.relationships);
  relationships['lin-mo']!['lu-xiao']!.grudge = 70;
  const layout = buildRoomLayout({...state, relationships}, [], {});
  assert.deepEqual(layout.anomalies['lin-mo'], {kind: 'GRUDGE', targetId: 'lu-xiao'});
  assert.equal(layout.locations['lin-mo'], layout.locations['lu-xiao']); assert.notEqual(layout.locations['lin-mo'], getBaseRoom('lin-mo'));
});
test('refresh remembers income without moving the M1 random cursor and starts a fresh daily social state', () => {
  const state = fresh(); const paid = refreshM2(state, wealth(state, 'lin-mo', 1));
  const spent = refreshM2(paid, wealth(paid, 'lin-mo', 0));
  assert.equal(spent.m2!.incomeSeenById['lin-mo'], true); assert.equal(spent.rngStep, state.rngStep);
  const next = refreshM2(spent, {...spent, day: 2, actionPoints: 4});
  assert.equal(next.m2!.day, 2); assert.equal(next.m2!.currentRoomId, null); assert.equal(next.m2!.incomeSeenById['lin-mo'], true);
  assert.equal(next.m2!.signalsUsed, 0); assert.deepEqual(next.m2!.negotiations, []);
});
test('entering a valid room costs exactly one AP and all later interactions require a co-located living NPC', () => {
  const state = fresh(); const squad = state.m2!.npcSquads[0]!; const next = enterRoom(state, squad.roomId);
  assert.equal(next.actionPoints, 3); assert.equal(next.m2!.currentRoomId, squad.roomId); assert.equal(next.rngStep, state.rngStep);
  assert.ok(getRoomOccupants(next, squad.roomId).some((player) => player.id === squad.members[0]));
  assert.doesNotThrow(() => assertRoomTarget(next, squad.members[0]!));
  assert.throws(() => assertRoomTarget(state, squad.members[0]!)); assert.throws(() => assertRoomTarget(next, 'human'));
  const elsewhere = next.players.find((player) => !player.isHuman && next.m2!.locations[player.id] !== squad.roomId);
  if (elsewhere) assert.throws(() => assertRoomTarget(next, elsewhere.id));
});
test('invalid room, no AP, wrong phase and pending negotiations reject without mutating the source', () => {
  const state = fresh(); const serialized = JSON.stringify(state);
  assert.throws(() => enterRoom(state, 'unknown' as RoomId));
  assert.throws(() => enterRoom({...state, actionPoints: 0}, 'hall'));
  assert.throws(() => enterRoom({...state, phase: 'MAIN_MATCH'}, 'hall'));
  assert.throws(() => enterRoom(pendingFixture(), 'hall'));
  assert.equal(JSON.stringify(state), serialized);
});
test('one-AP eavesdropping reveals real same-room squads and verified local intent signals', () => {
  const state = fresh(); const squad = state.m2!.npcSquads[0]!;
  const entered = enterRoom(state, squad.roomId); const listened = listenRoom(entered);
  assert.equal(listened.actionPoints, entered.actionPoints - 1); assert.ok(listened.m2!.discoveredSquadIds.includes(squad.id));
  assert.ok(listened.m2!.npcSquads.find((entry) => entry.id === squad.id)!.discovered);
  assert.ok(listened.socialSignals.some((signal) => signal.subjectId === squad.members[0] && signal.truthful && signal.observerId === 'human'));
  assert.throws(() => listenRoom(listened));
});
test('eavesdropping cannot charge an empty room or be used before entering a room', () => {
  const state = fresh(); assert.throws(() => listenRoom(state));
  const empty = {...state, m2: {...state.m2!, currentRoomId: 'hall' as const, locations: Object.fromEntries(state.players.filter((player) => !player.isHuman).map((player) => [player.id, 'dining' as const]))}};
  assert.throws(() => listenRoom(empty)); assert.equal(empty.actionPoints, 4);
});
test('targeted probing can discover a target squad without consuming a second AP or leaking other squads', () => {
  const state = fresh(); const squad = state.m2!.npcSquads[0]!;
  const found = discoverTargetSquads(state, squad.members[0]!);
  assert.equal(found.actionPoints, state.actionPoints); assert.ok(found.m2!.discoveredSquadIds.includes(squad.id));
  assert.equal(discoverTargetSquads(found, squad.members[0]!), found);
  assert.equal(getPublicM2(found)!.npcSquads.length, 1);
});
test('proposal lists are taken from only the scheduled existing main plugin', () => {
  const state = fresh();
  const auction = getAvailableProposals({...state, mainSchedule: ['blindAuction']}).map((entry) => entry.type);
  const minority = getAvailableProposals({...state, mainSchedule: ['minorityGame']}).map((entry) => entry.type);
  assert.deepEqual(auction, ['auction_yield', 'auction_pressure']); assert.deepEqual(minority, ['vote_sync', 'vote_split', 'target_focus']);
});
test('utility negotiation supports all three public response states while strong loyalty never secretly betrays', () => {
  const state = wealth(fresh(), 'human', 2); const target = state.players.find((player) => player.id === 'lin-mo')!;
  const proposal: TacticalProposal = {id: 'p', matchId: 'm', proposerId: 'human', targetIds: [target.id], type: 'auction_yield', depositPieces: 0, roundsCovered: 5};
  const statuses = new Set<string>();
  for (let seed = 0; seed < 100; seed++) statuses.add(evaluateNegotiation(state, proposal, target, createSeededRng(seed)).status);
  assert.deepEqual([...statuses].sort(), ['accepted', 'countered', 'rejected']);
  const loyal = {...target, personality: {...target.personality, loyalty: .95}};
  for (let seed = 0; seed < 100; seed++) assert.ok(!evaluateNegotiation(state, proposal, loyal, createSeededRng(seed)).secretWillBetray);
});
test('same saved M2 RNG cursor reproduces the negotiation decision and hidden intention exactly', () => {
  const state = roomWith(fresh(), ['lin-mo']); const payload = {type: 'auction_yield' as const, targetIds: ['lin-mo']};
  const restored = JSON.parse(JSON.stringify(state)) as SeasonState;
  assert.deepEqual(proposeTactic(state, payload), proposeTactic(restored, payload));
});
test('accepted player pacts are real two-person contracts with hidden plans and visible squad goals', () => {
  const state = acceptedFixture(); assert.equal(state.m2!.playerSquad!.members.length, 2);
  const pact = state.contracts.find((entry) => entry.members.includes('human') && entry.tactical?.squadId === state.m2!.playerSquad!.id)!;
  assert.ok(pact); assert.equal(pact.tactical!.type, 'auction_yield'); assert.equal(pact.scope, 'NO_ATTACK');
  assert.ok(state.relationships['chen-yu']!.human!.trust >= 100); assert.equal(pact.plannedBetrayerIds.length, 0);
});
test('a three-person squad creates all pairwise promises, and never allows a fourth member', () => {
  const state = acceptedFixture(true); assert.equal(state.m2!.playerSquad!.members.length, 3);
  const pacts = state.contracts.filter((entry) => entry.tactical?.squadId === state.m2!.playerSquad!.id);
  assert.equal(pacts.length, 3);
  const extra = roomWith({...state, actionPoints: 2}, ['lin-mo']);
  assert.throws(() => proposeTactic(extra, {type: 'auction_yield', targetIds: ['lin-mo']}));
});
test('invalid tactical targets, mismatched games and insufficient deposits cost no AP or pieces', () => {
  const state = roomWith(fresh(), ['lin-mo']); const before = JSON.stringify(state);
  assert.throws(() => proposeTactic(state, {type: 'vote_sync', targetIds: ['lin-mo']}));
  assert.throws(() => proposeTactic(state, {type: 'auction_yield', targetIds: ['lin-mo', 'lin-mo']}));
  assert.throws(() => proposeTactic(state, {type: 'auction_yield', targetIds: ['lin-mo'], depositPieces: 1}));
  assert.throws(() => proposeTactic(state, {type: 'auction_pressure', targetIds: ['lin-mo']}));
  assert.throws(() => proposeTactic(state, {type: 'auction_yield', targetIds: ['lin-mo'], roundsCovered: 0}));
  assert.equal(JSON.stringify(state), before);
});
test('counterproposal acceptance transfers exactly one physical deposit and cannot be charged twice', () => {
  const state = pendingFixture(); const total = state.players.flatMap((player) => player.pieces).length;
  const signed = respondNegotiation(state, 'accept');
  assert.equal(signed.players.find((player) => player.isHuman)!.pieces.length, 2);
  assert.equal(signed.players.find((player) => player.id === 'lin-mo')!.pieces[0]!.id, 'human-0');
  assert.equal(signed.players.flatMap((player) => player.pieces).length, total);
  assert.equal(signed.actionPoints, state.actionPoints); assert.equal(signed.m2!.pendingNegotiationId, null);
  assert.throws(() => respondNegotiation(signed, 'accept'));
  assert.ok(signed.contracts.some((entry) => entry.members.includes('human') && entry.plannedBetrayerIds.includes('lin-mo')));
});
test('accepting a third-person counteroffer creates a complete three-member squad', () => {
  const signed = respondNegotiation(pendingFixture('third_member'), 'accept');
  assert.deepEqual(signed.m2!.playerSquad!.members.sort(), ['human', 'lin-mo', 'chen-yu'].sort());
  assert.equal(signed.contracts.filter((entry) => entry.tactical?.squadId === signed.m2!.playerSquad!.id).length, 3);
});
test('walking away ends a negotiation without paying, and malformed response or lost resources remain safe', () => {
  const state = pendingFixture(); const walked = respondNegotiation(state, 'walk');
  assert.equal(walked.m2!.pendingNegotiationId, null); assert.equal(walked.m2!.negotiations[0]!.state, 'walked');
  assert.deepEqual(walked.players.map((player) => player.pieces), state.players.map((player) => player.pieces));
  assert.throws(() => respondNegotiation(state, 'bad' as never)); assert.throws(() => respondNegotiation(wealth(state, 'human', 0), 'accept'));
});
test('one counteroffer can be raised once; a second raise cannot create an unbounded reroll loop', () => {
  let found: SeasonState | undefined;
  for (let step = 0; step < 100; step++) {
    const state = pendingFixture(); const trial = respondNegotiation({...state, m2: {...state.m2!, rngStep: step}}, 'raise');
    if (trial.m2!.pendingNegotiationId) {found = trial; break;}
  }
  assert.ok(found); assert.equal(found.m2!.negotiations[0]!.attempts, 1); assert.throws(() => respondNegotiation(found!, 'raise'));
});
test('public M2 mapping hides undiscovered squads, all hidden betrayal flags and private random bookkeeping', () => {
  const state = pendingFixture(); const view = getPublicM2(state)!; const text = JSON.stringify(view);
  assert.equal(view.npcSquads.length, 0); assert.ok(!text.includes('secretWillBetray')); assert.ok(!text.includes('plannedBetrayer'));
  assert.ok(!text.includes('rngSeed')); assert.ok(!text.includes('incomeSeenById')); assert.ok(!text.includes('ALLIANCE'));
  assert.ok(!text.includes('privateIntentsById'));
  assert.equal(view.negotiations[0]!.outcome.status, 'countered');
  view.negotiations[0]!.proposal.targetIds.push('fake'); assert.ok(!state.m2!.negotiations[0]!.proposal.targetIds.includes('fake'));
});
test('squad suspicion is a fallible personality/relation read and ignores hidden betrayal flags', () => {
  const state = pendingFixture(); const score = getSquadSuspicion(state, 'lin-mo');
  const changed = {...state, contracts: state.contracts.map((contract) => ({...contract, plannedBetrayerIds: ['lin-mo']}))};
  assert.equal(getSquadSuspicion(changed, 'lin-mo'), score); assert.ok(score >= 0 && score <= 100);
});
test('weak-link selection is gated behind discovery and uses low pieces then intra-squad trust', () => {
  const state = fresh(); const squad = state.m2!.npcSquads[0]!;
  assert.equal(getWeakestSquadMember(state, squad.id), null);
  let found = discoverTargetSquads(state, squad.members[0]!);
  for (const id of squad.members) found = wealth(found, id, id === squad.members[1] ? 0 : 2);
  assert.equal(getWeakestSquadMember(found, squad.id), squad.members[1]);
});
test('successful secret poaching transfers a physical coin and changes original NPC pact intentions', () => {
  let state = wealth(fresh(), 'human', 2); const squad = state.m2!.npcSquads[0]!;
  state = discoverTargetSquads(state, squad.members[0]!); const targetId = getWeakestSquadMember(state, squad.id)!;
  state = roomWith(state, squad.members, squad.roomId);
  let accepted: SeasonState | undefined;
  for (let step = 0; step < 50; step++) {
    const trial = poach({...state, m2: {...state.m2!, rngStep: step}}, {squadId: squad.id, targetId, offer: 'piece'});
    if (trial.players.find((player) => player.isHuman)!.pieces.length === 1) {accepted = trial; break;}
  }
  assert.ok(accepted); assert.equal(accepted.actionPoints, state.actionPoints - 1);
  const oldPacts = accepted.contracts.filter((contract) => contract.tactical?.squadId === squad.id && contract.members.includes(targetId));
  assert.ok(oldPacts.length); assert.ok(oldPacts.every((contract) => contract.plannedBetrayerIds.includes(targetId)));
  assert.ok(accepted.contracts.some((contract) => contract.members.includes('human') && contract.members.includes(targetId)));
  assert.equal(accepted.players.flatMap((player) => player.pieces).length, state.players.flatMap((player) => player.pieces).length);
  assert.throws(() => poach(accepted!, {squadId: squad.id, targetId, offer: 'piece'}));
});
test('poaching requires discovery, a real weak member, credible resources and co-location', () => {
  let state = fresh(); const squad = state.m2!.npcSquads[0]!; const targetId = squad.members[0]!;
  assert.throws(() => poach(state, {squadId: squad.id, targetId, offer: 'piece'}));
  state = discoverTargetSquads(state, targetId); state = roomWith(state, squad.members, squad.roomId);
  const weak = getWeakestSquadMember(state, squad.id)!;
  assert.throws(() => poach(state, {squadId: squad.id, targetId: weak, offer: 'piece'}));
  assert.throws(() => poach(state, {squadId: squad.id, targetId: weak, offer: 'immunity'}));
});
test('M2 serialized state resumes without regenerating squads, investigations, pending terms or RNG', () => {
  const state = pendingFixture(); const saved = JSON.parse(JSON.stringify(state)) as SeasonState;
  assert.deepEqual(ensureM2(saved), state); assert.equal(ensureM2(saved), saved);
  assert.deepEqual(respondNegotiation(saved, 'accept'), respondNegotiation(state, 'accept'));
});

test('a grudge against the human still causes an NPC routine deviation without relocating the human avatar', () => {
  const state = fresh(); const relationships = structuredClone(state.relationships);
  relationships['lin-mo']!.human!.grudge = 80;
  const layout = buildRoomLayout({...state, relationships}, [], {});
  assert.deepEqual(layout.anomalies['lin-mo'], {kind: 'GRUDGE', targetId: 'human'});
  assert.notEqual(layout.locations['lin-mo'], getBaseRoom('lin-mo')); assert.equal(layout.locations.human, undefined);
});
test('after an NPC squad leader is eliminated the remaining living pair receives a valid leader', () => {
  let state = fresh();
  for (let seed = 0; !state.m2!.npcSquads.some((squad) => squad.members.length === 3) && seed < 100; seed++) state = fresh(seed);
  const squad = state.m2!.npcSquads.find((entry) => entry.members.length === 3)!; assert.ok(squad);
  state = discoverTargetSquads(state, squad.leaderId);
  const next = refreshM2(state, {...state, phase: 'NIGHT_SHIFT', players: state.players.map((player) => player.id === squad.leaderId ? {...player, isAlive: false} : player)});
  const remaining = next.m2!.npcSquads.find((entry) => entry.id === squad.id)!;
  assert.equal(remaining.members.length, 2); assert.ok(remaining.members.includes(remaining.leaderId));
  assert.notEqual(remaining.leaderId, squad.leaderId);
  const ended = refreshM2(next, {...next, players: next.players.map((player) => remaining.members.includes(player.id) ? {...player, isAlive: false} : player)});
  assert.ok(!ended.m2!.npcSquads.some((entry) => entry.id === squad.id)); assert.ok(!ended.m2!.discoveredSquadIds.includes(squad.id));
});
test('counteroffers always change real terms and cannot repeatedly offer an already minimal one-round pact', () => {
  const state = roomWith(fresh(), ['lin-mo']);
  const locations = Object.fromEntries(state.players.filter((player) => !player.isHuman).map((player) => [player.id, player.id === 'lin-mo' ? 'dining' as const : 'hall' as const]));
  const privateRoom = {...state, m2: {...state.m2!, locations}};
  const target = state.players.find((player) => player.id === 'lin-mo')!;
  const proposal: TacticalProposal = {id: 'terms', matchId: 'm', proposerId: 'human', targetIds: ['lin-mo'], type: 'auction_yield', depositPieces: 0, roundsCovered: 2};
  let found = false;
  for (let seed = 0; seed < 100; seed++) {
    const response = evaluateNegotiation(privateRoom, proposal, target, createSeededRng(seed));
    if (response.status === 'countered') {found = true; assert.equal(response.counterProposal!.roundsCovered, 1);}
    assert.notEqual(evaluateNegotiation(privateRoom, {...proposal, roundsCovered: 1}, target, createSeededRng(seed)).status, 'countered');
  }
  assert.ok(found);
});
test('three-person minority split pacts form a satisfiable star while autonomous three-person teams synchronize', () => {
  let state = pendingFixture('third_member');
  const record = state.m2!.negotiations[0]!;
  state = {...state, mainSchedule: ['minorityGame'], m2: {...state.m2!, negotiations: [{...record,
    proposal: {...record.proposal, type: 'vote_split', assignedSide: 'A'},
    outcome: {...record.outcome, counterProposal: {...record.outcome.counterProposal!, type: 'vote_split', assignedSide: 'A'}}}]}};
  const signed = respondNegotiation(state, 'accept');
  const pacts = signed.contracts.filter((contract) => contract.tactical?.squadId === signed.m2!.playerSquad!.id);
  assert.equal(pacts.length, 2); assert.ok(pacts.every((contract) => contract.members.includes('human') && contract.scope === 'COOP_VOTE'));
  for (let seed = 0; seed < 30; seed++) {
    const source = createConfiguredSeason('minority-groups', createSeasonConfig('grand_5d', 'pro', seed));
    const formed = ensureM2({...source, mainSchedule: ['minorityGame']});
    for (const squad of formed.m2!.npcSquads) if (squad.members.length === 3) assert.equal(squad.goal, 'vote_sync');
  }
});
test('renegotiating the same squad replaces old rounds and matrix links rather than creating contradictory contracts', () => {
  const state = acceptedFixture(); const old = state.contracts.filter((contract) => contract.tactical?.squadId === state.m2!.playerSquad!.id);
  let renewed: SeasonState | undefined;
  for (let step = 0; step < 100; step++) {
    const trial = proposeTactic({...state, actionPoints: 3, m2: {...state.m2!, rngStep: step}}, {type: 'auction_yield', targetIds: ['chen-yu'], roundsCovered: 1, depositPieces: 1});
    if (trial.m2!.negotiations.at(-1)!.state === 'signed') {renewed = trial; break;}
  }
  assert.ok(renewed); const pacts = renewed.contracts.filter((contract) => contract.tactical?.squadId === state.m2!.playerSquad!.id);
  assert.equal(pacts.length, old.length); assert.ok(pacts.every((contract) => contract.tactical!.roundsCovered === 1));
  assert.equal(new Set(renewed.relationships.human!['chen-yu']!.contractIds).size, renewed.relationships.human!['chen-yu']!.contractIds.length);
  assert.equal(renewed.players.find((player) => player.isHuman)!.pieces.length, 2);
  assert.ok(state.contracts.filter((contract) => !old.includes(contract)).every((contract) => renewed!.contracts.some((entry) => entry.id === contract.id)));
});
test('every invited member is independently considered and can veto a three-person proposal', () => {
  let state = roomWith(fresh(), ['chen-yu', 'lin-mo']);
  state = {...state, relationships: structuredClone(state.relationships)};
  state.relationships['chen-yu']!.human!.trust = 100;
  state.relationships['lin-mo']!.human!.trust = -100; state.relationships['lin-mo']!.human!.grudge = 100;
  let rejected: SeasonState | undefined;
  for (let step = 0; step < 30; step++) {
    const trial = proposeTactic({...state, m2: {...state.m2!, rngStep: step}}, {type: 'auction_yield', targetIds: ['chen-yu', 'lin-mo']});
    if (trial.m2!.negotiations[0]!.state === 'rejected') {rejected = trial; break;}
  }
  assert.ok(rejected); assert.equal(rejected.m2!.negotiations[0]!.targetId, 'lin-mo'); assert.equal(rejected.m2!.playerSquad, null);
  assert.equal(Object.keys(rejected.m2!.negotiations[0]!.privateIntentsById!).length, 2);
});
test('a new counter-invited third member can reject without transferring a deposit or being forced into a squad', () => {
  let state = pendingFixture('third_member');
  const record = state.m2!.negotiations[0]!;
  const relationships = structuredClone(state.relationships); relationships['chen-yu']!.human!.trust = -100; relationships['chen-yu']!.human!.grudge = 100;
  state = {...state, relationships, m2: {...state.m2!, negotiations: [{...record, privateIntentsById: {'lin-mo': true}}]}};
  let rejected: SeasonState | undefined;
  for (let step = 0; step < 30; step++) {
    const trial = respondNegotiation({...state, m2: {...state.m2!, rngStep: step}}, 'accept');
    if (trial.m2!.negotiations[0]!.state === 'rejected') {rejected = trial; break;}
  }
  assert.ok(rejected); assert.equal(rejected.m2!.playerSquad, null);
  assert.deepEqual(rejected.players.map((player) => player.pieces), state.players.map((player) => player.pieces));
});
test('terminal override initialization has no new daily squads and pending talks cannot be bypassed by other actions', () => {
  const state = fresh(); const override = ensureM2({...state, day: 6, phase: 'OVERRIDE'});
  assert.deepEqual(override.m2!.npcSquads, []);
  const pending = pendingFixture(); assert.throws(() => listenRoom(pending));
  const squad = pending.m2!.npcSquads[0]!;
  assert.throws(() => poach(pending, {squadId: squad.id, targetId: squad.members[0]!, offer: 'piece'}));
});

test('renegotiating voting side A to B leaves only the new assigned side authoritative', () => {
  let state = roomWith(wealth(fresh(), 'human', 3), ['chen-yu']);
  state = {...state, mainSchedule: ['minorityGame'], relationships: structuredClone(state.relationships)};
  state.relationships['chen-yu']!.human!.trust = 100;
  const sign = (source: SeasonState, side: 'A' | 'B') => {
    for (let step = 0; step < 100; step++) {
      const trial = proposeTactic({...source, actionPoints: 3, m2: {...source.m2!, rngStep: step}}, {type: 'vote_sync', targetIds: ['chen-yu'], assignedSide: side, roundsCovered: 2});
      if (trial.m2!.negotiations.at(-1)!.state === 'signed') return trial;
    }
    throw new Error('No acceptance seed.');
  };
  const first = sign(state, 'A'); const second = sign(first, 'B');
  const pacts = second.contracts.filter((entry) => entry.tactical?.squadId === first.m2!.playerSquad!.id);
  assert.equal(pacts.length, 1); assert.equal(pacts[0]!.tactical!.assignedSide, 'B');
  assert.equal(second.relationships.human!['chen-yu']!.contractIds.filter((id) => id === pacts[0]!.id).length, 1);
});
test('changing squad strategy retires the old tactic without touching unrelated NPC promises', () => {
  const first = acceptedFixture(); const squadId = first.m2!.playerSquad!.id;
  const old = first.contracts.filter((contract) => contract.tactical?.squadId === squadId).map((contract) => contract.id);
  let changed: SeasonState | undefined;
  for (let step = 0; step < 100; step++) {
    const trial = proposeTactic({...first, actionPoints: 3, m2: {...first.m2!, rngStep: step}},
      {type: 'auction_pressure', targetIds: ['chen-yu'], targetId: 'lin-mo', roundsCovered: 2});
    if (trial.m2!.negotiations.at(-1)!.state === 'signed') {changed = trial; break;}
  }
  assert.ok(changed); const active = changed.contracts.filter((contract) => contract.tactical?.squadId === squadId);
  assert.equal(active.length, 1); assert.equal(active[0]!.tactical!.type, 'auction_pressure');
  assert.ok(!changed.contracts.some((contract) => old.includes(contract.id)));
  assert.ok(Object.values(changed.relationships).every((edges) => Object.values(edges).every((edge) => !edge.contractIds.some((id) => old.includes(id)))));
  assert.ok(first.contracts.filter((contract) => !old.includes(contract.id)).every((contract) => changed!.contracts.some((entry) => entry.id === contract.id)));
});
