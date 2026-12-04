import { clamp, evaluateTilt, sampleSoftmax, softmax } from '../../ai/utilityCore';
import {createSeededRng,type RandomSource} from '../../utils/rng';
import {chooseUtilityAction,type AiCandidate} from '../../ai/kernel';
import type { MinorityConfidence, MinorityObservation, VoteSide } from './engine';
import {mentalPolicy,mentalPersonality,mentalMemory} from '../../v3/psychology/decision';
import {resolveIntelDirective} from '../../v3/intrigue/intel';

const opposite = (side: VoteSide): VoteSide => side === 'A' ? 'B' : 'A';

export function chooseMinorityDeclaration(observation: MinorityObservation, rng: RandomSource = createSeededRng(`${observation.matchId}:minority-declare:${observation.round}:${observation.actor.id}`)): VoteSide {
  const policy=mentalPolicy(observation.actor,{gameId:'minorityGame',round:observation.round});
  if(policy?.collapse==='FOLLOW'){const a=Object.values(observation.declarations).filter(s=>s==='A').length,b=Object.values(observation.declarations).filter(s=>s==='B').length;return a>=b?'A':'B';}
  const coop = observation.contracts.find((contract) => contract.scope === 'COOP_VOTE');
  if(policy?.noFirstBetrayal&&coop)return coop.assignedSide;
  if (observation.m2Enabled && coop?.tactical?.type === 'target_focus') return opposite(coop.assignedSide);
  if (coop && (observation.actor.personality.loyalty >= 0.75 || coop.plannedBetrayal)) return coop.assignedSide;
  if(observation.actor.aiBrain?.enabled)return chooseUtilityAction({gameId:'minorityGame',actor:observation.actor,difficulty:observation.difficulty??'pro',round:observation.round,matchId:observation.matchId},(['A','B']as const).map(side=>({action:side,baseScore:45+observation.odds[side]*3+(coop?.assignedSide===side?12:0),tags:coop?.assignedSide===side?['cooperate']:['bluff'],label:'公开表态'})),rng);
  return sampleSoftmax([
    { action: 'A' as const, utility: 45 + observation.actor.personality.risk * 15 + observation.odds.A * 2 },
    { action: 'B' as const, utility: 45 + observation.actor.personality.logic * 15 + observation.odds.B * 2 },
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
    // The high-payoff side attracts a crowd; history supplies only aggregate crowding.
    if (observation.difficulty !== 'rookie') {
      const history = observation.history;
      const totalA = history.reduce((sum, record) => sum + record.counts.A, 0);
      const totalVotes = history.reduce((sum, record) => sum + record.counts.A + record.counts.B, 0);
      const habit = totalVotes ? totalA / totalVotes : .5;
      const oddsPressure = (observation.odds.A - observation.odds.B) * .035;
      probability = clamp(probability * .82 + habit * .18 + oddsPressure, .08, .92);
      if (observation.difficulty === 'god') probability = clamp(probability + (probability > .5 ? -.04 : .04), .08, .92);
    }
    return [other.id, probability] as const;
  }));
  const expectedA = [...probabilityA.values()].reduce((sum, value) => sum + value, 0);
  const allSignals = observation.signals.reduce((sum, signal) => sum + signal.weight, 0);
  const candidates = (['A', 'B'] as VoteSide[]).map((vote) => {
    const same = vote === 'A' ? expectedA : others.length - expectedA;
    // Poisson-binomial estimate from legal beliefs, never the sealed vote array.
    let distribution = [1];
    for (const probability of probabilityA.values()) {
      const follows = vote === 'A' ? probability : 1 - probability;
      const next = Array(distribution.length + 1).fill(0) as number[];
      distribution.forEach((chance, count) => {next[count] += chance * (1 - follows); next[count + 1] += chance * follows;});
      distribution = next;
    }
    const minorityChance = distribution.reduce((sum, chance, count) => sum + (count + 1 < observation.participants.length / 2 ? chance : 0), 0);
    const expectedGain = minorityChance * (observation.odds[vote] + 1) - 1;
    let utility = 48 + (others.length - 2 * same) * (4 + logic * 3) + expectedGain * (8 + logic * 12) + risk * 6;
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
    return { action: vote, utility, expectedGain, minorityChance };
  });
  const faithful = observation.contracts.find((contract) => contract.scope === 'COOP_VOTE'
    && (policy?.noFirstBetrayal||!contract.plannedBetrayal && loyalty >= 0.9));
  return { effective, candidates: faithful ? candidates.filter((candidate) => candidate.action === faithful.assignedSide) : candidates };
}

export function chooseMinorityVote(observation: MinorityObservation, rng: RandomSource = createSeededRng(`${observation.matchId}:minority-vote:${observation.round}:${observation.actor.id}`)) {
  const { effective, candidates } = scoreMinorityVotes(observation);
  const command=resolveIntelDirective(observation.actor,'minorityGame',observation.matchId??'')?.command;
  const forced=observation.control?.lockedSide??observation.control?.hedgeSide??(command?.kind==='VOTE_A'?'A':command?.kind==='VOTE_B'?'B':null);
  const policy = mentalPolicy(observation.actor, {gameId: 'minorityGame', round: observation.round});
  if(observation.actor.aiBrain?.enabled){
    const legal=forced?[candidates.find(c=>c.action===forced)??{action:forced,utility:100,expectedGain:0,minorityChance:.5}]:candidates,options:AiCandidate<{vote:VoteSide;confidence:MinorityConfidence}>[]=[];
    const confidences=policy?.collapse==='ALL_IN'?[2 as const]:policy?.collapse==='FOLLOW'?[1 as const]:[1,2]as const;
    for(const c of legal)for(const confidence of confidences){const pact=observation.contracts.find(p=>p.scope==='COOP_VOTE'),same=pact?.assignedSide===c.action,revenge=observation.leaderThreat&&observation.declarations[observation.leaderThreat.targetId]===c.action;options.push({action:{vote:c.action,confidence},baseScore:Math.max(2,c.utility*.45+45+c.expectedGain*confidence*7-(confidence===2?(1-c.minorityChance)*9:0)),tags:[confidence===2?'offense':'defense',...(pact?[same?'cooperate' as const:'betray' as const]:[]),...(revenge?['retaliate'as const]:[])],label:confidence===2?'信心加倍':'保留敞口'});}
    const chosen=chooseUtilityAction({gameId:'minorityGame',actor:observation.actor,difficulty:observation.difficulty??'pro',round:observation.round,matchId:observation.matchId},options,rng);
    return {...chosen,probabilities:forced?[{action:chosen.vote,utility:100,probability:1}]:softmax(candidates,effective.personality.logic),effective};
  }
  const vote = forced as VoteSide | null ?? sampleSoftmax(candidates, effective.personality.logic, rng);
  const estimate = candidates.find(candidate => candidate.action === vote)?.expectedGain ?? -1;
  const memory = mentalMemory(observation.actor);
  const scores = Object.values(observation.scores);
  const gap = scores.length ? (observation.scores[observation.actor.id] ?? 0) - Math.max(...scores) : 0;
  // Confidence costs score exposure only, never coins. Psychology modifies the risk budget.
  const confidence: MinorityConfidence = policy?.collapse === 'ALL_IN' ? 2 : policy?.collapse === 'FOLLOW' ? 1
    : estimate > .35 + effective.personality.logic * .15 - effective.personality.risk * .4 - Math.min(0, gap) * .01 + memory.voteAgainstPlayer * .02 ? 2 : 1;
  return {
    vote, confidence,
    probabilities: forced ? [{action: vote, utility: 100, probability: 1}] : softmax(candidates, effective.personality.logic),
    effective,
  };
}
