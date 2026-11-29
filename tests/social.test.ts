import assert from 'node:assert/strict';
import test from 'node:test';
import { createSeasonPlayers, getContestantPresentation } from '../src/data/npcs';
import {
  adjustRelationship, breakContract, createRelationshipMatrix, getVisibleContracts, syncPlayerMemories,
} from '../src/ai/relationships';
import { executeSocialAction, getSocialResponseCandidates } from '../src/ai/socialEngine';
import type { PieceItem } from '../src/types/game';
import type { SocialContext } from '../src/types/social';

function context(): SocialContext {
  const players = createSeasonPlayers();
  return { players, relationships: createRelationshipMatrix(players), contracts: [], day: 1, actionPoints: 3 };
}

function piece(id: string): PieceItem {
  return { id, source: 'MAIN_MATCH', glyphId: 'NONE', isFlipped: false, rotation: 0 };
}

function withPiece(state: SocialContext, playerId: string): SocialContext {
  return { ...state, players: state.players.map((player) => player.id === playerId ? { ...player, pieces: [piece(`${playerId}-coin`)] } : player) };
}

test('the six-player roster exactly preserves all five PRD personality vectors and zero-piece opening', () => {
  const players = createSeasonPlayers();
  assert.equal(players.length, 6);
  assert.equal(players.filter((player) => player.isHuman).length, 1);
  assert.equal(players.filter((player) => !player.isHuman).length, 5);
  assert.deepEqual(players.filter((player) => !player.isHuman).map((player) => Object.values(player.personality)), [
    [0.92, 0.22, 0.65, 0.30], [0.42, 0.88, 0.45, 0.50], [0.76, 0.55, 0.20, 0.88],
    [0.80, 0.35, 0.90, 0.65], [0.65, 0.72, 0.50, 0.40],
  ]);
  assert.ok(players.every((player) => player.isAlive && !player.hasImmunity && !player.isDetained && player.pieces.length === 0));
  assert.equal(new Set(players.map((player) => player.avatarSeed)).size, 6);
  assert.equal(new Set(players.map((player) => getContestantPresentation(player.id).accent)).size, 6);
  assert.deepEqual(getContestantPresentation('unknown'), { accent: '#2ec4b6', archetype: '参赛者' });
});

test('fresh roster factories never share mutable personalities, memories or inventories', () => {
  const first = createSeasonPlayers();
  const second = createSeasonPlayers();
  first[1]!.personality.logic = 0;
  first[1]!.memory.grudgeByTarget['human'] = 99;
  first[1]!.pieces.push(piece('temporary'));
  assert.equal(second[1]!.personality.logic, 0.92);
  assert.deepEqual(second[1]!.memory.grudgeByTarget, {});
  assert.equal(second[1]!.pieces.length, 0);
});

test('relationship matrix includes 30 independent directed edges and clamps both bounded axes', () => {
  const state = context();
  assert.equal(Object.keys(state.relationships).length, 6);
  assert.ok(Object.entries(state.relationships).every(([id, row]) => Object.keys(row).length === 5 && !(id in row)));
  let updated = adjustRelationship(state.relationships, 'lin-mo', 'human', { trust: 999, grudge: 999 });
  assert.equal(updated['lin-mo']!['human']!.trust, 100);
  assert.equal(updated['lin-mo']!['human']!.grudge, 100);
  assert.equal(updated['human']!['lin-mo']!.trust, 0);
  assert.equal(state.relationships['lin-mo']!['human']!.trust, 0);
  updated = adjustRelationship(updated, 'lin-mo', 'human', { trust: -999, grudge: -999 });
  assert.deepEqual(updated['lin-mo']!['human'], { trust: -100, grudge: 0, contractIds: [] });
  assert.throws(() => adjustRelationship(updated, 'human', 'human', { trust: 1 }));
  assert.throws(() => adjustRelationship(updated, 'human', 'lin-mo', { trust: Number.NaN }));
});

test('out-of-AP or illegal social actions fail atomically before randomness is consumed', () => {
  const state = context();
  const before = structuredClone(state);
  let draws = 0;
  const rng = () => { draws++; return 0; };
  assert.throws(() => executeSocialAction({ ...state, actionPoints: 0 }, { kind: 'ALLIANCE', targetId: 'lin-mo', scope: 'NO_ATTACK' }, rng));
  assert.throws(() => executeSocialAction(state, { kind: 'ALLIANCE', targetId: 'human', scope: 'NO_ATTACK' }, rng));
  assert.throws(() => executeSocialAction(state, { kind: 'PROBE', targetId: 'missing', paid: false }, rng));
  assert.throws(() => executeSocialAction(state, { kind: 'ALLIANCE', actorId: 'missing', targetId: 'lin-mo', scope: 'NO_ATTACK' }, rng));
  assert.equal(draws, 0);
  assert.deepEqual(state, before);
});

test('eliminated participants cannot act, receive proposals, trade or become rumor subjects', () => {
  const state = context();
  state.players.find((player) => player.id === 'su-wan')!.isAlive = false;
  assert.throws(() => executeSocialAction(state, { kind: 'ALLIANCE', targetId: 'su-wan', scope: 'NO_ATTACK' }));
  assert.throws(() => executeSocialAction(state, { kind: 'PROBE', actorId: 'su-wan', targetId: 'lin-mo', paid: false }));
  assert.throws(() => executeSocialAction(state, { kind: 'RUMOR', targetId: 'lin-mo', rumorTargetId: 'su-wan' }));
});

test('zero-piece opening blocks gifts, requests and paid intelligence without spending AP', () => {
  const state = context();
  const before = structuredClone(state);
  assert.throws(() => executeSocialAction(state, { kind: 'TRADE', targetId: 'lin-mo', direction: 'GIVE', scope: 'SHARE_INFO' }));
  assert.throws(() => executeSocialAction(state, { kind: 'TRADE', targetId: 'lin-mo', direction: 'REQUEST', scope: 'SHARE_INFO' }));
  assert.throws(() => executeSocialAction(state, { kind: 'PROBE', targetId: 'lin-mo', paid: true }));
  assert.deepEqual(state, before);
});

test('accepted alliance spends one AP and attaches a secret promise to both directional edges', () => {
  const state = context();
  const before = structuredClone(state);
  const next = executeSocialAction(state, { kind: 'ALLIANCE', targetId: 'chen-yu', scope: 'NO_ATTACK' }, () => 0);
  assert.equal(next.decision, 'ACCEPT');
  assert.equal(next.actionPoints, 2);
  assert.equal(next.contracts.length, 1);
  const contract = next.contracts[0]!;
  assert.equal(contract.scope, 'NO_ATTACK');
  assert.deepEqual(contract.plannedBetrayerIds, []);
  assert.ok(next.relationships['human']!['chen-yu']!.contractIds.includes(contract.id));
  assert.ok(next.relationships['chen-yu']!['human']!.contractIds.includes(contract.id));
  assert.equal(next.players.find((player) => player.id === 'chen-yu')!.memory.trustTowardPlayer, next.relationships['chen-yu']!['human']!.trust);
  assert.deepEqual(state, before);
});

test('refusing a valid proposal consumes one AP without transferring money or creating a promise', () => {
  const state = withPiece(context(), 'human');
  const next = executeSocialAction(state, { kind: 'TRADE', targetId: 'chen-yu', direction: 'GIVE', scope: 'SHARE_INFO' }, () => 0.999999);
  assert.equal(next.decision, 'REFUSE');
  assert.equal(next.actionPoints, 2);
  assert.equal(next.contracts.length, 0);
  assert.equal(next.players.find((player) => player.id === 'human')!.pieces.length, 1);
  assert.equal(next.players.find((player) => player.id === 'chen-yu')!.pieces.length, 0);
});

test('fake acceptance has identical visible dialogue and redacts its planned betrayal', () => {
  const state = context();
  const action = { kind: 'ALLIANCE', targetId: 'su-wan', scope: 'NO_ATTACK' } as const;
  const genuine = executeSocialAction(state, action, () => 0);
  const deceptive = executeSocialAction(state, action, () => 0.999999);
  assert.equal(genuine.decision, 'ACCEPT');
  assert.equal(deceptive.decision, 'DECEIVE');
  assert.deepEqual(deceptive.contracts[0]!.plannedBetrayerIds, ['su-wan']);
  assert.equal(genuine.publicLog, deceptive.publicLog);
  assert.deepEqual(getVisibleContracts(genuine.contracts), getVisibleContracts(deceptive.contracts));
  assert.equal('plannedBetrayerIds' in getVisibleContracts(deceptive.contracts)[0]!, false);
});

test('the principled defender never chooses deliberate deception, regardless of draw or wealth', () => {
  const state = withPiece(context(), 'human');
  for (const value of [0, 0.1, 0.5, 0.9, 0.999999]) {
    const result = executeSocialAction(state, { kind: 'ALLIANCE', targetId: 'chen-yu', scope: 'NO_ATTACK' }, () => value);
    assert.notEqual(result.decision, 'DECEIVE');
    assert.ok(result.contracts.every((contract) => contract.plannedBetrayerIds.length === 0));
  }
});

test('trust, grudges, loyalty and relative wealth materially change social utility scores', () => {
  const state = context();
  const actor = state.players[0]!;
  const target = state.players.find((player) => player.id === 'su-wan')!;
  const neutral = getSocialResponseCandidates(actor, target, { trust: 0, grudge: 0, contractIds: [] }, 'ALLIANCE');
  const trusted = getSocialResponseCandidates(actor, target, { trust: 90, grudge: 0, contractIds: [] }, 'ALLIANCE');
  const hostile = getSocialResponseCandidates(actor, target, { trust: -80, grudge: 90, contractIds: [] }, 'ALLIANCE');
  const score = (options: typeof neutral, action: string) => options.find((candidate) => candidate.action === action)!.utility;
  assert.ok(score(trusted, 'ACCEPT') > score(neutral, 'ACCEPT'));
  assert.ok(score(hostile, 'REFUSE') > score(neutral, 'REFUSE'));
  const rich = { ...actor, pieces: [piece('a'), piece('b'), piece('c')] };
  const wealth = getSocialResponseCandidates(rich, target, { trust: 0, grudge: 0, contractIds: [] }, 'ALLIANCE');
  assert.ok(score(wealth, 'DECEIVE') > score(neutral, 'DECEIVE'));
});

test('accepted gift and request move the exact piece once and purchase a specified promise', () => {
  for (const direction of ['GIVE', 'REQUEST'] as const) {
    const payer = direction === 'GIVE' ? 'human' : 'chen-yu';
    const payee = direction === 'GIVE' ? 'chen-yu' : 'human';
    const state = withPiece(context(), payer);
    const next = executeSocialAction(state, { kind: 'TRADE', targetId: 'chen-yu', direction, scope: 'COOP_VOTE' }, () => 0);
    assert.equal(next.decision, 'ACCEPT');
    assert.equal(next.actionPoints, 2);
    assert.deepEqual(next.players.find((player) => player.id === payee)!.pieces.map((coin) => coin.id), [`${payer}-coin`]);
    assert.equal(next.players.find((player) => player.id === payer)!.pieces.length, 0);
    assert.equal(next.contracts[0]!.scope, 'COOP_VOTE');
    assert.equal(state.players.find((player) => player.id === payer)!.pieces.length, 1);
    assert.equal(next.players.reduce((sum, player) => sum + player.pieces.length, 0), 1);
  }
});

test('paying for intelligence transfers one piece to the informant and improves the same draw', () => {
  const state = withPiece(context(), 'human');
  const free = executeSocialAction(state, { kind: 'PROBE', targetId: 'su-wan', paid: false }, () => 0.5);
  const paid = executeSocialAction(state, { kind: 'PROBE', targetId: 'su-wan', paid: true }, () => 0.5);
  assert.match(free.publicLog, /未经核实/);
  assert.match(free.publicLog, /突然冒险/);
  assert.match(paid.publicLog, /可靠度提高/);
  assert.match(paid.publicLog, /保留合作的退路/);
  assert.equal(free.players.find((player) => player.id === 'human')!.pieces.length, 1);
  assert.equal(paid.players.find((player) => player.id === 'human')!.pieces.length, 0);
  assert.equal(paid.players.find((player) => player.id === 'su-wan')!.pieces[0]!.id, 'human-coin');
  assert.equal(paid.actionPoints, 2);
});

test('probing can reveal a specific rival grudge and synchronizes the target memory', () => {
  const state = context();
  state.relationships = adjustRelationship(state.relationships, 'lin-mo', 'lu-xiao', { grudge: 60 });
  const next = executeSocialAction(state, { kind: 'PROBE', targetId: 'lin-mo', paid: false }, () => 0);
  assert.match(next.publicLog, /陆骁/);
  assert.match(next.publicLog, /60/);
  assert.equal(next.players.find((player) => player.id === 'lin-mo')!.memory.grudgeByTarget['lu-xiao'], 60);
});

test('a high-logic listener can expose false information and reduce the actual speaker credit', () => {
  const state = context();
  const next = executeSocialAction(state, { kind: 'RUMOR', targetId: 'lin-mo', rumorTargetId: 'su-wan' }, () => 0);
  assert.match(next.publicLog, /识破/);
  assert.ok(next.relationships['lin-mo']!['human']!.trust < 0);
  assert.ok(next.relationships['lin-mo']!['human']!.grudge > 0);
  assert.equal(next.relationships['lin-mo']!['su-wan']!.trust, 0);
  assert.equal(next.players.find((player) => player.id === 'lin-mo')!.memory.trustTowardPlayer, next.relationships['lin-mo']!['human']!.trust);
});

test('believed rumors alter the listener-to-subject edge, rather than unrelated relationships', () => {
  const state = context();
  const next = executeSocialAction(state, { kind: 'RUMOR', targetId: 'lu-xiao', rumorTargetId: 'su-wan' }, () => 0.999999);
  assert.match(next.publicLog, /相信/);
  assert.ok(next.relationships['lu-xiao']!['su-wan']!.trust < 0);
  assert.ok(next.relationships['lu-xiao']!['su-wan']!.grudge > 0);
  assert.equal(next.relationships['su-wan']!['lu-xiao']!.trust, 0);
  assert.equal(next.relationships['chen-yu']!['su-wan']!.trust, 0);
  assert.equal(next.players.find((player) => player.id === 'lu-xiao')!.memory.grudgeByTarget['su-wan'], next.relationships['lu-xiao']!['su-wan']!.grudge);
  assert.equal(next.actionPoints, 2);
  assert.throws(() => executeSocialAction(state, { kind: 'RUMOR', targetId: 'lu-xiao', rumorTargetId: 'human' }));
  assert.throws(() => executeSocialAction(state, { kind: 'RUMOR', targetId: 'lu-xiao', rumorTargetId: 'lu-xiao' }));
});

test('duplicate same-day alliances are rejected atomically, while next-day re-signing gets a new id', () => {
  const next = executeSocialAction(context(), { kind: 'ALLIANCE', targetId: 'chen-yu', scope: 'NO_ATTACK' }, () => 0);
  const before = structuredClone(next);
  assert.throws(() => executeSocialAction(next, { kind: 'ALLIANCE', targetId: 'chen-yu', scope: 'NO_ATTACK' }, () => { throw new Error('must not draw'); }));
  assert.deepEqual(next, before);
  const renewed = executeSocialAction({ ...next, day: 2, actionPoints: 3 }, { kind: 'ALLIANCE', targetId: 'chen-yu', scope: 'NO_ATTACK' }, () => 0);
  assert.equal(renewed.contracts.length, 2);
  assert.notEqual(renewed.contracts[0]!.id, renewed.contracts[1]!.id);
  assert.equal(renewed.relationships['human']!['chen-yu']!.contractIds.length, 2);
});

test('realized betrayal updates the victim once, keeping directional memory and base traits intact', () => {
  const state = executeSocialAction(context(), { kind: 'ALLIANCE', targetId: 'chen-yu', scope: 'NO_ATTACK' }, () => 0);
  const before = structuredClone(state);
  const next = breakContract(state, state.contracts[0]!.id, 'human');
  const victim = next.players.find((player) => player.id === 'chen-yu')!;
  assert.ok(next.contracts[0]!.isBroken);
  assert.ok(next.relationships['chen-yu']!['human']!.trust < state.relationships['chen-yu']!['human']!.trust);
  assert.ok(next.relationships['chen-yu']!['human']!.grudge > 0);
  assert.equal(victim.memory.observedPlayerBetrayals, 1);
  assert.equal(victim.memory.trustTowardPlayer, next.relationships['chen-yu']!['human']!.trust);
  assert.equal(victim.isTilted, true);
  assert.equal(victim.emotion, 'tilt');
  assert.deepEqual(victim.personality, state.players.find((player) => player.id === 'chen-yu')!.personality);
  assert.strictEqual(breakContract(next, next.contracts[0]!.id, 'human'), next);
  assert.deepEqual(state, before);
  assert.throws(() => breakContract(state, state.contracts[0]!.id, 'lu-xiao'));
  assert.throws(() => breakContract({ ...state, day: 2 }, state.contracts[0]!.id, 'human'));
});

test('NPC-to-NPC deals remain secret from the human and use the correct directional relation', () => {
  const next = executeSocialAction(context(), { kind: 'ALLIANCE', actorId: 'lin-mo', targetId: 'su-wan', scope: 'NO_ATTACK' }, () => 0.999999);
  assert.deepEqual(next.contracts[0]!.plannedBetrayerIds, ['su-wan']);
  assert.equal(getVisibleContracts(next.contracts).length, 0);
  assert.equal(next.publicLog, '监控捕捉到一次私下接触，内容未公开。');
  assert.equal(next.relationships['su-wan']!['human']!.trust, 0);
  assert.ok(next.relationships['su-wan']!['lin-mo']!.trust > 0);
  const broken = breakContract(next, next.contracts[0]!.id, 'su-wan');
  const victim = broken.players.find((player) => player.id === 'lin-mo')!;
  assert.equal(victim.memory.observedPlayerBetrayals, 0);
  assert.ok(victim.memory.grudgeByTarget['su-wan']! > 0);
  assert.equal(victim.memory.trustTowardPlayer, 0);
});

test('contract projections are detached and cannot reveal or mutate another player intention', () => {
  const state = executeSocialAction(context(), { kind: 'ALLIANCE', targetId: 'su-wan', scope: 'NO_ATTACK' }, () => 0.999999);
  const visible = getVisibleContracts(state.contracts);
  visible[0]!.members[0] = 'changed';
  visible[0]!.isBroken = true;
  assert.ok(!state.contracts[0]!.members.includes('changed'));
  assert.equal(state.contracts[0]!.isBroken, false);
  assert.deepEqual(state.contracts[0]!.plannedBetrayerIds, ['su-wan']);
});

test('broken contracts cannot be revived by trading a piece; failure has no AP or coin cost', () => {
  const alliance = executeSocialAction(withPiece(context(), 'human'), { kind: 'ALLIANCE', targetId: 'chen-yu', scope: 'NO_ATTACK' }, () => 0);
  const broken = breakContract(alliance, alliance.contracts[0]!.id, 'human');
  const before = structuredClone(broken);
  assert.throws(() => executeSocialAction(broken, { kind: 'TRADE', targetId: 'chen-yu', direction: 'GIVE', scope: 'NO_ATTACK' }, () => 0));
  assert.deepEqual(broken, before);
});

test('memory synchronization follows each row and never rewrites original observations', () => {
  const state = context();
  const npc = state.players.find((player) => player.id === 'xia-zhi')!;
  npc.memory.observedPlayerBluffs = 2;
  const relationships = adjustRelationship(state.relationships, npc.id, 'human', { trust: 44, grudge: 13 });
  const synced = syncPlayerMemories(state.players, relationships);
  assert.equal(synced.find((player) => player.id === npc.id)!.memory.trustTowardPlayer, 44);
  assert.equal(synced.find((player) => player.id === npc.id)!.memory.observedPlayerBluffs, 2);
  assert.equal(synced.find((player) => player.id === npc.id)!.memory.grudgeByTarget['human'], 13);
  assert.equal(npc.memory.trustTowardPlayer, 0);
});
