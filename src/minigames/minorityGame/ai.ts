import { clamp, evaluateTilt, sampleSoftmax, softmax } from '../../ai/utilityCore';
import type { RandomSource } from '../../utils/rng';
import type { MinorityObservation, VoteSide } from './engine';
import {mentalPolicy,mentalPersonality,mentalMemory} from '../../v3/psychology/decision';
import {resolveIntelDirective} from '../../v3/intrigue/intel';

const opposite = (side: VoteSide): VoteSide => side === 'A' ? 'B' : 'A';

export function chooseMinorityDeclaration(observation: MinorityObservation, rng: RandomSource = Math.random): VoteSide {
  const policy=mentalPolicy(observation.actor,{gameId:'minorityGame',round:observation.round});
  if(policy?.collapse==='FOLLOW'){const a=Object.values(observation.declarations).filter(s=>s==='A').length,b=Object.values(observation.declarations).filter(s=>s==='B').length;return a>=b?'A':'B';}
  const coop = observation.contracts.find((contract) => contract.scope === 'COOP_VOTE');
  if(policy?.noFirstBetrayal&&coop)return coop.assignedSide;
  if (observation.m2Enabled && coop?.tactical?.type === 'target_focus') return opposite(coop.assignedSide);
  if (coop && (observation.actor.personality.loyalty >= 0.75 || coop.plannedBetrayal)) return coop.assignedSide;
  return sampleSoftmax([
    { action: 'A' as const, utility: 45 + observation.actor.personality.risk * 15 },
    { action: 'B' as const, utility: 45 + observation.actor.personality.logic * 15 },
  ], observation.actor.personality.logic, rng);
}

/** Uses declarations and the actor's own beliefs; secret ballots/ghost ownership are absent from the type. */
export function scoreMinorityVotes(observation: MinorityObservation) {
  const policy=mentalPolicy(observation.actor,{gameId:'minorityGame',round:observation.round,alliedWithPlayer:observation.contracts.some(c=>c.partnerId==='human')});
  const effective = evaluateTilt(mentalPersonality(observation.actor,{gameId:'minorityGame',round:observation.round}), {
    day: observation.day, pieceCount: observation.actor.pieces.length,
    betrayedThisRound: observation.actor.isTilted,
  });
  const { logic, risk, loyalty, vengeance } = effective.personality;
  const others = observation.participants.filter((player) => player.id !== observation.actor.id);
  const probabilityA = new Map(others.map((other) => {
    const relation = observation.relations[other.id] ?? { trust: 0, grudge: 0 };
    const signals = observation.signals.filter((signal) => signal.subjectId === other.id);
    const deception = signals.reduce((sum, signal) => sum + (signal.stance === 'DECEPTIVE' ? signal.weight : 0), 0);
    const caution = signals.reduce((sum, signal) => sum + (signal.stance === 'CAUTIOUS' || signal.stance === 'COOPERATIVE' ? signal.weight : 0), 0);
    const aggression = signals.reduce((sum, signal) => sum + (signal.stance === 'AGGRESSIVE' ? signal.weight : 0), 0);
    let truthChance = clamp(0.45 + other.personality.loyalty * 0.35 + relation.trust * 0.002
      - relation.grudge * 0.0015 - deception * 0.35 + caution * 0.2 - aggression * 0.1, 0.1, 0.95);
    if (observation.difficulty === 'god' && other.id === 'human' && (observation.profileSnapshot?.bluffOpportunities ?? 0) >= 6) {
      const profile = observation.profileSnapshot!;
      truthChance = clamp(truthChance * 0.55 + (1 - (profile.bluffsAttempted ?? 0) / profile.bluffOpportunities!) * 0.45, 0.1, 0.95);
    }
    const declared = observation.declarations[other.id] ?? 'A';
    let probability = declared === 'A' ? truthChance : 1 - truthChance;
    // Rational actors account for others anticipating the apparent public majority.
    const publicA = Object.values(observation.declarations).filter((side) => side === 'A').length;
    if (logic >= 0.7 && Math.abs(publicA - observation.participants.length / 2) >= 1) {
      probability = probability * 0.72 + (publicA > observation.participants.length / 2 ? 0.18 : 0.82) * 0.28;
      if (observation.difficulty === 'god') probability = probability * 0.8 + (probability > 0.5 ? 0.3 : 0.7) * 0.2;
    }
    return [other.id, probability] as const;
  }));
  const expectedA = [...probabilityA.values()].reduce((sum, value) => sum + value, 0);
  const allSignals = observation.signals.reduce((sum, signal) => sum + signal.weight, 0);
  const candidates = (['A', 'B'] as VoteSide[]).map((vote) => {
    const same = vote === 'A' ? expectedA : others.length - expectedA;
    let utility = 48 + (others.length - 2 * same) * (6 + logic * 5) + risk * 6;
    // Crowding the leader's announced camp can turn it into the losing majority.
    if(observation.leaderThreat&&vote===observation.declarations[observation.leaderThreat.targetId])utility+=observation.leaderThreat.weight*35;
    if(policy){
      const memory=mentalMemory(observation.actor);
      if(vote===observation.declarations.human)utility+=memory.voteAgainstPlayer*35;
      if(policy.revengeTargetId&&vote===observation.declarations[policy.revengeTargetId])utility+=180;
      const majority=Object.values(observation.declarations).filter(s=>s===vote).length>=Math.ceil(observation.participants.length/2);
      if(policy.collapse==='FOLLOW'&&majority)utility+=180;
      if(policy.collapse==='ALL_IN'&&!majority)utility+=100;
    }
    for (const other of others) {
      const grudge = observation.relations[other.id]?.grudge ?? 0;
      if (observation.declarations[other.id] === vote) utility += grudge * vengeance * 0.38;
    }
    for (const signal of observation.signals) {
      const declared = observation.declarations[signal.subjectId];
      if (!declared) continue;
      const follows = declared === vote;
      // Beliefs alter both prediction above and the cost of following potentially false claims.
      utility += signal.weight * (signal.stance === 'DECEPTIVE' ? follows ? -18 : 12
        : signal.stance === 'AGGRESSIVE' ? follows ? -10 : 8 : follows ? -7 : 5);
    }
    for (const contract of observation.contracts) {
      if (contract.scope === 'COOP_VOTE') {
        const partnerDeclaration = observation.declarations[contract.partnerId] ?? opposite(contract.assignedSide);
        const partnerSuspicion = observation.signals.filter((signal) => signal.subjectId === contract.partnerId && signal.stance === 'DECEPTIVE')
          .reduce((sum, signal) => sum + signal.weight, 0);
        if (observation.m2Enabled && contract.tactical) {
          const signal = contract.tactical.signal;
          const strength = signal === 'hold' ? 1.25 : signal === 'warn' ? 1.5 : signal === 'switch' ? 0.55 : 1;
          const reconsider = signal === 'warn' ? 40 : signal === 'hold' ? 10 : signal === 'switch' ? -12 : 0;
          if (contract.plannedBetrayal&&!policy?.noFirstBetrayal) utility += vote !== contract.assignedSide ? 75 + risk * 10 - reconsider : -40 + reconsider;
          else utility += vote === contract.assignedSide ? loyalty * 70 * strength - partnerSuspicion * 15 : (1 - loyalty) * 15 + partnerSuspicion * 25 - loyalty * 25 * strength;
          if (signal === 'name' && contract.tactical.targetId && observation.declarations[contract.tactical.targetId] === vote) utility += vengeance * 14;
        } else if (contract.plannedBetrayal) utility += vote === partnerDeclaration ? 60 + risk * 12 + partnerSuspicion * 20 : -35;
        else utility += vote === contract.assignedSide ? loyalty * 60 - partnerSuspicion * 15 : (1 - loyalty) * 12 + partnerSuspicion * 25 - loyalty * 22;
      } else if (contract.scope === 'SHARE_INFO' && !contract.plannedBetrayal) {
        utility += vote === observation.declarations[observation.actor.id] ? loyalty * 18 : -loyalty * 10;
      }
    }
    // Being probed makes a low-loyalty actor more prone to changing a public stance.
    if (observation.declarations[observation.actor.id] !== vote) utility += allSignals * (1 - loyalty) * 4;
    if(observation.control?.bias?.side===vote)utility+=observation.control.bias.weight;
    return { action: vote, utility };
  });
  const faithful = observation.contracts.find((contract) => contract.scope === 'COOP_VOTE'
    && (policy?.noFirstBetrayal||!contract.plannedBetrayal && loyalty >= 0.9));
  return { effective, candidates: faithful ? candidates.filter((candidate) => candidate.action === faithful.assignedSide) : candidates };
}

export function chooseMinorityVote(observation: MinorityObservation, rng: RandomSource = Math.random) {
  const { effective, candidates } = scoreMinorityVotes(observation);
  const command=resolveIntelDirective(observation.actor,'minorityGame',observation.matchId??'')?.command;
  const forced=observation.control?.lockedSide??observation.control?.hedgeSide??(command?.kind==='VOTE_A'?'A':command?.kind==='VOTE_B'?'B':null);
  if(forced)return {vote:forced as VoteSide,probabilities:[{action:forced as VoteSide,utility:100,probability:1}],effective};
  return {
    vote: sampleSoftmax(candidates, effective.personality.logic, rng),
    probabilities: softmax(candidates, effective.personality.logic),
    effective,
  };
}
