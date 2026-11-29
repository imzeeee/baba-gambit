import { evaluateTilt, sampleSoftmax, softmax } from '../../ai/utilityCore';
import type { Player } from '../../types/game';
import type { WeightedCandidate } from '../../types/ai';
import type { RandomSource } from '../../utils/rng';
import type { AuctionState } from './engine';

export interface AuctionObservation {
  playerId: string;
  day: number;
  round: number;
  gem: number;
  remainingGemValue: number;
  ownChips: number;
  scores: Record<string, number>;
  declarations: Record<string, boolean>;
  opponents: { id: string; chips: number; meanBid: number; trust: number; grudge: number }[];
  promises: { allyId: string; plansBetrayal: boolean }[];
  beliefs: { subjectId: string; stance: 'AGGRESSIVE' | 'CAUTIOUS' | 'COOPERATIVE' | 'DECEPTIVE'; weight: number }[];
}

/** Only public bids from completed rounds are projected; truth labels and other actors' plans stay hidden. */
export function buildAuctionObservation(state: AuctionState, playerId: string): AuctionObservation {
  const actor = state.players.find((player) => player.id === playerId);
  if (!actor) throw new Error('竞拍观察者不在存活名单中。');
  const schedule = [2, 3, 4, 5, 6];
  return {
    playerId, day: state.day, round: state.round, gem: schedule[state.round - 1]!,
    remainingGemValue: schedule.slice(state.round - 1).reduce((sum, value) => sum + value, 0),
    ownChips: actor.tempChips, scores: { ...state.scores }, declarations: { ...state.declarations },
    opponents: state.players.filter((player) => player.id !== playerId).map((player) => ({
      id: player.id, chips: player.tempChips,
      meanBid: state.history.length ? state.history.reduce((sum, record) => sum + record.bids[player.id], 0) / state.history.length : 0,
      trust: state.relationships[playerId]?.[player.id]?.trust ?? 0,
      grudge: state.relationships[playerId]?.[player.id]?.grudge ?? 0,
    })),
    promises: state.contracts.filter((contract) => contract.dayCreated === state.day && !contract.isBroken && contract.scope === 'NO_ATTACK' && contract.members.includes(playerId))
      .map((contract) => ({ allyId: contract.members.find((id) => id !== playerId)!, plansBetrayal: contract.plannedBetrayerIds.includes(playerId) })),
    beliefs: state.socialSignals.filter((signal) => signal.observerId === playerId && signal.day === state.day)
      .map(({ subjectId, stance, weight }) => ({ subjectId, stance, weight })),
  };
}

export function chooseAuctionDeclaration(observation: AuctionObservation, actor: Player, rng: RandomSource = Math.random): boolean {
  return sampleSoftmax([
    { action: true, utility: 25 + actor.personality.risk * 35 + observation.gem * 4 + Math.min(20, observation.ownChips) },
    { action: false, utility: 50 + (1 - actor.personality.risk) * 20 + (observation.ownChips < 5 ? 25 : 0) },
  ], actor.personality.logic, rng);
}

export type AuctionBidStrategy = 'PASS' | 'SNIPE' | 'PRESSURE' | 'SALVAGE' | 'EVADE' | 'RETALIATE';
export interface AuctionDecision { bid: number; strategy: AuctionBidStrategy; probabilities: WeightedCandidate<{ bid: number; strategy: AuctionBidStrategy }>[]; }

export function chooseAuctionBid(observation: AuctionObservation, actor: Player, rng: RandomSource = Math.random): AuctionDecision {
  const effective = evaluateTilt(actor.personality, { day: observation.day, pieceCount: actor.pieces.length, initialTempChips: 30, currentTempChips: observation.ownChips, betrayedThisRound: actor.isTilted });
  const { logic, risk, loyalty, vengeance } = effective.personality;
  const claimedAllies = observation.promises.filter((promise) => observation.declarations[promise.allyId]);
  if (claimedAllies.length && loyalty >= 0.9) return { bid: 0, strategy: 'EVADE', probabilities: [{ action: { bid: 0, strategy: 'EVADE' }, utility: 100, probability: 1 }] };
  const base = observation.ownChips * observation.gem / observation.remainingGemValue;
  const historyPressure = observation.opponents.reduce((sum, opponent) => sum + opponent.meanBid, 0) / Math.max(1, observation.opponents.length);
  const aggressiveBelief = observation.beliefs.reduce((sum, belief) => sum + (belief.stance === 'AGGRESSIVE' || belief.stance === 'DECEPTIVE' ? belief.weight : belief.stance === 'CAUTIOUS' ? -belief.weight : 0), 0);
  const hasPlannedBetrayal = claimedAllies.some((promise) => promise.plansBetrayal);
  const distrust = claimedAllies.reduce((sum, promise) => sum + (observation.opponents.find((opponent) => opponent.id === promise.allyId)?.grudge ?? 0), 0);
  const bid = (value: number) => Math.max(0, Math.min(observation.ownChips, Math.round(value)));
  const candidates: { action: { bid: number; strategy: AuctionBidStrategy }; utility: number }[] = [
    { action: { bid: 0, strategy: 'PASS' }, utility: 20 + (1 - risk) * 20 + (claimedAllies.length ? loyalty * 65 : 0) + (observation.ownChips <= 3 ? 25 : 0) },
    { action: { bid: bid(Math.max(base + 1 + logic, historyPressure + 1) + aggressiveBelief), strategy: 'SNIPE' }, utility: 42 + logic * 23 + observation.gem * 3 - (claimedAllies.length ? loyalty * 45 : 0) + (hasPlannedBetrayal ? 25 : 0) },
    { action: { bid: bid(base * 1.4 + aggressiveBelief), strategy: 'PRESSURE' }, utility: 32 + risk * 35 + observation.gem * 3 + (hasPlannedBetrayal ? 40 : 0) + distrust * vengeance * 0.3 - (claimedAllies.length ? loyalty * 35 : 0) },
    { action: { bid: bid(base * 0.6), strategy: 'SALVAGE' }, utility: 39 + logic * 8 + (1 - risk) * 18 + (historyPressure > base ? 15 : 0) - (claimedAllies.length ? loyalty * 20 : 0) },
  ];
  const rival = [...observation.opponents].filter((opponent) => observation.scores[opponent.id] > observation.scores[actor.id])
    .sort((a, b) => b.grudge - a.grudge)[0];
  if (rival && rival.grudge > 15) candidates.push({ action: { bid: bid(rival.meanBid || base), strategy: 'RETALIATE' }, utility: 25 + rival.grudge * vengeance * 0.7 + risk * 10 });
  const probabilities = softmax(candidates, logic);
  return { ...sampleSoftmax(candidates, logic, rng), probabilities };
}
