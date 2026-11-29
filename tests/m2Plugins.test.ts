import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { completeMainMatch, createConfiguredSeason, enterMainMatch } from '../src/season/engine';
import { createSeasonConfig } from '../src/v2/types';
import { createTrackedRng } from '../src/v2/random';
import { getMainPlugin } from '../src/minigames/registry';
import { getMainMetadata } from '../src/minigames/catalog';
import type { SecretContract } from '../src/types/social';
import { createAuction, resolveAuctionRound, prepareAuctionBids, declareAuctionInterest, lockAuctionBid, nextAuctionRound, getAuctionResult, type AuctionState } from '../src/minigames/blindAuction/engine';
import { buildAuctionObservation, chooseAuctionBid } from '../src/minigames/blindAuction/ai';
import { createMinorityGame, assignedCoopSide, buildMinorityObservation, declareMinorityRound, resolveMinorityRound, advanceMinorityRound, getMinorityResult, lockMinorityVotes, type MinorityState } from '../src/minigames/minorityGame/engine';
import { chooseMinorityDeclaration, scoreMinorityVotes } from '../src/minigames/minorityGame/ai';
import { canSendSignal, emptySignalUi, restoreSignalUi, revealedBetrayalLines, sendMatchSignal } from '../src/m2/matchTactics';
import { debtPersonality, type DebtPolicyContext } from '../src/m2/debtPolicy';
import type { TacticalProposalType } from '../src/m2/types';
import { ensureM2 } from '../src/m2/engine';

function context() {
  const s = createConfiguredSeason('m2-plugin', createSeasonConfig('grand_5d', 'pro', 37));
  return {players: s.players, relationships: s.relationships, contracts: [] as SecretContract[], socialSignals: [], day: 1,
    matchId: 'm2-plugin-match', difficulty: 'pro' as const, allowExpandedPlayers: true, m2Enabled: true};
}
function pact(type: TacticalProposalType, planned: string[] = []): SecretContract {
  return {id: 'tactic-pair', members: ['human','lin-mo'], dayCreated: 1, scope: type.startsWith('auction') ? 'NO_ATTACK' : 'COOP_VOTE',
    isBroken: false, plannedBetrayerIds: planned,
    tactical: {proposalId: 'proposal-1', type, roundsCovered: 2, assignedSide: 'A', targetId: 'lu-xiao'}};
}
function auction(type: TacticalProposalType = 'auction_yield'): AuctionState {
  const ctx = context(); return createAuction({...ctx, contracts: [pact(type)]});
}
function auctionReady(type: TacticalProposalType, humanBid: number, allyBid: number, targetClaims = true): AuctionState {
  const s = auction(type);
  return {...s, status: 'AWAITING_REVEAL', declarations: Object.fromEntries(s.players.map((p) => [p.id, p.id === 'lu-xiao' ? targetClaims : p.id === 'human' || p.id === 'lin-mo'])),
    bids: Object.fromEntries(s.players.map((p,i) => [p.id, p.id === 'human' ? humanBid : p.id === 'lin-mo' ? allyBid : i + 3]))};
}
function minority(type: TacticalProposalType = 'vote_sync'): MinorityState {
  const ctx = context(); return createMinorityGame({...ctx, contracts: [pact(type)]});
}
function minorityReady(type: TacticalProposalType, human: 'A'|'B', ally: 'A'|'B'): MinorityState {
  const s = minority(type);
  return {...s, phase: 'REVEAL', declarations: Object.fromEntries(s.players.map((p) => [p.id, 'A'])),
    votes: Object.fromEntries(s.players.map((p) => [p.id, p.id === 'human' ? human : p.id === 'lin-mo' ? ally : 'B']))};
}

test('M2 pure metadata and registered plugin templates advertise only the two implemented games', () => {
  for (const id of ['blindAuction','minorityGame']) {
    const plugin = getMainPlugin(id), metadata = getMainMetadata(id);
    assert.equal(plugin.ruleSummary, metadata.ruleSummary);
    assert.deepEqual(plugin.proposalTemplates, metadata.proposalTemplates);
    assert.deepEqual(plugin.supportedProposals, plugin.proposalTemplates.map((p) => p.type));
  }
  assert.equal(getMainPlugin('blindAuction').proposalTemplates.length, 2);
  assert.equal(getMainPlugin('minorityGame').proposalTemplates.length, 3);
});

test('auction yield honors update each directed trust once and report pair/round facts', () => {
  const before = auctionReady('auction_yield',0,0), next = resolveAuctionRound(before);
  assert.equal(next.breaches.length,0);
  assert.equal(next.relationships.human!['lin-mo']!.trust, before.relationships.human!['lin-mo']!.trust + 3);
  assert.deepEqual(next.keptPacts,[{contractId:'tactic-pair',round:1}]);
  assert.throws(() => resolveAuctionRound(next));
});

test('auction yield betrayal reuses the one-contract breach ledger and victim memory', () => {
  const before = auctionReady('auction_yield',4,0), next = resolveAuctionRound(before);
  assert.deepEqual(next.breaches,[{contractId:'tactic-pair',betrayerId:'human',round:1}]);
  assert.equal(next.contracts[0]!.isBroken,true);
  assert.equal(next.relationships['lin-mo']!.human!.trust, before.relationships['lin-mo']!.human!.trust - 45);
  assert.equal(next.players.find((p) => p.id === 'lin-mo')!.memory.observedPlayerBetrayals,1);
});

test('joint auction pressure permits both allied bids and detects only an abandoned public obligation', () => {
  const kept = resolveAuctionRound(auctionReady('auction_pressure',4,5));
  assert.equal(kept.breaches.length,0); assert.equal(kept.keptPacts!.length,1);
  const broken = resolveAuctionRound(auctionReady('auction_pressure',4,0));
  assert.equal(broken.breaches[0]!.betrayerId,'lin-mo');
  assert.equal(broken.keptPacts!.length,0);
  const noContest = resolveAuctionRound(auctionReady('auction_pressure',0,0,false));
  assert.equal(noContest.breaches.length,0); assert.equal(noContest.keptPacts!.length,0);
});

test('auction tactics expire at the agreed round without altering legacy behavior', () => {
  const state = {...auctionReady('auction_yield',4,0), round: 3};
  assert.equal(buildAuctionObservation(state,'human').promises.length,0);
  assert.equal(resolveAuctionRound(state).breaches.length,0);
  assert.equal(resolveAuctionRound({...state,m2Enabled:false}).breaches.length,1);
});

test('auction ally pressure and planned abandonment change bid utility using public target history only', () => {
  const state = auctionReady('auction_pressure',4,4);
  const actor = state.players.find((p) => p.id === 'lin-mo')!;
  const obs = buildAuctionObservation(state,actor.id);
  const faithful = chooseAuctionBid(obs,actor,() => .5);
  const betrayed = chooseAuctionBid({...obs,promises:obs.promises.map((p) => ({...p,plansBetrayal:true}))},actor,() => .5);
  const pass = (decision: typeof faithful) => decision.probabilities.find((p) => p.action.strategy === 'PASS')!.probability;
  assert.ok(pass(betrayed) > pass(faithful));
  assert.ok(faithful.probabilities.some((p) => p.action.strategy === 'PRESSURE' && p.action.bid > 0));
  assert.deepEqual(buildAuctionObservation({...state,bids:{human:29,'lin-mo':28}},actor.id),obs,'sealed bids cannot affect observations');
  assert.equal(JSON.stringify(obs).includes('plannedBetrayerIds'),false);
});

test('minority same-side promises honor same votes and penalize an actual deviation', () => {
  const kept = resolveMinorityRound(minorityReady('vote_sync','A','A'));
  assert.equal(kept.breaches.length,0); assert.equal(kept.keptPacts!.length,1);
  const broken = resolveMinorityRound(minorityReady('vote_sync','A','B'));
  assert.equal(broken.breaches[0]!.betrayerId,'lin-mo');
  assert.equal(broken.contracts[0]!.isBroken,true);
  assert.ok(broken.relationships.human!['lin-mo']!.grudge > 0);
});

test('minority split promises retain opposite role assignment and pairwise settlement', () => {
  const state = minority('vote_split'), contract = state.contracts[0]!;
  const a = assignedCoopSide(state,contract,'human'), b = assignedCoopSide(state,contract,'lin-mo');
  assert.notEqual(a,b);
  assert.equal(resolveMinorityRound(minorityReady('vote_split',a,b)).breaches.length,0);
  assert.equal(resolveMinorityRound(minorityReady('vote_split',a,a)).breaches[0]!.betrayerId,'lin-mo');
  const baselineB = {...contract,tactical:{...contract.tactical!,assignedSide:'B' as const}};
  assert.equal(assignedCoopSide(state,baselineB,'human'),'B');
  assert.equal(assignedCoopSide(state,baselineB,'lin-mo'),'A');
});

test('minority target misinformation generates believable public claims and affects its recipient only', () => {
  const state = minority('target_focus');
  const allyObs = buildMinorityObservation(state,'lin-mo');
  assert.equal(chooseMinorityDeclaration(allyObs,() => .5),'B');
  const prepared = declareMinorityRound(state,'B',() => .4);
  const targetObs = buildMinorityObservation(prepared,'lu-xiao');
  assert.ok(targetObs.signals.some((s) => s.kind === 'RUMOR'));
  assert.ok(targetObs.signals.every((s) => !('truthful' in s)));
  assert.equal(buildMinorityObservation(prepared,'gu-an').signals.length,0);
  assert.notDeepEqual(scoreMinorityVotes(targetObs).candidates,scoreMinorityVotes({...targetObs,signals:[]}).candidates);
  assert.equal(resolveMinorityRound(minorityReady('target_focus','A','B')).breaches[0]!.betrayerId,'lin-mo');
});

test('minority own plans and table pressure change utility without observing private ballots', () => {
  const state = minority('vote_sync');
  const obs = buildMinorityObservation(state,'lin-mo');
  const withSignal = (signal: 'hold'|'switch') => ({...obs,contracts:obs.contracts.map((c) => ({...c,tactical:{...c.tactical!,signal}}))});
  assert.notDeepEqual(scoreMinorityVotes(withSignal('hold')).candidates,scoreMinorityVotes(withSignal('switch')).candidates);
  assert.deepEqual(buildMinorityObservation({...state,votes:{human:'B'},ghosts:{human:'A'}},'lin-mo'),obs);
  assert.equal(JSON.stringify(obs).includes('plannedBetrayerIds'),false);
});

test('debt policies implement resource panic, payoff disloyalty, revenge and political overload without mutation', () => {
  const players = context().players;
  const policy: DebtPolicyContext = {game:'minority',round:4,participantCount:8,maxGrudge:70,hasDeceptiveSignal:true,allyCount:0,signal:'warn',scoreGap:-4,pledgeCost:.8};
  const before = structuredClone(players);
  for (const player of players) {
    const result = debtPersonality(player,policy);
    assert.ok(Object.values(result).every((n) => n >= 0 && n <= 1));
  }
  assert.ok(debtPersonality(players.find((p) => p.id === 'lin-mo')!,policy).loyalty < .1);
  assert.equal(debtPersonality(players.find((p) => p.id === 'xia-zhi')!,policy).vengeance,1);
  assert.equal(debtPersonality(players.find((p) => p.id === 'chen-yu')!,policy).vengeance,1);
  assert.ok(debtPersonality(players.find((p) => p.id === 'gu-an')!,policy).logic < .9);
  assert.ok(debtPersonality(players.find((p) => p.id === 'human')!,policy).risk <= .04);
  assert.deepEqual(players,before);
});

test('table signals persist count, visible uncertainty and tactical tendency; third attempt cannot reroll', () => {
  let state = auction(), ui = emptySignalUi(); const random = createTrackedRng(123);
  ({state,ui} = sendMatchSignal(state,ui,'lin-mo','hold',random.next));
  assert.equal(state.contracts[0]!.tactical!.signal,'hold');
  assert.equal(ui.used,1); assert.ok(ui.feedback[0]!.suspicion >= 0);
  ({state,ui} = sendMatchSignal(state,restoreSignalUi(JSON.parse(JSON.stringify(ui))),'lin-mo','warn',random.next));
  assert.equal(ui.used,2); const step = random.getStep();
  assert.throws(() => sendMatchSignal(state,ui,'lin-mo','hold',random.next));
  assert.equal(random.getStep(),step);
  assert.equal(JSON.stringify(ui).includes('planned'),false);
});

test('a sweaty signal is fallible, and hidden own betrayal plans never appear in feedback', () => {
  const normal = auction(), planned = {...normal,contracts:[pact('auction_yield',['lin-mo'])]};
  const a = sendMatchSignal(normal,emptySignalUi(),'lin-mo','hold',() => .1).feedback;
  const b = sendMatchSignal(planned,emptySignalUi(),'lin-mo','hold',() => .1).feedback;
  assert.equal(a.expression,'sweat'); assert.deepEqual(a,b,'false positives prevent an intent oracle');
  assert.equal(revealedBetrayalLines(planned,[]).length,0,'plans alone produce no betrayal highlight');
});

test('signals reject closed ballots, invalid target, absent allies and legacy games without consuming RNG', () => {
  const state = auction(); let draws = 0; const rng = () => {draws++; return .5;};
  assert.throws(() => sendMatchSignal({...state,status:'BIDDING'},emptySignalUi(),'lin-mo','hold',rng));
  assert.throws(() => sendMatchSignal({...state,m2Enabled:false},emptySignalUi(),'lin-mo','hold',rng));
  assert.throws(() => sendMatchSignal(state,emptySignalUi(),'gu-an','hold',rng));
  assert.equal(canSendSignal({...minority(),phase:'VOTE',votes:{human:'A'}},emptySignalUi()),false);
  assert.equal(draws,0);
  assert.equal(restoreSignalUi({used:0,feedback:[{}]}).used,2,'corruption fails closed');
});

test('restored signal checkpoint resumes the same RNG stream and exact sealed AI commitments', () => {
  const random = createTrackedRng(982), state = auction();
  const sent = sendMatchSignal(state,emptySignalUi(),'lin-mo','switch',random.next);
  const save = JSON.parse(JSON.stringify({state:sent.state,ui:sent.ui,step:random.getStep()}));
  const restored = createTrackedRng(982,save.step);
  assert.deepEqual(prepareAuctionBids(declareAuctionInterest(sent.state,'human',true),random.next),
    prepareAuctionBids(declareAuctionInterest(save.state,'human',true),restored.next));
  assert.equal(random.getStep(),restored.getStep());
});

test('actual revealed betrayal produces three public expression lines and restored views keep signal limits', () => {
  const state = resolveAuctionRound(auctionReady('auction_yield',4,0));
  const highlight = revealedBetrayalLines(state,state.breaches);
  assert.equal(highlight.length,3); assert.ok(highlight.some((line) => line.expression === 'tilt'));
  assert.equal(JSON.stringify(highlight).includes('planned'),false);
  const sent = sendMatchSignal(auction(),emptySignalUi(),'lin-mo','hold',() => .8);
  const twice = sendMatchSignal(sent.state,sent.ui,'lin-mo','hold',() => .8);
  const plugin = getMainPlugin('blindAuction'), ctx = context();
  const html = renderToStaticMarkup(createElement(plugin.View,{...ctx,secretContracts:twice.state.contracts,
    runtime:{pluginId:'blindAuction',matchId:ctx.matchId,state:twice.state,rngStep:2,profileDelta:{},ui:{tableSignals:twice.ui}},
    onBurnPiece:()=>false,onComplete:()=>undefined}));
  assert.match(html,/桌面暗语/); assert.match(html,/2\/2/); assert.match(html,/本场暗语已用尽/);
});

test('both full M2 plugins settle real squad promises through the authoritative host exactly once', () => {
  for (const gameId of ['blindAuction','minorityGame']) for (const seed of [37,89,222]) {
    let host = createConfiguredSeason(`m2-host-${gameId}-${seed}`,createSeasonConfig('grand_5d','pro',seed));
    host = ensureM2({...host,mainSchedule:[gameId,...host.mainSchedule!.slice(1)]});
    host = {...host,contracts:[...host.contracts,pact(gameId === 'blindAuction' ? 'auction_yield' : 'vote_sync')]};
    const rng = createTrackedRng(seed);
    host = enterMainMatch(host,rng.next);
    const ctx = {players:host.players,relationships:host.relationships,contracts:host.contracts,socialSignals:host.socialSignals,
      day:host.day,matchId:host.mainMatchId,difficulty:'pro' as const,allowExpandedPlayers:true,m2Enabled:true};
    let result;
    if (gameId === 'blindAuction') {
      let state = createAuction(ctx);
      while (state.status !== 'FINISHED') {
        state = prepareAuctionBids(declareAuctionInterest(state,'human',true),rng.next);
        state = resolveAuctionRound(lockAuctionBid(state,'human',0));
        if (state.status !== 'FINISHED') state = nextAuctionRound(state);
      }
      result = getAuctionResult(state);
    } else {
      let state = createMinorityGame(ctx);
      while (state.phase !== 'FINISHED') {
        if (state.phase === 'DECLARE') state = declareMinorityRound(state,state.activeIds.includes('human') ? 'A' : undefined,rng.next);
        else if (state.phase === 'VOTE') state = lockMinorityVotes(state,state.activeIds.includes('human') ? 'A' : undefined,rng.next);
        else if (state.phase === 'REVEAL') state = resolveMinorityRound(state);
        else state = advanceMinorityRound(state);
      }
      result = getMinorityResult(state);
    }
    const next = completeMainMatch(host,result,host.mainMatchId);
    assert.equal(next.phase,'ELIMINATION_PICK');
    assert.ok(next.settledMainMatchIds.includes(host.mainMatchId));
    assert.strictEqual(completeMainMatch(next,result,host.mainMatchId),next);
    assert.equal(next.players.filter((p) => p.isAlive).length,8);
  }
});
